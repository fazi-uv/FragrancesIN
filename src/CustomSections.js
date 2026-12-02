import React, { useState } from 'react';
import { productPhoto } from './previewImages';

// AI sections — the blocks "Add with AI" creates in the Theme editor.
// They live in the theme (theme.customSections) so Save Theme persists
// them and Reset to Defaults removes them. The shop (App.js) and the
// admin Theme preview (Admin.js) render them with this same component,
// so what the owner sees in the preview is what goes live.
//
// Section shape:
//   { id, type, after, heading, text, buttonText, buttonLink,
//     bg, textColor, headingSize, headingColor, collection, count,
//     endsInDays, items: [{title, sub}],
//     hiddenProductIds: [productId, ...] }
// `hiddenProductIds` hides products from just this section (the
// "products" type) — the products stay in All Products and in every
// other section. `after` is the anchor — the built-in section this
// block follows:
// top (after header), hero, trust, best, shop, story, subscribe,
// footer (before the footer).
export const AI_ANCHORS = [
  { key: 'top', label: 'Top of page (after header)' },
  { key: 'hero', label: 'After hero' },
  { key: 'trust', label: 'After trust strip' },
  { key: 'best', label: 'After Best Sellers' },
  { key: 'shop', label: 'After the shop grid' },
  { key: 'story', label: 'After story' },
  { key: 'subscribe', label: 'After subscribe' },
  { key: 'footer', label: 'Before footer' },
];
export const SECTION_TYPES = ['banner', 'text', 'products', 'trust', 'testimonials', 'countdown', 'newsletter'];

