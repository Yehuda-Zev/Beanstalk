const db = require('./db');
const PRICE_CENTS = 99;

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
const balance = (uid) => db.prepare('SELECT balance_cents b FROM users WHERE id=?').get(uid).b;

// amountCents is signed: +credit / -debit. Throws if it would overdraw.
function post(uid, kind, amountCents, cause, { stripeRef = null, bookId = null } = {}) {
  return tx(() => {
    if (balance(uid) + amountCents < 0) throw Object.assign(new Error('Insufficient balance'), { status: 402 });
    db.prepare('INSERT INTO transactions (user_id,kind,amount_cents,cause,stripe_ref,book_id) VALUES (?,?,?,?,?,?)')
      .run(uid, kind, amountCents, cause, stripeRef, bookId);
    db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id=?').run(amountCents, uid);
    return balance(uid);
  });
}
const charge = (uid, cause, bookId) => post(uid, 'charge', -PRICE_CENTS, cause, { bookId });
const history = (uid) =>
  db.prepare('SELECT id,kind,amount_cents,cause,stripe_ref,book_id,created_at FROM transactions WHERE user_id=? ORDER BY id DESC').all(uid);

// Unrefunded portion of a funding payment.
function refundable(uid, txId) {
  const t = db.prepare("SELECT * FROM transactions WHERE id=? AND user_id=? AND kind='fund' AND stripe_ref IS NOT NULL").get(txId, uid);
  if (!t) return null;
  const refunded = db.prepare("SELECT COALESCE(-SUM(amount_cents),0) s FROM transactions WHERE user_id=? AND kind='refund' AND cause LIKE ?")
    .get(uid, `%[tx ${t.id}]%`).s;
  return { tx: t, remaining: Math.min(t.amount_cents - refunded, balance(uid)) };
}
module.exports = { PRICE_CENTS, post, charge, history, balance, refundable };
