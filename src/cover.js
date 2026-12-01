// Book cover as ONE spread PDF (back | spine | front), the way Lulu wants it. Solid colour, gold trim, a centred oval picture.
// Dimensions come in points; get them from Lulu's cover-dimensions endpoint for the real page count.
const PDFDocument = require('pdfkit');
const fonts = require('./fonts');
const fs = require('fs');
const path = require('path');

// Lulu cover for 11 x 8.5 in case wrap, 24 pages: 1728 x 738 pt, spine 18 pt, 63 pt (wrap + bleed) around the trim. Ask print.coverDimensions for other page counts.
const LULU_DIMS = { width: 1728, height: 738, spine: 18, safe: 81 };
const GOLD = '#c8923a', CREAM = '#fbf5e6';
const THEME = { beanstalk: { bg: '#1f4d36', art: 'jack' }, red: { bg: '#6b1f2a', art: 'red' } };
const artOf = (id) => fs.readFileSync(path.join(__dirname, '..', 'seed', 'covers', THEME[id].art + '.png'));

// dims: { width, height, spine, safe }  (points; safe = distance from the outer edge to keep content inside)
function build({ story, name, age = '', color = '', favorite = '', face = null, dims }) {
  const t = THEME[story.id];
  if (!t) throw new Error('No cover theme for ' + story.id);
  const { width: W, height: H, spine: S, safe = 54 } = dims;
  const backW = (W - S) / 2, frontX = backW + S;
  const doc = new PDFDocument({ size: [W, H], margin: 0, info: { Title: story.title, Author: name || '' } });
  fonts.register(doc);
  const chunks = []; doc.on('data', (c) => chunks.push(c));
  const done = new Promise((res, rej) => { doc.on('end', () => res(Buffer.concat(chunks))); doc.on('error', rej); });
  doc.rect(0, 0, W, H).fill(t.bg);

  // gold double trim on both covers, inside the safe area
  const trim = (x0, w0) => { const x = x0 + safe, y = safe, w = w0 - 2 * safe, h = H - 2 * safe;
    doc.lineWidth(3).strokeColor(GOLD).rect(x, y, w, h).stroke();
    doc.lineWidth(1).strokeColor(GOLD).rect(x + 7, y + 7, w - 14, h - 14).stroke(); };
  const innerFront = { x0: frontX, w0: backW }, innerBack = { x0: 0, w0: backW };
  trim(innerBack.x0, innerBack.w0); trim(innerFront.x0, innerFront.w0);

  // FRONT: title, oval picture, "starring"
  const cx = frontX + backW / 2;
  doc.fillColor(GOLD).font('Times-Bold');
  const tSize = story.title.length > 22 ? 30 : 38;
  doc.fontSize(tSize).text(story.title, frontX + safe + 20, safe + 36, { width: backW - 2 * safe - 40, align: 'center' });
  const ow = Math.min(backW - 2 * safe - 80, H * 0.40), oh = ow * 1.18, oy = safe + 104;
  doc.save().ellipse(cx, oy + oh / 2, ow / 2, oh / 2).clip().image(artOf(story.id), cx - ow / 2 - ow * 0.05, oy - oh * 0.0, { cover: [ow * 1.1, oh], align: 'center', valign: 'center' }).restore();
  doc.lineWidth(5).strokeColor(GOLD).ellipse(cx, oy + oh / 2, ow / 2, oh / 2).stroke();
  doc.lineWidth(1).strokeColor(GOLD).ellipse(cx, oy + oh / 2, ow / 2 + 7, oh / 2 + 7).stroke();
  doc.fillColor(CREAM).font('Times-Italic').fontSize(20).text('starring', frontX, H - safe - 92, { width: backW, align: 'center' });
  doc.fillColor(GOLD).font('Times-Bold').fontSize(name && name.length > 14 ? 28 : 34).text(name || '', frontX + safe + 20, H - safe - 66, { width: backW - 2 * safe - 40, align: 'center' });

  // SPINE: title and name, rotated (only if the spine is wide enough to read)
  if (S >= 14) {
    doc.save().translate(backW + S / 2, H / 2).rotate(90);
    doc.fillColor(GOLD).font('Times-Bold').fontSize(Math.min(14, S * 0.5)).text(`${story.title} — starring ${name || ''}`, -H / 2 + safe, -Math.min(14, S * 0.5) / 2, { width: H - 2 * safe, align: 'center', lineBreak: false });
    doc.restore();
  }

  // BACK: About Me
  const bx = safe + 24, bw = backW - 2 * safe - 48;
  doc.fillColor(GOLD).font('Times-Bold').fontSize(30).text('About Me', safe, safe + 36, { width: backW - 2 * safe, align: 'center' });
  let y = safe + 96;
  if (face) {
    const r = 60, fx = backW / 2;
    doc.save().circle(fx, y + r, r).clip().image(face, fx - r, y, { cover: [2 * r, 2 * r], align: 'center', valign: 'center' }).restore();
    doc.lineWidth(3).strokeColor(GOLD).circle(fx, y + r, r).stroke();
    y += 2 * r + 28;
  }
  const row = (label, value) => {
    if (!value) return;
    doc.fillColor(CREAM).font('Times-Roman').fontSize(13).text(label, bx, y, { width: bw, align: 'center' });
    doc.fillColor(GOLD).font('Times-Bold').fontSize(19).text(value, bx, y + 17, { width: bw, align: 'center', height: 26, ellipsis: true });
    y += 54;
  };
  row('My name is', name); row('My age is', age); row('My favorite color is', color); row('My favorite thing is', favorite);
  doc.end();
  return done;
}
module.exports = { build, THEME, LULU_DIMS };
