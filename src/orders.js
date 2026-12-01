// Printed-book orders (Lulu SANDBOX only). Nothing is sent to the printer until the PDF is approved, the address is valid,
// the wallet has paid, and the quote shows we do not lose money. If Lulu refuses the job the price goes back to the wallet.
const crypto = require('crypto');
const db = require('./db');
const ledger = require('./ledger');
const print = require('./print');
const baseUrl = require('./baseurl');

const PRICE_CENTS = Number(process.env.PRINT_PRICE_CENTS || 2699);   // flat price, US shipping included
const PAGES = 24;
const MIN_PROFIT_CENTS = 100;   // refuse an order if the quoted Lulu cost (without tax) leaves less than this after the Stripe fee
const STATES = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const bad = (m, status = 400) => Object.assign(new Error(m), { status });

function cleanAddress(a = {}) {
  const s = (v, max) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, max);
  const out = { name: s(a.name, 60), street1: s(a.street1, 80), street2: s(a.street2, 80), city: s(a.city, 40), state_code: s(a.state_code, 2).toUpperCase(), postcode: s(a.postcode, 10), phone_number: s(a.phone_number, 20).replace(/[^\d+]/g, ''), country_code: 'US' };
  if (!/^[\p{L}\p{M}'’.\- ]{2,60}$/u.test(out.name)) throw bad("Enter the name of the person receiving the book.");
  if (!/^[\p{L}\p{N}\p{M}'’.,#\/\- ]{3,80}$/u.test(out.street1)) throw bad('Enter a street address.');
  if (out.street2 && !/^[\p{L}\p{N}\p{M}'’.,#\/\- ]{1,80}$/u.test(out.street2)) throw bad('Apartment or suite has odd characters.');
  if (!/^[\p{L}\p{M}'’.\- ]{2,40}$/u.test(out.city)) throw bad('Enter a city.');
  if (!STATES.has(out.state_code)) throw bad('Enter a 2-letter US state, like NY. We only ship within the US.');
  if (!/^\d{5}(-\d{4})?$/.test(out.postcode)) throw bad('Enter a 5-digit ZIP code.');
  if (out.phone_number.replace(/\D/g, '').length < 10) throw bad('Enter a phone number (the courier needs it).');
  if (!out.street2) delete out.street2;
  return out;
}
const money = (v) => Math.round(parseFloat(v || 0) * 100);

function latest(bookId) { return db.prepare('SELECT * FROM print_orders WHERE book_id=? ORDER BY id DESC LIMIT 1').get(bookId); }
function view(o) {
  if (!o) return null;
  return { id: o.id, status: o.status, lulu_status: o.lulu_status, lulu_job_id: o.lulu_job_id, price_cents: o.price_cents, error: o.error, created_at: o.created_at, address: JSON.parse(o.address), cost: o.lulu_cost ? JSON.parse(o.lulu_cost) : null };
}

async function place(userId, bookId, rawAddress) {
  const b = db.prepare("SELECT id,user_id,story,status,pdf_approved,(pdf IS NOT NULL AND cover_pdf IS NOT NULL) ready FROM books WHERE id=?").get(bookId);
  if (!b || b.user_id !== userId) throw bad('Not found', 404);
  if (b.status !== 'done' || !b.ready) throw bad('The book is not finished yet.');
  if (!b.pdf_approved) throw bad('Approve the PDF first. Nothing is ordered before that.');
  const prior = latest(bookId);
  if (prior && prior.status !== 'failed') throw bad('This book already has a print order.');
  const user = db.prepare('SELECT email FROM users WHERE id=?').get(userId);
  const address = cleanAddress(rawAddress);
  if (ledger.balance(userId) < PRICE_CENTS) throw bad(`Your wallet needs $${(PRICE_CENTS / 100).toFixed(2)} to order a printed copy. Add funds first.`, 402);

  // 1. Quote: what will Lulu charge us for this address?
  const q = await print.cost(PAGES, address);
  const printC = money(q.line_item_costs && q.line_item_costs[0] && q.line_item_costs[0].cost_excl_discounts), ship = money(q.shipping_cost && q.shipping_cost.total_cost_excl_tax), fulfil = money(q.fulfillment_cost && q.fulfillment_cost.total_cost_excl_tax);
  const tax = money(q.total_tax);
  const cost = { print_cents: printC, shipping_cents: ship, fulfillment_cents: fulfil, tax_cents: tax || money(q.total_cost_incl_tax) - (printC + ship + fulfil), total_incl_tax_cents: money(q.total_cost_incl_tax) };
  const stripeFee = Math.round(PRICE_CENTS * 0.029 + 30);
  if (PRICE_CENTS - stripeFee - cost.total_incl_tax_cents < MIN_PROFIT_CENTS) throw bad('Printing and shipping to that address costs more than the book price right now, so we cannot take this order.');

  // 2. Charge the wallet, then place the job. Any failure after the charge puts the money back.
  const token = crypto.randomBytes(24).toString('hex');
  const id = Number(db.prepare("INSERT INTO print_orders (book_id,user_id,status,price_cents,file_token,address,lulu_cost) VALUES (?,?,?,?,?,?,?)").run(bookId, userId, 'placing', PRICE_CENTS, token, JSON.stringify(address), JSON.stringify(cost)).lastInsertRowid);
  ledger.post(userId, 'charge', -PRICE_CENTS, `Printed book #${bookId} (order ${id})`, { bookId });
  try {
    const title = (require('./stories').find((s) => s.id === b.story) || {}).title || 'Storybook';
    const job = await print.createJob({ externalId: `book${bookId}-order${id}`, title, email: user.email, address,
      coverUrl: `${baseUrl()}/files/${token}/cover.pdf`, interiorUrl: `${baseUrl()}/files/${token}/interior.pdf` });
    db.prepare("UPDATE print_orders SET status='ordered', lulu_job_id=?, lulu_status=? WHERE id=?").run(String(job.id), job.status && job.status.name || 'CREATED', id);
  } catch (e) {
    console.error(`print order ${id} failed:`, e.message);
    db.prepare("UPDATE print_orders SET status='failed', error=? WHERE id=?").run(String(e.message).slice(0, 400), id);
    ledger.post(userId, 'credit', PRICE_CENTS, `Printed book #${bookId} could not be ordered: price returned`, { bookId });
    throw bad('The printer could not accept the order, so your wallet was not charged. Please try again later.', 502);
  }
  return view(latest(bookId));
}

// Refresh the printer's status (the sandbox moves jobs along on its own).
async function status(userId, bookId) {
  const o = latest(bookId);
  if (!o) return null;
  if (o.lulu_job_id && o.status === 'ordered') {
    try { const j = await print.getJob(o.lulu_job_id); const name = j.status && j.status.name; if (name && name !== o.lulu_status) { const why = JSON.stringify({ status: j.status, items: (j.line_items || []).map((l) => l.status) }).slice(0, 400); console.log('Lulu job', o.lulu_job_id, name, why); db.prepare('UPDATE print_orders SET error=? WHERE id=?').run(why, o.id); db.prepare('UPDATE print_orders SET lulu_status=? WHERE id=?').run(name, o.id); o.lulu_status = name; } } catch (e) { console.error('print status:', e.message); }
  }
  return view(o);
}
// The files Lulu downloads. Only a long random token opens them, and only for one order.
function fileFor(token, which) {
  const r = db.prepare('SELECT b.pdf, b.cover_pdf FROM print_orders o JOIN books b ON b.id=o.book_id WHERE o.file_token=?').get(String(token));
  const f = r && (which === 'cover.pdf' ? r.cover_pdf : which === 'interior.pdf' ? r.pdf : null);
  return f ? Buffer.from(f) : null;
}
module.exports = { PRICE_CENTS, place, status, fileFor, cleanAddress };
