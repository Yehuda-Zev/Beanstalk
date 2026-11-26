const OpenAI = require('openai');
const db = require('./db');
const { BEANSTALK, sheetPrompt } = require('./characters');

const MODEL = process.env.SHEET_MODEL || 'gpt-image-2';
const QUALITY = process.env.SHEET_QUALITY || 'medium';
const STORY = 'beanstalk';

function seed() {
  const ins = db.prepare('INSERT OR IGNORE INTO character_sheets (key,story,label,description) VALUES (?,?,?,?)');
  for (const [k, c] of Object.entries(BEANSTALK)) ins.run(k, STORY, c.label, c.desc);
}
const list = () => db.prepare('SELECT key,label,description,updated_at,(image IS NOT NULL) AS has_image FROM character_sheets ORDER BY rowid').all();
const image = (key) => { const r = db.prepare('SELECT image FROM character_sheets WHERE key=?').get(key); return r && r.image && Buffer.from(r.image); };

async function draw(key, description) {
  const row = db.prepare('SELECT label,description FROM character_sheets WHERE key=?').get(key);
  if (!row) throw new Error('Unknown character ' + key);
  const desc = description ?? row.description;
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const t0 = Date.now();
  const r = await client.images.generate({ model: MODEL, prompt: sheetPrompt(row.label, desc), size: '1536x1024', quality: QUALITY, n: 1 });
  const buf = Buffer.from(r.data[0].b64_json, 'base64');
  db.prepare("UPDATE character_sheets SET image=?, description=?, updated_at=datetime('now') WHERE key=?").run(buf, desc, key);
  console.log(`sheet ${key}: ${((Date.now() - t0) / 1000).toFixed(1)}s, ${MODEL}/${QUALITY}`);
  return buf;
}
module.exports = { seed, list, image, draw };
