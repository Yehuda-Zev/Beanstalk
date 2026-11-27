// The book engine: photo -> child sheet -> all pages in parallel (head swap, AI check, retry) -> stored in the database.
const { EventEmitter } = require('events');
const sharp = require('sharp');
const db = require('./db');
const stories = require('./stories');
const bg = require('./backgrounds');
const realChild = require('./child');
const { costMicros } = require('./pricing');

const bus = new EventEmitter(); bus.setMaxListeners(0);
const CONCURRENCY = Number(process.env.PAGE_CONCURRENCY || 20);
const jpeg = (png) => sharp(png).jpeg({ quality: 90 }).toBuffer();
const thumb = (png) => sharp(png).resize(480).jpeg({ quality: 80 }).toBuffer();

// A server restart kills any run in progress; say so instead of leaving it "running" forever.
db.prepare("UPDATE books SET status='failed', error='The server restarted while this book was being made.' WHERE status='running'").run();

function getState(bookId) {
  const b = db.prepare('SELECT id,user_id,story,status,stage,error,started_at,finished_at,created_at FROM books WHERE id=?').get(bookId);
  if (!b) return null;
  const pages = db.prepare('SELECT page n,status,attempts,chosen_attempt chosen,passed,verdict FROM page_images WHERE book_id=? ORDER BY page').all(bookId)
    .map((p) => ({ ...p, passed: p.passed == null ? null : !!p.passed, verdict: p.verdict ? JSON.parse(p.verdict) : null }));
  const done = pages.filter((p) => p.status === 'done').length;
  const percent = b.status === 'done' ? 100 : b.status === 'failed' ? Math.max(5, 15 + Math.round(80 * done / (pages.length || 1))) : (b.stage || '').startsWith('Studying') ? 8 : 15 + Math.round(80 * done / (pages.length || 1));
  const cost = db.prepare('SELECT COALESCE(SUM(cost_micros),0) c, COUNT(*) n FROM api_costs WHERE book_id=?').get(bookId);
  return { ...b, pages, done, total: pages.length, percent, cost_micros: cost.c, api_calls: cost.n };
}
const publish = (bookId) => { const s = getState(bookId); if (s) bus.emit('book:' + bookId, s); };
const setStage = (bookId, stage) => { db.prepare('UPDATE books SET stage=? WHERE id=?').run(stage, bookId); publish(bookId); };

function create(userId, storyId, photo, deps) {
  const story = stories.find((s) => s.id === storyId);
  if (!story) throw Object.assign(new Error('Unknown story'), { status: 400 });
  const bookId = Number(db.prepare("INSERT INTO books (user_id,story,status,stage,started_at) VALUES (?,?,'running','Starting',datetime('now'))").run(userId, storyId).lastInsertRowid);
  const ins = db.prepare("INSERT INTO page_images (book_id,page,status,attempts) VALUES (?,?,'pending',0)");
  for (const p of story.pages) ins.run(bookId, p.n);
  setImmediate(() => run(bookId, story, photo, deps).catch((e) => fail(bookId, e)));
  return bookId;
}
function fail(bookId, e) {
  console.error(`book ${bookId} failed:`, e);
  db.prepare("UPDATE books SET status='failed', error=?, finished_at=datetime('now') WHERE id=?").run(String(e.message || e).slice(0, 500), bookId);
  publish(bookId);
}

async function run(bookId, story, photo, { child = realChild } = {}) {
  const t0 = Date.now();
  const costInsert = db.prepare('INSERT INTO api_costs (book_id,page,call_type,cost_micros) VALUES (?,?,?,?)');
  const track = (kind, _model, usage, page) => costInsert.run(bookId, page ?? null, kind, costMicros(kind, usage));

  setStage(bookId, 'Studying the photo and drawing the character');
  const childId = await child.makeSheet(story.id, photo, track);
  db.prepare('UPDATE books SET child_sheet_id=? WHERE id=?').run(childId, bookId);

  setStage(bookId, 'Putting the child into the pages');
  const setPage = (n, fields) => {
    const keys = Object.keys(fields);
    db.prepare(`UPDATE page_images SET ${keys.map((k) => k + '=?').join(',')} WHERE book_id=? AND page=?`).run(...keys.map((k) => fields[k]), bookId, n);
    publish(bookId);
  };
  const doPage = async (page) => {
    const n = page.n;
    try {
      setPage(n, { status: 'working' });
      let png, attempts = [], chosen = 0;
      if (page.hidden) { png = bg.image(story.id, n); }   // the hero is not on this page: the approved picture is used as is
      else {
        const r = await child.swapHead(story.id, n, childId, { track, onAttempt: (i, phase) => setPage(n, { status: 'working', attempts: i, verdict: JSON.stringify({ phase }) }) });
        png = r.png; attempts = r.attempts; chosen = r.chosen;
      }
      const best = attempts.find((a) => a.n === chosen);
      setPage(n, { image: await jpeg(png), thumb: await thumb(png), status: 'done', attempts: attempts.length, chosen_attempt: chosen || null,
        passed: page.hidden ? 1 : best && best.pass ? 1 : 0, verdict: JSON.stringify(attempts) });
    } catch (e) {
      console.error(`book ${bookId} page ${n}:`, e.message);
      setPage(n, { status: 'error', verdict: JSON.stringify({ error: e.message }) });
    }
  };
  // simple pool: at most CONCURRENCY pages at once
  const queue = [...story.pages];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => { while (queue.length) await doPage(queue.shift()); }));

  const bad = db.prepare("SELECT COUNT(*) c FROM page_images WHERE book_id=? AND status!='done'").get(bookId).c;
  if (bad) throw new Error(`${bad} page(s) could not be made. Try again.`);
  db.prepare("UPDATE books SET status='done', stage='Done', finished_at=datetime('now') WHERE id=?").run(bookId);
  console.log(`book ${bookId} done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  publish(bookId);
}

const owns = (bookId, userId) => { const r = db.prepare('SELECT user_id FROM books WHERE id=?').get(bookId); return !!r && r.user_id === userId; };
const list = (userId) => db.prepare('SELECT id,story,status,stage,created_at FROM books WHERE user_id=? ORDER BY id DESC LIMIT 30').all(userId);
const pageImage = (bookId, n, which) => { const r = db.prepare(`SELECT ${which === 'thumb' ? 'thumb' : 'image'} AS b FROM page_images WHERE book_id=? AND page=?`).get(bookId, n); return r && r.b && Buffer.from(r.b); };
module.exports = { create, getState, owns, list, pageImage, bus };
