// The book engine: photo -> child sheet -> all pages in parallel (head swap, AI check, retry) -> stored in the database.
const { EventEmitter } = require('events');
const sharp = require('sharp');
const db = require('./db');
const stories = require('./stories');
const bg = require('./backgrounds');
const realChild = require('./child');
const { costMicros } = require('./pricing');
const ledger = require('./ledger');
const pdfmaker = require('./pdf');
const coverMaker = require('./cover');

const bus = new EventEmitter(); bus.setMaxListeners(0);
const CONCURRENCY = Number(process.env.PAGE_CONCURRENCY || 16);
const jpeg = (png) => sharp(png).jpeg({ quality: 90 }).toBuffer();
const thumb = (png) => sharp(png).resize(480).jpeg({ quality: 80 }).toBuffer();

// Give the price back if the book was charged and not yet refunded (safe to call twice).
function giveBack(bookId) {
  try {
    const paid = db.prepare("SELECT user_id u FROM transactions WHERE book_id=? AND kind='charge'").get(bookId);
    const back = db.prepare("SELECT 1 x FROM transactions WHERE book_id=? AND kind='credit'").get(bookId);
    if (paid && !back) ledger.post(paid.u, 'credit', ledger.PRICE_CENTS, `Book #${bookId} could not be made: price returned`, { bookId });
  } catch (err) { console.error('credit failed:', err.message); }
}

// A server restart kills any run in progress; say so, and give the price back, instead of leaving it "running" forever.
{
  const stuck = db.prepare("SELECT id FROM books WHERE status IN ('running','sheeting')").all();
  db.prepare("UPDATE books SET status='failed', error='The server restarted while this book was being made.' WHERE status IN ('running','sheeting')").run();
  stuck.forEach((b) => giveBack(b.id));
  // Catch-up: any failed book that was charged and never credited (safe to repeat; giveBack skips books already credited).
  db.prepare("SELECT id FROM books WHERE status='failed'").all().forEach((b) => giveBack(b.id));
}

function getState(bookId) {
  const b = db.prepare('SELECT id,user_id,story,status,stage,error,started_at,finished_at,created_at,(pdf IS NOT NULL) has_pdf,(cover_pdf IS NOT NULL) has_cover,COALESCE(pdf_approved,0) pdf_approved FROM books WHERE id=?').get(bookId);
  if (!b) return null;
  const pages = db.prepare('SELECT page n,status,attempts,chosen_attempt chosen,passed,verdict FROM page_images WHERE book_id=? ORDER BY page').all(bookId)
    .map((p) => ({ ...p, passed: p.passed == null ? null : !!p.passed, verdict: p.verdict ? JSON.parse(p.verdict) : null }));
  const done = pages.filter((p) => p.status === 'done').length;
  const pageShare = Math.round(95 * done / (pages.length || 1));
  const percent = b.status === 'done' ? 100 : b.status === 'sheeting' ? 0 : b.status === 'review' ? 0 : Math.max(2, pageShare);
  const seconds = b.started_at && b.finished_at ? Math.round((Date.parse(b.finished_at + 'Z') - Date.parse(b.started_at + 'Z')) / 1000) : null;
  const cost = db.prepare('SELECT COALESCE(SUM(cost_micros),0) c, COUNT(*) n FROM api_costs WHERE book_id=?').get(bookId);
  const by = db.prepare('SELECT call_type t, COUNT(*) n, SUM(cost_micros) c FROM api_costs WHERE book_id=? GROUP BY call_type').all(bookId);
  return { ...b, has_pdf: !!b.has_pdf, has_cover: !!b.has_cover, pdf_approved: !!b.pdf_approved, price_cents: ledger.PRICE_CENTS, pages, done, total: pages.length, percent, seconds, cost_micros: cost.c, api_calls: cost.n, cost_by: by };
}
const publish = (bookId) => { const s = getState(bookId); if (s) bus.emit('book:' + bookId, s); };
const setStage = (bookId, stage) => { db.prepare('UPDATE books SET stage=? WHERE id=?').run(stage, bookId); publish(bookId); };

const trackFor = (bookId) => {
  const ins = db.prepare('INSERT INTO api_costs (book_id,page,call_type,cost_micros) VALUES (?,?,?,?)');
  return (kind, model, usage, page) => ins.run(bookId, page ?? null, kind, costMicros(kind, usage, model));
};
const storyOf = (id) => stories.find((s) => s.id === id);
function fail(bookId, e) {
  console.error(`book ${bookId} failed:`, e);
  db.prepare("UPDATE books SET status='failed', error=?, finished_at=datetime('now') WHERE id=?").run(String(e.message || e).slice(0, 500), bookId);
  giveBack(bookId);   // the book could not be made: return the price if it was charged
  publish(bookId);
}

