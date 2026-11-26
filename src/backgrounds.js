// Shared scene backgrounds: one per page per story, drawn once with the default hero (Jack / Red) in place.
// Each is analysed so we know which of top / middle / bottom is safe for text.
const OpenAI = require('openai');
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
const refKeys = (s, p) => [...(p.hidden ? [] : [s.hero]), ...p.cast];

function buildPrompt(storyId, n) {
  const s = getStory(storyId), p = getPage(storyId, n), z = ZONES[p.zone], hb = p.heroBox;
  const keys = refKeys(s, p);
  const lines = keys.map((k, i) => `Image ${i + 1} is the reference for ${label(k)}. Draw ${label(k)} exactly as in that reference: same face, body, colours and clothes.`);
  const people = keys.map(label);
  const hero = p.hidden ? `${label(s.hero)} is NOT in this picture.` : [
    `${label(s.hero)} is in this picture: ${p.pose}. Expression: ${p.expr}; the face clearly shows it.`,
    `${label(s.hero)} stands ${p.side === 'center' ? 'in the middle' : 'on the ' + p.side} of the picture (centre about ${pct(hb.x + hb.w / 2)}% from the left), ${pct(hb.h)}% of the picture height, with the top of the head about ${pct(hb.y)}% from the top. The whole head and face are visible and not covered.`].join(' ');
  return [
    `Storybook illustration, ${p.shot} shot. Scene: ${p.scene}`,
    `The only characters in the picture are: ${people.join(', ') || 'none'}. Nobody else.`,
    hero, ...lines,
    `Text will be placed over the ${p.zone} band of the picture (from ${pct(z.y)}% to ${pct(z.y + z.h)}% of the height). Keep that band quiet and uncluttered: plain sky, wall, floor or soft shadow. No faces and nothing important to the story in it.`,
    /bean/i.test(p.scene) ? 'Bean count (critical): exactly five beans in total: one red, one orange, one yellow, one blue, one purple. No extra beans.' : '',
    HANDS, `Look: ${LOOK}`, AVOID,
  ].filter(Boolean).join('\n');
}

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// Decide, per band, if text can go there: no face or key object inside, bodies cover little, and calm.
function zoneSafety(boxes, busy) {
  const out = {};
  for (const [name, z] of Object.entries(ZONES)) {
    const area = z.w * z.h;
    const hit = boxes.filter((b) => b.kind !== 'character' && overlap(b, z) > 0);
    const body = boxes.filter((b) => b.kind === 'character').reduce((a, b) => a + overlap(b, z), 0) / area;
    const reasons = [...hit.map((b) => `${b.kind} "${b.label}" inside`), ...(body > 0.15 ? [`characters cover ${pct(body)}%`] : []), ...((busy[name] ?? 0) > 5 ? [`busy ${busy[name]}/10`] : [])];
    out[name] = { clear: reasons.length === 0, reasons, busy: busy[name] ?? null };
  }
  return out;
}

async function analyse(client, png) {
  const res = await client.chat.completions.create({
    model: VISION, response_format: { type: 'json_object' },
    messages: [{ role: 'user', content: [
      { type: 'text', text: 'List what is in this storybook picture. Reply only with JSON: {"boxes":[{"label":"...","kind":"face|character|object","x":0,"y":0,"w":0,"h":0}],"busy":{"top":0,"middle":0,"bottom":0}}. ' +
        'Boxes are fractions (0 to 1) of image width and height, x,y the top-left corner. Give one "face" box for every face (people and animals), one "character" box for every whole character, and one "object" box for each item the story needs the reader to see (beans, gold, axe, basket, flowers...). ' +
        '"busy" rates how cluttered the top, middle and bottom thirds are for placing text (0 = plain and calm, 10 = very busy).' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,' + png.toString('base64') } } ] }],
  });
  const j = JSON.parse(res.choices[0].message.content);
  const boxes = (j.boxes || []).filter((b) => ['x', 'y', 'w', 'h'].every((k) => typeof b[k] === 'number'));
  return { boxes, zones: zoneSafety(boxes, j.busy || {}) };
}

async function draw(storyId, n, { prompt, draft } = {}) {
  const s = getStory(storyId), p = getPage(storyId, n);
  const cfg = draft ? DRAFT : { model: MODEL, quality: QUALITY };
  const text = prompt || buildPrompt(storyId, n);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const refs = refKeys(s, p).map((k) => { const b = sheets.image(k); if (!b) throw new Error(`Draw the sheet for ${label(k)} first.`); return b; });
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

function list(storyId) {
  const rows = Object.fromEntries(db.prepare('SELECT page,analysis,model,updated_at FROM backgrounds WHERE story=? AND image IS NOT NULL').all(storyId).map((r) => [r.page, r]));
  return getStory(storyId).pages.map((p) => ({ n: p.n, text: p.text, scene: p.scene, zone: p.zone, shot: p.shot, side: p.side, heroBox: p.hidden ? null : p.heroBox, textBox: p.textBox,
    prompt: buildPrompt(storyId, p.n), drawn: !!rows[p.n], model: rows[p.n]?.model, updated_at: rows[p.n]?.updated_at, analysis: rows[p.n]?.analysis ? JSON.parse(rows[p.n].analysis) : null }));
}
const image = (storyId, n) => { const r = db.prepare('SELECT image FROM backgrounds WHERE story=? AND page=?').get(storyId, n); return r && r.image && Buffer.from(r.image); };
module.exports = { buildPrompt, draw, list, image };
