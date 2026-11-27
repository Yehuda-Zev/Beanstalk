const express = require('express');
const Stripe = require('stripe');
const db = require('./db');
const ledger = require('./ledger');

const key = process.env.STRIPE_SECRET_KEY || '';
if (!key.startsWith('sk_test_')) throw new Error('STRIPE_SECRET_KEY must be a sk_test_ key');
const stripe = new Stripe(key);
const r = express.Router();
const FUND_OPTIONS = [500, 1000, 2000];

r.get('/me', (req, res) => {
  const u = db.prepare('SELECT id,email,name,balance_cents FROM users WHERE id=?').get(req.session.uid);
  const avg = db.prepare("SELECT AVG(c) a, COUNT(*) n FROM (SELECT SUM(cost_micros) c FROM api_costs WHERE book_id IN (SELECT id FROM books WHERE status='done') GROUP BY book_id)").get();
  res.json({ ...u, price_cents: ledger.PRICE_CENTS, fund_options: FUND_OPTIONS, avg_cost_micros: avg.a ? Math.round(avg.a) : null, avg_cost_books: avg.n });
});

r.post('/checkout', async (req, res, next) => {
  try {
    const cents = Number(req.body.amount_cents);
    if (!FUND_OPTIONS.includes(cents)) return res.status(400).json({ error: 'Bad amount' });
    const base = process.env.BASE_URL_LOCAL || `http://localhost:${process.env.PORT || 3000}`;
    const s = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: cents, product_data: { name: 'Storybook credit' } } }],
      metadata: { uid: String(req.session.uid) },
      success_url: `${base}/?funded={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/`,
    });
    res.json({ url: s.url });
  } catch (e) { next(e); }
});

// Verifies with Stripe directly (no webhook needed locally). Idempotent via unique stripe_ref.
r.post('/confirm', async (req, res, next) => {
  try {
    const s = await stripe.checkout.sessions.retrieve(String(req.body.session_id));
    if (s.payment_status !== 'paid' || s.metadata.uid !== String(req.session.uid)) return res.status(400).json({ error: 'Not paid' });
    const dup = db.prepare("SELECT 1 x FROM transactions WHERE kind='fund' AND stripe_ref=?").get(s.payment_intent);
    if (!dup) ledger.post(req.session.uid, 'fund', s.amount_total, 'Account funded via Stripe Checkout', { stripeRef: s.payment_intent });
    res.json({ balance_cents: ledger.balance(req.session.uid) });
  } catch (e) { next(e); }
});

r.get('/transactions', (req, res) => res.json(ledger.history(req.session.uid)));

r.get('/refundable', (req, res) => {
  const rows = ledger.history(req.session.uid).filter((t) => t.kind === 'fund')
    .map((t) => ({ id: t.id, paid_cents: t.amount_cents, created_at: t.created_at, remaining_cents: (ledger.refundable(req.session.uid, t.id) || { remaining: 0 }).remaining }))
    .filter((t) => t.remaining_cents > 0);
  res.json(rows);
});

r.post('/refund', async (req, res, next) => {
  try {
    const info = ledger.refundable(req.session.uid, Number(req.body.tx_id));
    if (!info || info.remaining <= 0) return res.status(400).json({ error: 'Nothing refundable' });
    const amt = Math.min(Number(req.body.amount_cents) || info.remaining, info.remaining);
    const rf = await stripe.refunds.create({ payment_intent: info.tx.stripe_ref, amount: amt });
    const bal = ledger.post(req.session.uid, 'refund', -amt, `Refund of payment [tx ${info.tx.id}]`, { stripeRef: rf.id });
    res.json({ balance_cents: bal, refund_id: rf.id });
  } catch (e) { next(e); }
});

// Dev only: stand-in for "generate a document" until the pipeline exists.
if (process.env.DEV_LOGIN === '1') {
  // Skips Stripe entirely: credits the account so the real charge/ledger flow can be tested.
  r.post('/dev/grant', (req, res, next) => {
    try { res.json({ balance_cents: ledger.post(req.session.uid, 'fund', 1000, 'Dev grant (no payment)') }); } catch (e) { next(e); }
  });
  r.post('/dev/charge', (req, res, next) => {
    try { res.json({ balance_cents: ledger.charge(req.session.uid, 'Dev test: simulated document') }); } catch (e) { next(e); }
  });
}
module.exports = r;
