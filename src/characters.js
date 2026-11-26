// Default characters for both stories. Descriptions are reused verbatim on every call.
// Each ends with a size relative to the hero so scale stays consistent on every page.
// scaleWith: the sheet is drawn with that hero beside the character, so size is visible.
const STYLE = 'Modern 3D animated feature film style with soft rim light.';
const NO_TEXT = 'Avoid: any text, letters, labels, watermarks, split panels.';

const CHARACTERS = [
  // ---- Jack and the Beanstalk ----
  { key: 'jack', tall: 1, story: 'beanstalk', hero: true, label: 'Jack (default)',
    desc: 'a boy of about ten with a plain, ordinary face, short neat brown hair, no glasses, no beard, light skin. Jack wears a brown vest over a white shirt, green trousers, and brown boots.' },
  { key: 'mother', tall: 1.45, story: 'beanstalk', label: "Jack's mother",
    desc: 'a kind, tired woman in her 40s with brown hair in a bun, a patched green apron over a faded blue dress, gentle face. About as tall as Jack, her head level with his.' },
  { key: 'cow', tall: 1.1, story: 'beanstalk', label: 'Milky-White the cow',
    desc: "a gentle white cow with brown patches, a pink nose, big sleepy eyes, and a rope halter. About as tall as Jack's shoulder, and about twice as long as Jack is tall." },
  { key: 'oldMan', tall: 1.0, story: 'beanstalk', label: 'The old man',
    desc: 'a small, wrinkly old man with a long white beard, a crooked purple hat, a patched grey cloak, twinkling sly eyes. About as tall as Jack, slightly stooped.' },
  { key: 'giant', tall: 3, story: 'beanstalk', scaleWith: 'jack', label: 'The giant',
    desc: 'a huge, shaggy giant with a tangled brown beard, a ragged brown tunic and patched leather trousers, bare feet. About three times as tall as Jack.' },
  { key: 'giantWife', tall: 3, story: 'beanstalk', scaleWith: 'jack', label: "The giant's wife",
    desc: 'a giantess, as huge as the giant: about three times as tall as Jack. Kind and plump, brown hair in a bun, a cream apron over a blue dress. Soft, worried, sympathetic eyes; never smiling.' },
  { key: 'hen', tall: 0.3, story: 'beanstalk', label: 'The golden hen',
    desc: "a plump golden-brown hen with a red comb and wattle, bright eyes. Hen-sized: about the height of Jack's knee, and tiny beside the giant." },
  { key: 'harp', tall: 0.7, story: 'beanstalk', label: 'The golden harp',
    desc: 'a golden harp with carved scrolls and gold strings. Waist-high to Jack.' },

  // ---- Little Red Riding Hood ----
  { key: 'red', tall: 1, story: 'red', hero: true, label: 'Little Red (default)',
    desc: 'a girl of about ten with a plain, ordinary face, short neat brown hair, light skin. Red wears a bright red hooded cape over a cream blouse, a brown skirt, and brown boots, and carries a small wicker basket.' },
  { key: 'redMother', tall: 1.4, story: 'red', label: "Red's mother",
    desc: "a warm, kind woman in her 30s with brown hair tied back under a cream kerchief, a green dress with a white apron. Her head is about a head higher than Red's." },
  { key: 'grandma', tall: 1.35, story: 'red', label: 'Grandmother',
    desc: "a frail, kindly old woman with white hair in a bun, small round spectacles, a lilac nightgown and cap, a patchwork shawl. About as tall as Red's mother, slightly stooped." },
  { key: 'wolf', tall: 0.6, story: 'red', scaleWith: 'red', label: 'The wolf',
    desc: "a lean, scruffy grey wolf on four legs, lighter belly, amber eyes, sly look, sharp but cartoonish teeth. He is about the size of a large dog: his shoulder reaches only Red's knee, and nose to tail he is about half of Red's height." },
  { key: 'woodcutter', tall: 1.5, story: 'red', label: 'The woodcutter',
    desc: "a broad, friendly woodcutter in his 40s with a short brown beard, a red-and-black plaid shirt, brown trousers, sturdy boots, a leather belt, an axe on his shoulder. About a head and a half taller than Red." },
];

function sheetPrompt(c, desc, scaleLabel) {
  const views = c.hero ? 'Three poses side by side: front view, three-quarter view, side view.'
    : 'Two views side by side: front view and three-quarter view.';
  const scale = scaleLabel
    ? ` Image 1 is ${scaleLabel}, the story's hero. Draw ${scaleLabel} exactly as in Image 1, standing small beside ${c.label} in each view, so the size difference is clear and true to the description. ${c.label} is the main subject and fills most of the frame; the whole body, head to feet, must fit.`
    : '';
  return `Character reference sheet of ${c.label}: ${desc} Full body, ${views} Plain light background, even lighting. Same character, same face, same clothes in every view.${scale}\nStyle: ${STYLE}\n${NO_TEXT}`;
}
module.exports = { CHARACTERS, sheetPrompt, STYLE };
