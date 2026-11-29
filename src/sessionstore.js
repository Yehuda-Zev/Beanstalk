// Keeps logins in the SQLite database, so a restart or deploy does not sign everyone out.
const session = require('express-session');
const db = require('./db');

db.exec('CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)');
const DAY = 864e5;

class SqliteStore extends session.Store {
  constructor() {
    super();
    this.purge();
    setInterval(() => this.purge(), 6 * 3600e3).unref();
  }
  purge() { db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now()); }
  expiry(sess) { return sess && sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + DAY; }
  get(sid, cb) {
    try {
      const r = db.prepare('SELECT sess FROM sessions WHERE sid=? AND expires >= ?').get(sid, Date.now());
      cb(null, r ? JSON.parse(r.sess) : null);
    } catch (e) { cb(e); }
  }
  set(sid, sess, cb) {
    try {
      db.prepare('INSERT INTO sessions (sid,sess,expires) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess, expires=excluded.expires').run(sid, JSON.stringify(sess), this.expiry(sess));
      cb && cb(null);
    } catch (e) { cb && cb(e); }
  }
  touch(sid, sess, cb) {
    try { db.prepare('UPDATE sessions SET expires=? WHERE sid=?').run(this.expiry(sess), sid); cb && cb(null); } catch (e) { cb && cb(e); }
  }
  destroy(sid, cb) {
    try { db.prepare('DELETE FROM sessions WHERE sid=?').run(sid); cb && cb(null); } catch (e) { cb && cb(e); }
  }
}
module.exports = SqliteStore;
