// The child's likeness: a character sheet made from their photo, and a head swap that puts the child's
// head, face and hair onto the stand-in hero (Jack / Red) on an approved background, leaving the rest untouched.
const OpenAI = require('openai');
const sharp = require('sharp');
const db = require('./db');
const stories = require('./stories');
const bg = require('./backgrounds');
const { CHARACTERS, STYLE } = require('./characters');

const SWAP_MODEL = process.env.FACE_MODEL || 'gpt-image-2.5-flare';
const SHEET_MODEL = process.env.CHILD_SHEET_MODEL || SWAP_MODEL; // fast model: the sheet is on the critical path of the 60s budget
const noTrack = () => {};
const SWAP_QUALITY = process.env.FACE_QUALITY || 'medium';
const VISION = process.env.VISION_MODEL || 'gpt-4o';
const { costMicros } = require('./pricing');
const PAGE_BUDGET = Number(process.env.PAGE_BUDGET_USD || 0.04) * 1e6;   // max spend per page, all attempts and checks included
const FACE_PX = Number(process.env.FACE_PX || 512);   // the head is redrawn small: fewer pixels in and out = cheaper
const REVIEW = process.env.AI_REVIEW === 'on';   // off by default: one draw per page, no judging
const JUDGE = process.env.JUDGE_MODEL || 'gpt-4o-mini';
const MIN_LIKENESS = Number(process.env.MIN_LIKENESS || 3), MAX_ATTEMPTS = 3;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const client = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const hero = (storyId) => CHARACTERS.find((c) => c.key === stories.find((s) => s.id === storyId).hero);
const png = (buf, name = 'img.png') => OpenAI.toFile(buf, name, { type: 'image/png' });

