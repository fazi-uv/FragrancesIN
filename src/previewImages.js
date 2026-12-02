// The five real products (ids 1-5) show the owner's original photos,
// used exactly as sent — no restyling, except a background change the
// owner asked for on Armani Code and Eternity. Ids 6-10 keep the approved
// Liquid Glass preview photos. A product's own image (set in admin)
// always wins; otherwise the preview photo for that id is shown.
export const PREVIEW_IMAGES = {
  1: '/images/armani-code.png', 2: '/images/chanel-no5.png', 3: '/images/miss-dior.png',
  4: '/images/coco-mademoiselle.png', 5: '/images/eternity-for-women.png', 6: '/images/dior-sauvage.webp',
  7: '/images/versace-eros.webp', 8: '/images/armani-swyi.webp', 9: '/images/lancome-lveb.webp',
  10: '/images/ysl-libre.webp',
};

// The four Shop-by-Collection photos, shipped with the site (see
// scripts/decode-photos.js). The admin uploads for these collections
// were stored as '/uploads/…' on Render's free disk and were lost
// when Render restarted, so a stored '/uploads/…' image is dead —
// the matching shipped photo is shown instead. A pasted http(s)
// link always wins, so a collection image set by link still shows.
export const COLLECTION_IMAGES = {
  1: '/images/collections/media-generation-best-sellers-collection-0-2fd4f7c9-b1bd-4a06-9ae0-073e209134a9.webp',
  2: '/images/collections/media-generation-new-arrivals-collection-0-20cafa87-9a11-4b6d-be2d-82f9a9407b49.webp',
  3: '/images/collections/media-generation-luxury-collection-0-5f045f6c-e2ef-4f10-9650-0fb0f9e6203f.webp',
  4: '/images/collections/media-generation-signature-collection-0-2d769b6b-4975-4369-b25a-1bde06c50fb0.webp',
};

// Full image URL for a collection: a pasted http(s) link first, then
// the shipped photo for a dead '/uploads/…' file (or for a
// collection with no image stored), then a repo-hosted '/images/…'
// path as-is (the admin's imgSrc would otherwise prefix it with the
// backend URL, where those files do not exist), otherwise the stored
// value resolved through resolveImage like before.
export function collectionPhoto(c, resolveImage) {
  if (!c) return '';
  if (c.image && c.image.startsWith('http')) return c.image;
  if (!c.image || c.image.startsWith('/uploads/')) return COLLECTION_IMAGES[c.id] || '';
  if (c.image.startsWith('/images/')) return c.image;
  return resolveImage ? resolveImage(c.image) : c.image;
}

// Full image URL for a product: its own image first (resolved through
// resolveImage, e.g. the backend API prefix for uploads), otherwise
// its approved preview photo, otherwise '' (shade-bottle fallback).
// The shop (App.js), the Theme editor preview (Admin.js) and the
// AI sections (CustomSections.js) all use this one rule, so the
// editor preview shows exactly what the live shop shows. Before
// this, the preview read p.image directly, so with the stored
// products having no image it showed the old flat shade bottles
// while the shop showed the photos.
export function productPhoto(p, resolveImage) {
  if (!p) return '';
  if (p.image) return resolveImage ? resolveImage(p.image) : p.image;
  return PREVIEW_IMAGES[p.id] || '';
}
