// One-time: draws the oval picture for each book cover (seed/covers/<story>.png). Cost: about 4 cents each.
// Run:  node scripts/make-covers.js [jack|red]      Then commit seed/covers/ so Render has them.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');
const { STYLE } = require('../src/characters');

const MODEL = process.env.BACKGROUND_MODEL || 'gpt-image-2.5-sunburst';
const COVERS = {
  jack: 'A giant magical beanstalk with big green leaves climbing up through soft clouds, a few golden sparkles, a small cottage far below. Centered composition, nothing near the edges.',
  red: 'A red hooded riding cloak draped over a wicker basket with a checkered cloth and bread poking out, a few wildflowers beside it. Centered composition, nothing near the edges.',
};
const NO_TEXT = 'Avoid: any text, letters, watermarks, people, animals, frames or borders. Plain soft cream background.';

(async () => {
  const which = process.argv[2] ? [process.argv[2]] : Object.keys(COVERS);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  for (const k of which) {
    if (!COVERS[k]) throw new Error('Unknown cover ' + k);
    const r = await client.images.generate({ model: MODEL, quality: 'high', size: '1024x1024', prompt: `Storybook cover vignette. ${COVERS[k]}\nStyle: ${STYLE}\n${NO_TEXT}` });
    const out = path.join(__dirname, '..', 'seed', 'covers', k + '.png');
    fs.writeFileSync(out, Buffer.from(r.data[0].b64_json, 'base64'));
    console.log('wrote', out);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