// 1. Child sheet from a photo (any common image format).
async function makeSheet(storyId, photo, track = noTrack) {
  const h = hero(storyId), label = h.label.replace(' (default)', '');
  const photoPng = await sharp(photo).rotate().resize(1024, 1024, { fit: 'inside' }).png().toBuffer();
  const t0 = Date.now();
  const featuresP = describePerson(photoPng, track).catch((e) => { console.error('features failed:', e.message); return null; });
  const r = await client().images.edit({ model: SHEET_MODEL, quality: 'medium', size: '1536x1024', image: await png(photoPng, 'photo.png'),
    prompt: `Character reference sheet of ${label}, a child based on the person in Image 1: same face, hair and skin tone as the person. ${label} wears ${h.clothes}. Three poses side by side on a plain light background: front view, three-quarter view, side view. Same child, same face, same clothes in all three.\nStyle: ${STYLE}\nAvoid: any text, letters, labels, watermarks, split panels.` });
  track('image', SHEET_MODEL, r.usage, null);
  const sheet = Buffer.from(r.data[0].b64_json, 'base64');
  const features = await featuresP;
  const id = Number(db.prepare('INSERT INTO child_sheets (story,photo,sheet,features) VALUES (?,?,?,?)').run(storyId, photoPng, sheet, features && JSON.stringify(features)).lastInsertRowid);
  console.log(`child sheet ${id}: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return id;
}
// Distinguishing features of the person, noted once, so every result can be checked against them.
async function describePerson(photoPng, track = noTrack) {
  const res = await client().chat.completions.create({ model: VISION, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: [
    { type: 'text', text: 'List the distinguishing visible features of the person in this photo that a cartoon version must keep. Reply only with JSON: {"hair":"colour and style","facial_hair":"none, stubble, mustache, beard...","glasses":true,"skin_tone":"...","other":"anything else distinctive (freckles, headwear...)"}' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,' + photoPng.toString('base64') } }] }] });
  track('analysis', VISION, res.usage, null);
  return JSON.parse(res.choices[0].message.content);
}
const sheetOf = (id) => { const r = db.prepare('SELECT sheet FROM child_sheets WHERE id=?').get(id); return r && r.sheet && Buffer.from(r.sheet); };

// 2. Where the stand-in's head is, as fractions of the page. Looked for in a strip around where the template put the hero
// (a small crop is far more accurate than the whole page).
async function detectHead(storyId, n) {
  const page = stories.find((s) => s.id === storyId).pages[n - 1];
  const img = bg.image(storyId, n);
  if (!img || page.hidden) throw new Error('No hero on this page');
  const meta = await sharp(img).metadata();
  const cx = page.heroBox.x + page.heroBox.w / 2, rw = 0.5;
  const rx = clamp(cx - rw / 2, 0, 1 - rw);
  const crop = await sharp(img).extract({ left: Math.round(rx * meta.width), top: 0, width: Math.round(rw * meta.width), height: meta.height }).jpeg({ quality: 88 }).toBuffer();
  const label = hero(storyId).label.replace(' (default)', '');
  const res = await client().chat.completions.create({ model: VISION, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: [
    { type: 'text', text: `Find the head of ${label} (the child; ${hero(storyId).desc.split('.').slice(0, 2).join('.')}). Include hair or hood, face and ears. Reply only with JSON {"x":0,"y":0,"w":0,"h":0}: the box as fractions (0 to 1) of THIS image's width and height, x,y the top-left corner.` },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + crop.toString('base64') } }] }] });
  const b = JSON.parse(res.choices[0].message.content);
  if (!['x', 'y', 'w', 'h'].every((k) => typeof b[k] === 'number' && b[k] >= 0 && b[k] <= 1)) throw new Error('Bad head box: ' + JSON.stringify(b));
  return { x: rx + b.x * rw, y: b.y, w: b.w * rw, h: b.h };
}
function saveHead(storyId, n, box) { db.prepare('UPDATE backgrounds SET head_box=? WHERE story=? AND page=?').run(box && JSON.stringify(box), storyId, n); }
function headOf(storyId, n) { const r = db.prepare('SELECT head_box FROM backgrounds WHERE story=? AND page=?').get(storyId, n); return r && r.head_box ? JSON.parse(r.head_box) : null; }

// 3. Head swap. Crop a square around the head, have the model redraw just that, blend it back with a soft edge.
function cropRect(box, W, H) {
  const side = Math.round(clamp(Math.max(box.w * W, box.h * H) * 2.2, 160, Math.min(W, H)));
  const left = Math.round(clamp((box.x + box.w / 2) * W - side / 2, 0, W - side));
  const top = Math.round(clamp((box.y + box.h / 2) * H - side / 2, 0, H - side));
  return { left, top, width: side, height: side };
}
const featherMask = (side) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><defs><radialGradient id="g"><stop offset="0.72" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient></defs><rect width="${side}" height="${side}" fill="url(#g)"/></svg>`)).png().toBuffer();

// Only the child's face goes to the model, not the whole three-pose sheet: the front view is the left third, head at the top.
async function faceOf(sheet) {
  const m = await sharp(sheet).metadata();
  return sharp(sheet).extract({ left: 0, top: 0, width: Math.round(m.width / 3), height: Math.round(m.height * 0.45) }).resize(512, 512, { fit: 'inside' }).png().toBuffer();
}
async function swapOnce(storyId, n, sheet, img, rect, api, track, attemptNo) {
  const page = stories.find((s) => s.id === storyId).pages[n - 1];
  const label = hero(storyId).label.replace(' (default)', '');
  const edit = async (px) => {
    const crop = await sharp(img).extract(rect).resize(px, px).png().toBuffer();
    return api.images.edit({ model: SWAP_MODEL, quality: SWAP_QUALITY, size: `${px}x${px}`, image: [await png(crop, 'crop.png'), await png(await faceOf(sheet), 'child.png')],
    prompt: `Image 1 is a close-up crop from a storybook picture showing ${label}. Image 2 is a close-up of the child's head from a reference sheet. Redraw Image 1 so that the head, face, ears, neck and hair belong to the child in Image 2, keeping every distinguishing feature of that child (hair, facial hair, glasses, skin tone). Keep exactly the same head angle, direction of gaze and expression (${page.expr}). Keep everything else in Image 1 exactly the same: clothes${storyId === 'red' ? ', the red hood' : ''}, hands, pose, background, lighting and art style. Do not change the framing or add anything.` });
  };
  let r;
  try { r = await edit(FACE_PX); } catch (e) { if (e.status !== 400 || FACE_PX === 1024) throw e; r = await edit(1024); }   // size not supported: fall back to 1024
  track(attemptNo > 1 ? 'retry' : 'image', SWAP_MODEL, r.usage, n);
  const edited = await sharp(Buffer.from(r.data[0].b64_json, 'base64')).resize(rect.width, rect.height).png().toBuffer();
  const soft = await sharp(edited).composite([{ input: await featherMask(rect.width), blend: 'dest-in' }]).png().toBuffer();
  return sharp(img).composite([{ input: soft, left: rect.left, top: rect.top }]).png().toBuffer();
}

