require('dotenv').config();
const sheets = require('../src/sheets');
(async () => {
  sheets.seed();
  const only = process.argv[2];
  const todo = sheets.list().filter((s) => !only || s.key === only);
  await Promise.all(todo.map((s) => sheets.draw(s.key).catch((e) => console.error(s.key, 'FAILED:', e.message))));
  console.log('done — open http://localhost:3000/bible.html');
})();
