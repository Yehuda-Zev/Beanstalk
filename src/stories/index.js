const { SLOTS, heroRect, textRect, overlaps, PAGE_COUNT } = require('../template');
const { CHARACTERS } = require('../characters');
const stories = [require('./beanstalk'), require('./red')];

// Merge each story's content with the shared template slot and check the rules.
function build(s) {
  const keys = new Set(CHARACTERS.filter((c) => c.story === s.id).map((c) => c.key));
  if (s.pages.length !== PAGE_COUNT) throw new Error(`${s.id}: need ${PAGE_COUNT} pages, has ${s.pages.length}`);
  return { ...s, pages: s.pages.map((p, i) => {
    const slot = SLOTS[i];
    for (const k of p.cast) if (!keys.has(k)) throw new Error(`${s.id} p${slot.n}: unknown character ${k}`);
    if (!p.hidden && overlaps(heroRect(slot), textRect(slot))) throw new Error(`${s.id} p${slot.n}: hero overlaps text zone`);
    if (slot.zone === 'middle' && slot.shot !== 'wide') throw new Error(`p${slot.n}: middle text zone needs a wide shot`);
    return { n: slot.n, ...slot, ...p, heroBox: heroRect(slot), textBox: textRect(slot) };
  }) };
}
module.exports = stories.map(build);
