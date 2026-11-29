// First start on an empty database (e.g. a fresh Render disk): load the fixed data from seed/seed.sqlite.
const fs = require('fs');
const path = require('path');
const db = require('./db');

function run() {
  const file = path.join(__dirname, '..', 'seed', 'seed.sqlite');
  if (!fs.existsSync(file)) return;
  const have = db.prepare('SELECT (SELECT COUNT(*) FROM backgrounds) b, (SELECT COUNT(*) FROM character_sheets) c').get();
  if (have.b > 0 || have.c > 0) return;
  db.exec(`ATTACH DATABASE '${file.replace(/'/g, "''")}' AS seed`);
  try {
    for (const t of ['character_sheets', 'backgrounds']) {
      const mine = new Set(db.prepare(`PRAGMA main.table_info(${t})`).all().map((c) => c.name));
      const cols = db.prepare(`PRAGMA seed.table_info(${t})`).all().map((c) => c.name).filter((n) => mine.has(n)).join(',');
      db.exec(`INSERT INTO main.${t} (${cols}) SELECT ${cols} FROM seed.${t}`);
    }
    console.log('Loaded the character sheets and backgrounds from seed/seed.sqlite');
  } finally { db.exec('DETACH DATABASE seed'); }
}
module.exports = { run };