// The judge sees small pictures of the places the stitch could have touched, not the whole page:
//  - the person's photo, shrunk once per child and reused for every page
//  - the head (for likeness), and the whole pasted-in square plus a margin (for seams, halos and distortion)
const prepCache = new Map();
function judgePrep(childId) {
  if (!prepCache.has(childId)) {
    const p = (async () => {
      const row = db.prepare('SELECT photo,features FROM child_sheets WHERE id=?').get(childId);
      const photo = await sharp(Buffer.from(row.photo)).resize(512, 512, { fit: 'inside' }).jpeg({ quality: 82 }).toBuffer();
      return { photo64: photo.toString('base64'), features: row.features };
    })();
    p.catch(() => prepCache.delete(childId));
    prepCache.set(childId, p);
    if (prepCache.size > 50) prepCache.delete(prepCache.keys().next().value);
  }
  return prepCache.get(childId);
}
// Rectangles (in pixels) to look at: the head, and everything the stitch could have changed (the square, its soft edge, a margin).
function judgeAreas(W, H, rect, box) {
  const fit = (l, t, w, h) => { const left = clamp(Math.round(l), 0, W - 1), top = clamp(Math.round(t), 0, H - 1); return { left, top, width: Math.max(1, Math.min(Math.round(w), W - left)), height: Math.max(1, Math.min(Math.round(h), H - top)) }; };
  const m = rect.width * 0.15;
  const area = fit(rect.left - m, rect.top - m, rect.width + 2 * m, rect.height + 2 * m);
  const head = box ? fit((box.x - box.w * 0.15) * W, (box.y - box.h * 0.15) * H, box.w * 1.3 * W, box.h * 1.3 * H)
    : fit(rect.left + rect.width * 0.2, rect.top + rect.height * 0.2, rect.width * 0.6, rect.height * 0.6);
  return { area, head };
}
const jpg = (buf, r, px, q) => sharp(buf).extract(r).resize(px, px, { fit: 'inside' }).jpeg({ quality: q }).toBuffer();

