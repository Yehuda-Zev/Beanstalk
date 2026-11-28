// Google sign-in (OAuth 2.0 authorization-code flow). The ID token is read straight from Google's token endpoint over TLS, so it needs no extra signature check.
const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const baseUrl = require('./baseurl');
const r = express.Router();

const redirectUri = () => process.env.OAUTH_REDIRECT || `${baseUrl()}/auth/google/callback`;

r.get('/config', (_req, res) => res.json({ dev: process.env.DEV_LOGIN === '1', google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) }));

r.get('/me', (req, res) => {
  const u = req.session.uid && db.prepare('SELECT email,name FROM users WHERE id=?').get(req.session.uid);
  u ? res.json(u) : res.status(401).json({ error: 'Not signed in', dev: process.env.DEV_LOGIN === '1' });
});

r.get('/google', (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(500).send('Google sign-in is not configured (GOOGLE_CLIENT_ID).');
  req.session.oauthState = crypto.randomBytes(16).toString('hex');
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(), response_type: 'code',
    scope: 'openid email profile', state: req.session.oauthState, prompt: 'select_account' });
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q);
});

r.get('/google/callback', async (req, res, next) => {
  try {
    if (req.query.error) return res.redirect('/?signin=' + encodeURIComponent(String(req.query.error)));
    if (!req.query.state || req.query.state !== req.session.oauthState) return res.status(400).send('Sign-in expired. Go back and try again.');
    delete req.session.oauthState;
    const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: String(req.query.code), client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(), grant_type: 'authorization_code' }) });
    const tok = await tr.json();
    if (!tr.ok || !tok.id_token) return res.status(400).send('Google sign-in failed: ' + (tok.error_description || tok.error || tr.status));
    const claims = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64url').toString());
    if (claims.aud !== process.env.GOOGLE_CLIENT_ID || !claims.email || claims.email_verified === false) return res.status(400).send('Google sign-in failed: bad token');
    db.prepare('INSERT INTO users (email,name) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name').run(claims.email.toLowerCase(), claims.name || claims.email);
    req.session.uid = db.prepare('SELECT id FROM users WHERE email=?').get(claims.email.toLowerCase()).id;
    res.redirect('/');
  } catch (e) { next(e); }
});
module.exports = r;
