import React, { useCallback, useEffect, useRef, useState } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'https://fragrancesin.onrender.com';
// Admin password: set REACT_APP_ADMIN_PASSWORD in Vercel and
// ADMIN_PASSWORD in Render to the same value to change it permanently.
// A password changed in Settings is stored on the backend and works
// alongside that env password (see server/index.js).
const ADMIN_PASSWORD = process.env.REACT_APP_ADMIN_PASSWORD || 'fragrances-admin';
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
  headerBg: '#ffffff',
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
    headerBg: typeof d.headerBg === 'string' && d.headerBg.trim() ? d.headerBg : DEFAULT_THEME.headerBg,
    menu: menuList.length ? menuList : DEFAULT_THEME.menu,
  };
}


function imgSrc(image) {
  if (!image) return '';
  return image.startsWith('http') ? image : `${API_URL}${image}`;
}
function norm(p) {
  return { ...p, status: p.status === 'Disabled' ? 'Disabled' : 'Available', stock: p.stock === undefined || p.stock === null || p.stock === '' ? 0 : Math.max(0, Number(p.stock) || 0), category: p.category || '', serial: p.serial || '' };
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

const EMPTY_FORM = { id: null, name: '', price: '', notes: '', tag: '', shade: '#111111', image: '', description: '', stock: '', category: '', status: 'Available', serial: '' };

const PREVIEW_ICONS = ['\uD83D\uDE9A', '\u2713', '\u25C6', '\u21BB'];
// Live homepage preview for the Theme Editor — and the editor itself.
// Click-to-edit: in the admin Theme tab every text and image in this
// preview is clickable. Clicking one opens a small editor panel anchored
// to that element (no side bar); typing there updates the draft theme
// instantly in the preview. Preview-only: its buttons and links do
// nothing (no navigation, nothing added to a bag).
function ThemePreview({ theme, products, editable, selected, onPick }) {
  const visible = (products || []).filter(p => p.status !== 'Disabled');
  const best = visible.slice(0, 4);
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
  return (
    <div className="fi fi-theme-live" style={{ '--fi-primary': colors.primary, '--fi-cream': colors.cream, '--fi-gold': colors.gold, '--fi-button': colors.button }}>
      <div className="fi-topbar" {...pick('topbar')}><span>{theme.topbarText}</span></div>
      <div className="fi-theme-live-head" {...pick('headerBg', { background: theme.headerBg })}>
        <span {...pick('menu')}>{theme.menu.map(m => m.label).join('  ')}</span>
        <span {...pick('logoText')}><span className="fi-mark">FI</span> {theme.logoText}</span>
        <span>Bag</span>
      </div>
      <section className="fi-hero fi-hero-new" {...pick('colors')}>
        <div className="fi-hero-copy">
          <p className="fi-eyebrow">FRAGRANCES IN</p>
          <h1 {...pick('heroHeadline')}>{theme.heroHeadline}<br /><em>{theme.heroHeadlineEm}</em></h1>
          <p className="fi-sub" {...pick('heroSubtext')}>{theme.heroSubtext}</p>
          <span className="fi-cta" {...pick('heroButtonText')}>{theme.heroButtonText}</span>
        </div>
        <div className="fi-hero-visual" aria-hidden="true" {...pick('heroImage')}>
          {theme.heroImage ? (
            <img className="fi-hero-img" src={imgSrc(theme.heroImage)} alt="" />
          ) : (
            <>
              <span className="fi-hero-flower">&#10047;</span>
              <div className="fi-hero-bottle" style={{ background: best[0] ? best[0].shade : '#111111' }}>
                <span className="fi-hero-cap" />
                <span className="fi-hero-label"><strong>FI</strong>FRAGRANCES IN</span>
              </div>
              <span className="fi-hero-flower fi-hero-flower-2">&#10047;</span>
            </>
          )}
        </div>
      </section>
      <section className="fi-trust" aria-label="Why shop with us">
        {theme.trust.map((t, i) => (
          <div key={i} {...pick(`trust:${i}`)}><span className="fi-trust-ic">{PREVIEW_ICONS[i] || '\u2713'}</span><strong>{t.title}</strong><span>{t.sub}</span></div>
        ))}
      </section>
      <section className="fi-best">
        <h2 {...pick('bestHeading')}>{theme.bestHeading}</h2>
        <div className="fi-grid">
          {best.map(p => (
            <article key={p.id} className="fi-card" {...pick('product')}>
              {p.image ? (
                <div className="fi-photo"><img src={imgSrc(p.image)} alt={p.name} />{p.tag && <em>{p.tag}</em>}</div>
              ) : (
                <div className="fi-bottle" style={{ background: p.shade }}><span>FI</span>{p.tag && <em>{p.tag}</em>}</div>
              )}
              <h3>{p.name}</h3>
              <p>{p.notes}</p>
              <div className="fi-row"><strong>${p.price}</strong><button type="button" title="Preview only — does not add to the bag">Add to bag</button></div>
            </article>
          ))}
        </div>
      </section>
      <section className="fi-story">
        <div className="fi-story-copy" {...pick('colors')}>
          <p className="fi-eyebrow">FRAGRANCES IN</p>
          <h2 {...pick('storyHeading')}>{theme.storyHeading}</h2>
          <p {...pick('storyText')}>{theme.storyText}</p>
          <span className="fi-cta fi-cta-light">ABOUT US &rarr;</span>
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
  const [authed, setAuthed] = useState(sessionStorage.getItem('fi-admin') === '1');
  const [pw, setPw] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [tab, setTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState([]);
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState(ADMIN_EMAIL);
  const [forgotMsg, setForgotMsg] = useState('');
  const [resetToken, setResetToken] = useState(() => {
    const m = window.location.hash.match(/reset=([A-Za-z0-9]+)/);
    return m ? m[1] : '';
  });
  const [resetForm, setResetForm] = useState({ next: '', confirm: '' });
  const [themeForm, setThemeForm] = useState(DEFAULT_THEME);
  const [themeMsg, setThemeMsg] = useState('');
  const [themeSaving, setThemeSaving] = useState(false);
  // Click-to-edit: which preview element is being edited, and where its
  // small editor panel sits on screen (anchored to the clicked element).
  const [editPop, setEditPop] = useState(null);
  const [resetMsg, setResetMsg] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const importRef = useRef(null);

  const headers = useCallback(() => ({ 'x-admin-password': sessionStorage.getItem('fi-admin-pw') || ADMIN_PASSWORD }), []);

  const loadTheme = useCallback(() => {
    fetch(`${API_URL}/api/theme`).then(r => r.json()).then(d => setThemeForm(mergeTheme(d))).catch(() => {});
  }, []);
  const load = useCallback(() => {
    fetch(`${API_URL}/api/products`).then(r => r.json()).then(d => Array.isArray(d) && setProducts(d.map(norm))).catch(() => {});
    fetch(`${API_URL}/api/orders`, { headers: headers() }).then(r => r.json()).then(d => Array.isArray(d) && setOrders(d)).catch(() => {});
  }, [headers]);
  useEffect(() => { if (authed) { load(); loadTheme(); } }, [authed, load, loadTheme]);

  const login = async (e) => {
    e.preventDefault();
    setPwErr('');
    // Verify against the live backend first, so a password changed in
    // Settings works. Fall back to the env password if the backend
    // cannot be reached (Render free service asleep).
    try {
      const res = await fetch(`${API_URL}/api/orders`, { headers: { 'x-admin-password': pw } });
      if (res.ok) {
        sessionStorage.setItem('fi-admin', '1');
        sessionStorage.setItem('fi-admin-pw', pw);
        setAuthed(true);
        return;
      }
      if (res.status === 401) { setPwErr('Wrong password. Try again.'); return; }
    } catch { /* backend unreachable — fall through to local check */ }
    if (pw === ADMIN_PASSWORD) {
      sessionStorage.setItem('fi-admin', '1');
      sessionStorage.setItem('fi-admin-pw', pw);
      setAuthed(true);
    } else setPwErr('Wrong password. Try again.');
  };
  const logout = () => { sessionStorage.removeItem('fi-admin'); sessionStorage.removeItem('fi-admin-pw'); setAuthed(false); setPw(''); };

  const uploadImage = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', headers: headers(), body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setForm(f => ({ ...f, image: data.url }));
      setMsg('Image uploaded — it will show on the product card.');
    } catch { setMsg('Image upload failed. Try a smaller JPG/PNG, or paste an image link below instead.'); }
    setUploading(false);
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    if (!form.name || form.price === '') { setMsg('Name and price are required.'); return; }
    setMsg('Saving…');
    const body = { name: form.name, price: Number(form.price), notes: form.notes, tag: form.tag, shade: form.shade, image: form.image, description: form.description, stock: form.stock === '' ? 0 : Number(form.stock), category: form.category, status: form.status, serial: form.serial };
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
      load(); setTab('products');
    } catch { setMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const editProduct = (p) => {
    setForm({ id: p.id, name: p.name, price: String(p.price), notes: p.notes || '', tag: p.tag || '', shade: p.shade || '#111111', image: p.image || '', description: p.description || '', stock: String(p.stock ?? 0), category: p.category || '', status: p.status || 'Available', serial: p.serial || '' });
    setMsg('');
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

  const exportCsv = () => {
    const rows = [['Name', 'Price', 'Category', 'Status', 'Stock', 'Serial', 'Tag', 'Notes'].join(',')].concat(
      products.map(p => [p.name, p.price, p.category || '', p.status || 'Available', p.stock ?? 0, p.serial || '', p.tag || '', (p.notes || '').replace(/,/g, ' ')].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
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
      if (d.emailSent) setForgotMsg(`Reset link sent to ${ADMIN_EMAIL} — check your inbox. The link works for 1 hour.`);
      else if (d.emailPending) setForgotMsg(`Reset link is being sent to ${ADMIN_EMAIL} — check your inbox in a minute. The link works for 1 hour.`);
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

  const saveTheme = async (e) => {
    if (e) e.preventDefault();
    setThemeSaving(true);
    setThemeMsg('Saving theme…');
    try {
      const res = await fetch(`${API_URL}/api/theme`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify(themeForm),
      });
      if (res.status === 401) { setThemeMsg('Not authorised — log out and log in again with the current password.'); setThemeSaving(false); return; }
      if (res.status === 404) { setThemeMsg('Backend update is not live yet — Render is still deploying the new code. Wait a few minutes and try again.'); setThemeSaving(false); return; }
      if (!res.ok) { setThemeMsg('Could not save the theme.'); setThemeSaving(false); return; }
      setThemeMsg('Theme saved. Open Preview to see it on the shop — Vercel serves the same front end, so it applies as soon as the backend has it.');
    } catch { setThemeMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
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
    setThemeForm(f => {
      const menu = [...f.menu];
      const j = i + dir;
      if (j < 0 || j >= menu.length) return f;
      [menu[i], menu[j]] = [menu[j], menu[i]];
      return { ...f, menu };
    });
  };
  const addMenuItem = () => {
    setThemeForm(f => ({ ...f, menu: [...f.menu, { label: 'New link', href: '#shop' }] }));
  };
  const removeMenuItem = (i) => {
    if (themeForm.menu.length <= 1) { setThemeMsg('The menu needs at least one item.'); return; }
    setThemeForm(f => ({ ...f, menu: f.menu.filter((_, j) => j !== i) }));
  };
  const resetMenu = () => {
    setThemeForm(f => ({ ...f, menu: DEFAULT_THEME.menu }));
    setThemeMsg('Menu reset to the default — press Save Menu to apply it.');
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
  const EDIT_TITLES = {
    topbar: 'Announcement bar', logoText: 'Logo text', headerBg: 'Header background', menu: 'Menu links',
    heroHeadline: 'Hero headline', heroSubtext: 'Hero subtext', heroButtonText: 'Hero button text',
    heroImage: 'Hero image', storyImage: 'Story image', bestHeading: 'Best Sellers heading',
    storyHeading: 'Story heading', storyText: 'Story text', subscribeEyebrow: 'Subscribe — small heading',
    subscribeHeading: 'Subscribe heading', footerText: 'Footer text', colors: 'Colours', product: 'Products',
  };
  const editPopTitle = (key) => key && key.startsWith('trust:') ? `Trust strip — item ${Number(key.split(':')[1]) + 1}` : (EDIT_TITLES[key] || 'Edit');
  // Fields for the small editor panel, by clicked element. Typing here
  // updates the draft theme, so the preview changes instantly.
  const themePopFields = () => {
    if (!editPop) return null;
    const key = editPop.key;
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
    if (key === 'bestHeading' || key === 'storyHeading' || key === 'subscribeEyebrow' || key === 'footerText') return (<label>{editPopTitle(key)}<input autoFocus value={themeForm[key]} onChange={e => setThemeForm({ ...themeForm, [key]: e.target.value })} /></label>);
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
      sessionStorage.setItem('fi-admin-pw', pwForm.next);
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('Password changed. Use the new password next time you log in.');
    } catch { setPwMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  if (!authed) {
    return (
      <div className="fi-adm-lock">
        <button className="fi-admin-back" onClick={onBack}>← Back to shop</button>
        <div className="fi-adm-lock-card">
          <span className="fi-mark">FI</span>
          <h1>Fragrances In — Admin</h1>
          {resetToken ? (
            <div>
              <p>Reset your admin password. The link works for 1 hour and can only be used once.</p>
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
    );
  }

  const revenue = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  const filtered = products.filter(p => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (catFilter !== 'All' && (p.category || '') !== catFilter) return false;
    if (statusFilter !== 'All' && (p.status || 'Available') !== statusFilter) return false;
    return true;
  });
  const lowStock = products.filter(p => (p.stock ?? 0) <= 5);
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
  const titles = { dashboard: 'Dashboard', orders: 'Orders', products: 'Products', add: form.id ? 'Edit Product' : 'Create Product', settings: 'Settings', theme: 'Theme', menu: 'Menu' };
  const nav = [['dashboard', 'Dashboard'], ['orders', 'Orders'], ['products', 'All Products'], ['add', 'Add Product'], ['theme', 'Theme'], ['menu', 'Menu'], ['settings', 'Settings']];

  return (
    <div className="fi-adm">
      <aside className="fi-adm-side">
        <div className="fi-adm-brand"><span className="fi-mark">FI</span><span>FRAGRANCES IN</span></div>
        <nav>
          {nav.map(([key, label]) => (
            <button key={key} className={tab === key || (key === 'products' && tab === 'add') ? 'active' : ''} onClick={() => { setTab(key); setMsg(''); if (key !== 'add') setForm(EMPTY_FORM); }}>{label}</button>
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
              <div className="fi-stat"><strong>{orders.length}</strong><span>Orders</span></div>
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
                <li key={o.id}>Order #{o.id} — ${o.total} — {new Date(o.createdAt).toLocaleString()} — {(o.items || []).map(i => `${i.name} x${i.qty || 1}`).join(', ')}</li>
              ))}</ul>
            )}
            <button onClick={() => { setForm(EMPTY_FORM); setTab('add'); }}>+ Add a product</button>
          </div>
        )}

        {tab === 'orders' && (
          <div>
            <h2>All orders ({orders.length})</h2>
            <button onClick={load}>Refresh</button>
            {orders.length === 0 ? <p>No orders yet.</p> : (
              <ul className="fi-admin-list">{[...orders].reverse().map(o => (
                <li key={o.id}><strong>Order #{o.id}</strong> — ${o.total} — {new Date(o.createdAt).toLocaleString()}<br />{(o.items || []).map(i => `${i.name} x${i.qty || 1} ($${i.price})`).join(', ')}<br />Customer: {o.customer?.name || '-'} {o.customer?.email || ''} {o.customer?.phone || ''} {o.customer?.address || ''}</li>
              ))}</ul>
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
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="All">All Products</option>
                <option value="Available">Available</option>
                <option value="Disabled">Disabled</option>
              </select>
              <button onClick={() => { setSearch(''); setCatFilter('All'); setStatusFilter('All'); }}>Clear Filters</button>
            </div>
            {selected.length > 0 && <p>{selected.length} selected <button onClick={deleteSelected}>Delete selected</button></p>}
            <div className="fi-adm-table-wrap">
              <table className="fi-adm-table">
                <thead><tr><th><input type="checkbox" checked={filtered.length > 0 && filtered.every(p => selected.includes(p.id))} onChange={e => setSelected(e.target.checked ? filtered.map(p => p.id) : [])} aria-label="Select all" /></th><th>Name</th><th>Serial</th><th>Status</th><th>Stock</th><th>Price</th><th>Actions</th></tr></thead>
                <tbody>
                  {filtered.map(p => (
                    <tr key={p.id}>
                      <td><input type="checkbox" checked={selected.includes(p.id)} onChange={e => setSelected(s => e.target.checked ? [...s, p.id] : s.filter(x => x !== p.id))} aria-label={`Select ${p.name}`} /></td>
                      <td>
                        <span className="fi-adm-cell-name">
                          {p.image ? <img className="fi-admin-thumb" src={imgSrc(p.image)} alt="" /> : <span className="fi-adm-swatch" style={{ background: p.shade || '#111' }}>FI</span>}
                          <span><strong>{p.name}</strong><small>{p.notes}{p.category ? ` • ${p.category}` : ''}</small></span>
                        </span>
                      </td>
                      <td>{p.serial || '\u2014'}</td>
                      <td><button className={`fi-adm-status ${p.status === 'Disabled' ? 'off' : 'on'}`} onClick={() => toggleStatus(p)} title="Click to change status"><span className="fi-adm-dot" />{p.status || 'Available'}</button></td>
                      <td className={p.stock <= 5 ? 'fi-adm-stock-low' : ''}>{p.stock ?? 0}</td>
                      <td>${p.price}</td>
                      <td><button onClick={() => editProduct(p)}>Edit</button> <button onClick={() => deleteProduct(p.id, p.name)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && <p className="fi-empty">No products match these filters.</p>}
            </div>
            <p className="fi-note">Showing {filtered.length} of {products.length} products. Click a status to make a product Available or Disabled — Disabled products do not show in the shop. Use Edit to change a product's name, price, stock or category.</p>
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
                <input type="file" accept="image/*" onChange={e => uploadImage(e.target.files[0])} />
              </label>
              {uploading && <p>Uploading image…</p>}
              <input placeholder="Or paste an image link (https://…)" value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} />
              {form.image && <img className="fi-admin-preview" src={imgSrc(form.image)} alt="Product preview" />}
              <button type="submit">{form.id ? 'Save changes' : 'Add product — go live'}</button>
              {form.id && <button type="button" onClick={() => { setForm(EMPTY_FORM); setTab('products'); }}>Cancel edit</button>}
            </form>
          </div>
        )}

        {tab === 'theme' && (
          <div className="fi-clickedit" onClick={() => setEditPop(null)}>
            <div className="fi-clickedit-bar">
              <span><strong>Click any text or image to edit it</strong> — it changes right there in the preview.</span>
              <div className="fi-theme-actions">
                <button type="button" onClick={saveTheme} disabled={themeSaving}>{themeSaving ? 'Saving…' : 'Save Theme'}</button>
                <button type="button" onClick={() => window.open('https://fragrancesin.vercel.app/', '_blank')}>Preview</button>
                <button type="button" onClick={resetTheme}>Reset to Defaults</button>
                <button type="button" onClick={() => { setEditPop(null); setTab('products'); }}>Done</button>
              </div>
            </div>
            {themeMsg && <p className="fi-admin-msg">{themeMsg}</p>}
            <p className="fi-note">No side bar — click the announcement bar, the header (menu, logo or its background), a headline, a trust item, an image, a heading or the coloured background in the preview below, and its settings open right there. Press Save Theme to make it live on the real shop. Theme is saved in server/data/theme.json on the Render free disk — it can reset if Render restarts or redeploys. Images: upload a photo or paste a link. This editor cannot generate AI images — there is no image-generation service connected.</p>
            <div className="fi-theme-full" onClick={e => e.stopPropagation()}>
              <ThemePreview theme={themeForm} products={products} editable selected={editPop ? editPop.key : ''} onPick={pickTheme} />
            </div>
            {editPop && (
              <div className="fi-edit-pop" style={{ left: editPop.x, top: editPop.y }} onClick={e => e.stopPropagation()} role="dialog" aria-label={editPopTitle(editPop.key)}>
                <div className="fi-edit-pop-head"><strong>{editPopTitle(editPop.key)}</strong><button type="button" onClick={() => setEditPop(null)} aria-label="Close editor">✕</button></div>
                <div className="fi-admin-form fi-edit-pop-body">{themePopFields()}</div>
                <button type="button" className="fi-edit-pop-done" onClick={() => setEditPop(null)}>Done</button>
              </div>
            )}
          </div>
        )}

        {tab === 'menu' && (
          <div>
            <h2>Shop menu</h2>
            <p>These links show in the shop header, the mobile menu and the footer. Change a label or link, move an item up or down, remove one, or add a new one — then press Save Menu.</p>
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
            <p className="fi-note">Links must point to a part of the shop that already exists: #top (home), #shop (the collection), #collection (best sellers), #about, #verify (product verification). The menu is saved with the theme in server/data/theme.json on the Render free disk — it can reset if Render restarts or redeploys. You can also edit a menu label by clicking the menu in the Theme tab preview.</p>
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
            <p>Send yourself a password reset link by email — no current password needed. The link goes to rajputfaraz086@gmail.com and works for 1 hour.</p>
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
