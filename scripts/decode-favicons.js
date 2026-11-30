// Decodes the FI monogram favicon images (stored as base64 text in
// scripts/favicons/, because the GitHub connector only pushes UTF-8
// files) back into real binary files in public/ before the React
// build copies public/ into the build output. Uses only Node
// built-ins — no new dependencies. Safe to run repeatedly.
const fs = require('fs');
const path = require('path');

const files = [
  ['favicon.ico.b64', 'favicon.ico'],
  ['favicon.png.b64', 'favicon.png'],
  ['logo192.png.b64', 'logo192.png'],
  ['logo512.png.b64', 'logo512.png'],
  ['apple-touch-icon.png.b64', 'apple-touch-icon.png'],
  // PWA install icons — all derived from the user-chosen Design 1 favicon
  // (gold foil FI monogram in a thin gold ring on black).
  ['icon-192.png.b64', 'icon-192.png'],
  ['icon-512.png.b64', 'icon-512.png'],
  ['icon-maskable-512.png.b64', 'icon-maskable-512.png'],
];

const srcDir = path.join(__dirname, 'favicons');
const outDir = path.join(__dirname, '..', 'public');

for (const [b64Name, outName] of files) {
  const b64 = fs.readFileSync(path.join(srcDir, b64Name), 'utf8').trim();
  fs.writeFileSync(path.join(outDir, outName), Buffer.from(b64, 'base64'));
  console.log(`favicon: wrote public/${outName}`);
}
