// Shared scene backgrounds: one per page per story, drawn once with the default hero (Jack / Red) in place.
// Each is analysed so we know which of top / middle / bottom is safe for text.
const OpenAI = require('openai');
const sharp = require('sharp');
const db = require('./db');
const stories = require('./stories');
const { CHARACTERS, STYLE } = require('./characters');
const { ZONES } = require('./template');
const sheets = require('./sheets');

const MODEL = process.env.BACKGROUND_MODEL || 'gpt-image-2.5-sunburst';
const QUALITY = process.env.BACKGROUND_QUALITY || 'high';
const DRAFT = { model: process.env.DRAFT_MODEL || 'gpt-image-2.5-flare', quality: 'low' };
const VISION = process.env.VISION_MODEL || 'gpt-4o';
const label = (key) => CHARACTERS.find((c) => c.key === key).label.replace(' (default)', '');
const pct = (v) => Math.round(v * 100);

const LOOK = `${STYLE} Soft warm light from the upper left, one consistent warm colour palette. Eye-level camera, no dramatic angles. Full-bleed landscape picture. Natural, neutral faces; no default smiles.`;
const AVOID = 'Avoid: any text, letters, watermarks, split panels, any person or animal not listed.';
const HANDS = 'Every visible hand has exactly five fingers, drawn as soft, simple shapes.';

function getStory(id) { const s = stories.find((x) => x.id === id); if (!s) throw new Error('Unknown story ' + id); return s; }
function getPage(id, n) { const p = getStory(id).pages[n - 1]; if (!p) throw new Error('Unknown page ' + n); return p; }
const isProp = (k) => !!CHARACTERS.find((c) => c.key === k).prop;
const refKeys = (s, p) => [...(p.hidden ? [] : [s.hero]), ...p.cast, ...(p.props || [])];

function buildPrompt(storyId, n) {
  const s = getStory(storyId), p = getPage(storyId, n), z = ZONES[p.zone], hb = p.heroBox;
  const keys = refKeys(s, p);
  const lines = keys.map((k, i) => isProp(k)
    ? `Image ${i + 1} is the reference for ${label(k)}. Draw it exactly as in that reference: same shape, colours, pattern and design.`
    : `Image ${i + 1} is the reference for ${label(k)}. Draw ${label(k)} exactly as in that reference: same face, body, colours and clothes.`);
  const people = keys.filter((k) => !isProp(k)).map(label);
  const hero = p.hidden ? `${label(s.hero)} is NOT in this picture.` : [
    `${label(s.hero)} is in this picture: ${p.pose}. Expression: ${p.expr}; the face clearly shows it.`,
    `${label(s.hero)} stands ${p.side === 'center' ? 'in the middle' : 'on the ' + p.side} of the picture (centre about ${pct(hb.x + hb.w / 2)}% from the left), ${pct(hb.h)}% of the picture height, with the top of the head about ${pct(hb.y)}% from the top. The whole head and face are visible and not covered.`].join(' ');
  return [
    `Storybook illustration. Scene: ${p.scene}`,
    `Camera: pulled back far enough that every character is shown full body, head to feet, never cropped at the knees or waist. All characters stand at about the same distance from the camera, so ordinary-sized characters appear about the same size as each other${p.giantScale ? '; giants are three times as tall as Jack' : ''}.`,
    `The only characters in the picture are: ${people.join(', ') || 'none'}. Nobody else.`,
    hero, ...lines,
    `Composition (critical): every character, head to feet, fits inside the vertical band from ${pct(p.charBand.top)}% to ${pct(p.charBand.bottom)}% of the picture height. The ${p.zone === 'bottom' ? 'bottom ' + pct(1 - p.charBand.bottom) : 'top ' + pct(p.charBand.top)}% of the picture holds only background.`,
    ...(p.continue ? [`Image ${keys.length + 1} is the previous page's picture of the same place. Draw the same room exactly as in Image ${keys.length + 1}: same furniture, stove, walls, floor, colours and lighting, but from this page's camera view. Do not copy its characters or their poses; the only characters are those listed above.`] : []),
    `Text will be placed over the ${p.zone} band of the picture (from ${pct(z.y)}% to ${pct(z.y + z.h)}% of the height). Keep that band quiet and uncluttered: plain sky, wall, floor or soft shadow. No faces and nothing important to the story in it.`,
    /\bbeans?\b/i.test(p.scene) ? 'Bean count (critical): exactly five beans in total: one red, one orange, one yellow, one blue, one purple. No extra beans.' : '',
    HANDS, `Look: ${LOOK}`, AVOID,
  ].filter(Boolean).join('\n');
}

