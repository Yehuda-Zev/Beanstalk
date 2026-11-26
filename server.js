require('dotenv').config();
const express = require('express');
const db = require('./src/db');

const app = express();
app.use(express.json());
app.use(express.static('public'));
app.get('/api/health', (_req, res) =>
  res.json({ ok: true, users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n }));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`http://localhost:${port}`));
