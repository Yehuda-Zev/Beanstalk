const OpenAI = require('openai');
const db = require('./db');
const { CHARACTERS, sheetPrompt } = require('./characters');

const MODEL = process.env.SHEET_MODEL || 'gpt-image-2';
const QUALITY = process.env.SHEET_QUALITY || 'medium';
const byKey = Object.fromEntries(CHARACTERS.map((c) => [c.key, c]));

function seed() {
  const ins = db.prepare('INSERT OR IGNORE INTO character_sheets (key,story,label,description) VALUES (?,?,?,?)');
  for (const c of CHARACTERS) ins.run(c.key, c.story, c.label, c.desc);
}
const list = () => db.prepare('SELECT key,story,label,description,updated_at,(image IS NOT NULL) AS has_image FROM character_sheets ORDER BY rowid').all();
const image = (key) => { const r = db.prepare('SELECT image FROM character_sheets WHERE key=?').get(key); return r && r.image && Buffer.from(r.image); };

async function draw(key, description) {
  const row = db.prepare('SELECT label,description FROM character_sheets WHERE key=?').get(key);
  const c = byKey[key];
  if (!row || !c) throw new Error('Unknown character ' + key);
  const desc = description ?? row.description;
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const t0 = Date.now();
  let r;
  if (c.scaleWith) {
    const hero = image(c.scaleWith);
    if (!hero) throw new Error(`Draw ${byKey[c.scaleWith].label} first: ${c.label} is drawn to scale beside them.`);
    r = await client.images.edit({
      model: MODEL, quality: QUALITY, size: '1536x1024',
      image: await OpenAI.toFile(hero, 'hero.png', { type: 'image/png' }),
      prompt: sheetPrompt(c, desc, byKey[c.scaleWith].label),
    });
  } else {
    r = await client.images.generate({ model: MODEL, quality: QUALITY, size: '1536x1024', n: 1, prompt: sheetPrompt(c, desc) });
  }
  const buf = Buffer.from(r.data[0].b64_json, 'base64');
  db.prepare("UPDATE character_sheets SET image=?, description=?, updated_at=datetime('now') WHERE key=?").run(buf, desc, key);
  console.log(`sheet ${key}: ${((Date.now() - t0) / 1000).toFixed(1)}s, ${MODEL}/${QUALITY}`);
  return buf;
}

// Everyone without a scale reference first (in parallel), then the giants/wolf beside their heroes.
async function drawAll(only) {
  seed();
  const rows = list().filter((s) => !only || s.key === only);
  const run = (s) => draw(s.key).catch((e) => console.error(s.key, 'FAILED:', e.message));
  await Promise.all(rows.filter((s) => !byKey[s.key].scaleWith).map(run));
  await Promise.all(rows.filter((s) => byKey[s.key].scaleWith).map(run));
}
module.exports = { seed, list, image, draw, drawAll };
