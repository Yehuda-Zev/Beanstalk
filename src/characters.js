// Default characters for Jack and the Beanstalk. Descriptions are reused verbatim on every call.
// Each ends with a size relative to Jack so scale stays consistent on every page.
const STYLE = 'Modern 3D animated feature film style with soft rim light.';
const NO_TEXT = 'Avoid: any text, letters, labels, watermarks, split panels.';

const BEANSTALK = {
  jack: {
    label: 'Jack (default)',
    desc: 'a boy of about ten with a plain, ordinary face, short neat brown hair, no glasses, no beard, light skin. Jack wears a brown vest over a white shirt, green trousers, and brown boots.',
  },
  mother: {
    label: "Jack's mother",
    desc: 'a kind, tired woman in her 40s with brown hair in a bun, a patched green apron over a faded blue dress, gentle face. About as tall as Jack, her head level with his.',
  },
  cow: {
    label: 'Milky-White the cow',
    desc: "a gentle white cow with brown patches, a pink nose, big sleepy eyes, and a rope halter. About as tall as Jack's shoulder, and about twice as long as Jack is tall.",
  },
  giant: {
    label: 'The giant',
    desc: 'a huge, shaggy giant with a tangled brown beard, a ragged brown tunic and patched leather trousers, bare feet. About three times as tall as Jack.',
  },
  giantWife: {
    label: "The giant's wife",
    desc: 'a giantess, as huge as the giant: about three times as tall as Jack. Kind and plump, brown hair in a bun, a cream apron over a blue dress. Soft, worried, sympathetic eyes; never smiling.',
  },
};

function sheetPrompt(label, desc) {
  const views = label.startsWith('Jack')
    ? 'Three poses side by side: front view, three-quarter view, side view.'
    : 'Two views side by side: front view and three-quarter view.';
  return `Character reference sheet of ${label}: ${desc} Full body, ${views} Plain light background, even lighting. Same character, same face, same clothes in every view.\nStyle: ${STYLE}\n${NO_TEXT}`;
}
module.exports = { BEANSTALK, sheetPrompt, STYLE };
