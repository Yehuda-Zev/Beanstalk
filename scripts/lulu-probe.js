// Finds a Lulu product that fits our book. Run:  node scripts/lulu-probe.js
// Tries candidate SKUs (hardcover case wrap, colour) at 24 pages; prints the cover size and the price to a US address.
require('dotenv').config();
const print = require('../src/print');
const CANDIDATES = [
  '1100X0850FCSTDCW080CW444GXX', '0850X1100FCSTDCW080CW444GXX', '0850X0850FCSTDCW080CW444GXX', '0600X0900FCSTDCW080CW444GXX'];
const ADDR = { name: 'Test Person', street1: '1 Main St', city: 'New York', state_code: 'NY', postcode: '10001', country_code: 'US', phone_number: '5555555555' };
(async () => {
  await print.auth(); console.log('Signed in to the Lulu SANDBOX.');
  for (const sku of CANDIDATES) {
    try {
      const d = await print.coverDimensions(24, sku);
      console.log('\nCOVER', sku, JSON.stringify(d));
      const c = await print.cost(24, ADDR, 'MAIL', sku);
      console.log('  cost :', JSON.stringify({ print: c.line_item_costs && c.line_item_costs.map((l) => l.cost_excl_discounts), ship: c.shipping_cost, fulfil: c.fulfillment_cost, total: c.total_cost_incl_tax }));
    } catch (e) { console.log('\nNO  ', sku, '-', String(e.message).slice(0, 160)); }
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
