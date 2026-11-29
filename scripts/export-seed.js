// Writes seed/seed.sqlite: the fixed data (character sheets + approved backgrounds, with head boxes and text zones) from your local database.
// Images are re-encoded as high-quality JPEG so the file stays small enough for GitHub. Run: npm run seed:export
require('dotenv').config();
const fs = require('fs');
const sharp = require('sharp');
const { DatabaseSync } = require('node:sqlite');
const db = require('../src/db');

const out = 'seed/seed.sqlite';
fs.mkdirSync('seed', { recursive: true });
if (fs.existsSync(out)) fs.rmSync(out);
const seed = new DatabaseSync(out);
const jpg = (b) => sharp(Buffer.from(b)).jpeg({ quality: 94, chromaSubsampling: '4:4:4' }).toBuffer();

(async () => {
  for (const t of ['character_sheets', 'backgrounds']) {
    const cols = db.prepare(`PRAGMA table_info(${t})`).all();
    seed.exec(`CREATE TABLE ${t} (${cols.map((c) => `${c.name} ${c.type}`).join(', ')})`);
    const names = cols.map((c) => c.name), ins = seed.prepare(`INSERT INTO ${t} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`);
    const rows = db.prepare(`SELECT * FROM ${t}`).all();
    for (const r of rows) {
      if (r.image) r.image = await jpg(r.image);
      ins.run(...names.map((n) => (r[n] === undefined ? null : r[n])));
    }
    console.log(`${t}: ${rows.length} rows`);
  }
  seed.close();
  console.log(`wrote ${out} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
})().catch((e) => { console.error(e); process.exit(1); });
