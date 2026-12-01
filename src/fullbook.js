// The PDF a person downloads to look through: front cover, then the story pages, then the back cover.
// (The printer still gets the cover spread and the interior as two separate files; this one is only for reading.)
const { PDFDocument } = require('pdf-lib');
const TRIM_W = 792, TRIM_H = 612, SPINE = 18;   // 11 x 8.5 in pages, spine width from src/cover.js LULU_DIMS

async function withCovers(interior, cover) {
  if (!cover) return interior;
  const out = await PDFDocument.create();
  const cdoc = await PDFDocument.load(cover, { updateMetadata: false });
  const cp = cdoc.getPage(0), { width: W, height: H } = cp.getSize();
  const wrapX = (W - 2 * TRIM_W - SPINE) / 2, wrapY = (H - TRIM_H) / 2;   // wrap + bleed outside the trim
  const back = { left: wrapX, right: wrapX + TRIM_W, bottom: wrapY, top: H - wrapY };
  const front = { ...back, left: wrapX + TRIM_W + SPINE, right: wrapX + 2 * TRIM_W + SPINE };
  const [fe, be] = await out.embedPages([cp, cp], [front, back]);
  const idoc = await PDFDocument.load(interior, { updateMetadata: false });
  const pages = await out.copyPages(idoc, idoc.getPageIndices());
  const draw = (e) => out.addPage([TRIM_W, TRIM_H]).drawPage(e, { x: 0, y: 0, width: TRIM_W, height: TRIM_H });
  draw(fe);
  pages.forEach((p) => out.addPage(p));
  draw(be);
  return Buffer.from(await out.save({ useObjectStreams: false }));
}
module.exports = { withCovers };
