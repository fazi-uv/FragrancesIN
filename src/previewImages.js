// The five real products (ids 1-5) show the owner's original photos,
// used exactly as sent — no restyling, except a background change the
// owner asked for on Armani Code and Eternity. Ids 6-10 keep the approved
// Liquid Glass preview photos. A product's own image (set in admin)
// always wins; otherwise the preview photo for that id is shown.
export const PREVIEW_IMAGES = {
  1: '/images/armani-code.png', 2: '/images/chanel-no5.png', 3: '/images/miss-dior.png',
  4: '/images/coco-mademoiselle.png', 5: '/images/eternity-for-women.png', 6: '/images/goldcap.webp',
  7: '/images/beige.webp', 8: '/images/rose.jpg', 9: '/images/rosegold.webp',
  10: '/images/uncapped.webp',
};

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