export function newSectionId() {
  return `cs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
// Keep only well-formed sections from a saved theme — a bad entry
// from an old save or a bad AI reply never breaks the shop.
export function normalizeSections(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(s => s && typeof s === 'object' && SECTION_TYPES.includes(s.type) && typeof s.id === 'string' && s.id).map(s => ({
    id: s.id,
    type: s.type,
    after: AI_ANCHORS.some(a => a.key === s.after) ? s.after : 'hero',
    heading: typeof s.heading === 'string' ? s.heading : '',
    text: typeof s.text === 'string' ? s.text : '',
    buttonText: typeof s.buttonText === 'string' ? s.buttonText : '',
    buttonLink: typeof s.buttonLink === 'string' ? s.buttonLink : '#shop',
    bg: typeof s.bg === 'string' ? s.bg : '',
    textColor: typeof s.textColor === 'string' ? s.textColor : '',
    headingSize: s.headingSize === 'large' ? 'large' : 'normal',
    headingColor: typeof s.headingColor === 'string' ? s.headingColor : '',
    collection: typeof s.collection === 'string' ? s.collection : '',
    count: Math.min(8, Math.max(1, Number(s.count) || 4)),
    endsInDays: Math.min(30, Math.max(1, Number(s.endsInDays) || 3)),
    endsAt: typeof s.endsAt === 'string' ? s.endsAt : '',
    hiddenProductIds: Array.isArray(s.hiddenProductIds) ? s.hiddenProductIds.filter(id => typeof id === 'number') : [],
    items: Array.isArray(s.items) ? s.items.slice(0, 4).map(it => ({
      title: typeof it.title === 'string' ? it.title : '',
      sub: typeof it.sub === 'string' ? it.sub : '',
    })) : [],
  }));
}

function headingStyle(section) {
  const style = {};
  if (section.headingSize === 'large') style.fontSize = '44px';
  if (section.headingColor) style.color = section.headingColor;
  return style;
}
// One product card — the same markup and classes as the shop's own
// cards, so an AI product grid looks exactly like the rest of the shop.
// `onRemove` (Theme editor only) hides this product from just this
// section — it stays in All Products and every other section.
function ProductCard({ p, imgSrc, onOpen, onAdd, previewOnly, onRemove }) {
  // Same photo rule as the shop and the Theme editor preview: the
  // product's own image first, otherwise its approved preview photo
  // (the stored products have no image yet, so without this the AI
  // sections showed the old flat shade bottles).
  const photo = productPhoto(p, imgSrc);
  return (
    <article className="fi-card" onClick={onOpen ? () => onOpen(p) : undefined}>
      {onRemove && (
        <button type="button" className="fi-card-remove" title={`Remove ${p.name} from this section`} aria-label={`Remove ${p.name} from this section`} onClick={(e) => { e.stopPropagation(); onRemove(p); }}>✕</button>
      )}
      {photo ? (
        <div className="fi-photo"><img src={photo} alt={p.name} />{p.tag && <em>{p.tag}</em>}</div>
      ) : (
        <div className="fi-bottle" style={{ background: p.shade }}><span>FI</span>{p.tag && <em>{p.tag}</em>}</div>
      )}
      <h3>{p.name}</h3>
      <p>{p.notes}</p>
      <div className="fi-row">
        <strong>${p.price}</strong>
        {(p.stock ?? 0) <= 0 ? (
          <span className="fi-oos">Out of Stock</span>
        ) : (
          <button
            type="button"
            title={previewOnly ? 'Preview only — does not add to the bag' : 'Add to bag'}
            onClick={onAdd ? (e) => { e.stopPropagation(); onAdd(p); } : undefined}
          >Add to bag</button>
        )}
      </div>
    </article>
  );
}

function CountdownText({ section }) {
  const target = section.endsAt ? new Date(section.endsAt) : null;
  const now = Date.now();
  const diff = target && !Number.isNaN(target.getTime()) ? target.getTime() - now : section.endsInDays * 24 * 60 * 60 * 1000;
  if (diff <= 0) return 'Offer ended';
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const mins = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  return days > 0 ? `Ends in ${days}d ${hours}h` : `Ends in ${hours}h ${mins}m`;
}

function NewsletterForm({ section, colors }) {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  return (
    <form className="fi-subscribe-form" onSubmit={e => { e.preventDefault(); if (email.includes('@')) setDone(true); }}>
      {done ? (
        <p className="fi-note">Thank you — you are on the list.</p>
      ) : (
        <>
          <input type="email" placeholder="Your email address" value={email} onChange={e => setEmail(e.target.value)} aria-label="Email address" />
          <button type="submit" style={colors && colors.button ? { background: colors.button } : undefined}>SUBSCRIBE</button>
        </>
      )}
    </form>
  );
}

// One AI section. In the admin preview `editable` makes it clickable
// (opens the same anchored editor as the built-in elements, with an
// "Edit with AI" option); on the live shop it is plain content.
// `onDelete` (Theme editor only) shows a Delete button on the section;
// `onRemoveProduct` (Theme editor only) shows a × on each product card
// in a "products" section to hide that product from just this section.
export function CustomSection({ section, products, imgSrc, colors, editable, selectedId, onPick, onOpen, onAdd, previewOnly, onDelete, onRemoveProduct }) {
  const visible = (products || []).filter(p => p.status !== 'Disabled');
  // Products hidden from just this section (its hiddenProductIds list).
  // They stay available everywhere else, and the grid backfills from
  // the remaining products so it still shows `count` cards.
  const hidden = Array.isArray(section.hiddenProductIds) ? section.hiddenProductIds : [];
  const pool = visible.filter(p => !hidden.includes(p.id));
  const gridProducts = section.collection
    ? pool.filter(p => (p.collection || '') === section.collection).slice(0, section.count)
    : pool.slice(0, section.count);
  // Visible Delete button in the Theme editor only — the live shop
  // never gets it (editable is false there, and no onDelete is passed).
  const deleteBtn = editable && onDelete ? (
    <button type="button" className="fi-ai-delete-btn" title="Delete this section" aria-label={`Delete section ${section.heading || section.type}`} onClick={(e) => { e.stopPropagation(); onDelete(section); }}>✕ Delete section</button>
  ) : null;
  const wrapProps = editable ? {
    onClick: (e) => { e.stopPropagation(); onPick(section, e); },
    'data-edit': `section:${section.id}`,
    title: 'Click to edit this AI section',
    style: selectedId === section.id ? { outline: '3px solid #7c3aed', outlineOffset: '3px', borderRadius: '4px' } : undefined,
  } : {};
  const sectionStyle = {};
  if (section.bg) sectionStyle.background = section.bg;
  if (section.textColor) sectionStyle.color = section.textColor;

  if (section.type === 'products') {
    return (
      <section className="fi-best fi-ai-section" {...wrapProps}>
        {deleteBtn}
        {section.heading && <h2 style={headingStyle(section)}>{section.heading}</h2>}
        {section.text && <p className="fi-sub fi-ai-sub">{section.text}</p>}
        <div className="fi-grid">
          {gridProducts.map(p => (
            <ProductCard key={p.id} p={p} imgSrc={imgSrc} onOpen={onOpen} onAdd={onAdd} previewOnly={previewOnly} onRemove={editable && onRemoveProduct ? (prod) => onRemoveProduct(section, prod) : undefined} />
          ))}
        </div>
        {gridProducts.length === 0 && <p className="fi-empty">No products in this collection yet — add some in All Products.</p>}
      </section>
    );
  }
  if (section.type === 'trust') {
    const icons = ['\uD83D\uDE9A', '\u2713', '\u25C6', '\u21BB'];
    return (
      <section className="fi-trust fi-ai-section" aria-label="Why shop with us" {...wrapProps}>
        {deleteBtn}
        {section.items.map((t, i) => (
          <div key={i}><span className="fi-trust-ic">{icons[i] || '\u2713'}</span><strong>{t.title}</strong><span>{t.sub}</span></div>
        ))}
      </section>
    );
  }
  if (section.type === 'testimonials') {
    return (
      <section className="fi-ai-testimonials fi-ai-section" style={sectionStyle} {...wrapProps}>
        {deleteBtn}
        {section.heading && <h2 style={headingStyle(section)}>{section.heading}</h2>}
        <div className="fi-ai-quotes">
          {section.items.map((t, i) => (
            <blockquote key={i}><p>{t.title}</p><cite>{t.sub}</cite></blockquote>
          ))}
        </div>
      </section>
    );
  }
  if (section.type === 'countdown') {
    return (
      <section className="fi-ai-banner fi-ai-section" style={{ background: section.bg || '#3a0f14', color: section.textColor || '#f6efe6' }} {...wrapProps}>
        {deleteBtn}
        {section.heading && <h2 style={headingStyle(section)}>{section.heading}</h2>}
        {section.text && <p>{section.text}</p>}
        <p className="fi-ai-countdown"><strong>{CountdownText({ section })}</strong></p>
        {section.buttonText && <a className="fi-cta" href={section.buttonLink || '#shop'}>{section.buttonText}</a>}
      </section>
    );
  }
  if (section.type === 'newsletter') {
    return (
      <section className="fi-subscribe fi-ai-section" style={sectionStyle} {...wrapProps}>
        {deleteBtn}
        <div>
          <p className="fi-eyebrow">STAY IN TOUCH</p>
          {section.heading && <h2 style={headingStyle(section)}>{section.heading}</h2>}
          {section.text && <p>{section.text}</p>}
        </div>
        <NewsletterForm section={section} colors={colors} />
      </section>
    );
  }
  if (section.type === 'banner') {
    return (
      <section className="fi-ai-banner fi-ai-section" style={{ background: section.bg || '#3a0f14', color: section.textColor || '#f6efe6' }} {...wrapProps}>
        {deleteBtn}
        {section.heading && <h2 style={headingStyle(section)}>{section.heading}</h2>}
        {section.text && <p>{section.text}</p>}
        {section.buttonText && <a className="fi-cta" href={section.buttonLink || '#shop'}>{section.buttonText}</a>}
      </section>
    );
  }
  // text
  return (
    <section className="fi-ai-text fi-ai-section" style={sectionStyle} {...wrapProps}>
      {deleteBtn}
      {section.heading && <h2 style={headingStyle(section)}>{section.heading}</h2>}
      {section.text && <p>{section.text}</p>}
    </section>
  );
}

// All AI sections anchored after `after`, in saved order.
export function CustomSectionsAt({ sections, after, ...rest }) {
  const list = (sections || []).filter(s => s.after === after);
  if (!list.length) return null;
  return (
    <>
      {list.map(s => <CustomSection key={s.id} section={s} {...rest} />)}
    </>
  );
}
