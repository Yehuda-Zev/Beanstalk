require('dotenv').config();
require('../src/sheets').drawAll(process.argv[2]).then(() => console.log('done — open http://localhost:3000/bible.html'));
