// Lulu Print API client. SANDBOX ONLY: the base URL is fixed to the sandbox, so no real order can be placed.
const BASE = 'https://api.sandbox.lulu.com';
const TOKEN_URL = BASE + '/auth/realms/glasstree/protocol/openid-connect/token';
let token = null, expires = 0;

async function auth() {
  if (token && Date.now() < expires - 30000) return token;
  const { LULU_CLIENT_KEY: k, LULU_CLIENT_SECRET: s } = process.env;
  if (!k || !s) throw new Error('LULU_CLIENT_KEY / LULU_CLIENT_SECRET are not set');
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(k + ':' + s).toString('base64') }, body: 'grant_type=client_credentials' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Lulu sign-in failed: ' + (j.error_description || r.status));
  token = j.access_token; expires = Date.now() + (j.expires_in || 300) * 1000;
  return token;
}
async function call(method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { Authorization: 'Bearer ' + await auth(), 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }, body: body && JSON.stringify(body) });
  const text = await r.text(); let j; try { j = JSON.parse(text); } catch { j = { raw: text }; }
  if (!r.ok) throw Object.assign(new Error(`Lulu ${method} ${path} -> ${r.status}: ${JSON.stringify(j).slice(0, 400)}`), { status: r.status, body: j });
  return j;
}

// The product: trim size + colour + binding + paper. Set LULU_SKU once you have confirmed it with scripts/lulu-probe.js.
const SKU = () => process.env.LULU_SKU || '1100X0850FCSTDCW080CW444GXX';   // hardcover case wrap, full colour, 11 x 8.5 in landscape
const coverDimensions = (pages, sku = SKU()) => call('POST', '/cover-dimensions/', { pod_package_id: sku, interior_page_count: pages, unit: 'pt' });
// address: { name, street1, street2?, city, state_code, postcode, country_code, phone_number }
const cost = (pages, address, level = 'MAIL', sku = SKU()) => call('POST', '/print-job-cost-calculations/', {
  line_items: [{ page_count: pages, pod_package_id: sku, quantity: 1 }],
  shipping_address: { city: address.city, country_code: address.country_code, postcode: address.postcode, state_code: address.state_code, street1: address.street1, phone_number: address.phone_number || '5555555555' },
  shipping_option: level });
const shippingOptions = (pages, address, sku = SKU()) => call('POST', '/shipping-options/', {
  currency: 'USD', line_items: [{ page_count: pages, pod_package_id: sku, quantity: 1 }],
  shipping_address: { city: address.city, country: address.country_code, postcode: address.postcode, state_code: address.state_code, street1: address.street1 } });
// coverUrl / interiorUrl must be reachable by Lulu (https, public or signed).
const createJob = ({ externalId, title, coverUrl, interiorUrl, address, email, level = 'MAIL', sku = SKU() }) => call('POST', '/print-jobs/', {
  external_id: String(externalId), contact_email: email, shipping_level: level, production_delay: 120,
  line_items: [{ external_id: String(externalId) + '-1', title, quantity: 1, printable_normalization: { pod_package_id: sku, cover: { source_url: coverUrl }, interior: { source_url: interiorUrl } } }],
  shipping_address: address });
const getJob = (id) => call('GET', '/print-jobs/' + id + '/');
module.exports = { auth, call, coverDimensions, cost, shippingOptions, createJob, getJob, BASE };
