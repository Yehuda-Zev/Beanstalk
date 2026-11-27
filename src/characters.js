// Default characters for both stories. Descriptions are reused verbatim on every call.
// Each ends with a size relative to the hero so scale stays consistent on every page.
// scaleWith: the sheet is drawn with that hero beside the character, so size is visible.
const STYLE = 'Modern 3D animated feature film style with soft rim light.';
const NO_TEXT = 'Avoid: any text, letters, labels, watermarks, split panels.';

const CHARACTERS = [
  // ---- Jack and the Beanstalk ----
  { key: 'jack', story: 'beanstalk', hero: true, clothes: 'a brown vest over a white shirt, green trousers, and brown boots', label: 'Jack (default)',
    desc: 'a boy of about ten with a plain, ordinary face, short neat brown hair, no glasses, no beard, light skin. Jack wears a brown vest over a white shirt, green trousers, and brown boots.' },
  { key: 'mother', story: 'beanstalk', label: "Jack's mother",
    desc: 'a kind, tired woman in her 40s with brown hair in a bun, a patched green apron over a faded blue dress, gentle face. About as tall as Jack, her head level with his.' },
  { key: 'cow', story: 'beanstalk', label: 'Milky-White the cow',
    desc: "a gentle white cow with brown patches, a pink nose, big sleepy eyes, and a rope halter. About as tall as Jack's shoulder, and about twice as long as Jack is tall." },
  { key: 'oldMan', story: 'beanstalk', label: 'The old man',
    desc: 'a small, wrinkly old man with a long white beard, a crooked purple hat, a patched grey cloak, twinkling sly eyes. About as tall as Jack, slightly stooped.' },
  { key: 'giant', story: 'beanstalk', scaleWith: 'jack', label: 'The giant',
    desc: 'a huge, shaggy giant with a tangled brown beard, a ragged brown tunic and patched leather trousers, bare feet. About three times as tall as Jack.' },
  { key: 'giantWife', story: 'beanstalk', scaleWith: 'jack', label: "The giant's wife",
    desc: 'a giantess, as huge as the giant: about three times as tall as Jack. Kind and plump, brown hair in a bun, a cream apron over a blue dress. Soft, worried, sympathetic eyes; never smiling.' },
  { key: 'hen', story: 'beanstalk', label: 'The golden hen',
    desc: "a plump golden-brown hen with a red comb and wattle, bright eyes. Hen-sized: about the height of Jack's knee, and tiny beside the giant." },
  { key: 'harp', story: 'beanstalk', label: 'The golden harp',
    desc: 'a golden harp with carved scrolls and gold strings. Waist-high to Jack.' },

  // ---- Little Red Riding Hood ----
  { key: 'red', story: 'red', hero: true, clothes: 'a bright red hooded cape over a cream blouse, a brown skirt, and brown boots', label: 'Little Red (default)',
    desc: 'a girl of about ten with a plain, ordinary face, short neat brown hair, light skin. Red wears a bright red hooded cape over a cream blouse, a brown skirt, and brown boots, and carries a small wicker basket.' },
  { key: 'redMother', story: 'red', label: "Red's mother",
    desc: "a warm, kind woman in her 30s with brown hair tied back under a cream kerchief, a green dress with a white apron. Her head is about a head higher than Red's." },
  { key: 'grandma', story: 'red', label: 'Grandmother',
    desc: "a frail, kindly old woman with white hair in a bun, small round spectacles, a lilac nightgown and cap, a patchwork shawl. About as tall as Red's mother, slightly stooped." },
  { key: 'wolf', story: 'red', scaleWith: 'red', label: 'The wolf',
    desc: "a lean, scruffy grey wolf on four legs, lighter belly, amber eyes, sly look, sharp but cartoonish teeth. He is about the size of a large dog: his shoulder reaches only Red's knee, and nose to tail he is about half of Red's height." },
  { key: 'woodcutter', story: 'red', label: 'The woodcutter',
    desc: "a broad, friendly woodcutter in his 40s with a short brown beard, a red-and-black plaid shirt, brown trousers, sturdy boots, a leather belt, an axe on his shoulder. About a head and a half taller than Red." },
  // ---- Props / settings: drawn once, then passed as references so they never change between pages ----
  { key: 'grandmaBedroom', story: 'red', prop: true, shape: 'room', label: "Grandmother's bedroom",
    desc: "a small, cosy bedroom in a forest cottage: a wooden bed with a patchwork quilt in faded pinks and greens and one white pillow, a tall carved wooden wardrobe with two doors, a window with floral curtains on the left, a round braided rug, a wooden floor, warm morning light. Empty: no people or animals." },
  { key: 'nightcap', story: 'red', prop: true, shape: 'object', label: "Grandmother's nightcap",
    desc: "a soft lilac-purple nightcap with a white lace frill around the edge and a small white pompom on top." },
];

function sheetPrompt(c, desc, scaleLabel) {
  if (c.prop) {
    return c.shape === 'room'
      ? `Reference picture of ${c.label}: ${desc} One wide view of the whole room, even soft light.\nStyle: ${STYLE}\n${NO_TEXT}`
      : `Reference sheet of ${c.label}: ${desc} Shown alone, front view and side view side by side, on a plain light background.\nStyle: ${STYLE}\n${NO_TEXT}`;
  }
  const views = c.hero ? 'Three poses side by side: front view, three-quarter view, side view.'
    : 'Two views side by side: front view and three-quarter view.';
  const scale = scaleLabel
    ? ` Image 1 is ${scaleLabel}, the story's hero. Draw ${scaleLabel} exactly as in Image 1, standing small beside ${c.label} in each view, so the size difference is clear and true to the description. ${c.label} is the main subject and fills most of the frame; the whole body, head to feet, must fit.`
    : '';
  return `Character reference sheet of ${c.label}: ${desc} Full body, ${views} Plain light background, even lighting. Same character, same face, same clothes in every view.${scale}\nStyle: ${STYLE}\n${NO_TEXT}`;
}
module.exports = { CHARACTERS, sheetPrompt, STYLE };
