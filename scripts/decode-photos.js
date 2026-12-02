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
  // Products 6-10 (Amazon picks, regenerated 2 Dec 2026 — bottle
  // unchanged, background redesigned to the store's luxury golden
  // look). Shipped as base64 like the other product photos.
  ['dior-sauvage.webp.b64', 'dior-sauvage.webp'],
  ['versace-eros.webp.b64', 'versace-eros.webp'],
  ['armani-swyi.webp.b64', 'armani-swyi.webp'],
  ['lancome-lveb.webp.b64', 'lancome-lveb.webp'],
  ['ysl-libre.webp.b64', 'ysl-libre.webp'],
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
  // Shop-by-Collection photos (generated 1 Dec 2026). The admin
  // uploads for these collections lived on Render's free disk and
  // were lost on a restart, so the photos now ship with the site
  // like the product photos above, decoded into
  // public/images/collections/ at build time.
  ['media-generation-best-sellers-collection-0-2fd4f7c9-b1bd-4a06-9ae0-073e209134a9.webp.b64', 'collections/media-generation-best-sellers-collection-0-2fd4f7c9-b1bd-4a06-9ae0-073e209134a9.webp'],
  ['media-generation-new-arrivals-collection-0-20cafa87-9a11-4b6d-be2d-82f9a9407b49.webp.b64', 'collections/media-generation-new-arrivals-collection-0-20cafa87-9a11-4b6d-be2d-82f9a9407b49.webp'],
  ['media-generation-luxury-collection-0-5f045f6c-e2ef-4f10-9650-0fb0f9e6203f.webp.b64', 'collections/media-generation-luxury-collection-0-5f045f6c-e2ef-4f10-9650-0fb0f9e6203f.webp'],
  ['media-generation-signature-collection-0-2d769b6b-4975-4369-b25a-1bde06c50fb0.webp.b64', 'collections/media-generation-signature-collection-0-2d769b6b-4975-4369-b25a-1bde06c50fb0.webp'],
];

const srcDir = path.join(__dirname, 'photos');
const outDir = path.join(__dirname, '..', 'public', 'images');
fs.mkdirSync(outDir, { recursive: true });

for (const [b64Name, outName] of files) {
  const b64 = fs.readFileSync(path.join(srcDir, b64Name), 'utf8').trim();
  const outPath = path.join(outDir, outName);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
  console.log(`photo: wrote public/images/${outName}`);
}
