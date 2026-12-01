require('dotenv').config();
const express = require('express');
const session = require('express-session');
const db = require('./src/db');

require('./src/seed').run();
const app = express();
app.use(express.json({ limit: '25mb' }));
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);   // behind the host's proxy: needed for secure cookies
app.use(session({ store: new (require('./src/sessionstore'))(), secret: process.env.SESSION_SECRET || 'dev-only', resave: false, saveUninitialized: false, cookie: { sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production', maxAge: 30 * 864e5 } }));
app.use('/auth', require('./src/auth'));
app.use(express.static('public'));

app.get('/api/health', (_req, res) =>
  res.json({ ok: true, users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n }));

if (process.env.DEV_LOGIN === '1') {
  app.post('/auth/dev', (req, res) => {
    db.prepare("INSERT OR IGNORE INTO users (email,name) VALUES ('dev@local','Dev User')").run();
    req.session.uid = db.prepare("SELECT id FROM users WHERE email='dev@local'").get().id;
    res.json({ ok: true });
  });
}
app.post('/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

// The character bible is read-only and holds no user data, so anyone can look at it (redrawing stays dev-only).
{
  const sheetsRO = require('./src/sheets');
  app.get('/api/sheets', (_req, res) => res.json(sheetsRO.list()));
  app.get('/api/sheets/:key/image', (req, res) => { const b = sheetsRO.image(req.params.key); b ? res.type('png').send(b) : res.sendStatus(404); });
}
if (process.env.DEV_LOGIN === '1') {
  const sheets = require('./src/sheets');
  sheets.seed();
  const bg = require('./src/backgrounds');
  app.get('/api/backgrounds/:story', (req, res, next) => { try { res.json(bg.list(req.params.story)); } catch (e) { next(e); } });
  app.get('/api/backgrounds/:story/:n/image', (req, res) => { const b = bg.image(req.params.story, +req.params.n); b ? res.type('png').send(b) : res.sendStatus(404); });
  app.post('/api/backgrounds/:story/:n/draw', async (req, res, next) => {
    try { await bg.draw(req.params.story, +req.params.n, { prompt: req.body.prompt, draft: !!req.body.draft }); res.json({ ok: true }); } catch (e) { next(e); }
  });
  app.post('/api/backgrounds/:story/:n/reanalyse', async (req, res, next) => {
    try { await bg.reanalyse(req.params.story, +req.params.n); res.json({ ok: true }); } catch (e) { next(e); }
  });
  app.post('/api/backgrounds/:story/:n/zone', (req, res, next) => {
    try { bg.setZone(req.params.story, +req.params.n, req.body.zone || null); res.json({ ok: true }); } catch (e) { next(e); }
  });
  // ---- one-page prototype: child sheet, head box, head swap ----
  const child = require('./src/child');
  app.post('/api/proto/child', async (req, res, next) => {
    try { const b64 = String(req.body.photo || '').replace(/^data:[^,]+,/, ''); res.json({ id: await child.makeSheet(req.body.story, Buffer.from(b64, 'base64')) }); } catch (e) { next(e); }
  });
  app.get('/api/proto/child/:id/sheet', (req, res) => { const b = child.sheetOf(+req.params.id); b ? res.type('png').send(b) : res.sendStatus(404); });
  app.get('/api/proto/head/:story/:n', (req, res) => res.json(child.headOf(req.params.story, +req.params.n)));
  app.post('/api/proto/head/:story/:n', async (req, res, next) => {
    try { const box = req.body.box || await child.detectHead(req.params.story, +req.params.n); child.saveHead(req.params.story, +req.params.n, box); res.json(box); } catch (e) { next(e); }
  });
  app.post('/api/proto/swap', async (req, res, next) => {
    try {
      const t0 = Date.now(); const r = await child.swapHead(req.body.story, +req.body.n, +req.body.childId);
      res.json({ image: 'data:image/png;base64,' + r.png.toString('base64'), attempts: r.attempts, chosen: r.chosen, seconds: +((Date.now() - t0) / 1000).toFixed(1) });
    } catch (e) { next(e); }
  });
  app.post('/api/sheets/:key/redraw', async (req, res, next) => {
    try { await sheets.draw(req.params.key, req.body.description); res.json({ ok: true }); } catch (e) { next(e); }
  });
}

// Story covers: the default (family portrait) page of each story, shrunk for fast loading.
const COVER_PAGE = { beanstalk: 20, red: 1 };
const coverCache = {};
app.get('/api/covers/:story', async (req, res, next) => {
  try {
    const n = COVER_PAGE[req.params.story]; if (!n) return res.sendStatus(404);
    if (!coverCache[req.params.story]) {
      const img = require('./src/backgrounds').image(req.params.story, n); if (!img) return res.sendStatus(404);
      coverCache[req.params.story] = await require('sharp')(img).resize(900).jpeg({ quality: 82 }).toBuffer();
    }
    res.set('Cache-Control', 'public, max-age=3600').type('jpeg').send(coverCache[req.params.story]);
  } catch (e) { next(e); }
});
app.get('/api/stories', (_req, res) => res.json(require('./src/stories')));

const needUser = (req, res, next) => (req.session.uid ? next() : res.status(401).json({ error: 'Not signed in' }));
app.use('/api/billing', needUser, require('./src/billing'));

// ---- books ----
const books = require('./src/book');
const validate = require('./src/validate');
const orders = require('./src/orders');
const mine = (req, res, next) => (books.owns(+req.params.id, req.session.uid) ? next() : res.status(404).json({ error: 'Not found' }));
app.post('/api/books', needUser, async (req, res, next) => {
  try {
    const b64 = String(req.body.photo || '').replace(/^data:[^,]+,/, '');
    if (!b64) return res.status(400).json({ error: 'Choose a photo first' });
    const me = await validate.check({ name: req.body.name, age: req.body.age, color: req.body.color, favorite: req.body.favorite });   // nothing is drawn or printed until this passes
    res.json({ id: books.create(req.session.uid, req.body.story, Buffer.from(b64, 'base64'), undefined, me) });
  } catch (e) { next(e); }
});
app.post('/api/books/:id/approve', needUser, mine, (req, res, next) => { try { books.approve(+req.params.id); res.json({ ok: true }); } catch (e) { next(e); } });
app.post('/api/books/:id/redo-sheet', needUser, mine, (req, res, next) => { try { books.redoSheet(+req.params.id); res.json({ ok: true }); } catch (e) { next(e); } });
app.get('/api/books/:id/sheet', needUser, mine, (req, res) => { const b = books.sheetImage(+req.params.id); b ? res.set('Cache-Control', 'no-store').type('png').send(b) : res.sendStatus(404); });
app.get('/api/books/:id/pdf', needUser, mine, async (req, res, next) => {
  try {
    const b = await books.fullPdfOf(+req.params.id); if (!b) return res.sendStatus(404);   // front cover, story pages, back cover
    const st = books.getState(+req.params.id);
    res.set('Content-Disposition', `attachment; filename="${(require('./src/stories').find((x) => x.id === st.story) || {}).title || 'storybook'}.pdf"`).type('pdf').send(b);
  } catch (e) { next(e); }
});
app.get('/api/books/:id/cover.pdf', needUser, mine, (req, res) => { const b = books.coverOf(+req.params.id); b ? res.type('pdf').send(b) : res.sendStatus(404); });
app.get('/api/books/:id/view.pdf', needUser, mine, async (req, res, next) => { try { const b = await books.fullPdfOf(+req.params.id); b ? res.set('Content-Disposition', 'inline').type('pdf').send(b) : res.sendStatus(404); } catch (e) { next(e); } });
app.post('/api/books/:id/approve-pdf', needUser, mine, (req, res, next) => { try { books.approvePdf(+req.params.id); res.json({ ok: true }); } catch (e) { next(e); } });
app.get('/api/books/:id/order', needUser, mine, async (req, res, next) => { try { res.json({ price_cents: orders.PRICE_CENTS, order: await orders.status(req.session.uid, +req.params.id) }); } catch (e) { next(e); } });
app.post('/api/books/:id/order', needUser, mine, async (req, res, next) => { try { res.json({ order: await orders.place(req.session.uid, +req.params.id, req.body.address) }); } catch (e) { next(e); } });
// Lulu downloads the two PDFs from here. The long random token in the address is the only key.
app.get('/files/:token/:which(cover.pdf|interior.pdf)', (req, res) => { const f = orders.fileFor(req.params.token, req.params.which); f ? res.set('Cache-Control', 'private, no-store').type('pdf').send(f) : res.sendStatus(404); });
app.get('/api/books', needUser, (req, res) => res.json(books.list(req.session.uid)));
app.get('/api/books/:id', needUser, mine, (req, res) => res.json(books.getState(+req.params.id)));
app.get('/api/books/:id/events', needUser, mine, (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const send = (st) => res.write(`data: ${JSON.stringify(st)}\n\n`);
  send(books.getState(+req.params.id));
  const ev = 'book:' + req.params.id, on = (st) => send(st), ka = setInterval(() => res.write(': ping\n\n'), 20000);
  books.bus.on(ev, on);
  req.on('close', () => { clearInterval(ka); books.bus.off(ev, on); });
});
app.get('/api/books/:id/pages/:n/:which(thumb|image)', needUser, mine, (req, res) => {
  const b = books.pageImage(+req.params.id, +req.params.n, req.params.which);
  b ? res.set('Cache-Control', 'private, max-age=86400').type('jpeg').send(b) : res.sendStatus(404);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`http://localhost:${port}`));
