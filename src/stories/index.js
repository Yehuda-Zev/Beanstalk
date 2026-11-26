const { SLOTS, heroRect, charBand, textRect, overlaps, PAGE_COUNT } = require('../template');
const { CHARACTERS } = require('../characters');
const stories = [require('./beanstalk'), require('./red')];

// Merge each story's content with the shared template slot and check the rules.
function build(s) {
  const keys = new Set(CHARACTERS.filter((c) => c.story === s.id).map((c) => c.key));
  if (s.pages.length !== PAGE_COUNT) throw new Error(`${s.id}: need ${PAGE_COUNT} pages, has ${s.pages.length}`);
  return { ...s, pages: s.pages.map((p, i) => {
    const slot = SLOTS[i];
    const band = charBand(slot), far = p.far || [];
    const mult = (k) => CHARACTERS.find((c) => c.key === k).tall;
    const maxMult = Math.max(1, ...p.cast.filter((k) => !far.includes(k)).map(mult));
    for (const k of p.cast) if (!keys.has(k)) throw new Error(`${s.id} p${slot.n}: unknown character ${k}`);
    if (!p.hidden && overlaps(heroRect(slot, maxMult), textRect(slot))) throw new Error(`${s.id} p${slot.n}: hero overlaps text zone`);
    if (slot.zone === 'middle' && slot.shot !== 'wide') throw new Error(`p${slot.n}: middle text zone needs a wide shot`);
    if (!p.hidden && heroRect(slot, maxMult).h < 0.15) throw new Error(`${s.id} p${slot.n}: hero would be too small`);
    return { n: slot.n, maxMult, ...slot, ...p, heroBox: heroRect(slot, maxMult), textBox: textRect(slot), charBand: band };
  }) };
}
module.exports = stories.map(build);
