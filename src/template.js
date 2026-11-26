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
  ['medium', 'left', 'top'], ['close', 'center', 'bottom'], ['medium', 'right', 'bottom'], ['wide', 'left', 'top'],
  ['medium', 'right', 'bottom'], ['wide', 'center', 'bottom'], ['medium', 'left', 'bottom'], ['wide', 'center', 'bottom'],
  ['close', 'right', 'top'], ['wide', 'left', 'bottom'], ['medium', 'center', 'top'], ['wide', 'right', 'bottom'],
  ['medium', 'left', 'top'], ['wide', 'center', 'bottom'], ['medium', 'right', 'bottom'], ['wide', 'center', 'middle'],
].map(([shot, side, zone], i) => ({ n: i + 1, shot, side, zone }));

// Vertical band (fractions of page height) that every character must fit inside, so none enters the text zone.
function charBand(slot) {
  const z = ZONES[slot.zone];
  return slot.zone === 'top' ? { top: z.y + z.h + 0.02, bottom: 0.98 } : slot.zone === 'bottom' ? { top: 0.02, bottom: z.y - 0.02 } : { top: z.y + z.h + 0.02, bottom: 0.98 };
}
// Where the hero stands: feet on the bottom of the character band. maxMult = height of the tallest
// character in the picture relative to the hero; the hero shrinks until that character fits the band.
function heroRect(slot, maxMult = 1) {
  const band = charBand(slot), h = Math.min(SHOT_H[slot.shot], (band.bottom - band.top) / maxMult);
  const w = h * 0.45 * (H / W), cx = SIDE_X[slot.side];
  return { x: cx - w / 2, y: band.bottom - h, w, h };
}
const textRect = (slot) => ZONES[slot.zone];
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

module.exports = { W, H, ZONES, SLOTS, heroRect, charBand, textRect, overlaps, PAGE_COUNT: SLOTS.length };
