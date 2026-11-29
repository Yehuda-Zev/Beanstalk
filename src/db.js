// Dev: node:sqlite (no native deps). Prod (Neon/Postgres) adapter plugs in here later.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const file = process.env.SQLITE_PATH || './data/dev.sqlite';
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
// Lightweight migration: a text band you pick by hand for a page.
try { db.exec('ALTER TABLE backgrounds ADD COLUMN text_zone TEXT'); } catch { /* already there */ }
try { db.exec('ALTER TABLE backgrounds ADD COLUMN head_box TEXT'); } catch { /* already there */ }
try { db.exec('ALTER TABLE child_sheets ADD COLUMN features TEXT'); } catch { /* already there */ }
for (const [t, c, ty] of [['books', 'stage', 'TEXT'], ['books', 'child_sheet_id', 'INTEGER'], ['books', 'error', 'TEXT'], ['books', 'started_at', 'TEXT'], ['books', 'finished_at', 'TEXT'], ['books', 'child_name', 'TEXT'], ['books', 'child_age', 'TEXT'], ['books', 'child_color', 'TEXT'], ['books', 'child_fav', 'TEXT'], ['books', 'pdf', 'BLOB'], ['books', 'cover_pdf', 'BLOB'], ['books', 'pdf_approved', 'INTEGER'],
  ['page_images', 'status', 'TEXT'], ['page_images', 'verdict', 'TEXT'], ['page_images', 'passed', 'INTEGER'], ['page_images', 'thumb', 'BLOB']]) {
  try { db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${ty}`); } catch { /* already there */ }
}
module.exports = db;
