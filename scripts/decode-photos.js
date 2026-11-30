// Decodes the Liquid Glass preview photos (stored as base64 text in
// scripts/photos/, because the GitHub connector only pushes UTF-8
// files) back into real binary files in public/images/ before the
// React build copies public/ into the build output. Same pattern as
// decode-favicons.js. Uses only Node built-ins — no new dependencies.
// Safe to run repeatedly; fails loudly if a .b64 file is missing so
// a build never ships with broken photos.
const fs = require('fs');
const path = require('path');

const files = [
  ['armani-code.png.b64', 'armani-code.png'],
  ['chanel-no5.png.b64', 'chanel-no5.png'],
  ['coco-mademoiselle.png.b64', 'coco-mademoiselle.png'],
  ['miss-dior.png.b64', 'miss-dior.png'],
  ['eternity-for-women.png.b64', 'eternity-for-women.png'],
  ['beige.webp.b64', 'beige.webp'],
  ['bokeh.jpg.b64', 'bokeh.jpg'],
  ['dark.webp.b64', 'dark.webp'],
  ['goldcap.webp.b64', 'goldcap.webp'],
  ['hero.jpg.b64', 'hero.jpg'],
  ['oud.webp.b64', 'oud.webp'],
  ['rose.jpg.b64', 'rose.jpg'],
  ['rosegold.webp.b64', 'rosegold.webp'],
  ['sparkle.jpg.b64', 'sparkle.jpg'],
  ['spotlight.webp.b64', 'spotlight.webp'],
  ['tall.webp.b64', 'tall.webp'],
  ['uncapped.webp.b64', 'uncapped.webp'],
];

const srcDir = path.join(__dirname, 'photos');
const outDir = path.join(__dirname, '..', 'public', 'images');
fs.mkdirSync(outDir, { recursive: true });

for (const [b64Name, outName] of files) {
  const b64 = fs.readFileSync(path.join(srcDir, b64Name), 'utf8').trim();
  fs.writeFileSync(path.join(outDir, outName), Buffer.from(b64, 'base64'));
  console.log(`photo: wrote public/images/${outName}`);
}
