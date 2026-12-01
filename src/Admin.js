import React, { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeSections, newSectionId, CustomSectionsAt, AI_ANCHORS } from './CustomSections';
import { productPhoto, collectionPhoto } from './previewImages';

const API_URL = process.env.REACT_APP_API_URL || 'https://fragrancesin.onrender.com';
// Admin password: set REACT_APP_ADMIN_PASSWORD in Vercel and
// ADMIN_PASSWORD in Render to the same value to change it permanently.
// There is NO default password in the code — if neither is set,
// no password will log in. A password changed in Settings is stored
// on the backend and works alongside that env password (see server/index.js).
const ADMIN_PASSWORD = process.env.REACT_APP_ADMIN_PASSWORD || '';
const ADMIN_EMAIL = 'rajputfaraz086@gmail.com';

const DEFAULT_THEME = {
  heroHeadline: 'Fragrance',
  heroHeadlineEm: 'that stays with you',
  heroSubtext: "Discover a curated collection of the world's finest perfumes.",
  heroButtonText: 'EXPLORE COLLECTION \u2192',
  heroImage: '',
  trust: [
    { title: 'FREE SHIPPING', sub: 'on orders over $50' },
    { title: '100% AUTHENTIC', sub: 'products' },
    { title: 'PREMIUM QUALITY', sub: 'fragrances' },
    { title: 'EASY RETURNS', sub: 'within 14 days' },
  ],
  bestHeading: 'BEST SELLERS',
  storyHeading: 'More than a fragrance.',
  storyText: 'A curated space for those who appreciate beauty in the details, elegance in simplicity, and luxury in every moment.',
  storyImage: '',
  subscribeEyebrow: 'STAY IN TOUCH',
  subscribeHeading: 'Be the first to know about new arrivals and exclusive offers.',
  colors: { primary: '#3a0f14', cream: '#f6efe6', gold: '#c9a86a', button: '#3a0f14' },
  footerText: '\u00a9 2026 Fragrances In. All rights reserved.',
  topbarText: 'FREE SHIPPING ON ORDERS OVER $50',
  logoText: 'FRAGRANCES IN',
  headerBg: '#0c0906',
  heroHeadingSize: 'normal',
  heroHeadingColor: '',
  customSections: [],
  // Products hidden from the built-in Best Sellers grid only — they
  // stay in All Products, the shop grid and every AI section.
  hiddenBestIds: [],
  menu: [
    { label: 'Home', href: '#top' },
    { label: 'Shop', href: '#shop' },
    { label: 'Collection', href: '#collection' },
    { label: 'About', href: '#about' },
    { label: 'Verify Product', href: '#verify' },
    { label: 'Contact Us', href: '#contact' },
  ],
};
function mergeTheme(data) {
  const d = data && typeof data === 'object' ? data : {};
  const menuList = Array.isArray(d.menu)
    ? d.menu.filter(m => m && typeof m.label === 'string' && m.label.trim() && typeof m.href === 'string' && m.href.trim())
      .map(m => ({ label: m.label.trim(), href: m.href.trim() }))
    : [];
  return {
    ...DEFAULT_THEME,
    ...d,
    colors: { ...DEFAULT_THEME.colors, ...(d.colors || {}) },
    trust: Array.isArray(d.trust) && d.trust.length === 4 ? d.trust : DEFAULT_THEME.trust,
    topbarText: typeof d.topbarText === 'string' && d.topbarText.trim() ? d.topbarText : DEFAULT_THEME.topbarText,
    logoText: typeof d.logoText === 'string' && d.logoText.trim() ? d.logoText : DEFAULT_THEME.logoText,
    // '#ffffff' was the old white-header default, saved automatically
    // with the theme — never a deliberate pick. The approved Liquid
    // Glass preview has a dark glass header (#0c0906), so a saved white
    // falls back to the preview dark instead of washing the pill out.
    headerBg: (() => {
      const v = typeof d.headerBg === 'string' ? d.headerBg.trim() : '';
      if (!v || v.toLowerCase() === '#ffffff' || v.toLowerCase() === '#fff') return DEFAULT_THEME.headerBg;
      return v;
    })(),
    heroHeadingSize: d.heroHeadingSize === 'large' ? 'large' : 'normal',
    heroHeadingColor: typeof d.heroHeadingColor === 'string' ? d.heroHeadingColor : '',
    customSections: normalizeSections(d.customSections),
    // A saved menu is respected even when it is empty — falling back
    // to the defaults here used to resurrect menu items the owner had
    // removed. Only a missing/non-array menu gets the defaults.
    menu: Array.isArray(d.menu) ? menuList : DEFAULT_THEME.menu,
    hiddenBestIds: Array.isArray(d.hiddenBestIds) ? d.hiddenBestIds.filter(id => typeof id === 'number') : [],
  };
}


function imgSrc(image) {
  if (!image) return '';
  return image.startsWith('http') ? image : `${API_URL}${image}`;
}
// Instant image preview for the product / collection forms: shows the
// image right in the form the moment it is picked or pasted, before
// anything is saved — so the owner sees exactly which image is going
// on the product. A broken/unreachable link shows a clear message
// instead of a broken-image icon.
function ImagePreview({ src, error, onError, label, note }) {
  return (
    <div className="fi-img-preview">
      <span className="fi-img-preview-label">{label}</span>
      {note ? <span className="fi-img-preview-note">{note}</span> : null}
      {!src ? (
        <p className="fi-img-preview-empty">No image yet — upload a file or paste an image link above.</p>
      ) : error ? (
        <p className="fi-img-preview-error">This image could not be loaded — check the link and try again.</p>
      ) : (
        <img src={src} alt="Product preview" onError={onError} />
      )}
    </div>
  );
}
function norm(p) {
  return { ...p, status: p.status === 'Disabled' ? 'Disabled' : 'Available', stock: p.stock === undefined || p.stock === null || p.stock === '' ? 0 : Math.max(0, Number(p.stock) || 0), category: p.category || '', serial: p.serial || '', collection: p.collection || '' };
}
// Order statuses. Older orders were stored with status 'new' —
// those show as Pending, so nothing already saved looks status-less.
const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const ORDER_STATUS_NOTES = {
  Pending: 'Needs processing',
  Processing: 'Being prepared for shipping',
  Shipped: 'On its way to the customer',
  Delivered: 'Delivered to the customer',
  Cancelled: 'Order cancelled',
};
function orderStatus(o) {
  return ORDER_STATUSES.includes(o && o.status) ? o.status : 'Pending';
}
// The unique human-readable order code (FI-YYYYMMDD-NNNN) shown
// everywhere in the admin. Orders saved before codes existed fall
// back to the old "#<id>" display.
function orderCode(o) {
  return o && o.orderCode ? o.orderCode : `#${o && o.id}`;
}
// Escape text for the print windows (label / invoice).
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// Password field with a show/hide (eye) toggle. Each instance keeps its
// own toggle state, so login and each Change Password field toggle
// independently. Default is hidden (type=password).
function PwField({ value, onChange, placeholder, autoComplete, label, autoFocus }) {
  const [show, setShow] = useState(false);
  return (
    <div className="fi-pw-wrap">
      <input type={show ? 'text' : 'password'} placeholder={placeholder} value={value} onChange={onChange} autoComplete={autoComplete} aria-label={label || placeholder} autoFocus={autoFocus} />
      <button type="button" className="fi-pw-toggle" onClick={() => setShow(v => !v)} aria-label={show ? `Hide ${label || placeholder}` : `Show ${label || placeholder}`} aria-pressed={show} title={show ? 'Hide password' : 'Show password'}>
        {show ? '\u{1F648} Hide' : '\u{1F441} Show'}
      </button>
    </div>
  );
}

const EMPTY_FORM = { id: null, name: '', price: '', notes: '', tag: '', shade: '#111111', image: '', description: '', stock: '', category: '', status: 'Available', serial: '', collection: '' };

// Starter collections, used until the backend answers — the same four
// the backend seeds in server/data/collections.json.
const DEFAULT_COLLECTIONS = [
  { id: 1, name: 'Best Sellers', description: 'Our most-loved fragrances, chosen by customers.', image: '' },
  { id: 2, name: 'New Arrivals', description: 'The latest additions to the collection.', image: '' },
  { id: 3, name: 'Luxury', description: 'Our most premium, indulgent fragrances.', image: '' },
  { id: 4, name: 'Signature', description: 'The signature Fragrances In scents.', image: '' },
];
const EMPTY_COLLECTION = { id: null, name: '', description: '', image: '' };

const PREVIEW_ICONS = ['\uD83D\uDE9A', '\u2713', '\u25C6', '\u21BB'];
// Live homepage preview for the Theme Editor — and the editor itself.
// Click-to-edit: in the admin Theme tab every text and image in this
// preview is clickable. Clicking one opens a small editor panel anchored
// to that element (no side bar); typing there updates the draft theme
// instantly in the preview. Preview-only: its buttons and links do
// nothing (no navigation, nothing added to a bag).
function ThemePreview({ theme, products, editable, selected, onPick, onAiAdd, onPickSection, selectedSectionId, onDeleteSection, onRemoveProduct, onRemoveBest }) {
  const visible = (products || []).filter(p => p.status !== 'Disabled');
  const best = visible.filter(p => !(theme.hiddenBestIds || []).includes(p.id)).slice(0, 4);
  // Liquid Glass hero, same as the live storefront (App.js): the id of
  // the fragrance featured in the glass bubble (null = first visible
  // product). Tapping a satellite bubble below the hero switches it;
  // preview-only, so nothing is added to a bag from here.
  const [featuredId, setFeaturedId] = useState(null);
  const featured = visible.find(p => p.id === featuredId) || visible[0] || null;
  // Same photo rule as the live shop: the featured product's own image,
  // otherwise its approved preview photo (see previewImages.js). The
  // stored products have no image yet, so reading featured.image
  // directly showed the old flat shade bottle here while the shop
  // showed the photo.
  const featuredPhoto = productPhoto(featured, imgSrc);
  const colors = theme.colors || {};
  // Props for a clickable, editable element. Spreads after className;
  // baseStyle (e.g. the header background colour) is kept, and the
  // blue outline is added on top when this element is selected.
  const pick = (key, baseStyle) => editable ? {
    onClick: (e) => { e.stopPropagation(); onPick(key, e); },
    'data-edit': key,
    title: 'Click to edit',
    style: { ...(baseStyle || {}), ...(selected === key ? { outline: '3px solid #2563eb', outlineOffset: '3px', borderRadius: '4px' } : {}) },
  } : {};
  // "Add with AI" gap between sections — edit mode only. Hovering a
  // gap shows the button; clicking it opens the small AI prompt box
  // anchored right there (no sidebar, no new tab).
  const aiZone = (anchor) => editable ? (
    <div className="fi-ai-zone" onClick={e => e.stopPropagation()}>
      <button type="button" className="fi-ai-add-btn" onClick={e => { e.stopPropagation(); onAiAdd(anchor, e); }} title="Add a section here with AI">✦ Add with AI</button>
    </div>
  ) : null;
  const aiSections = (anchor) => (
    <CustomSectionsAt sections={theme.customSections} after={anchor} products={products} imgSrc={imgSrc} colors={colors} editable={editable} selectedId={selectedSectionId} onPick={onPickSection} onDelete={onDeleteSection} onRemoveProduct={onRemoveProduct} previewOnly />
  );
  return (
    <div className="fi fi-theme-live" style={{ '--fi-primary': colors.primary, '--fi-cream': colors.cream, '--fi-gold': colors.gold, '--fi-button': colors.button }}>
      {/* The live storefront's scene backdrop (dark golden scene behind
          the glass panels, same as App.js) — without it the preview
          showed the glass over white, not the live Liquid Glass look. */}
      <div className="fi-theme-live-scene" aria-hidden="true">
        <div className="fi-scene-photo" style={{ backgroundImage: 'url(/images/hero.jpg)' }} />
        <div className="fi-scene-glow fi-scene-glow-a" />
        <div className="fi-scene-glow fi-scene-glow-b" />
        <div className="fi-scene-glow fi-scene-glow-c" />
        <div className="fi-scene-veil" />
        <div className="fi-scene-grain" />
      </div>
      <div className="fi-topbar" {...pick('topbar')}><span>{theme.topbarText}</span></div>
      <div className="fi-theme-live-head" {...pick('headerBg', { '--fi-header-bg': theme.headerBg })}>
        <span className="fi-theme-live-menu" {...pick('menu')}>{theme.menu.map(m => m.label).join('  ')}</span>
        <span className="fi-theme-live-logo" {...pick('logoText')}><span className="fi-mark">FI</span> <span className="fi-name">{theme.logoText}</span></span>
        <span className="fi-theme-live-bag">Bag</span>
      </div>
      {aiZone('top')}
      {aiSections('top')}
      <section className="fi-hero fi-hero-new" {...pick('colors')}>
        <div className="fi-hero-copy">
          <p className="fi-eyebrow">FRAGRANCES IN</p>
          <h1 className={theme.heroHeadingSize === 'large' ? 'fi-hero-large' : ''} {...pick('heroHeadline', theme.heroHeadingColor ? { color: theme.heroHeadingColor } : undefined)}>{theme.heroHeadline}<br /><em>{theme.heroHeadlineEm}</em></h1>
          <p className="fi-sub" {...pick('heroSubtext')}>{theme.heroSubtext}</p>
          <span className="fi-cta" {...pick('heroButtonText')}>{theme.heroButtonText}</span>
        </div>
        <div className="fi-hero-visual" {...pick('heroImage')}>
          <div className="fi-hero-bubble">
            {theme.heroImage ? (
              <img className="fi-hero-bubble-img" src={imgSrc(theme.heroImage)} alt="" />
            ) : featured && featuredPhoto ? (
              <img className="fi-hero-bubble-img" src={featuredPhoto} alt={featured.name} />
            ) : (
              <div className="fi-hero-bottle" style={{ background: featured ? featured.shade : '#111111' }}>
                <span className="fi-hero-cap" />
                <span className="fi-hero-label"><strong>FI</strong>FRAGRANCES IN</span>
              </div>
            )}
            <span className="fi-hero-bubble-dot fi-hero-bubble-dot-1" aria-hidden="true" />
            <span className="fi-hero-bubble-dot fi-hero-bubble-dot-2" aria-hidden="true" />
            <span className="fi-hero-bubble-dot fi-hero-bubble-dot-3" aria-hidden="true" />
            {featured && <span className="fi-hero-chip">{featured.name} · ${featured.price}</span>}
          </div>
          {visible.length > 1 && (
            <div className="fi-hero-sats" role="group" aria-label="Choose a fragrance to feature" onClick={e => e.stopPropagation()}>
              {visible.filter(p => !featured || p.id !== featured.id).slice(0, 4).map(p => {
                const src = productPhoto(p, imgSrc);
                return (
                <button key={p.id} type="button" className="fi-hero-sat" onClick={e => { e.stopPropagation(); setFeaturedId(p.id); }} aria-label={`Feature ${p.name}`} title={p.name}>
                  {src ? (
                    <img src={src} alt="" />
                  ) : (
                    <span style={{ background: p.shade }}>FI</span>
                  )}
                </button>
                );
              })}
            </div>
          )}
          {featured && (
            <button type="button" className="fi-hero-add" title="Preview only — does not add to the bag" onClick={e => e.stopPropagation()}>Add to bag — ${featured.price}</button>
          )}
        </div>
      </section>
      {aiZone('hero')}
      {aiSections('hero')}
      <section className="fi-trust" aria-label="Why shop with us">
        {theme.trust.map((t, i) => (
          <div key={i} {...pick(`trust:${i}`)}><span className="fi-trust-ic">{PREVIEW_ICONS[i] || '\u2713'}</span><strong>{t.title}</strong><span>{t.sub}</span></div>
        ))}
      </section>
      {aiZone('trust')}
      {aiSections('trust')}
      <section className="fi-best">
        <h2 {...pick('bestHeading')}>{theme.bestHeading}</h2>
        <div className="fi-grid">
          {best.map(p => {
            const src = productPhoto(p, imgSrc);
            return (
            <article key={p.id} className="fi-card" {...pick('product')}>
              {editable && onRemoveBest && (
                <button type="button" className="fi-card-remove" title={`Remove ${p.name} from Best Sellers`} aria-label={`Remove ${p.name} from Best Sellers`} onClick={(e) => { e.stopPropagation(); onRemoveBest(p); }}>✕</button>
              )}
              {src ? (
                <div className="fi-photo"><img src={src} alt={p.name} />{p.tag && <em>{p.tag}</em>}</div>
              ) : (
                <div className="fi-bottle" style={{ background: p.shade }}><span>FI</span>{p.tag && <em>{p.tag}</em>}</div>
              )}
              <h3>{p.name}</h3>
              <p>{p.notes}</p>
              <div className="fi-row"><strong>${p.price}</strong><button type="button" title="Preview only — does not add to the bag">Add to bag</button></div>
            </article>
            );
          })}
        </div>
      </section>
      {aiZone('best')}
      {aiSections('best')}
      <section className="fi-story">
        <div className="fi-story-copy" {...pick('colors')}>
          <p className="fi-eyebrow">FRAGRANCES IN</p>
          <h2 {...pick('storyHeading')}>{theme.storyHeading}</h2>
          <p {...pick('storyText')}>{theme.storyText}</p>
          <span className="fi-cta fi-cta-light">CONTACT US &rarr;</span>
        </div>
        <div className="fi-story-visual" aria-hidden="true" {...pick('storyImage')}>
          {theme.storyImage ? (
            <img className="fi-story-img" src={imgSrc(theme.storyImage)} alt="" />
          ) : (
            <>
              <span className="fi-hero-flower">&#10047;</span>
              <div className="fi-story-silk" />
            </>
          )}
        </div>
      </section>
      {aiZone('story')}
      {aiSections('story')}
      <section className="fi-subscribe">
        <div>
          <p className="fi-eyebrow" {...pick('subscribeEyebrow')}>{theme.subscribeEyebrow}</p>
          <h2 {...pick('subscribeHeading')}>{theme.subscribeHeading}</h2>
        </div>
        <form className="fi-subscribe-form" onSubmit={e => e.preventDefault()}>
          <input type="email" placeholder="Your email address" aria-label="Email address" />
          <button type="submit" {...pick('colors')}>SUBSCRIBE</button>
        </form>
      </section>
      {aiZone('subscribe')}
      {aiSections('subscribe')}
      {aiZone('footer')}
      {aiSections('footer')}
      <footer className="fi-footer fi-footer-new">
        <div className="fi-footer-top">
          <div className="fi-footer-brand"><span className="fi-mark">FI</span><span className="fi-name">FRAGRANCES IN</span></div>
          <nav className="fi-footer-nav"><span>Home</span><span>Shop</span><span>Collection</span><span>About</span><span>Verify Product</span><span>Contact Us</span></nav>
        </div>
        <div className="fi-footer-bottom"><span {...pick('footerText')}>{theme.footerText}</span><span>Privacy Policy &nbsp;|&nbsp; Terms of Service</span></div>
      </footer>
    </div>
  );
}