// Judge each text band by looking at that band alone. (Whole-picture bounding boxes from a vision
// model proved unreliable, so each band is cropped and checked on its own.)
async function analyse(client, png) {
  const meta = await sharp(png).metadata();
  const names = Object.keys(ZONES);
  const crops = await Promise.all(names.map(async (k) => {
    const z = ZONES[k];
    const buf = await sharp(png).extract({ left: Math.round(z.x * meta.width), top: Math.round(z.y * meta.height),
      width: Math.round(z.w * meta.width), height: Math.round(z.h * meta.height) }).jpeg({ quality: 85 }).toBuffer();
    return { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + buf.toString('base64') } };
  }));
  const res = await client.chat.completions.create({
    model: VISION, response_format: { type: 'json_object' },
    messages: [{ role: 'user', content: [
      { type: 'text', text: `These ${names.length} images are strips cut from one storybook picture, in this order: ${names.join(', ')}. A caption will be written over each strip. ` +
        'For each strip decide whether a caption can sit over it without hiding anything. Set clear=false if the strip contains any face (person or animal), any visible part of a character\'s body beyond a tiny corner, or any item the story needs the reader to see (beans, gold, tools, animals, important props). ' +
        'Plain sky, walls, floor, ground, grass, shadows and simple background are fine. List what you found in "found" (empty if nothing). busy = how cluttered the strip is for reading text: 0 plain and calm, 10 very busy. ' +
        'Reply only with JSON: {"' + names.join('":{"clear":true,"found":[],"busy":0},"') + '":{"clear":true,"found":[],"busy":0}}' },
      ...crops ] }],
  });
  const j = JSON.parse(res.choices[0].message.content);
  const zones = {};
  for (const k of names) {
    const v = j[k] || {}, busy = Number(v.busy ?? 0), found = Array.isArray(v.found) ? v.found : [];
    const reasons = [...found, ...(busy > 5 ? [`busy ${busy}/10`] : [])];
    zones[k] = { clear: v.clear === true && busy <= 5, reasons: reasons.length ? reasons : (v.clear === true ? [] : ['not clear']), busy };
  }
  return { boxes: [], zones };
}

async function draw(storyId, n, { prompt, draft } = {}) {
  const s = getStory(storyId), p = getPage(storyId, n);
  const cfg = draft ? DRAFT : { model: MODEL, quality: QUALITY };
  const text = prompt || buildPrompt(storyId, n);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const refs = refKeys(s, p).map((k) => { const b = sheets.image(k); if (!b) throw new Error(`Draw the sheet for ${label(k)} first.`); return b; });
  if (p.continue) { const prev = image(storyId, p.continue); if (!prev) throw new Error(`Draw page ${p.continue} first: this page continues from it.`); refs.push(prev); }
  const t0 = Date.now();
  const r = await client.images.edit({ ...cfg, size: '1536x1024', prompt: text,
    image: await Promise.all(refs.map((b, i) => OpenAI.toFile(b, `ref${i}.png`, { type: 'image/png' }))) });
  const png = Buffer.from(r.data[0].b64_json, 'base64');
  let analysis = null;
  try { analysis = await analyse(client, png); } catch (e) { console.error('analysis failed:', e.message); }
  db.prepare(`INSERT INTO backgrounds (story,page,image,prompt,analysis,model,updated_at) VALUES (?,?,?,?,?,?,datetime('now'))
    ON CONFLICT(story,page) DO UPDATE SET image=excluded.image,prompt=excluded.prompt,analysis=excluded.analysis,model=excluded.model,updated_at=excluded.updated_at`)
    .run(storyId, n, png, text, analysis && JSON.stringify(analysis), `${cfg.model}/${cfg.quality}`);
  console.log(`background ${storyId} p${n}: ${((Date.now() - t0) / 1000).toFixed(1)}s ${cfg.model}/${cfg.quality}`);
}

// Re-run only the text-zone check on an existing picture (no new image is drawn).
async function reanalyse(storyId, n) {
  const png = image(storyId, n);
  if (!png) throw new Error('Page not drawn yet');
  const a = await analyse(new OpenAI({ apiKey: process.env.OPENAI_API_KEY }), png);
  db.prepare('UPDATE backgrounds SET analysis=? WHERE story=? AND page=?').run(JSON.stringify(a), storyId, n);
}

function list(storyId) {
  const rows = Object.fromEntries(db.prepare('SELECT page,analysis,model,updated_at,text_zone FROM backgrounds WHERE story=? AND image IS NOT NULL').all(storyId).map((r) => [r.page, r]));
  const rowsOut = getStory(storyId).pages.map((p) => ({ n: p.n, text: p.text, scene: p.scene, zone: p.zone, shot: p.shot, side: p.side, heroBox: p.hidden ? null : p.heroBox, textBox: p.textBox,
    prompt: buildPrompt(storyId, p.n), chosen: null, override: rows[p.n]?.text_zone || null, drawn: !!rows[p.n], model: rows[p.n]?.model, updated_at: rows[p.n]?.updated_at, analysis: rows[p.n]?.analysis ? JSON.parse(rows[p.n].analysis) : null }));
  // Text goes in the planned band if it is clear; otherwise the first clear band; otherwise nowhere (redraw).
  for (const r of rowsOut) if (r.override) r.chosen = r.override;
  else if (r.analysis) r.chosen = r.analysis.zones[r.zone].clear ? r.zone : ['bottom', 'top', 'middle'].find((z) => r.analysis.zones[z].clear) || null;
  return rowsOut;
}
const image = (storyId, n) => { const r = db.prepare('SELECT image FROM backgrounds WHERE story=? AND page=?').get(storyId, n); return r && r.image && Buffer.from(r.image); };
// Pick the text band by hand (null goes back to automatic). Does not touch the image.
function setZone(storyId, n, zone) {
  if (zone !== null && !ZONES[zone]) throw new Error('Bad zone');
  db.prepare('UPDATE backgrounds SET text_zone=? WHERE story=? AND page=?').run(zone, storyId, n);
}
module.exports = { setZone, buildPrompt, draw, reanalyse, list, image };
