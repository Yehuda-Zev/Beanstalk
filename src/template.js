// The 20-page template, shared by both stories. Landscape 3:2.
// Each slot fixes the composition: where text may go, which side the hero is on, and how big the hero is.
// Stories supply content that fits each slot. Coordinates are fractions of the page (x right, y down).
const W = 1536, H = 1024;
const ZONES = { top: { x: 0.06, y: 0.04, w: 0.88, h: 0.22 }, middle: { x: 0.06, y: 0.39, w: 0.88, h: 0.22 }, bottom: { x: 0.06, y: 0.74, w: 0.88, h: 0.22 } };
const SHOT_H = { wide: 0.36, medium: 0.5, close: 0.62 };       // hero height as a fraction of page height
const SIDE_X = { left: 0.25, center: 0.5, right: 0.75 };

// [shot, hero side, text zone]
const SLOTS = [
  ['wide', 'center', 'bottom'], ['medium', 'left', 'top'], ['medium', 'right', 'top'], ['wide', 'center', 'bottom'],
  ['medium', 'left', 'top'], ['close', 'center', 'bottom'], ['medium', 'right', 'bottom'], ['wide', 'left', 'bottom'],
  ['medium', 'right', 'bottom'], ['wide', 'center', 'bottom'], ['medium', 'left', 'bottom'], ['wide', 'center', 'bottom'],
  ['close', 'right', 'bottom'], ['wide', 'left', 'bottom'], ['medium', 'center', 'top'], ['wide', 'right', 'bottom'],
  ['medium', 'left', 'top'], ['wide', 'center', 'bottom'], ['medium', 'right', 'bottom'], ['wide', 'center', 'middle'],
].map(([shot, side, zone], i) => ({ n: i + 1, shot, side, zone }));

// Where the hero stands: never inside the text zone (middle zone is wide shots only; hero sits low).
function heroRect(slot, maxH = 1) {
  const h = Math.min(SHOT_H[slot.shot], maxH), w = h * 0.45 * (H / W), cx = SIDE_X[slot.side];
  const y = slot.zone === 'top' ? 0.28 : slot.zone === 'bottom' ? 0.70 - h : 1 - h - 0.02;
  return { x: cx - w / 2, y, w, h };
}
// Vertical band (fractions of page height) that every character must fit inside, so none enters the text zone.
function charBand(slot) {
  const z = ZONES[slot.zone];
  return slot.zone === 'top' ? { top: z.y + z.h + 0.02, bottom: 0.98 } : slot.zone === 'bottom' ? { top: 0.02, bottom: z.y - 0.02 } : { top: z.y + z.h + 0.02, bottom: 0.98 };
}
const textRect = (slot) => ZONES[slot.zone];
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

module.exports = { W, H, ZONES, SLOTS, heroRect, charBand, textRect, overlaps, PAGE_COUNT: SLOTS.length };