// Luxury admin panel, laid out like the reference screenshot:
// dark sidebar on the left, top bar with search / filters / Create
// Product, and a clean white products table (thumbnail + name, Status,
// Stock, Price). Only the admin can open it; the shop stays public.
export default function Admin({ onBack }) {
  const [authed, setAuthed] = useState(sessionStorage.getItem('fi-admin') === '1' || localStorage.getItem('fi-admin') === '1');
  const [pw, setPw] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [pwErr, setPwErr] = useState('');
  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [collections, setCollections] = useState(DEFAULT_COLLECTIONS);
  const [colForm, setColForm] = useState(EMPTY_COLLECTION);
  const [colMsg, setColMsg] = useState('');
  const [colFilter, setColFilter] = useState('All');
  const [colUploading, setColUploading] = useState(false);
  // Instant collection-image preview: local object URL of the file
  // just picked (shown while it uploads), and whether the link failed.
  const [colLocalPreview, setColLocalPreview] = useState('');
  const [colImgErr, setColImgErr] = useState(false);
  // Per-collection section image drafts: a pasted link (or uploaded
  // URL) for one collection, a local preview while its file uploads,
  // and whether that file is uploading. Plus which products are
  // mid-save when clicked in/out of a collection.
  const [colImgDraft, setColImgDraft] = useState({});
  const [colImgLocal, setColImgLocal] = useState({});
  const [colImgSaving, setColImgSaving] = useState({});
  const [colAssigning, setColAssigning] = useState([]);
  const [orders, setOrders] = useState([]);
  // USPS tracking number typed per order (courier is USPS for now).
  // The draft only becomes the saved number when Save is pressed.
  const [trackDraft, setTrackDraft] = useState({});
  const [trackSaving, setTrackSaving] = useState({});
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderSort, setOrderSort] = useState('Newest');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  // Instant product-image preview: a local object URL of the file just
  // picked (shown while it uploads), and whether the current link failed.
  const [localPreview, setLocalPreview] = useState('');
  const [imgErr, setImgErr] = useState(false);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState([]);
  // Product details, opened by clicking a product row: the expanded
  // panel edits the product right in the list (see openProductDetail).
  const [expandedId, setExpandedId] = useState(null);
  const [detailForm, setDetailForm] = useState(null);
  const [detailMsg, setDetailMsg] = useState('');
  const [detailSaving, setDetailSaving] = useState(false);
  // Whether the image link in the inline product-detail form failed.
  const [detailImgErr, setDetailImgErr] = useState(false);
  // Inline stock/price editing: which cell is being edited, its draft
  // value, and a flag so Escape cancels instead of saving on blur.
  const [cellEdit, setCellEdit] = useState(null);
  const [cellDraft, setCellDraft] = useState('');
  const cellCancel = useRef(false);
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState(ADMIN_EMAIL);
  const [forgotMsg, setForgotMsg] = useState('');
  const [resetToken, setResetToken] = useState(() => {
    const m = window.location.hash.match(/reset=([A-Za-z0-9]+)/);
    return m ? m[1] : '';
  });
  // A reset link can also be clicked while the admin panel is already
  // open (or while logged in with Remember me) — the hash changes
  // without remounting, so pick the token up then too. Without this
  // the reset form never appeared and the link looked broken.
  useEffect(() => {
    const pick = () => { const m = window.location.hash.match(/reset=([A-Za-z0-9]+)/); if (m) setResetToken(m[1]); };
    window.addEventListener('hashchange', pick);
    return () => window.removeEventListener('hashchange', pick);
  }, []);
  const [resetForm, setResetForm] = useState({ next: '', confirm: '' });
  const [themeForm, setThemeForm] = useState(DEFAULT_THEME);
  const [themeMsg, setThemeMsg] = useState('');
  const [themeSaving, setThemeSaving] = useState(false);
  // Click-to-edit: which preview element is being edited, and where its
  // small editor panel sits on screen (anchored to the clicked element).
  const [editPop, setEditPop] = useState(null);
  // "Add with AI" / "Edit with AI": the small prompt box anchored at
  // the gap or element the user clicked — same idea, no sidebar.
  // { anchor, targetKey, targetSectionId, x, y, prompt, busy, result, error }
  const [aiPop, setAiPop] = useState(null);
  const [resetMsg, setResetMsg] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const importRef = useRef(null);

  const headers = useCallback(() => ({ 'x-admin-password': sessionStorage.getItem('fi-admin-pw') || localStorage.getItem('fi-admin-pw') || ADMIN_PASSWORD }), []);

  const loadTheme = useCallback(() => {
    fetch(`${API_URL}/api/theme`).then(r => r.json()).then(d => setThemeForm(mergeTheme(d))).catch(() => {});
  }, []);
  const loadCollections = useCallback(() => {
    fetch(`${API_URL}/api/collections`).then(r => r.json()).then(d => Array.isArray(d) && d.length && setCollections(d)).catch(() => {});
  }, []);
  const load = useCallback(() => {
    fetch(`${API_URL}/api/products`).then(r => r.json()).then(d => Array.isArray(d) && setProducts(d.map(norm))).catch(() => {});
    fetch(`${API_URL}/api/orders`, { headers: headers() }).then(r => r.json()).then(d => Array.isArray(d) && setOrders(d)).catch(() => {});
  }, [headers]);
  useEffect(() => { if (authed) { load(); loadTheme(); loadCollections(); } }, [authed, load, loadTheme, loadCollections]);
  // Keep the orders list fresh while the admin panel is open, so the
  // sidebar notification (today/total counts) updates when a new order
  // arrives without a page reload. 30 seconds is light on the free
  // Render service and the orders payload is small.
  useEffect(() => {
    if (!authed) return undefined;
    const id = setInterval(() => { load(); }, 30000);
    return () => clearInterval(id);
  }, [authed, load]);

  // Remember me: when checked, the login survives closing the tab
  // (localStorage); when unchecked it lasts only for this tab
  // (sessionStorage, as before). Never stores anything but the
  // password the user just typed to log in.
  const storeAuth = (password) => {
    if (rememberMe) {
      localStorage.setItem('fi-admin', '1');
      localStorage.setItem('fi-admin-pw', password);
      sessionStorage.removeItem('fi-admin');
      sessionStorage.removeItem('fi-admin-pw');
    } else {
      sessionStorage.setItem('fi-admin', '1');
      sessionStorage.setItem('fi-admin-pw', password);
      localStorage.removeItem('fi-admin');
      localStorage.removeItem('fi-admin-pw');
    }
  };

  const login = async (e) => {
    e.preventDefault();
    setPwErr('');
    // Verify against the live backend first, so a password changed in
    // Settings works. Fall back to the env password if the backend
    // cannot be reached (Render free service asleep).
    try {
      const res = await fetch(`${API_URL}/api/orders`, { headers: { 'x-admin-password': pw } });
      if (res.ok) {
        storeAuth(pw);
        setAuthed(true);
        return;
      }
      if (res.status === 401) { setPwErr('Wrong password. Try again.'); return; }
    } catch {
      // Backend unreachable (Render asleep/slow) — the password was
      // never actually checked, so do not call it wrong. A password
      // set by reset link is only verifiable against the live
      // backend; calling it wrong here made a good reset look broken.
      // The env password still logs in offline, as before.
      if (pw === ADMIN_PASSWORD) {
        storeAuth(pw);
        setAuthed(true);
        return;
      }
      setPwErr('Could not reach the backend — Render may be waking up. Try again in a minute.');
      return;
    }
    if (pw === ADMIN_PASSWORD) {
      storeAuth(pw);
      setAuthed(true);
    } else setPwErr('Wrong password. Try again.');
  };
  const logout = () => { sessionStorage.removeItem('fi-admin'); sessionStorage.removeItem('fi-admin-pw'); localStorage.removeItem('fi-admin'); localStorage.removeItem('fi-admin-pw'); setAuthed(false); setPw(''); };

  // Change an order's status — saves immediately via PUT
  // /api/orders/:id. Updates the list straight away, and rolls back
  // if the save fails.
  const updateOrderStatus = async (order, status) => {
    const prev = orderStatus(order);
    if (status === prev) return;
    setOrders(list => list.map(o => (o.id === order.id ? { ...o, status } : o)));
    try {
      const res = await fetch(`${API_URL}/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('update failed');
      const updated = await res.json();
      setOrders(list => list.map(o => (o.id === order.id ? { ...o, status: orderStatus(updated) } : o)));
    } catch {
      setOrders(list => list.map(o => (o.id === order.id ? { ...o, status: prev } : o)));
      setMsg('Could not update the order status. Try again.');
    }
  };

  const cancelOrder = (order) => {
    const st = orderStatus(order);
    if (st === 'Cancelled' || st === 'Delivered') return;
    if (!window.confirm(`Cancel Order ${orderCode(order)}?`)) return;
    updateOrderStatus(order, 'Cancelled');
  };

  // Save a USPS tracking number on an order — the admin pastes the
  // tracking ID from the shipment, and the customer then tracks it
  // live on the #track page. Same optimistic-update + rollback
  // pattern as the status change above.
  const saveTracking = async (order) => {
    const value = String(trackDraft[order.id] ?? order.trackingNumber ?? '').trim();
    if (value === (order.trackingNumber || '')) return;
    setTrackSaving(s => ({ ...s, [order.id]: true }));
    setOrders(list => list.map(o => (o.id === order.id ? { ...o, trackingNumber: value, courier: value ? 'USPS' : '' } : o)));
    try {
      const res = await fetch(`${API_URL}/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackingNumber: value }),
      });
      if (!res.ok) throw new Error('save failed');
      const updated = await res.json();
      setOrders(list => list.map(o => (o.id === order.id ? { ...o, trackingNumber: updated.trackingNumber || '', courier: updated.courier || '' } : o)));
      setTrackDraft(d => ({ ...d, [order.id]: updated.trackingNumber || '' }));
      setMsg(`Tracking number saved for order ${orderCode(order)}.`);
    } catch {
      setOrders(list => list.map(o => (o.id === order.id ? { ...o, trackingNumber: order.trackingNumber || '', courier: order.courier || '' } : o)));
      setMsg('Could not save the tracking number. Try again.');
    } finally {
      setTrackSaving(s => ({ ...s, [order.id]: false }));
    }
  };

  // Download the currently shown orders as a CSV file.
  const exportOrdersCSV = () => {
    const rows = [['Order ID', 'Date', 'Customer', 'Email', 'Phone', 'Address', 'Postal Code', 'Items', 'Total', 'Payment', 'Status']];
    for (const o of visibleOrders) {
      rows.push([orderCode(o), new Date(o.createdAt).toLocaleString(), o.customer?.name || '', o.customer?.email || '', o.customer?.phone || '', o.customer?.address || '', o.customer?.postalCode || '', (o.items || []).map(i => `${i.name} x${i.qty || 1}`).join('; '), o.total, 'Cash on Delivery', orderStatus(o)]);
    }
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fragrances-in-orders.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // Print a document (shipping label / invoice) in a new window,
  // using only this order's real data. Shared professional print
  // styling: luxury Fragrances In branding, clean alignment, and
  // print-safe colours/margins so it prints cleanly on paper.
  const printDoc = (title, body) => {
    const w = window.open('', '_blank', 'width=700,height=800');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>${esc(title)}</title><style>
      *{box-sizing:border-box}
      @page{size:auto;margin:12mm}
      body{font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;padding:8px 4px;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .doc{max-width:620px;margin:0 auto}
      .brand{font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:6px;text-align:center;color:#111;margin:0}
      .brand-sub{font-size:11px;letter-spacing:4px;text-transform:uppercase;text-align:center;color:#a8853f;margin:6px 0 0}
      .rule{border:none;border-top:2px solid #a8853f;margin:14px 0}
      h1{font-size:16px;letter-spacing:2px;text-transform:uppercase;margin:0 0 4px}
      p{margin:4px 0;line-height:1.45}
      .meta{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;font-size:13px;color:#333}
      .sec{border:1px solid #ddd;border-radius:6px;padding:14px 16px;margin-top:14px}
      .sec h2{font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#a8853f;margin:0 0 10px}
      .row{display:flex;gap:12px;padding:3px 0;font-size:14px}
      .row .k{flex:0 0 130px;color:#666}
      .row .v{flex:1;font-weight:600;overflow-wrap:anywhere;word-break:break-word}
      table{width:100%;border-collapse:collapse;margin-top:14px;font-size:14px}
      td,th{border:1px solid #ddd;padding:8px;text-align:left}
      th{background:#f7f3ea}
      .total{font-size:16px;margin-top:14px}
      .note{font-size:12px;color:#555;text-align:center;margin-top:18px}
      @media print{body{padding:0}.sec{break-inside:avoid}table{break-inside:avoid}}
    </style></head><body><div class="doc">${body}</div></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };
  // One labelled row on the shipping label. A missing value shows
  // as "—" so the label always looks complete and professional.
  const labelRow = (k, v) => `<div class="row"><span class="k">${esc(k)}</span><span class="v">${esc(v && String(v).trim() ? v : '—')}</span></div>`;
  const printLabel = (o) => {
    const c = o.customer || {};
    const items = o.items || [];
    const rows = items.map(i => `<tr><td>${esc(i.name)}</td><td>${i.qty || 1}</td><td>$${i.price}</td><td>$${((Number(i.price) || 0) * (i.qty || 1)).toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="4">—</td></tr>';
    const total = Number(o.total) || 0;
    printDoc(`Shipping label — Order ${orderCode(o)}`, `
      <p class="brand">FRAGRANCES IN</p>
      <p class="brand-sub">Shipping Label</p>
      <hr class="rule">
      <div class="meta"><span><strong>Order ${esc(orderCode(o))}</strong></span><span>${esc(new Date(o.createdAt).toLocaleString())}</span><span>Payment: <strong>Cash on Delivery</strong></span></div>
      <div class="sec"><h2>Ship to</h2>
        ${labelRow('Name', c.name)}
        ${labelRow('Delivery address', c.address)}
        ${labelRow('City', c.city)}
        ${labelRow('Postal code', c.postalCode)}
        ${labelRow('Phone', c.phone)}
        ${labelRow('Email', c.email)}
      </div>
      <table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="total"><strong>Total: $${total.toFixed(2)}</strong> — Cash on Delivery. Please collect $${total.toFixed(2)} on delivery.</p>
      <p class="note">Thank you for shopping with Fragrances In · fragrancesin.vercel.app</p>`);
  };
  const printInvoice = (o) => {
    const c = o.customer || {};
    const rows = (o.items || []).map(i => `<tr><td>${esc(i.name)}</td><td>${i.qty || 1}</td><td>$${i.price}</td><td>$${(Number(i.price) || 0) * (i.qty || 1)}</td></tr>`).join('');
    printDoc(`Invoice — Order ${orderCode(o)}`, `<h1>Fragrances In — Invoice</h1><p><strong>Order ${esc(orderCode(o))}</strong> — ${esc(new Date(o.createdAt).toLocaleString())}</p><p><strong>Bill to:</strong> ${esc(c.name || '-')} — ${esc(c.email || '')} ${esc(c.phone || '')}<br>${esc(c.address || '')}${c.postalCode ? `, ${esc(c.postalCode)}` : ''}</p><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><p><strong>Total: $${o.total}</strong></p><p>Payment: Cash on Delivery — Status: ${esc(orderStatus(o))}</p>`);
  };

  // Drop the local (not yet saved) product-image preview, if any.
  const clearProductPreview = () => {
    setLocalPreview(prev => { if (prev) URL.revokeObjectURL(prev); return ''; });
    setImgErr(false);
  };
  // Drop the local (not yet saved) collection-image preview, if any.
  const clearCollectionPreview = () => {
    setColLocalPreview(prev => { if (prev) URL.revokeObjectURL(prev); return ''; });
    setColImgErr(false);
  };
  // Pick a product image file: show it instantly (local object URL)
  // while it uploads, so the owner sees exactly which image is going
  // on the product before saving. The saved URL replaces it on success.
  const pickProductImage = (file) => {
    if (!file) return;
    setImgErr(false);
    const url = URL.createObjectURL(file);
    setLocalPreview(prev => { if (prev) URL.revokeObjectURL(prev); return url; });
    uploadImage(file, url);
  };
  const uploadImage = async (file, previewUrl) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', headers: headers(), body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setForm(f => ({ ...f, image: data.url }));
      setImgErr(false);
      setMsg('Image uploaded — it will show on the product card.');
    } catch { setMsg('Image upload failed. Try a smaller JPG/PNG, or paste an image link below instead.'); }
    setUploading(false);
    // The picked file is no longer needed as a local preview — the
    // saved URL (or the error message) has taken over. Only clear the
    // preview this upload created, in case another file was picked meanwhile.
    if (previewUrl) setLocalPreview(prev => { if (prev === previewUrl) URL.revokeObjectURL(prev); return prev === previewUrl ? '' : prev; });
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    if (!form.name || form.price === '') { setMsg('Name and price are required.'); return; }
    setMsg('Saving…');
    const body = { name: form.name, price: Number(form.price), notes: form.notes, tag: form.tag, shade: form.shade, image: form.image, description: form.description, stock: form.stock === '' ? 0 : Number(form.stock), category: form.category, status: form.status, serial: form.serial, collection: form.collection };
    try {
      const isEdit = !!form.id;
      const res = await fetch(isEdit ? `${API_URL}/api/products/${form.id}` : `${API_URL}/api/products`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify(body),
      });
      if (res.status === 401) { setMsg('Not authorised — log out and log in again with the current password.'); return; }
      if (!res.ok) throw new Error('Save failed');
      const p = await res.json();
      setMsg(isEdit ? `"${p.name}" updated.` : `"${p.name}" is live on the shop now.`);
      setForm(EMPTY_FORM);
      clearProductPreview();
      load(); setTab('products');
    } catch { setMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const editProduct = (p) => {
    setForm({ id: p.id, name: p.name, price: String(p.price), notes: p.notes || '', tag: p.tag || '', shade: p.shade || '#111111', image: p.image || '', description: p.description || '', stock: String(p.stock ?? 0), category: p.category || '', status: p.status || 'Available', serial: p.serial || '', collection: p.collection || '' });
    setMsg('');
    clearProductPreview();
    setTab('add');
    window.scrollTo(0, 0);
  };

  const toggleStatus = async (p) => {
    const next = p.status === 'Disabled' ? 'Available' : 'Disabled';
    const res = await fetch(`${API_URL}/api/products/${p.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ status: next }) });
    if (!res.ok) { setMsg('Could not change status — try again.'); return; }
    setMsg(`"${p.name}" is now ${next}.`);
    load();
  };

  const deleteProduct = async (id, name) => {
    if (!window.confirm(`Delete "${name}" from the shop?`)) return;
    await fetch(`${API_URL}/api/products/${id}`, { method: 'DELETE', headers: headers() });
    setSelected(s => s.filter(x => x !== id));
    load();
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!window.confirm(`Delete ${selected.length} selected product(s)?`)) return;
    await Promise.all(selected.map(id => fetch(`${API_URL}/api/products/${id}`, { method: 'DELETE', headers: headers() })));
    setSelected([]);
    load();
  };

  // Click a product row to see and edit its details right in the list.
  // The panel is a copy of the product: saving PUTs the whole product
  // and updates the list in place; the list itself is never changed
  // optimistically, so a failed save leaves the old values on screen.
  const openProductDetail = (p) => {
    if (expandedId === p.id) { setExpandedId(null); setDetailForm(null); return; }
    setDetailForm({ id: p.id, name: p.name, price: String(p.price), notes: p.notes || '', tag: p.tag || '', shade: p.shade || '#111111', image: p.image || '', description: p.description || '', stock: String(p.stock ?? 0), category: p.category || '', status: p.status || 'Available', serial: p.serial || '', collection: p.collection || '' });
    setDetailMsg('');
    setDetailImgErr(false);
    setExpandedId(p.id);
  };
  const saveDetailProduct = async (e) => {
    e.preventDefault();
    if (!detailForm || !detailForm.name || detailForm.price === '') { setDetailMsg('Name and price are required.'); return; }
    const price = Number(detailForm.price);
    const stock = detailForm.stock === '' ? 0 : Number(detailForm.stock);
    if (Number.isNaN(price) || price < 0) { setDetailMsg('Price must be 0 or more.'); return; }
    if (!Number.isInteger(stock) || stock < 0) { setDetailMsg('Stock must be a whole number of 0 or more.'); return; }
    setDetailSaving(true);
    setDetailMsg('Saving…');
    const body = { name: detailForm.name, price, notes: detailForm.notes, tag: detailForm.tag, shade: detailForm.shade, image: detailForm.image, description: detailForm.description, stock, category: detailForm.category, status: detailForm.status, serial: detailForm.serial, collection: detailForm.collection };
    try {
      const res = await fetch(`${API_URL}/api/products/${detailForm.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify(body) });
      if (res.status === 401) { setDetailMsg('Not authorised — log out and log in again with the current password.'); setDetailSaving(false); return; }
      if (!res.ok) throw new Error('Save failed');
      const updated = await res.json();
      setProducts(list => list.map(x => x.id === updated.id ? norm(updated) : x));
      setDetailMsg(`"${updated.name}" updated.`);
    } catch { setDetailMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
    setDetailSaving(false);
  };

  // Inline stock / price editing in the table: click the value, type,
  // then press Enter or click away to save just that one field.
  // The list updates straight away and rolls back if the save fails.
  const commitInline = async (p, field) => {
    if (cellCancel.current) { cellCancel.current = false; setCellEdit(null); return; }
    const raw = cellDraft;
    setCellEdit(null);
    if (field === 'stock') {
      const v = Number(raw);
      if (raw === '' || !Number.isInteger(v) || v < 0) { setMsg('Stock must be a whole number of 0 or more.'); return; }
      if (v === (p.stock ?? 0)) return;
      const prev = p.stock ?? 0;
      setProducts(list => list.map(x => x.id === p.id ? { ...x, stock: v } : x));
      try {
        const res = await fetch(`${API_URL}/api/products/${p.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ stock: v }) });
        if (!res.ok) throw new Error('save failed');
        const updated = await res.json();
        setProducts(list => list.map(x => x.id === p.id ? norm(updated) : x));
        setMsg(`Stock for "${p.name}" is now ${v}.`);
      } catch {
        setProducts(list => list.map(x => x.id === p.id ? { ...x, stock: prev } : x));
        setMsg('Could not save the stock — try again.');
      }
      return;
    }
    const v = Number(raw);
    if (raw === '' || Number.isNaN(v) || v < 0) { setMsg('Price must be 0 or more.'); return; }
    if (v === Number(p.price)) return;
    const prev = Number(p.price);
    setProducts(list => list.map(x => x.id === p.id ? { ...x, price: v } : x));
    try {
      const res = await fetch(`${API_URL}/api/products/${p.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ price: v }) });
      if (!res.ok) throw new Error('save failed');
      const updated = await res.json();
      setProducts(list => list.map(x => x.id === p.id ? norm(updated) : x));
      setMsg(`Price for "${p.name}" is now $${v}.`);
    } catch {
      setProducts(list => list.map(x => x.id === p.id ? { ...x, price: prev } : x));
      setMsg('Could not save the price — try again.');
    }
  };

  // Collections — create / rename / edit / delete. A collection is a
  // named group of products: pick it on a product in Add/Edit Product
  // and the product shows under it in the shop. Renaming a collection
  // renames it on its products; deleting one leaves its products live
  // under "All" (the backend handles both).
  // Pick a collection image file: show it instantly (local object URL)
  // while it uploads, so the owner sees exactly which image is going
  // on the collection before saving. The saved URL replaces it.
  const pickCollectionImage = (file) => {
    if (!file) return;
    setColImgErr(false);
    const url = URL.createObjectURL(file);
    setColLocalPreview(prev => { if (prev) URL.revokeObjectURL(prev); return url; });
    uploadCollectionImage(file, url);
  };
  const uploadCollectionImage = async (file, previewUrl) => {
    if (!file) return;
    setColUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', headers: headers(), body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setColForm(f => ({ ...f, image: data.url }));
      setColImgErr(false);
      setColMsg('Image uploaded — press Save to apply it to the collection.');
    } catch { setColMsg('Image upload failed. Try a smaller JPG/PNG, or paste an image link below instead.'); }
    setColUploading(false);
    // The picked file is no longer needed as a local preview — the
    // saved URL (or the error message) has taken over. Only clear the
    // preview this upload created, in case another file was picked meanwhile.
    if (previewUrl) setColLocalPreview(prev => { if (prev === previewUrl) URL.revokeObjectURL(prev); return prev === previewUrl ? '' : prev; });
  };

  const saveCollection = async (e) => {
    e.preventDefault();
    if (!colForm.name.trim()) { setColMsg('Collection name is required.'); return; }
    setColMsg('Saving…');
    const body = { name: colForm.name.trim(), description: colForm.description, image: colForm.image };
    try {
      const isEdit = !!colForm.id;
      const res = await fetch(isEdit ? `${API_URL}/api/collections/${colForm.id}` : `${API_URL}/api/collections`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify(body),
      });
      if (res.status === 401) { setColMsg('Not authorised — log out and log in again with the current password.'); return; }
      if (res.status === 404) { setColMsg('Backend update is not live yet — Render is still deploying the new code. Wait a few minutes and try again.'); return; }
      if (!res.ok) throw new Error('Save failed');
      const c = await res.json();
      setColMsg(isEdit ? `"${c.name}" updated.` : `"${c.name}" collection created.`);
      setColForm(EMPTY_COLLECTION);
      clearCollectionPreview();
      loadCollections(); load();
    } catch { setColMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const editCollection = (c) => {
    setColForm({ id: c.id, name: c.name, description: c.description || '', image: c.image || '' });
    setColMsg('');
    clearCollectionPreview();
    window.scrollTo(0, 0);
  };

  const deleteCollection = async (c) => {
    const count = products.filter(p => (p.collection || '') === c.name).length;
    if (!window.confirm(`Delete the "${c.name}" collection?${count ? ` Its ${count} product(s) stay live in the shop, under "All".` : ''}`)) return;
    const res = await fetch(`${API_URL}/api/collections/${c.id}`, { method: 'DELETE', headers: headers() });
    if (!res.ok) { setColMsg('Could not delete the collection — try again.'); return; }
    setColMsg(`"${c.name}" collection deleted.`);
    if (colForm.id === c.id) { setColForm(EMPTY_COLLECTION); clearCollectionPreview(); }
    setColImgDraft(m => { const next = { ...m }; delete next[c.id]; return next; });
    setColImgLocal(m => { const next = { ...m }; if (next[c.id]) URL.revokeObjectURL(next[c.id]); delete next[c.id]; return next; });
    loadCollections(); load();
  };

  // Click a product into / out of a collection, right from the
  // collection section. Only the product's `collection` field changes —
  // name, price and everything else stay as they are. The list updates
  // straight away and rolls back if the save fails, so a failed save
  // never leaves the wrong products on screen.
  const assignProductToCollection = async (p, collectionName) => {
    const prev = p.collection || '';
    if (prev === collectionName) return;
    setColAssigning(ids => [...ids, p.id]);
    setProducts(list => list.map(x => x.id === p.id ? { ...x, collection: collectionName } : x));
    try {
      const res = await fetch(`${API_URL}/api/products/${p.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ collection: collectionName }) });
      if (res.status === 401) {
        setProducts(list => list.map(x => x.id === p.id ? { ...x, collection: prev } : x));
        setColMsg('Not authorised — log out and log in again with the current password.');
        setColAssigning(ids => ids.filter(id => id !== p.id));
        return;
      }
      if (!res.ok) throw new Error('Save failed');
      const updated = await res.json();
      setProducts(list => list.map(x => x.id === updated.id ? norm(updated) : x));
      setColMsg(collectionName ? `"${p.name}" added to "${collectionName}".` : `"${p.name}" removed from its collection.`);
    } catch {
      setProducts(list => list.map(x => x.id === p.id ? { ...x, collection: prev } : x));
      setColMsg('Could not save — try again.');
    }
    setColAssigning(ids => ids.filter(id => id !== p.id));
  };

  // Change a collection's image from inside its own section: upload a
  // file (shown instantly, then saved to the backend) or paste a link
  // and press Save image. Nothing else about the collection changes.
  const saveSectionCollectionImage = async (c, image) => {
    try {
      const res = await fetch(`${API_URL}/api/collections/${c.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ image }) });
      if (res.status === 401) { setColMsg('Not authorised — log out and log in again with the current password.'); return; }
      if (!res.ok) throw new Error('Save failed');
      const updated = await res.json();
      setCollections(list => list.map(x => String(x.id) === String(updated.id) ? updated : x));
      setColImgDraft(m => { const next = { ...m }; delete next[c.id]; return next; });
      setColMsg(`Image saved for "${c.name}".`);
    } catch { setColMsg('Could not save the image — try again.'); }
  };

  const pickSectionCollectionImage = async (c, file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setColImgLocal(m => ({ ...m, [c.id]: url }));
    setColImgSaving(m => ({ ...m, [c.id]: true }));
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', headers: headers(), body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      await saveSectionCollectionImage(c, data.url);
    } catch { setColMsg('Image upload failed. Try a smaller JPG/PNG, or paste an image link instead.'); }
    setColImgSaving(m => ({ ...m, [c.id]: false }));
    setColImgLocal(m => { const next = { ...m }; if (next[c.id]) URL.revokeObjectURL(next[c.id]); delete next[c.id]; return next; });
  };

  const exportCsv = () => {
    const rows = [['Name', 'Price', 'Category', 'Collection', 'Status', 'Stock', 'Serial', 'Tag', 'Notes'].join(',')].concat(
      products.map(p => [p.name, p.price, p.category || '', p.collection || '', p.status || 'Available', p.stock ?? 0, p.serial || '', p.tag || '', (p.notes || '').replace(/,/g, ' ')].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    );
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'fragrances-in-products.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file) => {
    if (!file) return;
    try {
      const list = JSON.parse(await file.text());
      if (!Array.isArray(list)) throw new Error('not an array');
      let done = 0;
      for (const item of list) {
        if (!item.name || item.price === undefined) continue;
        const res = await fetch(`${API_URL}/api/products`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ ...item, price: Number(item.price) }) });
        if (res.ok) done += 1;
      }
      setMsg(`Imported ${done} product(s) from ${file.name}.`);
      load();
    } catch { setMsg('Import failed — the file must be a JSON list of products with name and price.'); }
  };

  // Send a password reset link to the admin email. Works from the
  // login page (not logged in) and from Settings (logged in) — no
  // current password needed.
  const sendForgot = async (e) => {
    if (e) e.preventDefault();
    setForgotMsg('');
    const email = (forgotEmail || '').trim().toLowerCase();
    if (email !== ADMIN_EMAIL) { setForgotMsg(`Reset links only go to the admin email, ${ADMIN_EMAIL}.`); return; }
    setForgotMsg('Sending…');
    try {
      const res = await fetch(`${API_URL}/api/admin/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setForgotMsg(d.error || 'Could not send the reset link.'); return; }
      if (d.emailSent) setForgotMsg(`Reset link sent to ${ADMIN_EMAIL} — check your inbox. The link works for 15 minutes.`);
      else if (d.emailPending) setForgotMsg(`Reset link is being sent to ${ADMIN_EMAIL} — check your inbox in a minute. The link works for 15 minutes.`);
      else setForgotMsg(`Reset link could not be sent: ${d.reason || 'email is not configured on the server'}. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and ORDER_EMAIL_TO in Render, then try again. No reset email was sent.`);
    } catch { setForgotMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const doReset = async (e) => {
    e.preventDefault();
    setResetMsg('');
    if (resetForm.next.length < 6) { setResetMsg('New password must be at least 6 characters.'); return; }
    if (resetForm.next !== resetForm.confirm) { setResetMsg('New password and confirmation do not match.'); return; }
    try {
      const res = await fetch(`${API_URL}/api/admin/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword: resetForm.next }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setResetMsg(d.error || 'This reset link is invalid or has expired. Ask for a new one.'); return; }
      setResetMsg('Password reset. Log in with your new password below.');
      setResetForm({ next: '', confirm: '' });
      setResetToken('');
      // Log out any saved session (including Remember me): the old
      // stored password is stale now, and the login screen must show
      // so the new password can be used right away.
      sessionStorage.removeItem('fi-admin');
      sessionStorage.removeItem('fi-admin-pw');
      localStorage.removeItem('fi-admin');
      localStorage.removeItem('fi-admin-pw');
      setAuthed(false);
      try { window.history.replaceState(null, '', '#admin'); } catch {}
    } catch { setResetMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const uploadThemeImage = async (file, field) => {
    if (!file) return;
    setThemeMsg('Uploading image…');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', headers: headers(), body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setThemeForm(f => ({ ...f, [field]: data.url }));
      setThemeMsg('Image uploaded — press Save Theme to apply it to the shop.');
    } catch { setThemeMsg('Image upload failed. Try a smaller JPG/PNG, or paste an image link instead.'); }
  };

  // POST one theme object to the backend. Throws 'auth' / 'not-live' /
  // 'save' / 'unreachable' so callers can show the right message.
  const postTheme = async (nextTheme) => {
    try {
      const res = await fetch(`${API_URL}/api/theme`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify(nextTheme),
      });
      if (res.status === 401) throw new Error('auth');
      if (res.status === 404) throw new Error('not-live');
      if (!res.ok) throw new Error('save');
    } catch (err) {
      if (err.message === 'auth' || err.message === 'not-live' || err.message === 'save') throw err;
      throw new Error('unreachable');
    }
  };
  const themeSaveErrorMsg = (err) => err.message === 'auth'
    ? 'Not authorised — log out and log in again with the current password.'
    : err.message === 'not-live'
      ? 'Backend update is not live yet — Render is still deploying the new code. Wait a few minutes and try again.'
      : err.message === 'unreachable'
        ? 'Could not reach the backend — Render may be waking up. Try again in a minute.'
        : 'Could not save the theme.';

  const saveTheme = async (e) => {
    if (e) e.preventDefault();
    setThemeSaving(true);
    setThemeMsg('Saving theme…');
    try {
      await postTheme(themeForm);
      setThemeMsg('Theme saved. Open Preview to see it on the shop — Vercel serves the same front end, so it applies as soon as the backend has it.');
    } catch (err) { setThemeMsg(themeSaveErrorMsg(err)); }
    setThemeSaving(false);
  };
  // Apply a removal to the draft theme AND save it at once, so a
  // refresh never brings the removed thing back. On failure the draft
  // is rolled back and the user is told the removal did not stick.
  const removeAndSave = async (nextTheme, okMsg, failMsg) => {
    const prev = themeForm;
    setThemeForm(nextTheme);
    setThemeSaving(true);
    setThemeMsg('Saving…');
    try {
      await postTheme(nextTheme);
      setThemeMsg(okMsg);
    } catch (err) {
      setThemeForm(prev);
      setThemeMsg(`${failMsg} ${themeSaveErrorMsg(err)}`);
    }
    setThemeSaving(false);
  };

  const resetTheme = async () => {
    if (!window.confirm('Reset the theme to the original luxury design?')) return;
    setThemeForm(DEFAULT_THEME);
    setThemeMsg('Saving the original theme…');
    try {
      const res = await fetch(`${API_URL}/api/theme`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify(DEFAULT_THEME),
      });
      setThemeMsg(res.ok ? 'Theme reset to the original luxury design.' : 'Could not reset the theme — try again.');
    } catch { setThemeMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const setTrust = (i, key, value) => {
    setThemeForm(f => ({ ...f, trust: f.trust.map((t, j) => j === i ? { ...t, [key]: value } : t) }));
  };
  const setColor = (key, value) => {
    setThemeForm(f => ({ ...f, colors: { ...f.colors, [key]: value } }));
  };

  // Menu manager — the menu lives in the theme, so it is saved with
  // Save Theme / Save Menu to /api/theme, and the shop header, mobile
  // menu and footer all read it from there.
  const setMenuItem = (i, key, value) => {
    setThemeForm(f => ({ ...f, menu: f.menu.map((m, j) => j === i ? { ...m, [key]: value } : m) }));
  };
  const moveMenuItem = (i, dir) => {
    const menu = [...themeForm.menu];
    const j = i + dir;
    if (j < 0 || j >= menu.length) return;
    [menu[i], menu[j]] = [menu[j], menu[i]];
    removeAndSave({ ...themeForm, menu }, 'Menu order saved.', 'Could not move the menu item — it is still in place.');
  };
  const addMenuItem = () => {
    removeAndSave(
      { ...themeForm, menu: [...themeForm.menu, { label: 'New link', href: '#shop' }] },
      'Menu item added.',
      'Could not add the menu item. Try again.',
    );
  };
  const removeMenuItem = (i) => {
    if (themeForm.menu.length <= 1) { setThemeMsg('The menu needs at least one item.'); return; }
    // Saves right away — removing a link used to only change the draft,
    // so a refresh brought it straight back.
    removeAndSave(
      { ...themeForm, menu: themeForm.menu.filter((_, j) => j !== i) },
      'Menu item removed.',
      'Could not remove the menu item — it is still there.',
    );
  };
  const resetMenu = () => {
    removeAndSave({ ...themeForm, menu: DEFAULT_THEME.menu }, 'Menu reset to the default.', 'Could not reset the menu. Try again.');
  };
  // Delete an AI section, hide a product from one AI section, or hide
  // a product from Best Sellers — all save right away, like menu removal.
  const deleteAiSection = (section) => {
    if (!window.confirm(`Remove this "${section.heading || section.type}" section from the theme?`)) return;
    removeAndSave(
      { ...themeForm, customSections: (themeForm.customSections || []).filter(x => x.id !== section.id) },
      'Section removed.',
      'Could not remove the section — it is still there.',
    );
  };
  const hideProductInSection = (section, product) => {
    const hidden = [...(((themeForm.customSections || []).find(x => x.id === section.id) || {}).hiddenProductIds || [])];
    if (hidden.includes(product.id)) return;
    hidden.push(product.id);
    removeAndSave(
      { ...themeForm, customSections: (themeForm.customSections || []).map(x => x.id === section.id ? { ...x, hiddenProductIds: hidden } : x) },
      `"${product.name}" removed from this section. It stays in All Products.`,
      'Could not remove the product — it is still there.',
    );
  };
  const restoreProductInSection = (sectionId, productId) => {
    removeAndSave(
      { ...themeForm, customSections: (themeForm.customSections || []).map(x => x.id === sectionId ? { ...x, hiddenProductIds: (x.hiddenProductIds || []).filter(id => id !== productId) } : x) },
      'Product is back in this section.',
      'Could not restore the product. Try again.',
    );
  };
  const hideBestProduct = (product) => {
    const hidden = [...(themeForm.hiddenBestIds || [])];
    if (hidden.includes(product.id)) return;
    hidden.push(product.id);
    removeAndSave(
      { ...themeForm, hiddenBestIds: hidden },
      `"${product.name}" removed from Best Sellers. It stays in All Products.`,
      'Could not remove the product — it is still there.',
    );
  };
  const restoreBestProduct = (productId) => {
    removeAndSave(
      { ...themeForm, hiddenBestIds: (themeForm.hiddenBestIds || []).filter(id => id !== productId) },
      'Product is back in Best Sellers.',
      'Could not restore the product. Try again.',
    );
  };

  // Click-to-edit: open the small editor panel next to the element the
  // user clicked in the live preview. No side bar — the preview itself
  // is the editor.
  const pickTheme = (key, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const w = 320;
    const x = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - w - 8));
    const y = Math.min(r.bottom + 8, Math.max(8, window.innerHeight - 300));
    setEditPop({ key, x, y: Math.max(8, y) });
  };
  // Clicking an AI section in the preview opens its editor panel.
  const pickSection = (section, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const w = 320;
    const x = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - w - 8));
    const y = Math.min(r.bottom + 8, Math.max(8, window.innerHeight - 300));
    setEditPop({ key: `section:${section.id}`, x, y: Math.max(8, y) });
  };
  // "Add with AI" — open the small prompt box anchored at the gap
  // the user clicked. No sidebar, no new tab: the box sits on the
  // preview, right where the new section will go.
  const openAiAdd = (anchor, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const w = 340;
    const x = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - w - 8));
    const y = Math.min(r.bottom + 8, Math.max(8, window.innerHeight - 380));
    setEditPop(null);
    setAiPop({ anchor, targetKey: '', targetSectionId: '', x, y: Math.max(8, y), prompt: '', busy: false, result: null, error: '' });
  };
  // "Edit with AI" — from the small editor panel of an existing
  // element, switch to the AI prompt box for that same element.
  const openAiEdit = () => {
    if (!editPop) return;
    const key = editPop.key;
    const sectionId = key.startsWith('section:') ? key.slice(8) : '';
    setAiPop({ anchor: '', targetKey: sectionId ? '' : key, targetSectionId: sectionId, x: editPop.x, y: editPop.y, prompt: '', busy: false, result: null, error: '' });
    setEditPop(null);
  };
  const runAiGenerate = async () => {
    if (!aiPop || !aiPop.prompt.trim()) return;
    setAiPop(a => ({ ...a, busy: true, error: '', result: null }));
    try {
      const target = aiPop.targetSectionId
        ? { kind: 'section', id: aiPop.targetSectionId }
        : aiPop.targetKey ? { kind: 'theme', key: aiPop.targetKey } : null;
      const res = await fetch(`${API_URL}/api/ai-generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify({ prompt: aiPop.prompt.trim(), anchor: aiPop.anchor || 'hero', target }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.status === 401) { setAiPop(a => ({ ...a, busy: false, error: 'Not authorised — log out and log in again with the current password.' })); return; }
      if (res.status === 404) { setAiPop(a => ({ ...a, busy: false, error: 'Backend update is not live yet — Render is still deploying the new code. Wait a few minutes and try again.' })); return; }
      if (!res.ok) { setAiPop(a => ({ ...a, busy: false, error: d.error || 'Could not generate — try again.' })); return; }
      setAiPop(a => ({ ...a, busy: false, result: d }));
    } catch {
      setAiPop(a => ({ ...a, busy: false, error: 'Could not reach the backend — Render may be waking up. Try again in a minute.' }));
    }
  };
  // Apply what the AI made to the draft theme (preview only — nothing
  // goes live until Save Theme). A product is created straight away,
  // because products live outside the theme.
  const applyAiResult = async () => {
    const r = aiPop && aiPop.result;
    if (!r) return;
    if (r.product) {
      try {
        const res = await fetch(`${API_URL}/api/products`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers() },
          body: JSON.stringify(r.product),
        });
        if (res.ok) {
          const p = await res.json();
          setThemeMsg(`"${p.name}" ($${p.price}) added to the shop — it shows in Best Sellers and the collection grid.`);
          load();
        } else setThemeMsg('Could not add the product — try again.');
      } catch { setThemeMsg('Could not reach the backend — try again in a minute.'); }
    }
    if (r.section) {
      const section = { ...r.section, id: r.section.id || newSectionId(), after: aiPop.anchor || r.section.after || 'hero' };
      if (section.type === 'countdown' && !section.endsAt) {
        section.endsAt = new Date(Date.now() + (section.endsInDays || 3) * 24 * 60 * 60 * 1000).toISOString();
      }
      setThemeForm(f => ({ ...f, customSections: [...(f.customSections || []), section] }));
      setThemeMsg(`${r.message || 'Section added to the preview.'} Press Save Theme to make it live.`);
    }
    if (r.sectionPatch && aiPop.targetSectionId) {
      setThemeForm(f => ({ ...f, customSections: (f.customSections || []).map(s => s.id === aiPop.targetSectionId ? { ...s, ...r.sectionPatch } : s) }));
      setThemeMsg(`${r.message || 'Section updated.'} Press Save Theme to make it live.`);
    }
    if (r.themePatch && Object.keys(r.themePatch).length) {
      setThemeForm(f => ({ ...f, ...r.themePatch, colors: { ...f.colors, ...(r.themePatch.colors || {}) } }));
      setThemeMsg(`${r.message || 'Updated.'} Press Save Theme to make it live.`);
    }
    if (r.trustItem) {
      const i = r.trustItem.index;
      setThemeForm(f => ({ ...f, trust: f.trust.map((t, j) => j === i ? { ...t, title: r.trustItem.title } : t) }));
      setThemeMsg(`${r.message || 'Trust item updated.'} Press Save Theme to make it live.`);
    }
    if (!r.section && !r.sectionPatch && !(r.themePatch && Object.keys(r.themePatch).length) && !r.product && !r.trustItem) {
      setThemeMsg(r.message || 'Nothing to apply — try rewording your request.');
    }
    setAiPop(null);
  };
  const EDIT_TITLES = {
    topbar: 'Announcement bar', logoText: 'Logo text', headerBg: 'Header background', menu: 'Menu links',
    heroHeadline: 'Hero headline', heroSubtext: 'Hero subtext', heroButtonText: 'Hero button text',
    heroImage: 'Hero image', storyImage: 'Story image', bestHeading: 'Best Sellers heading',
    storyHeading: 'Story heading', storyText: 'Story text', subscribeEyebrow: 'Subscribe — small heading',
    subscribeHeading: 'Subscribe heading', footerText: 'Footer text', colors: 'Colours', product: 'Products',
  };
  const editPopTitle = (key) => {
    if (key && key.startsWith('trust:')) return `Trust strip — item ${Number(key.split(':')[1]) + 1}`;
    if (key && key.startsWith('section:')) {
      const s = (themeForm.customSections || []).find(x => x.id === key.slice(8));
      return s ? `AI section — ${s.heading || s.type}` : 'AI section';
    }
    return EDIT_TITLES[key] || 'Edit';
  };
  // Fields for the small editor panel, by clicked element. Typing here
  // updates the draft theme, so the preview changes instantly.
  const themePopFields = () => {
    if (!editPop) return null;
    const key = editPop.key;
    // An AI section — heading, text, button, colours, size, and remove.
    if (key.startsWith('section:')) {
      const id = key.slice(8);
      const s = (themeForm.customSections || []).find(x => x.id === id);
      if (!s) return (<p>This section was removed — close this panel and try again.</p>);
      const setSection = (patch) => setThemeForm(f => ({ ...f, customSections: (f.customSections || []).map(x => x.id === id ? { ...x, ...patch } : x) }));
      const deleteSection = () => {
        if (!window.confirm(`Remove this "${s.heading || s.type}" section from the theme?`)) return;
        setEditPop(null);
        // Saves right away, like the Delete button on the section itself.
        removeAndSave(
          { ...themeForm, customSections: (themeForm.customSections || []).filter(x => x.id !== id) },
          'Section removed.',
          'Could not remove the section — it is still there.',
        );
      };
      return (<>
        <button type="button" className="fi-ai-edit-btn" onClick={openAiEdit}>✦ Edit with AI</button>
        <label>Heading<input autoFocus value={s.heading} onChange={e => setSection({ heading: e.target.value })} /></label>
        <label>Text<textarea rows="3" value={s.text} onChange={e => setSection({ text: e.target.value })} /></label>
        {(s.type === 'banner' || s.type === 'countdown') && (<>
          <label>Button text<input value={s.buttonText} onChange={e => setSection({ buttonText: e.target.value })} /></label>
          <label>Button link<input value={s.buttonLink} onChange={e => setSection({ buttonLink: e.target.value })} placeholder="#shop" /></label>
        </>)}
        {s.type === 'products' && (<>
          <label>Collection<input value={s.collection} onChange={e => setSection({ collection: e.target.value })} placeholder="Leave empty for all products" /></label>
          <label>How many products<input type="number" min="1" max="8" value={s.count} onChange={e => setSection({ count: Math.min(8, Math.max(1, Number(e.target.value) || 4)) })} /></label>
          {(s.hiddenProductIds || []).length > 0 && (<>
            <p className="fi-note">Hidden from this section — the products stay in All Products. Tap × on a card in the preview to hide another.</p>
            {(s.hiddenProductIds || []).map(pid => {
              const p = (products || []).find(x => x.id === pid);
              return (
                <div key={pid} className="fi-theme-row">
                  <span>{p ? p.name : `Product #${pid}`}</span>
                  <button type="button" onClick={() => restoreProductInSection(id, pid)}>Show again</button>
                </div>
              );
            })}
          </>)}
        </>)}
        <div className="fi-theme-row">
          <label>Background colour</label>
          <input type="color" value={s.bg || '#3a0f14'} onChange={e => setSection({ bg: e.target.value })} aria-label="Section background colour" />
          <input type="text" value={s.bg || ''} onChange={e => setSection({ bg: e.target.value })} aria-label="Section background hex value" placeholder="#3a0f14" />
        </div>
        <label>Heading size
          <select value={s.headingSize || 'normal'} onChange={e => setSection({ headingSize: e.target.value })}>
            <option value="normal">Normal</option>
            <option value="large">Large</option>
          </select>
        </label>
        {s.items && s.items.length > 0 && (<>
          <p className="fi-note">Items — tap each line to edit it.</p>
          {s.items.map((it, i) => (
            <label key={i}>Item {i + 1}<input value={it.title} onChange={e => setSection({ items: s.items.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} /></label>
          ))}
        </>)}
        <button type="button" onClick={deleteSection}>Remove this section</button>
      </>);
    }
    if (key === 'topbar') return (<label>Announcement bar text<input autoFocus value={themeForm.topbarText} onChange={e => setThemeForm({ ...themeForm, topbarText: e.target.value })} /></label>);
    if (key === 'logoText') return (<label>Logo / brand name<input autoFocus value={themeForm.logoText} onChange={e => setThemeForm({ ...themeForm, logoText: e.target.value })} /></label>);
    if (key === 'headerBg') return (<>
      <div className="fi-theme-row">
        <label>Header background colour</label>
        <input type="color" value={themeForm.headerBg} onChange={e => setThemeForm({ ...themeForm, headerBg: e.target.value })} aria-label="Header background colour" />
        <input type="text" value={themeForm.headerBg} onChange={e => setThemeForm({ ...themeForm, headerBg: e.target.value })} aria-label="Header background hex value" />
      </div>
      <p className="fi-note">The logo stays centred on desktop and the mobile menu is unchanged.</p>
    </>);
    if (key === 'menu') return (<>
      {themeForm.menu.map((m, i) => (
        <label key={i}>Menu link {i + 1}<input value={m.label} onChange={e => setMenuItem(i, 'label', e.target.value)} /></label>
      ))}
      <p className="fi-note">Edit labels here. To add, remove or reorder links, use the Menu tab.</p>
      <button type="button" onClick={() => { setEditPop(null); setTab('menu'); }}>Open Menu tab</button>
    </>);
    if (key === 'heroHeadline') return (<>
      <label>Headline (first line)<input autoFocus value={themeForm.heroHeadline} onChange={e => setThemeForm({ ...themeForm, heroHeadline: e.target.value })} /></label>
      <label>Headline (second line, italic)<input value={themeForm.heroHeadlineEm} onChange={e => setThemeForm({ ...themeForm, heroHeadlineEm: e.target.value })} /></label>
    </>);
    if (key === 'heroSubtext') return (<label>Subtext<textarea autoFocus rows="3" value={themeForm.heroSubtext} onChange={e => setThemeForm({ ...themeForm, heroSubtext: e.target.value })} /></label>);
    if (key === 'heroButtonText') return (<label>Button text<input autoFocus value={themeForm.heroButtonText} onChange={e => setThemeForm({ ...themeForm, heroButtonText: e.target.value })} /></label>);
    if (key === 'heroImage' || key === 'storyImage') return (<>
      <label>Upload a new image (max 5 MB)<input type="file" accept="image/*" onChange={e => { uploadThemeImage(e.target.files[0], key); e.target.value = ''; }} /></label>
      <label>Or paste an image link<input value={themeForm[key]} onChange={e => setThemeForm({ ...themeForm, [key]: e.target.value })} placeholder="https://…" /></label>
      {themeForm[key] && <><img className="fi-theme-preview" src={imgSrc(themeForm[key])} alt="Preview" /><button type="button" onClick={() => setThemeForm({ ...themeForm, [key]: '' })}>Remove image</button></>}
      {!themeForm[key] && <p className="fi-note">No image set — the shop shows the bottle-on-silk / flower design.</p>}
      <p className="fi-note">Images are uploaded or linked — this editor cannot generate AI images.</p>
    </>);
    if (key.startsWith('trust:')) {
      const i = Number(key.split(':')[1]);
      const t = themeForm.trust[i] || { title: '', sub: '' };
      return (<>
        <label>Title<input autoFocus value={t.title} onChange={e => setTrust(i, 'title', e.target.value)} /></label>
        <label>Text<input value={t.sub} onChange={e => setTrust(i, 'sub', e.target.value)} /></label>
      </>);
    }
    if (key === 'storyText' || key === 'subscribeHeading') return (<label>{editPopTitle(key)}<textarea autoFocus rows="3" value={themeForm[key]} onChange={e => setThemeForm({ ...themeForm, [key]: e.target.value })} /></label>);
    if (key === 'bestHeading') return (<>
      <label>Best Sellers heading<input autoFocus value={themeForm.bestHeading} onChange={e => setThemeForm({ ...themeForm, bestHeading: e.target.value })} /></label>
      {(themeForm.hiddenBestIds || []).length > 0 && (<>
        <p className="fi-note">Hidden from Best Sellers — the products stay in All Products. Tap × on a card in the preview to hide another.</p>
        {themeForm.hiddenBestIds.map(pid => {
          const p = (products || []).find(x => x.id === pid);
          return (
            <div key={pid} className="fi-theme-row">
              <span>{p ? p.name : `Product #${pid}`}</span>
              <button type="button" onClick={() => restoreBestProduct(pid)}>Show again</button>
            </div>
          );
        })}
      </>)}
    </>);
    if (key === 'storyHeading' || key === 'subscribeEyebrow' || key === 'footerText') return (<label>{editPopTitle(key)}<input autoFocus value={themeForm[key]} onChange={e => setThemeForm({ ...themeForm, [key]: e.target.value })} /></label>);
    if (key === 'colors') return (<>
      {[['primary', 'Primary — burgundy (top bar, hero, story, footer)'], ['cream', 'Cream background'], ['gold', 'Gold accent'], ['button', 'Button colour (Subscribe button)']].map(([k, label]) => (
        <div key={k} className="fi-theme-row">
          <label>{label}</label>
          <input type="color" value={themeForm.colors[k]} onChange={e => setColor(k, e.target.value)} aria-label={label} />
          <input type="text" value={themeForm.colors[k]} onChange={e => setColor(k, e.target.value)} aria-label={`${label} hex value`} />
        </div>
      ))}
    </>);
    if (key === 'product') return (<>
      <p>Products are edited in the <strong>All Products</strong> tab — name, price, stock, photo and serial number. Their card style stays the same.</p>
      <button type="button" onClick={() => { setEditPop(null); setTab('products'); }}>Go to All Products</button>
    </>);
    return null;
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwMsg('');
    if (pwForm.next.length < 6) { setPwMsg('New password must be at least 6 characters.'); return; }
    if (pwForm.next !== pwForm.confirm) { setPwMsg('New password and confirmation do not match.'); return; }
    try {
      const res = await fetch(`${API_URL}/api/admin/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify({ currentPassword: pwForm.current, newPassword: pwForm.next }),
      });
      if (res.status === 404) { setPwMsg('Backend update is not live yet — Render is still deploying the new code. Wait a few minutes and try again. Until then the current password still works.'); return; }
      if (res.status === 401) { setPwMsg('Current password is wrong.'); return; }
      if (!res.ok) { const d = await res.json().catch(() => ({})); setPwMsg(d.error || 'Could not change the password.'); return; }
      if (sessionStorage.getItem('fi-admin-pw')) sessionStorage.setItem('fi-admin-pw', pwForm.next);
      if (localStorage.getItem('fi-admin-pw')) localStorage.setItem('fi-admin-pw', pwForm.next);
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('Password changed. Use the new password next time you log in.');
    } catch { setPwMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  // The reset form must also show when a reset link is opened while
  // already logged in (e.g. Remember me) — before this, a logged-in
  // user clicking the emailed link landed straight on the dashboard
  // with no way to set a new password, so the reset looked broken.
  if (!authed || resetToken) {
    return (
      <div className="fi-adm fi-adm-lock-wrap">
      <div className="fi-adm-lock">
        <button className="fi-admin-back" onClick={onBack}>← Back to shop</button>
        <div className="fi-adm-lock-card">
          <span className="fi-mark">FI</span>
          <h1>Fragrances In — Admin</h1>
          {resetToken ? (
            <div>
              <p>Reset your admin password. The link works for 15 minutes and can only be used once.</p>
              <form onSubmit={doReset} className="fi-admin-form">
                <PwField placeholder="New password (at least 6 characters)" label="New password" value={resetForm.next} onChange={e => setResetForm({ ...resetForm, next: e.target.value })} autoComplete="new-password" autoFocus />
                <PwField placeholder="Confirm new password" label="Confirm new password" value={resetForm.confirm} onChange={e => setResetForm({ ...resetForm, confirm: e.target.value })} autoComplete="new-password" />
                <button type="submit">Reset password</button>
              </form>
              {resetMsg && <p className="fi-admin-msg">{resetMsg}</p>}
              <p><button type="button" className="fi-admin-back" onClick={() => { setResetToken(''); setResetMsg(''); try { window.history.replaceState(null, '', '#admin'); } catch {} }}>Back to login</button></p>
            </div>
          ) : (
            <div>
              <p>This area is password protected. Only you can open it.</p>
              <form onSubmit={login} className="fi-admin-form">
                <PwField placeholder="Admin password" label="Admin password" value={pw} onChange={e => setPw(e.target.value)} autoFocus />
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}><input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} style={{ width: 'auto' }} /> Remember me on this browser</label>
                <button type="submit">Open admin panel</button>
              </form>
              {pwErr && <p className="fi-admin-err">{pwErr}</p>}
              {!forgotMode && <p><button type="button" className="fi-admin-back" onClick={() => { setForgotMode(true); setForgotMsg(''); }}>Forgot password?</button></p>}
              {forgotMode && (
                <form onSubmit={sendForgot} className="fi-admin-form">
                  <p>We will email a reset link to the admin email.</p>
                  <input type="email" placeholder="Admin email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} aria-label="Admin email" />
                  <button type="submit">Send reset link</button>
                  <button type="button" onClick={() => setForgotMode(false)}>Back to login</button>
                </form>
              )}
              {forgotMsg && <p className="fi-admin-msg">{forgotMsg}</p>}
              {resetMsg && <p className="fi-admin-msg">{resetMsg}</p>}
            </div>
          )}
        </div>
      </div>
      </div>
    );
  }

  const revenue = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  const filtered = products.filter(p => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (catFilter !== 'All' && (p.category || '') !== catFilter) return false;
    if (colFilter !== 'All' && (p.collection || '') !== colFilter) return false;
    if (statusFilter !== 'All' && (p.status || 'Available') !== statusFilter) return false;
    return true;
  });
  const lowStock = products.filter(p => (p.stock ?? 0) <= 5);
  const orderCounts = ORDER_STATUSES.reduce((acc, s) => { acc[s] = orders.filter(o => orderStatus(o) === s).length; return acc; }, {});
  // Orders received today (local date) — drives the notification line
  // under Orders in the sidebar. Uses the same local-date key as the
  // sales graph, so the count matches the dashboard. Orders with an
  // unreadable date are ignored, never counted as today.
  const todayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; })();
  const todayCount = orders.filter(o => {
    const d = new Date(o.createdAt);
    if (Number.isNaN(d.getTime())) return false;
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` === todayKey;
  }).length;
  const visibleOrders = [...orders]
    .filter(o => orderStatusFilter === 'All' || orderStatus(o) === orderStatusFilter)
    .filter(o => {
      if (!orderSearch.trim()) return true;
      const q = orderSearch.trim().toLowerCase();
      return String(o.id).includes(q)
        || (o.orderCode || '').toLowerCase().includes(q)
        || (o.customer?.name || '').toLowerCase().includes(q)
        || orderStatus(o).toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const da = new Date(a.createdAt).getTime() || 0;
      const db = new Date(b.createdAt).getTime() || 0;
      return orderSort === 'Oldest' ? da - db : db - da;
    });
  // Sales graph data — real orders only, last 7 days (local dates).
  // No invented data: with 0 orders every bar is 0.
  const graphDays = (() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      days.push({ key, label: d.toLocaleDateString(undefined, { weekday: 'short' }), sales: 0, count: 0 });
    }
    for (const o of orders) {
      const d = new Date(o.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      const day = days.find(x => x.key === key);
      if (day) { day.sales += Number(o.total) || 0; day.count += 1; }
    }
    return days;
  })();
  const graphMax = Math.max(...graphDays.map(d => d.sales), 1);
  const graphCount = graphDays.reduce((n, d) => n + d.count, 0);
  const titles = { dashboard: 'Dashboard', orders: 'Orders', products: 'Products', add: form.id ? 'Edit Product' : 'Create Product', collections: 'Collections', settings: 'Settings', theme: 'Theme', menu: 'Menu' };
  const nav = [['dashboard', 'Dashboard'], ['orders', 'Orders'], ['products', 'All Products'], ['add', 'Add Product'], ['collections', 'Collections'], ['theme', 'Theme'], ['menu', 'Menu'], ['settings', 'Settings']];

  return (
    <div className="fi-adm">
      <aside className="fi-adm-side">
        <div className="fi-adm-brand"><span className="fi-mark">FI</span><span>FRAGRANCES IN</span></div>
        <nav>
          {nav.map(([key, label]) => (
            <button key={key} className={(tab === key || (key === 'products' && tab === 'add') ? 'active' : '') + (key === 'orders' ? ' fi-nav-orders' : '')} onClick={() => { setTab(key); setMsg(''); if (key !== 'add') { setForm(EMPTY_FORM); clearProductPreview(); } if (key === 'orders') { setOrderStatusFilter('Pending'); load(); } }}>
              {key === 'orders' ? (
                <>
                  <span className="fi-nav-row"><span>{label}</span>{orderCounts.Pending > 0 && <span className="fi-nav-badge" title={`${orderCounts.Pending} new order(s)`}>{orderCounts.Pending}</span>}</span>
                  <span className="fi-nav-sub" title={`${todayCount} order(s) today · ${orders.length} total`}>Today {todayCount} · Total {orders.length}</span>
                </>
              ) : label}
            </button>
          ))}
        </nav>
        <div className="fi-adm-side-foot">
          <button onClick={onBack}>← Back to shop</button>
          <button onClick={logout}>Log out</button>
        </div>
      </aside>

      <main className="fi-adm-main">
        <div className="fi-adm-top">
          <h1>{titles[tab]}</h1>
          <div className="fi-adm-top-actions">
            {tab === 'products' && (
              <>
                <button onClick={() => importRef.current && importRef.current.click()}>Import</button>
                <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={e => { importJson(e.target.files[0]); e.target.value = ''; }} />
                <button onClick={exportCsv}>Export</button>
                <button className="fi-adm-create" onClick={() => { setForm(EMPTY_FORM); setTab('add'); }}>+ Create Product</button>
              </>
            )}
            {tab === 'add' && <button className="fi-adm-create" onClick={() => setTab('products')}>All Products</button>}
          </div>
        </div>
        {msg && <p className="fi-admin-msg">{msg}</p>}

        {tab === 'dashboard' && (
          <div>
            <div className="fi-stats">
              <div className="fi-stat"><strong>{products.length}</strong><span>Products live</span></div>
              <div className="fi-stat"><strong>{orders.length}</strong><span>Total orders</span></div>
              <div className="fi-stat"><strong>{todayCount}</strong><span>Orders today</span></div>
              <div className="fi-stat"><strong>${revenue}</strong><span>Total sales</span></div>
            </div>
            <h2>Sales — last 7 days</h2>
            {orders.length === 0 ? <p>No orders yet — the graph will fill in as orders arrive.</p> : graphCount === 0 ? <p>No orders in the last 7 days.</p> : <p>{graphCount} order(s) in the last 7 days.</p>}
            <div className="fi-graph" role="img" aria-label="Sales per day for the last 7 days">
              {graphDays.map(d => (
                <div key={d.key} className="fi-graph-day">
                  <span className="fi-graph-val">{d.sales ? `$${d.sales}` : ''}</span>
                  <div className="fi-graph-bar" style={{ height: `${Math.max(d.sales / graphMax * 100, d.sales ? 4 : 1)}%` }} title={`${d.label}: $${d.sales} from ${d.count} order(s)`} />
                  <span className="fi-graph-label">{d.label}</span>
                </div>
              ))}
            </div>
            <p className="fi-note">Bars show sales ($) per day; hover a bar for the order count.</p>
            <h2>Low stock</h2>
            {lowStock.length === 0 ? <p>No low-stock products.</p> : (
              <ul className="fi-admin-list">{lowStock.map(p => <li key={p.id}><strong>{p.name}</strong> — {p.stock} left <button onClick={() => editProduct(p)}>Edit</button></li>)}</ul>
            )}
            <h2>Latest orders</h2>
            {orders.length === 0 ? <p>No orders yet. When a customer checks out, it appears here and an email goes to rajputfaraz086@gmail.com (once email is set up in Render).</p> : (
              <ul className="fi-admin-list">{orders.slice(-5).reverse().map(o => (
                <li key={o.id}>Order {orderCode(o)} — ${o.total} — {new Date(o.createdAt).toLocaleString()} — {orderStatus(o)} — {(o.items || []).map(i => `${i.name} x${i.qty || 1}`).join(', ')}</li>
              ))}</ul>
            )}
            <button onClick={() => { setForm(EMPTY_FORM); setTab('add'); }}>+ Add a product</button>
          </div>
        )}

        {tab === 'orders' && (
          <div>
            <div className="fi-ord-head">
              <div>
                <h2>All orders ({orders.length})</h2>
                <p className="fi-note">Check all orders at a single place. It is easy to manage.</p>
              </div>
              <button onClick={exportOrdersCSV}>Export Order List</button>
            </div>
            <div className="fi-ord-tabs">
              {['All', ...ORDER_STATUSES].map(s => (
                <button key={s} className={orderStatusFilter === s ? 'active' : ''} onClick={() => setOrderStatusFilter(s)}>
                  {s === 'All' ? 'All orders' : s} ({s === 'All' ? orders.length : orderCounts[s] || 0})
                </button>
              ))}
            </div>
            <div className="fi-adm-filters">
              <input placeholder="Search by ID, name, status" value={orderSearch} onChange={e => setOrderSearch(e.target.value)} />
              <select value={orderSort} onChange={e => setOrderSort(e.target.value)} aria-label="Sort orders">
                <option value="Newest">Sort By: New Order</option>
                <option value="Oldest">Sort By: Oldest Order</option>
              </select>
              <button onClick={load}>Refresh</button>
            </div>
            {msg && <p>{msg}</p>}
            {orders.length === 0 ? <p>No orders yet.</p> : visibleOrders.length === 0 ? <p>No orders match this search or status.</p> : (
              <div>
                <div className="fi-ord-head-row"><span>Product</span><span>Price</span><span>Payment</span><span>Status</span><span>Action</span></div>
                <ul className="fi-ord-list">{visibleOrders.map(o => {
                  const first = (o.items || [])[0];
                  const prod = first ? products.find(p => p.name === first.name) : null;
                  const canCancel = orderStatus(o) !== 'Cancelled' && orderStatus(o) !== 'Delivered';
                  return (
                    <li key={o.id} className="fi-ord-card">
                      <div className="fi-ord-top">
                        <span>Customer: <strong>{o.customer?.name || '-'}</strong></span>
                        <span>Date of Order: <strong>{new Date(o.createdAt).toLocaleDateString()}</strong></span>
                        <span>Order ID: <strong>{orderCode(o)}</strong></span>
                      </div>
                      <div className="fi-ord-body">
                        <div className="fi-ord-product">
                          {prod && productPhoto(prod, imgSrc) ? <img className="fi-admin-thumb" src={productPhoto(prod, imgSrc)} alt="" /> : <span className="fi-adm-swatch" style={{ background: (prod && prod.shade) || '#111' }}>FI</span>}
                          <span>
                            {(o.items || []).map((i, ix) => <span key={ix}><strong>{i.name}</strong><small>Quantity: {i.qty || 1}</small></span>)}
                            <small>{o.customer?.email || ''}{o.customer?.phone ? ` • ${o.customer.phone}` : ''}{o.customer?.address ? ` • ${o.customer.address}` : ''}{o.customer?.postalCode ? ` • Postal code ${o.customer.postalCode}` : ''}</small>
                          </span>
                        </div>
                        <div className="fi-ord-price"><strong>${o.total}</strong></div>
                        <div className="fi-ord-pay">Cash on Delivery</div>
                        <div className="fi-ord-status">
                          <span className={`fi-ord-badge ${orderStatus(o).toLowerCase()}`}>{orderStatus(o)}</span>
                          {orderStatus(o) === 'Pending' && <span className="fi-ord-new">New</span>}
                          <small>{ORDER_STATUS_NOTES[orderStatus(o)]}</small>
                        </div>
                        <div className="fi-ord-actions">
                          <select value={orderStatus(o)} onChange={e => updateOrderStatus(o, e.target.value)} aria-label={`Status for order ${orderCode(o)}`}>{ORDER_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
                          <button onClick={() => printLabel(o)}>Print Label</button>
                          <button onClick={() => printInvoice(o)}>Invoice</button>
                          <button className="fi-ord-cancel" disabled={!canCancel} onClick={() => cancelOrder(o)}>Cancel Order</button>
                        </div>
                      </div>
                      {/* USPS tracking — paste the tracking ID from the
                          shipment; the customer then tracks it live on
                          the shop's Track Your Order page (#track). */}
                      <div className="fi-ord-track">
                        <label htmlFor={`track-${o.id}`}>USPS tracking</label>
                        <input id={`track-${o.id}`} placeholder="Paste USPS tracking number" value={trackDraft[o.id] ?? o.trackingNumber ?? ''} onChange={e => setTrackDraft(d => ({ ...d, [o.id]: e.target.value }))} aria-label={`USPS tracking number for order ${orderCode(o)}`} />
                        <button disabled={!!trackSaving[o.id] || String(trackDraft[o.id] ?? o.trackingNumber ?? '').trim() === (o.trackingNumber || '')} onClick={() => saveTracking(o)}>{trackSaving[o.id] ? 'Saving…' : 'Save tracking'}</button>
                        {o.trackingNumber ? <a href={`#track?number=${encodeURIComponent(o.trackingNumber)}`}>View tracking →</a> : null}
                      </div>
                    </li>
                  );
                })}</ul>
              </div>
            )}
          </div>
        )}

        {tab === 'products' && (
          <div>
            <div className="fi-adm-filters">
              <input placeholder="Search for Product" value={search} onChange={e => setSearch(e.target.value)} />
              <select value={catFilter} onChange={e => setCatFilter(e.target.value)}>
                <option value="All">All Categories</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={colFilter} onChange={e => setColFilter(e.target.value)}>
                <option value="All">All Collections</option>
                {collections.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                <option value="">No collection</option>
              </select>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="All">All Products</option>
                <option value="Available">Available</option>
                <option value="Disabled">Disabled</option>
              </select>
              <button onClick={() => { setSearch(''); setCatFilter('All'); setColFilter('All'); setStatusFilter('All'); }}>Clear Filters</button>
            </div>
            {selected.length > 0 && <p>{selected.length} selected <button onClick={deleteSelected}>Delete selected</button></p>}
            <div className="fi-adm-table-wrap">
              <table className="fi-adm-table">
                <thead><tr><th><input type="checkbox" checked={filtered.length > 0 && filtered.every(p => selected.includes(p.id))} onChange={e => setSelected(e.target.checked ? filtered.map(p => p.id) : [])} aria-label="Select all" /></th><th>Name</th><th>Serial</th><th>Collection</th><th>Status</th><th>Stock</th><th>Price</th><th>Actions</th></tr></thead>
                <tbody>
                  {filtered.map(p => (
                    <React.Fragment key={p.id}>
                    <tr>
                      <td><input type="checkbox" checked={selected.includes(p.id)} onChange={e => setSelected(s => e.target.checked ? [...s, p.id] : s.filter(x => x !== p.id))} aria-label={`Select ${p.name}`} /></td>
                      <td>
                        <span className="fi-adm-cell-name fi-adm-name-click" title="Click to view & edit details" onClick={() => openProductDetail(p)}>
                          {productPhoto(p, imgSrc) ? <img className="fi-admin-thumb" src={productPhoto(p, imgSrc)} alt="" /> : <span className="fi-adm-swatch" style={{ background: p.shade || '#111' }}>FI</span>}
                          <span><strong>{p.name}</strong><small>{p.notes}{p.category ? ` • ${p.category}` : ''}</small><small>{expandedId === p.id ? '▴ Hide details' : '▾ Click to view & edit details'}</small></span>
                        </span>
                      </td>
                      <td>{p.serial || '\u2014'}</td>
                      <td>{p.collection || '\u2014'}</td>
                      <td><button className={`fi-adm-status ${p.status === 'Disabled' ? 'off' : 'on'}`} onClick={() => toggleStatus(p)} title="Click to change status"><span className="fi-adm-dot" />{p.status || 'Available'}</button></td>
                      <td className={p.stock <= 5 ? 'fi-adm-stock-low' : ''}>{cellEdit && cellEdit.id === p.id && cellEdit.field === 'stock' ? (
                        <input className="fi-adm-inline" type="number" min="0" step="1" value={cellDraft} autoFocus aria-label={`Stock for ${p.name}`}
                          onChange={e => setCellDraft(e.target.value)}
                          onBlur={() => commitInline(p, 'stock')}
                          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cellCancel.current = true; e.currentTarget.blur(); } }} />
                      ) : (
                        <span className="fi-adm-cell-edit" title="Click to edit stock" onClick={() => { setCellEdit({ id: p.id, field: 'stock' }); setCellDraft(String(p.stock ?? 0)); }}>{p.stock ?? 0}</span>
                      )}</td>
                      <td>{cellEdit && cellEdit.id === p.id && cellEdit.field === 'price' ? (
                        <input className="fi-adm-inline" type="number" min="0" step="0.01" value={cellDraft} autoFocus aria-label={`Price for ${p.name}`}
                          onChange={e => setCellDraft(e.target.value)}
                          onBlur={() => commitInline(p, 'price')}
                          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cellCancel.current = true; e.currentTarget.blur(); } }} />
                      ) : (
                        <span className="fi-adm-cell-edit" title="Click to edit price" onClick={() => { setCellEdit({ id: p.id, field: 'price' }); setCellDraft(String(p.price)); }}>${p.price}</span>
                      )}</td>
                      <td><button onClick={() => editProduct(p)}>Edit</button> <button onClick={() => deleteProduct(p.id, p.name)}>Delete</button></td>
                    </tr>
                    {expandedId === p.id && detailForm && (
                      <tr className="fi-adm-detail-row">
                        <td colSpan="8">
                          <form className="fi-adm-detail" onSubmit={saveDetailProduct}>
                            <div className="fi-adm-detail-head">
                              {productPhoto(p, imgSrc) ? <img className="fi-admin-thumb" src={productPhoto(p, imgSrc)} alt="" /> : <span className="fi-adm-swatch" style={{ background: detailForm.shade || '#111' }}>FI</span>}
                              <strong>{detailForm.name || 'Product details'}</strong>
                              <span className="fi-note">ID #{p.id}</span>
                            </div>
                            <label>Name<input value={detailForm.name} onChange={e => setDetailForm({ ...detailForm, name: e.target.value })} /></label>
                            <label>Price ($)<input type="number" min="0" step="0.01" value={detailForm.price} onChange={e => setDetailForm({ ...detailForm, price: e.target.value })} /></label>
                            <label>Stock / quantity<input type="number" min="0" step="1" value={detailForm.stock} onChange={e => setDetailForm({ ...detailForm, stock: e.target.value })} /></label>
                            <label>Category<input list="fi-categories-detail" value={detailForm.category} onChange={e => setDetailForm({ ...detailForm, category: e.target.value })} /></label>
                            <datalist id="fi-categories-detail">{categories.map(c => <option key={c} value={c} />)}</datalist>
                            <label>Collection<select value={detailForm.collection} onChange={e => setDetailForm({ ...detailForm, collection: e.target.value })}><option value="">— No collection —</option>{collections.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}</select></label>
                            <label>Status<select value={detailForm.status} onChange={e => setDetailForm({ ...detailForm, status: e.target.value })}><option value="Available">Available</option><option value="Disabled">Disabled</option></select></label>
                            <label>Serial<input value={detailForm.serial} onChange={e => setDetailForm({ ...detailForm, serial: e.target.value })} /></label>
                            <label>Tag<input value={detailForm.tag} onChange={e => setDetailForm({ ...detailForm, tag: e.target.value })} /></label>
                            <label>Colour<input type="color" value={detailForm.shade} onChange={e => setDetailForm({ ...detailForm, shade: e.target.value })} /></label>
                            <label>Image link<input value={detailForm.image} onChange={e => { setDetailForm({ ...detailForm, image: e.target.value }); setDetailImgErr(false); }} placeholder="https://…" /></label>
                            <ImagePreview src={detailForm.image ? imgSrc(detailForm.image) : ''} error={detailImgErr} onError={() => setDetailImgErr(true)} label="Preview — this is the image for this product" />
                            <label className="fi-adm-detail-wide">Notes<input value={detailForm.notes} onChange={e => setDetailForm({ ...detailForm, notes: e.target.value })} /></label>
                            <label className="fi-adm-detail-wide">Description<textarea rows="3" value={detailForm.description} onChange={e => setDetailForm({ ...detailForm, description: e.target.value })} /></label>
                            <div className="fi-adm-detail-actions">
                              <button type="submit" disabled={detailSaving}>{detailSaving ? 'Saving…' : 'Save changes'}</button>
                              <button type="button" onClick={() => { setExpandedId(null); setDetailForm(null); setDetailImgErr(false); }}>Cancel</button>
                              <button type="button" onClick={() => deleteProduct(p.id, p.name)}>Delete product</button>
                              {detailMsg && <span className="fi-admin-msg">{detailMsg}</span>}
                            </div>
                          </form>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && <p className="fi-empty">No products match these filters.</p>}
            </div>
            <p className="fi-note">Showing {filtered.length} of {products.length} products. Click a product name to see and edit all its details right here. Click a price or stock value to change it — it saves straight away. Click a status to make a product Available or Disabled — Disabled products do not show in the shop. Use Edit to open the full edit form.</p>
          </div>
        )}

        {tab === 'add' && (
          <div>
            <h2>{form.id ? `Edit — ${form.name}` : 'Add a product'}</h2>
            <p>Fill this in and press the button — the product goes live on the shop straight away.</p>
            <form className="fi-admin-form" onSubmit={saveProduct}>
              <input placeholder="Product name, e.g. Fragrance 11 — Amber" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              <input placeholder="Price, e.g. 55" type="number" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
              <input placeholder="Category, e.g. Signature" list="fi-categories" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
              <datalist id="fi-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
              <label>Collection
                <select value={form.collection} onChange={e => setForm({ ...form, collection: e.target.value })}>
                  <option value="">— No collection —</option>
                  {collections.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </label>
              <input placeholder="Stock, e.g. 12" type="number" min="0" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} />
              <input placeholder="Serial number / code (optional)" value={form.serial} onChange={e => setForm({ ...form, serial: e.target.value })} />
              <label>Status
                <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                  <option value="Available">Available</option>
                  <option value="Disabled">Disabled</option>
                </select>
              </label>
              <input placeholder="Notes, e.g. Oud • Amber • Vanilla" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              <textarea placeholder="Description — full details about this fragrance (shown on its own product page)" rows="4" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              <input placeholder="Tag (optional): Best Seller / New / Luxury" value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} />
              <label>Colour <input type="color" value={form.shade} onChange={e => setForm({ ...form, shade: e.target.value })} /></label>
              <label>Product image — upload from your phone/computer
                <input type="file" accept="image/*" onChange={e => { pickProductImage(e.target.files[0]); e.target.value = ''; }} />
              </label>
              <input placeholder="Or paste an image link (https://…)" value={form.image} onChange={e => { setForm({ ...form, image: e.target.value }); setImgErr(false); setLocalPreview(prev => { if (prev) URL.revokeObjectURL(prev); return ''; }); }} />
              <ImagePreview src={localPreview || (form.image ? imgSrc(form.image) : '')} error={imgErr} onError={() => setImgErr(true)} label="Preview — this is the image for this product" note={uploading ? 'Uploading…' : ''} />
              <button type="submit">{form.id ? 'Save changes' : 'Add product — go live'}</button>
              {form.id && <button type="button" onClick={() => { setForm(EMPTY_FORM); clearProductPreview(); setTab('products'); }}>Cancel edit</button>}
            </form>
          </div>
        )}

        {tab === 'collections' && (
          <div>
            <h2>{colForm.id ? `Edit — ${colForm.name}` : 'Collections'}</h2>
            <p>Group your products into collections — for example Best Sellers, New Arrivals or Luxury. Type a collection name above to create it, then click a product under its section to add it — click × on a product already in it to take it out. Renaming a collection renames it on its products; deleting one leaves its products live in the shop, under "All".</p>
            <form className="fi-admin-form" onSubmit={saveCollection}>
              <input placeholder="Collection name, e.g. Best Sellers" value={colForm.name} onChange={e => setColForm({ ...colForm, name: e.target.value })} />
              <textarea placeholder="Description — a short line shown on the collection card in the shop (optional)" rows="3" value={colForm.description} onChange={e => setColForm({ ...colForm, description: e.target.value })} />
              <label>Collection image — upload from your phone/computer
                <input type="file" accept="image/*" onChange={e => { pickCollectionImage(e.target.files[0]); e.target.value = ''; }} />
              </label>
              <input placeholder="Or paste an image link (https://…)" value={colForm.image} onChange={e => { setColForm({ ...colForm, image: e.target.value }); setColImgErr(false); setColLocalPreview(prev => { if (prev) URL.revokeObjectURL(prev); return ''; }); }} />
              <ImagePreview src={colLocalPreview || (colForm.image ? collectionPhoto({ id: colForm.id, image: colForm.image }, imgSrc) : '')} error={colImgErr} onError={() => setColImgErr(true)} label="Preview — this is the image for this collection" note={colUploading ? 'Uploading…' : ''} />
              <button type="submit">{colForm.id ? 'Save changes' : 'Create collection'}</button>
              {colForm.id && <button type="button" onClick={() => { setColForm(EMPTY_COLLECTION); clearCollectionPreview(); setColMsg(''); }}>Cancel edit</button>}
            </form>
            {colMsg && <p className="fi-admin-msg">{colMsg}</p>}
            <h2>All collections ({collections.length})</h2>
            {collections.length === 0 ? <p>No collections yet — create your first one above.</p> : (
              collections.map(c => {
                const inCol = products.filter(p => (p.collection || '') === c.name);
                const notInCol = products.filter(p => (p.collection || '') !== c.name);
                const draft = colImgDraft[c.id] !== undefined ? colImgDraft[c.id] : (c.image || '');
                const img = colImgLocal[c.id] || (draft ? collectionPhoto({ id: c.id, image: draft }, imgSrc) : '');
                return (
                  <section key={c.id} className="fi-col-section" aria-label={`Collection ${c.name}`}>
                    <div className="fi-col-head">
                      {img ? <img className="fi-col-img" src={img} alt="" /> : <span className="fi-col-img fi-col-img-empty">FI</span>}
                      <div className="fi-col-title">
                        <h3>{c.name} <span className="fi-note">({inCol.length} product{inCol.length === 1 ? '' : 's'})</span></h3>
                        {c.description ? <p>{c.description}</p> : null}
                      </div>
                      <div className="fi-col-actions">
                        <button type="button" onClick={() => editCollection(c)}>Edit</button>{' '}
                        <button type="button" onClick={() => deleteCollection(c)}>Delete</button>
                      </div>
                    </div>
                    <div className="fi-col-imgrow">
                      <label>Collection image
                        <input type="file" accept="image/*" disabled={!!colImgSaving[c.id]} onChange={e => { pickSectionCollectionImage(c, e.target.files[0]); e.target.value = ''; }} />
                      </label>
                      <input placeholder="Or paste an image link (https://…)" value={draft} onChange={e => setColImgDraft(m => ({ ...m, [c.id]: e.target.value }))} aria-label={`Image link for ${c.name}`} />
                      <button type="button" disabled={draft === (c.image || '') || !!colImgSaving[c.id]} onClick={() => saveSectionCollectionImage(c, draft)}>Save image</button>
                      {colImgSaving[c.id] ? <span className="fi-note">Uploading…</span> : null}
                    </div>
                    <h4>Products in this collection</h4>
                    {inCol.length === 0 ? <p className="fi-note">No products yet — click a product below to add it.</p> : (
                      <ul className="fi-col-products">{inCol.map(p => (
                        <li key={p.id} className="fi-col-product">
                          {p.image ? <img src={imgSrc(p.image)} alt="" /> : null}
                          <span><strong>{p.name}</strong><br />${p.price}</span>
                          <button type="button" onClick={() => assignProductToCollection(p, '')} disabled={colAssigning.includes(p.id)} aria-label={`Remove ${p.name} from ${c.name}`}>×</button>
                        </li>
                      ))}</ul>
                    )}
                    <h4>Add products — click to add to "{c.name}"</h4>
                    {notInCol.length === 0 ? <p className="fi-note">Every product is already in this collection.</p> : (
                      <ul className="fi-col-products fi-col-picker">{notInCol.map(p => (
                        <li key={p.id} className="fi-col-product">
                          <button type="button" onClick={() => assignProductToCollection(p, c.name)} disabled={colAssigning.includes(p.id)}>
                            {p.image ? <img src={imgSrc(p.image)} alt="" /> : null}
                            <span><strong>{p.name}</strong><br />${p.price}{p.collection ? ` · in ${p.collection}` : ''}</span>
                            <span className="fi-col-add">+ Add</span>
                          </button>
                        </li>
                      ))}</ul>
                    )}
                  </section>
                );
              })
            )}
            <p className="fi-note">Collections are saved on the backend in server/data/collections.json — on the Render free disk they can reset if Render restarts or redeploys, the same as products and the theme.</p>
          </div>
        )}

        {tab === 'theme' && (
          <div className="fi-clickedit" onClick={() => { setEditPop(null); setAiPop(null); }}>
            <div className="fi-clickedit-bar">
              <span><strong>Click any text or image to edit it</strong> — it changes right there in the preview.</span>
              <div className="fi-theme-actions">
                <button type="button" onClick={saveTheme} disabled={themeSaving}>{themeSaving ? 'Saving…' : 'Save Theme'}</button>
                <button type="button" onClick={() => window.open('https://fragrancesin.vercel.app/', '_blank')}>Preview</button>
                <button type="button" onClick={resetTheme}>Reset to Defaults</button>
                <button type="button" onClick={() => { setEditPop(null); setAiPop(null); setTab('products'); }}>Done</button>
              </div>
            </div>
            {themeMsg && <p className="fi-admin-msg">{themeMsg}</p>}
            <p className="fi-note">No side bar — click the announcement bar, the header (menu, logo or its background), a headline, a trust item, an image, a heading or the coloured background in the preview below, and its settings open right there. Hover any gap between sections and press <strong>✦ Add with AI</strong> to add a section, a banner or a product in plain words — or click any element and press <strong>✦ Edit with AI</strong> in its panel to change it. Press Save Theme to make it live on the real shop. Theme is saved in server/data/theme.json on the Render free disk — it can reset if Render restarts or redeploys. Images: upload a photo or paste a link. The AI cannot generate images.</p>
            <div className="fi-theme-full" onClick={e => e.stopPropagation()}>
              <ThemePreview theme={themeForm} products={products} editable selected={editPop ? editPop.key : ''} onPick={pickTheme} onAiAdd={openAiAdd} onPickSection={pickSection} selectedSectionId={editPop && editPop.key.startsWith('section:') ? editPop.key.slice(8) : ''} onDeleteSection={deleteAiSection} onRemoveProduct={hideProductInSection} onRemoveBest={hideBestProduct} />
            </div>
            {editPop && (
              <div className="fi-edit-pop" style={{ left: editPop.x, top: editPop.y }} onClick={e => e.stopPropagation()} role="dialog" aria-label={editPopTitle(editPop.key)}>
                <div className="fi-edit-pop-head"><strong>{editPopTitle(editPop.key)}</strong><button type="button" onClick={() => setEditPop(null)} aria-label="Close editor">✕</button></div>
                <div className="fi-admin-form fi-edit-pop-body">
                  {!editPop.key.startsWith('section:') && editPop.key !== 'product' && (
                    <button type="button" className="fi-ai-edit-btn" onClick={openAiEdit}>✦ Edit with AI</button>
                  )}
                  {themePopFields()}
                </div>
                <button type="button" className="fi-edit-pop-done" onClick={() => setEditPop(null)}>Done</button>
              </div>
            )}
            {aiPop && (
              <div className="fi-edit-pop fi-ai-pop" style={{ left: aiPop.x, top: aiPop.y }} onClick={e => e.stopPropagation()} role="dialog" aria-label={aiPop.targetSectionId || aiPop.targetKey ? 'Edit with AI' : 'Add with AI'}>
                <div className="fi-edit-pop-head"><strong>✦ {aiPop.targetSectionId || aiPop.targetKey ? 'Edit with AI' : 'Add with AI'}</strong><button type="button" onClick={() => setAiPop(null)} aria-label="Close">✕</button></div>
                <div className="fi-admin-form fi-edit-pop-body">
                  <p className="fi-note">
                    {aiPop.targetSectionId || aiPop.targetKey
                      ? 'Change this in plain words — English or Roman Urdu.'
                      : `What should go ${aiPop.anchor ? (AI_ANCHORS.find(a => a.key === aiPop.anchor) || {}).label || aiPop.anchor : 'here'}? Type it in plain words.`}
                  </p>
                  <textarea autoFocus rows="3" placeholder={'e.g. "add a new arrivals section with 4 products" or "add a discount banner"'} value={aiPop.prompt} onChange={e => setAiPop(a => ({ ...a, prompt: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) runAiGenerate(); }} />
                  <button type="button" onClick={runAiGenerate} disabled={aiPop.busy || !aiPop.prompt.trim()}>{aiPop.busy ? 'Generating…' : '✦ Generate'}</button>
                  {aiPop.error && <p className="fi-admin-err">{aiPop.error}</p>}
                  {aiPop.result && (
                    <div className="fi-ai-result">
                      <p>{aiPop.result.message}</p>
                      {aiPop.result.section && <p className="fi-note">New: {aiPop.result.section.type} — “{aiPop.result.section.heading || aiPop.result.section.text || ''}”</p>}
                      {aiPop.result.product && <p className="fi-note">New product: {aiPop.result.product.name} — ${aiPop.result.product.price}</p>}
                      <p className="fi-note">{aiPop.result.source === 'ai' ? 'Made with live AI.' : 'Made with built-in suggestions — add OPENAI_API_KEY in Render to use live AI.'}</p>
                      <div className="fi-ai-result-actions">
                        <button type="button" onClick={applyAiResult}>{aiPop.targetSectionId || aiPop.targetKey ? 'Apply change' : aiPop.result.product ? 'Add product' : 'Add to preview'}</button>
                        <button type="button" onClick={() => setAiPop(a => ({ ...a, result: null }))}>Try again</button>
                      </div>
                    </div>
                  )}
                  <p className="fi-note">Nothing goes live until you press Save Theme. AI cannot generate images — upload a photo or paste a link for images.</p>
                </div>
                <button type="button" className="fi-edit-pop-done" onClick={() => setAiPop(null)}>Done</button>
              </div>
            )}
          </div>
        )}

        {tab === 'menu' && (
          <div>
            <h2>Shop menu</h2>
            <p>These links show in the shop header, the mobile menu and the footer. Change a label or link, then press Save Menu. Removing, adding, moving or resetting a link saves it right away.</p>
            <datalist id="fi-menu-links">
              <option value="#top" /><option value="#shop" /><option value="#collection" /><option value="#about" /><option value="#verify" />
            </datalist>
            {themeForm.menu.map((m, i) => (
              <div key={i} className="fi-menu-row">
                <input aria-label={`Menu item ${i + 1} label`} value={m.label} onChange={e => setMenuItem(i, 'label', e.target.value)} placeholder="Label, e.g. Shop" />
                <input aria-label={`Menu item ${i + 1} link`} value={m.href} onChange={e => setMenuItem(i, 'href', e.target.value)} placeholder="Link, e.g. #shop" list="fi-menu-links" />
                <button type="button" onClick={() => moveMenuItem(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                <button type="button" onClick={() => moveMenuItem(i, 1)} disabled={i === themeForm.menu.length - 1} aria-label="Move down">↓</button>
                <button type="button" onClick={() => removeMenuItem(i)}>Remove</button>
              </div>
            ))}
            <p>
              <button type="button" onClick={addMenuItem}>+ Add menu item</button>{' '}
              <button type="button" onClick={saveTheme} disabled={themeSaving}>{themeSaving ? 'Saving…' : 'Save Menu'}</button>{' '}
              <button type="button" onClick={resetMenu}>Reset to default menu</button>
            </p>
            {themeMsg && <p className="fi-admin-msg">{themeMsg}</p>}
            <p className="fi-note">Links must point to a part of the shop that already exists: #top (home), #shop (the collection), #collection (best sellers), #about, #verify (product verification). The menu is saved with the theme — on the Render free disk it can reset if Render restarts or redeploys (once MongoDB is connected it survives restarts). You can also edit a menu label by clicking the menu in the Theme tab preview.</p>
          </div>
        )}

        {tab === 'settings' && (
          <div>
            <h2>Change admin password</h2>
            <p>Your current password still works until you change it here. The new password is saved on the backend and works on any device once Render has redeployed.</p>
            <form className="fi-admin-form" onSubmit={changePassword}>
              <PwField placeholder="Current password" label="Current password" value={pwForm.current} onChange={e => setPwForm({ ...pwForm, current: e.target.value })} autoComplete="current-password" />
              <PwField placeholder="New password (at least 6 characters)" label="New password" value={pwForm.next} onChange={e => setPwForm({ ...pwForm, next: e.target.value })} autoComplete="new-password" />
              <PwField placeholder="Confirm new password" label="Confirm new password" value={pwForm.confirm} onChange={e => setPwForm({ ...pwForm, confirm: e.target.value })} autoComplete="new-password" />
              <button type="submit">Change password</button>
            </form>
            {pwMsg && <p className="fi-admin-msg">{pwMsg}</p>}
            <h2>Forgot password?</h2>
            <p>Send yourself a password reset link by email — no current password needed. The link goes to rajputfaraz086@gmail.com and works for 15 minutes.</p>
            <button onClick={sendForgot}>Send reset link to rajputfaraz086@gmail.com</button>
            {forgotMsg && <p className="fi-admin-msg">{forgotMsg}</p>}
            <h2>Store</h2>
            <p>Admin: https://fragrancesin.vercel.app/#admin<br />Backend: https://fragrancesin.onrender.com<br />Shop: https://fragrancesin.vercel.app</p>
            <p className="fi-note">For a permanent password that survives a Render restart, also set ADMIN_PASSWORD in Render and REACT_APP_ADMIN_PASSWORD in Vercel to the same new value. A password changed here only is stored on the Render disk, which can reset on a free-plan restart.</p>
            <button onClick={exportCsv}>Export products (CSV)</button>{' '}
            <button onClick={logout}>Log out</button>
          </div>
        )}
      </main>
    </div>
  );
}
