// The printer refuses PDFs whose fonts are not embedded, and PDFKit's built-in Times fonts are never embedded.
// This registers Liberation Serif (same metrics as Times) under the Times names, so every .font('Times-...') call embeds a real font.
const path = require('path');
const DIR = path.join(__dirname, '..', 'fonts');
const FILES = { 'Times-Roman': 'LiberationSerif-Regular.ttf', 'Times-Bold': 'LiberationSerif-Bold.ttf', 'Times-Italic': 'LiberationSerif-Italic.ttf', 'Times-BoldItalic': 'LiberationSerif-BoldItalic.ttf' };
function register(doc) { for (const [name, file] of Object.entries(FILES)) doc.registerFont(name, path.join(DIR, file)); return doc; }
module.exports = { register };