// Phase 1: draw the child's character sheet, then wait for the user to approve it.
function create(userId, storyId, photo, deps, extra = {}) {
  const x = typeof extra === 'string' ? { name: extra } : (extra || {});
  const clean = (v) => String(v || '').trim().slice(0, 40);
  const story = storyOf(storyId);
  if (!story) throw Object.assign(new Error('Unknown story'), { status: 400 });
  if (ledger.balance(userId) < ledger.PRICE_CENTS) throw Object.assign(new Error('Insufficient balance'), { status: 402 });   // no free drawings: the wallet must cover the book first
  const bookId = Number(db.prepare("INSERT INTO books (user_id,story,status,stage,child_name,child_age,child_color,child_fav) VALUES (?,?,'sheeting','Studying the photo and drawing the character',?,?,?,?)").run(userId, storyId, clean(x.name), clean(x.age), clean(x.color), clean(x.favorite)).lastInsertRowid);
  const ins = db.prepare("INSERT INTO page_images (book_id,page,status,attempts) VALUES (?,?,'pending',0)");
  for (const p of story.pages) ins.run(bookId, p.n);
  setImmediate(() => sheetPhase(bookId, story, photo, deps).catch((e) => fail(bookId, e)));
  return bookId;
}
async function sheetPhase(bookId, story, photo, { child = realChild } = {}) {
  const childId = await child.makeSheet(story.id, photo, trackFor(bookId));
  db.prepare("UPDATE books SET child_sheet_id=?, status='review', stage='Does this look like your child?' WHERE id=?").run(childId, bookId);
  publish(bookId);
}
function redoSheet(bookId, deps) {
  const b = db.prepare('SELECT story,status,child_sheet_id FROM books WHERE id=?').get(bookId);
  if (!b || b.status !== 'review') throw Object.assign(new Error('Nothing to redraw'), { status: 400 });
  const photo = Buffer.from(db.prepare('SELECT photo FROM child_sheets WHERE id=?').get(b.child_sheet_id).photo);
  db.prepare("UPDATE books SET status='sheeting', stage='Drawing the character again' WHERE id=?").run(bookId); publish(bookId);
  setImmediate(() => sheetPhase(bookId, storyOf(b.story), photo, deps).catch((e) => fail(bookId, e)));
}

