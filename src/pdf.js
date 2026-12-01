// Builds the finished book as a PDF: 20 picture pages with the story text on a soft panel in the chosen band, then an "About Me" page.
// Pages are 11 x 7.33 in (3:2, like the pictures). Pictures are enlarged with a plain (non-AI) resampling filter here, not in storage.
const PDFDocument = require('pdfkit');
const fonts = require('./fonts');
const sharp = require('sharp');
const { ZONES } = require('./template');

const PW = 792, PH = 612, IMG_H = 528, OFF = (PH - IMG_H) / 2;   // points: Lulu 11 x 8.5 in page; the 3:2 picture sits in the middle with paper above and below
const PDF_WIDTH = Number(process.env.PDF_WIDTH || 2400);  // pixel width pictures are enlarged to
const INK = '#2b2a33', BLUE = '#26395f', GOLD = '#c8923a', PAPER = '#fbf5e6';

sharp.cache(false);
const enlarge = (jpg) => sharp(jpg).resize({ width: PDF_WIDTH, kernel: 'lanczos3' }).sharpen({ sigma: 0.6 }).jpeg({ quality: 86 }).toBuffer();

// Largest font size (<= max) at which the text fits the box.
function fit(doc, text, w, h, max = 28, min = 12) {
  for (let s = max; s > min; s -= 1) { doc.fontSize(s); if (doc.heightOfString(text, { width: w, lineGap: 3 }) <= h) return s; }
  return min;
}
function textPanel(doc, text, zone) {
  const z = ZONES[zone] || ZONES.bottom, pad = 16;
  const x = z.x * PW, y = OFF + z.y * IMG_H, w = z.w * PW, h = z.h * IMG_H;
  doc.save().fillOpacity(0.88).roundedRect(x, y, w, h, 14).fill('#fffaf0').restore();
  doc.save().strokeOpacity(0.5).lineWidth(1).roundedRect(x, y, w, h, 14).stroke(GOLD).restore();
  doc.fillColor(INK).font('Times-Roman');
  const size = fit(doc, text, w - 2 * pad, h - 2 * pad);
  doc.fontSize(size);
  const th = doc.heightOfString(text, { width: w - 2 * pad, lineGap: 3 });
  doc.text(text, x + pad, y + pad + Math.max(0, (h - 2 * pad - th) / 2), { width: w - 2 * pad, align: 'center', lineGap: 3 });
}
function aboutPage(doc, { title, name, age, color, favorite, face }) {
  doc.addPage({ size: [PW, PH], margin: 0 });
  doc.rect(0, 0, PW, PH).fill(PAPER);
  doc.rect(18, 18, PW - 36, PH - 36).lineWidth(2).stroke(GOLD);
  doc.fillColor(BLUE).font('Times-Bold').fontSize(40).text('About Me', 0, 48, { width: PW, align: 'center' });
  if (face) { doc.save().circle(190, 290, 110).clip().image(face, 80, 180, { width: 220, height: 220, fit: [220, 220], align: 'center', valign: 'center' }).restore(); }
  doc.circle(190, 290, 110).lineWidth(4).stroke(GOLD);
  const x = 350, w = 380;
  const field = (label, value, y) => {
    doc.fillColor('#6f6a5d').font('Times-Roman').fontSize(15).text(label, x, y, { width: w });
    doc.moveTo(x, y + 52).lineTo(x + w, y + 52).lineWidth(1).stroke('#9a8f73');
    if (value) doc.fillColor(BLUE).font('Times-Bold').fontSize(22).text(value, x + 4, y + 22, { width: w - 8, height: 28, ellipsis: true });
  };
  field('My name is', name || '', 118);
  field('I was the hero of', title, 183);
  field('My age is', age || '', 248);
  field('My favorite color is', color || '', 313);
  field('My favorite thing is', favorite || '', 378);
  doc.fillColor('#6f6a5d').font('Times-Italic').fontSize(13).text('Made with Storybook', 0, PH - 56, { width: PW, align: 'center' });
}

// pages: [{ n, image(JPEG buffer) and/or big(the enlarged JPEG for the PDF) }], zones: { n: 'top'|'middle'|'bottom' } -> Buffer (PDF)
const PUBLISHER = process.env.PUBLISHER || 'Yehuda Zev';
const MIN_PAGES = Number(process.env.MIN_INTERIOR_PAGES || 24);   // Lulu hardcover needs at least 24
function copyrightPage(doc, story, name) {
  doc.addPage({ size: [PW, PH], margin: 0 });
  doc.rect(0, 0, PW, PH).fill(PAPER);
  const year = new Date().getFullYear();
  doc.fillColor(INK).font('Times-Bold').fontSize(20).text(story.title, 0, 170, { width: PW, align: 'center' });
  if (name) doc.font('Times-Italic').fontSize(15).text(`starring ${name}`, 0, 198, { width: PW, align: 'center' });
  doc.font('Times-Roman').fontSize(12).text([
    `Copyright \u00a9 ${year} ${PUBLISHER}. All rights reserved.`,
    `Published by ${PUBLISHER}.`,
    'Personalized edition. Illustrations created with the help of AI and the story retold for this book.',
    'No part of this book may be reproduced without permission of the publisher.'].join('\n\n'), 150, 250, { width: PW - 300, align: 'center', lineGap: 2 });
}
function closingPage(doc, text) {
  doc.addPage({ size: [PW, PH], margin: 0 });
  doc.rect(0, 0, PW, PH).fill(PAPER);
  if (text) doc.fillColor(BLUE).font('Times-BoldItalic').fontSize(40).text(text, 0, PH / 2 - 24, { width: PW, align: 'center' });
}
async function build({ story, pages, zones = {}, name = '' }) {
  const doc = new PDFDocument({ size: [PW, PH], margin: 0, autoFirstPage: false, info: { Title: story.title, Author: 'Storybook' } });
  fonts.register(doc);
  const chunks = []; doc.on('data', (c) => chunks.push(c));
  const done = new Promise((res, rej) => { doc.on('end', () => res(Buffer.concat(chunks))); doc.on('error', rej); });
  // Pages that already carry a ready-enlarged picture (p.big, made while the book was being drawn) need no work here.
  // Any others are enlarged a few at a time, so we never hold all 20 full-size images in memory at once.
  const need = pages.filter((p) => !p.big);
  const BATCH = Number(process.env.PDF_PARALLEL || 4);
  for (let i = 0; i < need.length; i += BATCH) {
    const group = need.slice(i, i + BATCH);
    const bigs = await Promise.all(group.map((p) => enlarge(p.image)));
    group.forEach((p, k) => { p.big = bigs[k]; });
  }
  copyrightPage(doc, story, name);
  for (const p of pages) {
    doc.addPage({ size: [PW, PH], margin: 0 });
    doc.rect(0, 0, PW, PH).fill(PAPER);
    doc.image(p.big, 0, OFF, { width: PW, height: IMG_H });
    const sp = story.pages.find((x) => x.n === p.n);
    if (sp && sp.text) textPanel(doc, sp.text, zones[p.n] || sp.zone);
  }
  // The story ends; pad with "The End" and blank pages up to the printer's minimum (About Me is on the back cover now).
  let count = 1 + pages.length;
  closingPage(doc, 'The End'); count++;
  while (count < MIN_PAGES) { closingPage(doc, ''); count++; }
  doc.end();
  return done;
}
module.exports = { build, enlarge };