// AI analysis of one result: does the head look like the child (with their features), and is the picture free of defects?
async function judge(childId, resultPng, rect, track = noTrack, n = null, box = null) {
  const { photo64, features } = await judgePrep(childId);
  const meta = await sharp(resultPng).metadata();
  const { area, head } = judgeAreas(meta.width, meta.height, rect, box);
  const [headJpg, areaJpg] = await Promise.all([jpg(resultPng, head, 384, 85), jpg(resultPng, area, 768, 85)]);
  const res = await client().chat.completions.create({ model: JUDGE, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: [
    { type: 'text', text: 'Image 1 is a photo of a real person. Image 2 is the head of a storybook character that must be a cartoon version of that person. Image 3 is the area of the storybook picture around that head, where a new head was pasted in: look at its edges and at the neck, hair and shoulders. ' +
      `Known features of the person: ${features || 'unknown'}. Be lenient: this is a cartoon, so do not judge style, shading or small differences. Report ONLY: (a) fatal_errors: obvious AI hallucinations or fatal errors, namely a visible box, seam or halo where the head was pasted in, a head clearly the wrong size or skin tone for the neck and body, a melted, doubled or badly distorted face, extra or missing limbs or fingers, or stray text or watermarks; (b) missing_features: only facial hair or glasses that the person clearly has but the cartoon clearly lacks; (c) likeness 0-10, where 5 or more means it is plausibly the same person. ` +
      'Reply only with JSON: {"fatal_errors":["..."],"missing_features":["..."],"likeness":0-10}' },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + photo64, detail: 'low' } },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + headJpg.toString('base64'), detail: 'low' } },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + areaJpg.toString('base64'), detail: 'high' } }] }] });
  track('analysis', JUDGE, res.usage, n);
  const j = JSON.parse(res.choices[0].message.content);
  const missing = Array.isArray(j.missing_features) ? j.missing_features : [], defects = Array.isArray(j.fatal_errors) ? j.fatal_errors : [];
  const score = Math.max(0, Math.min(10, Number(j.likeness) || 0));
  // Only an obvious hallucination / fatal error, a clearly missing beard or glasses, or a face that is clearly someone else triggers a redraw.
  return { score, likeness: score, missing, defects, pass: !defects.length && !missing.length && score >= MIN_LIKENESS };
}

// Head swap with the quality loop: analyse every result, retry on failure up to MAX_ATTEMPTS in total, keep the best.
async function retry429(fn, tries = 5) {   // rate-limited? wait and try again instead of failing the page
  for (let k = 0; ; k++) {
    try { return await fn(); } catch (e) {
      if (e.status !== 429 || k >= tries) throw e;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** k + Math.random() * 1000));
    }
  }
}
async function swapHead(storyId, n, childId, { api = client(), judgeFn = judge, track: outerTrack = noTrack, onAttempt = noTrack, prepare = null } = {}) {
  let spent = 0, lastAttempt = 0;
  const track = (kind, model, usage, page) => { spent += costMicros(kind, usage, model); return outerTrack(kind, model, usage, page); };
  const img = bg.image(storyId, n), sheet = sheetOf(childId), box = headOf(storyId, n);
  if (!img) throw new Error('Page not drawn'); if (!sheet) throw new Error('No child sheet'); if (!box) throw new Error('Find the head box for this page first');
  const meta = await sharp(img).metadata(), rect = cropRect(box, meta.width, meta.height);
  const attempts = []; let best = null;
  for (let i = 1; i <= MAX_ATTEMPTS; i++) {
    if (i > 1 && spent + lastAttempt > PAGE_BUDGET) { console.log(`page ${n}: budget reached after ${i - 1} attempt(s), $${(spent / 1e6).toFixed(3)}`); break; }
    const before = spent;
    onAttempt(i, 'drawing');
    const out = await retry429(() => swapOnce(storyId, n, sheet, img, rect, api, track, i));
    if (REVIEW) onAttempt(i, 'checking');
    let pre = null;   // the caller's follow-up work (JPEG and thumbnail) runs while the judge is thinking
    if (prepare) { pre = Promise.resolve().then(() => prepare(out)); pre.catch(() => {}); }
    let verdict;
    if (!REVIEW) verdict = { score: null, pass: true, unchecked: true, missing: [], defects: [] };
    else try { verdict = await judgeFn(childId, out, rect, track, n, box); } catch (e) { console.error('analysis failed:', e.message); verdict = { score: null, pass: true, unchecked: true, missing: [], defects: [] }; }
    attempts.push({ n: i, ...verdict });
    if (!best || (verdict.score ?? 0) > (best.verdict.score ?? 0)) best = { out, verdict, n: i, pre };
    lastAttempt = spent - before;
    if (verdict.pass) break;
  }
  return { png: best.out, attempts, chosen: best.n, prepared: best.pre };
}
module.exports = { judgeAreas, faceOf, makeSheet, sheetOf, detectHead, saveHead, headOf, swapHead, cropRect };