// Phase 2 (after the user says yes): all pages in parallel. The 60-second clock starts here.
function approve(bookId, deps) {
  const b = db.prepare('SELECT user_id,story,status,child_sheet_id FROM books WHERE id=?').get(bookId);
  if (!b || b.status !== 'review') throw Object.assign(new Error('Nothing to approve'), { status: 400 });
  ledger.charge(b.user_id, `Storybook: ${storyOf(b.story).title} (book #${bookId})`, bookId);   // payment is mandatory; throws 402 if the balance is too low
  db.prepare("UPDATE books SET status='running', stage='Putting the child into the pages', started_at=datetime('now') WHERE id=?").run(bookId); publish(bookId);
  setImmediate(() => pagesPhase(bookId, storyOf(b.story), b.child_sheet_id, deps).catch((e) => fail(bookId, e)));
}
async function pagesPhase(bookId, story, childId, { child = realChild } = {}) {
  const t0 = Date.now(), track = trackFor(bookId);
  const setPage = (n, fields) => {
    const keys = Object.keys(fields);
    db.prepare(`UPDATE page_images SET ${keys.map((k) => k + '=?').join(',')} WHERE book_id=? AND page=?`).run(...keys.map((k) => fields[k]), bookId, n);
    publish(bookId);
  };
  const bigs = new Map();   // page number -> the picture already enlarged for the PDF
  const doPage = async (page) => {
    const n = page.n;
    try {
      setPage(n, { status: 'working' });
      let png, attempts = [], chosen = 0, prepared = null;
      if (page.hidden) { png = bg.image(story.id, n); }   // the hero is not on this page: the approved picture is used as is
      else {
        const r = await child.swapHead(story.id, n, childId, { track, prepare: async (p) => { const j = await jpeg(p); const [t, big] = await Promise.all([thumb(p), pdfmaker.enlarge(j)]); return [j, t, big]; }, onAttempt: (i, phase) => setPage(n, { status: 'working', attempts: i, verdict: JSON.stringify({ phase }) }) });
        png = r.png; attempts = r.attempts; chosen = r.chosen; prepared = r.prepared;
      }
      const best = attempts.find((a) => a.n === chosen);
      let [img, thb, big] = prepared ? await prepared : await Promise.all([jpeg(png), thumb(png)]);
      if (!big) big = await pdfmaker.enlarge(img);   // pages with no head swap, or a fallback: enlarge now, still inside the parallel phase
      bigs.set(n, big);
      setPage(n, { image: img, thumb: thb, status: 'done', attempts: attempts.length, chosen_attempt: chosen || null,
        passed: page.hidden ? 1 : best && best.pass ? 1 : 0, verdict: JSON.stringify(attempts) });
    } catch (e) {
      console.error(`book ${bookId} page ${n}:`, e.message);
      setPage(n, { status: 'error', verdict: JSON.stringify({ error: e.message }) });
    }
  };
  const queue = [...story.pages];   // simple pool: at most CONCURRENCY pages at once
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => { while (queue.length) await doPage(queue.shift()); }));
  const bad = db.prepare("SELECT COUNT(*) c FROM page_images WHERE book_id=? AND status!='done'").get(bookId).c;
  if (bad) throw new Error(`${bad} page(s) could not be made. Try again.`);
  setStage(bookId, 'Binding the book');
  const tb = Date.now();
  const pageImg = (n) => { const r = db.prepare('SELECT image FROM page_images WHERE book_id=? AND page=?').get(bookId, n); return Buffer.from(r.image); };
  const ready = story.pages.every((p) => bigs.has(p.n));   // normal case: every page was enlarged as it finished
  const rows = ready ? [...story.pages].sort((a, b) => a.n - b.n).map((p) => ({ n: p.n, big: bigs.get(p.n) }))
    : db.prepare('SELECT page n, image FROM page_images WHERE book_id=? ORDER BY page').all(bookId).map((r) => ({ n: r.n, image: Buffer.from(r.image), big: bigs.get(r.n) }));
  const zones = Object.fromEntries(bg.list(story.id).filter((r) => r.chosen).map((r) => [r.n, r.chosen]));
  // About Me portrait: the cartoon head as it appears on the first page that shows the hero (cropped from the finished picture).
  let face = null;
  const hp = child.headOf && story.pages.find((p) => !p.hidden && child.headOf(story.id, p.n));
  if (hp) {
    const row = { image: pageImg(hp.n) }, meta = await sharp(row.image).metadata(), box = child.headOf(story.id, hp.n);
    const side = Math.round(Math.min(meta.width, meta.height, Math.max(box.w * meta.width, box.h * meta.height) * 1.4));   // head and hair, tight enough to leave neighbours out
    const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const rect = { left: Math.round(cl((box.x + box.w / 2) * meta.width - side / 2, 0, meta.width - side)), top: Math.round(cl((box.y + box.h / 2) * meta.height - side / 2, 0, meta.height - side)), width: side, height: side };
    face = await sharp(row.image).extract(rect).resize(512, 512).png().toBuffer();
  }
  const me = db.prepare('SELECT child_name n, child_age a, child_color c, child_fav f FROM books WHERE id=?').get(bookId) || {};
  const tp = Date.now();
  const [pdf, cover] = await Promise.all([
    pdfmaker.build({ story, pages: rows, zones, name: me.n || '' }),
    coverMaker.build({ story, name: me.n || '', age: me.a || '', color: me.c || '', favorite: me.f || '', face, dims: coverMaker.LULU_DIMS })]);
  db.prepare("UPDATE books SET pdf=?, cover_pdf=?, pdf_approved=0, status='done', stage='Done', finished_at=datetime('now') WHERE id=?").run(pdf, cover, bookId);
  console.log(`book ${bookId} binding: prep ${tp - tb} ms, pdf ${Date.now() - tp - 0} ms (incl. save), ${(pdf.length / 1e6).toFixed(1)} MB`);
  console.log(`book ${bookId} done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  publish(bookId);
}
const coverOf = (bookId) => { const r = db.prepare('SELECT cover_pdf FROM books WHERE id=?').get(bookId); return r && r.cover_pdf ? Buffer.from(r.cover_pdf) : null; };
const approvePdf = (bookId) => { const r = db.prepare("UPDATE books SET pdf_approved=1 WHERE id=? AND status='done' AND pdf IS NOT NULL AND cover_pdf IS NOT NULL").run(bookId); if (!r.changes) throw Object.assign(new Error('The book is not ready to approve yet'), { status: 400 }); };
const fullPdfOf = async (bookId) => { const r = db.prepare('SELECT pdf, cover_pdf FROM books WHERE id=?').get(bookId); if (!r || !r.pdf) return null; return require('./fullbook').withCovers(Buffer.from(r.pdf), r.cover_pdf ? Buffer.from(r.cover_pdf) : null); };
const pdfOf = (bookId) => { const r = db.prepare('SELECT pdf FROM books WHERE id=?').get(bookId); return r && r.pdf ? Buffer.from(r.pdf) : null; };
const sheetImage = (bookId) => { const b = db.prepare('SELECT child_sheet_id FROM books WHERE id=?').get(bookId); return b && b.child_sheet_id ? realChild.sheetOf(b.child_sheet_id) : null; };

const owns = (bookId, userId) => { const r = db.prepare('SELECT user_id FROM books WHERE id=?').get(bookId); return !!r && r.user_id === userId; };
const list = (userId) => db.prepare('SELECT id,story,status,stage,created_at FROM books WHERE user_id=? ORDER BY id DESC LIMIT 30').all(userId);
const pageImage = (bookId, n, which) => { const r = db.prepare(`SELECT ${which === 'thumb' ? 'thumb' : 'image'} AS b FROM page_images WHERE book_id=? AND page=?`).get(bookId, n); return r && r.b && Buffer.from(r.b); };
module.exports = { coverOf, approvePdf, pdfOf, fullPdfOf, create, approve, redoSheet, sheetImage, getState, owns, list, pageImage, bus };
