require('dotenv').config();
const express = require('express');
const session = require('express-session');
const db = require('./src/db');

const app = express();
app.use(express.json({ limit: '25mb' }));
app.use(session({ secret: process.env.SESSION_SECRET || 'dev-only', resave: false, saveUninitialized: false, cookie: { sameSite: 'lax' } }));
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

if (process.env.DEV_LOGIN === '1') {
  const sheets = require('./src/sheets');
  sheets.seed();
  app.get('/api/sheets', (_req, res) => res.json(sheets.list()));
  app.get('/api/sheets/:key/image', (req, res) => { const b = sheets.image(req.params.key); b ? res.type('png').send(b) : res.sendStatus(404); });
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

app.get('/api/stories', (_req, res) => res.json(require('./src/stories')));

const needUser = (req, res, next) => (req.session.uid ? next() : res.status(401).json({ error: 'Not signed in' }));
app.use('/api/billing', needUser, require('./src/billing'));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`http://localhost:${port}`));
