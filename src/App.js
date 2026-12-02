import React, { useEffect, useMemo, useRef, useState } from 'react';
import { products as localProducts } from './data/products';
import { productPhoto, collectionPhoto } from './previewImages';
import Admin from './Admin';
import { normalizeSections, CustomSectionsAt } from './CustomSections';
import './App.css';

// Backend (Render) — products and orders come from here.
// If the backend is asleep / unreachable, the shop falls back to
// the local product list so the site never goes blank.
const API_URL = process.env.REACT_APP_API_URL || 'https://fragrancesin.onrender.com';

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
  hiddenBestIds: [],
  menu: [
    { label: 'Home', href: '#top' },
    { label: 'Shop', href: '#shop' },
    { label: 'Collection', href: '#collection' },
    { label: 'About', href: '#about' },
    { label: 'Track Your Order', href: '#track' },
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

const TRUST_ICONS = ['\uD83D\uDE9A', '\u2713', '\u25C6', '\u21BB'];
function shopImgSrc(image) {
  if (!image) return '';
  return image.startsWith('http') ? image : `${API_URL}${image}`;
}
// Product photos: the product's own image wins, otherwise its
// approved preview photo (see previewImages.js) — the same rule the
// Theme editor preview uses, so the editor shows what the shop shows.
function productImg(p) {
  return productPhoto(p, shopImgSrc);
}
// Starter collections, used until the backend answers — the admin
// can rename, add or delete collections, and products carry a
// `collection` field holding the collection name.
const DEFAULT_COLLECTIONS = [
  { id: 1, name: 'Best Sellers', description: 'Our most-loved fragrances, chosen by customers.', image: '' },
  { id: 2, name: 'New Arrivals', description: 'The latest additions to the collection.', image: '' },
  { id: 3, name: 'Luxury', description: 'Our most premium, indulgent fragrances.', image: '' },
  { id: 4, name: 'Signature', description: 'The signature Fragrances In scents.', image: '' },
];

export default function App() {
  const [products, setProducts] = useState(localProducts);
  const [collections, setCollections] = useState(DEFAULT_COLLECTIONS);
  const [apiLive, setApiLive] = useState(false);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [filter, setFilter] = useState('All');
  const [menuOpen, setMenuOpen] = useState(false);
  // Liquid Glass hero: the id of the fragrance featured in the glass
  // bubble (null = first visible product). Tapping a satellite bubble
  // below the hero sets this; the bubble always falls back to the
  // first visible product.
  const [featuredId, setFeaturedId] = useState(null);
  const cartCountRef = useRef(null);
  // Bubble cross-fade (preview .bubble.swap): when the featured
  // fragrance changes, the photo fades out over .45s / scales 1.06
  // while the next one fades in — same 220ms swap timing as the preview.
  const [bubbleImg, setBubbleImg] = useState(() => productImg(localProducts[0]));
  const [bubbleSwap, setBubbleSwap] = useState(false);
  // Hero auto-slide: advance the featured fragrance every 4s (see the
  // effect below). A manual satellite tap resets the timer because the
  // effect re-runs whenever featuredId changes.
  const [heroHover, setHeroHover] = useState(false);
  // Click spray: golden mist bursts at the cursor + a spray sound +
  // a vibration where the device supports it.
  const [sprays, setSprays] = useState([]);
  const sprayIdRef = useRef(0);
  const sprayTimersRef = useRef([]);
  const sprayAudioRef = useRef(null);
  const sprayNoiseRef = useRef(null);
  const sprayDownRef = useRef(null);
  const sprayLastRef = useRef(0);
  const sprayLastPointerRef = useRef(0);
  const headerRef = useRef(null);
  const navRef = useRef(null);
  const logoRef = useRef(null);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [admin, setAdmin] = useState((window.location.hash === '#admin' || window.location.hash.startsWith('#admin?')));
  const [detailId, setDetailId] = useState(() => {
    const m = window.location.hash.match(/^#product-(\d+)$/);
    return m ? Number(m[1]) : null;
  });
  const [detailQty, setDetailQty] = useState(1);
  const [verify, setVerify] = useState(window.location.hash === '#verify');
  const [checkoutPage, setCheckoutPage] = useState(window.location.hash === '#checkout');
  const [contactPage, setContactPage] = useState(window.location.hash === '#contact');
  // Track Your Order (#track) — live USPS tracking on the shop itself.
  // The number can be prefilled from the admin ("View tracking") via
  // #track?number=…; the lookup then runs automatically.
  const [trackPage, setTrackPage] = useState(window.location.hash === '#track' || window.location.hash.startsWith('#track?'));
  const [trackInput, setTrackInput] = useState('');
  const [trackResult, setTrackResult] = useState(null);
  const [trackErr, setTrackErr] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackNotConfigured, setTrackNotConfigured] = useState(false);
  const trackAutoRef = useRef('');
  const trackInputRef = useRef(null);
  // Contact Us AI agent — chat state. The chat is a large inline panel
  // on the Contact Us page (#contact) only, always visible — no floating
  // button. The greeting is seeded so the panel is never empty.
  const AI_GREETING = 'Hello! I am the Fragrances In assistant. Ask me about our fragrances, prices, delivery, Cash on Delivery or authenticity.';
  const [aiMessages, setAiMessages] = useState([{ role: 'ai', text: AI_GREETING }]);
  const [aiInput, setAiInput] = useState('');
  const [aiSending, setAiSending] = useState(false);
  const [aiEnded, setAiEnded] = useState(false);
  const [aiEndMsg, setAiEndMsg] = useState('');
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '', address: '', city: '', postalCode: '', notes: '' });
  const [coErr, setCoErr] = useState('');
  const [coPlacing, setCoPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  // The saved theme is cached in localStorage so the header menu stays
  // stable: without this, a slow or failed theme fetch left the default
  // menu on screen while the saved menu applied only after the fetch —
  // so a menu item flickered in and out between loads. The cache always
  // holds the last saved theme; a failed fetch keeps it instead of
  // falling back to the defaults.
  const [theme, setTheme] = useState(() => {
    try {
      const raw = window.localStorage.getItem('fi-theme');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return mergeTheme(parsed);
      }
    } catch {}
    return DEFAULT_THEME;
  });
  const [subEmail, setSubEmail] = useState('');
  const [subMsg, setSubMsg] = useState('');
  const [subErr, setSubErr] = useState(false);
  const [subSending, setSubSending] = useState(false);
  // Header scrollspy: the menu highlight follows the section in view.
  const [activeSection, setActiveSection] = useState('#top');

  useEffect(() => {
    const onHash = () => {
      // Single-active-panel rule: navigating anywhere closes the bag
      // drawer and the mobile menu — only the clicked thing shows.
      setCartOpen(false);
      setMenuOpen(false);
      setAdmin((window.location.hash === '#admin' || window.location.hash.startsWith('#admin?')));
      setVerify(window.location.hash === '#verify');
      setCheckoutPage(window.location.hash === '#checkout');
      setContactPage(window.location.hash === '#contact');
      setTrackPage(window.location.hash === '#track' || window.location.hash.startsWith('#track?'));
      if (window.location.hash === '#checkout') setPlacedOrder(null);
      if (window.location.hash !== '#verify') setVerifyResult(null);
      if (!window.location.hash.startsWith('#track')) { setTrackResult(null); setTrackErr(''); setTrackNotConfigured(false); trackAutoRef.current = ''; }
      const m = window.location.hash.match(/^#product-(\d+)$/);
      setDetailId(m ? Number(m[1]) : null);
      setDetailQty(1);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Header scrollspy: the menu highlight follows the section in view
  // as the user scrolls up or down. On the main scroll, the active
  // section is the last one whose top has passed 40% down the
  // viewport (Home = the hero at the very top). The Track / Contact
  // pages are not part of the scroll, so they set the highlight from
  // their own state; detail / verify / checkout keep whatever was
  // active. The `active` class reuses the menu hover style, so the
  // highlight glides via the existing .25s transition — desktop nav,
  // header Track link, mobile menu and bottom nav all read it.
  // (Reads detailId, not detail: detail is derived after the admin
  // early-return below, so it cannot be a dependency up here.)
  useEffect(() => {
    if (trackPage) { setActiveSection('#track'); return; }
    if (contactPage) { setActiveSection('#contact'); return; }
    if (detailId || verify || checkoutPage) return;
    const sections = [
      { href: '#top', el: document.querySelector('.fi-hero') },
      { href: '#collection', el: document.getElementById('collection') },
      { href: '#shop', el: document.getElementById('shop') },
      { href: '#about', el: document.getElementById('about') },
    ].filter(s => s.el);
    if (!sections.length) return;
    const update = () => {
      const line = window.scrollY + window.innerHeight * 0.4;
      let current = '#top';
      for (const s of sections) {
        if (s.el.getBoundingClientRect().top + window.scrollY <= line) current = s.href;
      }
      setActiveSection(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [detailId, verify, checkoutPage, contactPage, trackPage, theme.menu]);

  // Single-active-panel rule: at most ONE of the bag drawer / mobile
  // menu may be open. A click anywhere outside the open panel (and
  // outside its trigger buttons) closes it, so only the thing the
  // user clicked stays visible, and only while they are using it.
  // The openers already close the other panel (see the bag / menu
  // buttons); this effect handles clicks on anything else.
  useEffect(() => {
    if (!cartOpen && !menuOpen) return;
    const onDown = (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('.fi-cart, .fi-mobile-menu, .fi-cart-btn, .fi-bottom-bag, .fi-mobile-bag, .fi-menu-btn')) return;
      setCartOpen(false);
      setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [cartOpen, menuOpen]);

  useEffect(() => {
    fetch(`${API_URL}/api/theme`)
      .then(r => { if (!r.ok) throw new Error('Theme error'); return r.json(); })
      .then(data => {
        setTheme(mergeTheme(data));
        try { window.localStorage.setItem('fi-theme', JSON.stringify(data)); } catch {}
      })
      .catch(() => { /* keep the cached/default theme — the menu stays stable */ });
  }, []);

  // Greedy header: the inline menu only shows when it fits beside the
  // centred logo with breathing room. Otherwise the header collapses to
  // the hamburger + centred logo pattern (bag inside the menu), so menu
  // items can never wrap or crowd the logo at any width or menu length.
  useEffect(() => {
    const check = () => {
      const header = headerRef.current;
      const nav = navRef.current;
      const logo = logoRef.current;
      if (!header || !nav || !logo) return;
      if (getComputedStyle(nav).display === 'none') { setNavCollapsed(false); return; }
      const headerLeft = header.getBoundingClientRect().left;
      const logoLeft = logo.getBoundingClientRect().left - headerLeft;
      const available = logoLeft - 28 - 24; // left padding + breathing room
      // scrollWidth is useless here: the nav stretches to fill the header,
      // so scrollWidth is the stretched width, not the menu's own width.
      // Measure the menu's real width from its last item's right edge.
      const navLeft = nav.getBoundingClientRect().left;
      const last = nav.lastElementChild;
      const contentWidth = last
        ? last.getBoundingClientRect().right - navLeft
        : nav.scrollWidth;
      setNavCollapsed(contentWidth > available);
    };
    check();
    window.addEventListener('resize', check);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(check).catch(() => {});
    return () => window.removeEventListener('resize', check);
  }, [theme.menu]);

  useEffect(() => {
    fetch(`${API_URL}/api/products`)
      .then(r => { if (!r.ok) throw new Error('API error'); return r.json(); })
      .then(data => { if (Array.isArray(data) && data.length) { setProducts(data); setApiLive(true); } })
      .catch(() => { /* fallback to localProducts — site still works */ });
    fetch(`${API_URL}/api/collections`)
      .then(r => { if (!r.ok) throw new Error('Collections error'); return r.json(); })
      .then(data => { if (Array.isArray(data) && data.length) setCollections(data); })
      .catch(() => { /* keep the starter collections */ });
  }, []);

  const doVerify = (e) => {
    e.preventDefault();
    const code = verifyCode.trim().toLowerCase();
    if (!code) { setVerifyResult({ status: 'bad', message: 'Please enter a serial code.' }); return; }
    const found = products.find(p => (p.serial || '').trim().toLowerCase() === code);
    if (found && found.status !== 'Disabled') setVerifyResult({ status: 'ok', product: found });
    else setVerifyResult({ status: 'bad', message: found ? 'This code belongs to a product that is no longer available.' : 'Code not found — this is not an authentic Fragrances In product.' });
  };

  // Track Your Order — live tracking on the shop itself, via
  // GET /api/track/:number on the backend (17TRACK, see
  // server/track17.js). If tracking is not set up yet (no key in
  // Render) the backend answers 503 with configured: false and the
  // official USPS link, so the customer still gets a working way
  // to check their parcel.
  const doTrack = async (num) => {
    const number = String(num ?? trackInput).trim();
    if (!number) { setTrackErr('Please enter a tracking number.'); return; }
    setTrackLoading(true);
    setTrackErr('');
    setTrackResult(null);
    setTrackNotConfigured(false);
    try {
      const r = await fetch(`${API_URL}/api/track/${encodeURIComponent(number)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (data.configured === false) setTrackNotConfigured(true);
        setTrackErr(data.error || 'Could not check tracking just now.');
        if (data.uspsUrl) setTrackResult({ uspsUrl: data.uspsUrl, trackingNumber: data.trackingNumber || number });
        return;
      }
      setTrackResult(data);
    } catch {
      setTrackErr('Could not reach the shop backend — please try again in a minute.');
      setTrackResult({ uspsUrl: `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(number)}`, trackingNumber: number });
    } finally {
      setTrackLoading(false);
    }
  };

  // Clear the tracking form so a new number can be typed straight away.
  const clearTrack = () => {
    setTrackInput('');
    setTrackResult(null);
    setTrackErr('');
    setTrackNotConfigured(false);
    if (trackInputRef.current) trackInputRef.current.focus();
  };

  // A prefilled number in the hash (#track?number=…) — e.g. the
  // admin's "View tracking" link — runs the lookup automatically,
  // once per number.
  useEffect(() => {
    if (!trackPage) return;
    const m = window.location.hash.match(/number=([A-Za-z0-9]+)/);
    const n = m ? m[1] : '';
    if (n && trackAutoRef.current !== n) {
      trackAutoRef.current = n;
      setTrackInput(n);
      doTrack(n);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackPage]);

  // Newsletter subscribe — posts to POST /api/subscribe, which
  // validates, saves permanently (MongoDB) and emails the admin.
  // Empty/invalid emails are rejected on the page; a duplicate
  // address gets a friendly "already subscribed" instead of an
  // error; a failed request shows a proper error message.
  const doSubscribe = async (e) => {
    e.preventDefault();
    const email = subEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSubErr(true);
      setSubMsg('Please enter a valid email address.');
      return;
    }
    if (subSending) return;
    setSubSending(true);
    setSubErr(false);
    setSubMsg('');
    try {
      const r = await fetch(`${API_URL}/api/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not subscribe — please try again.');
      if (d.already) {
        setSubErr(false);
        setSubMsg('You are already subscribed — thank you! We will email you about new arrivals and exclusive offers.');
      } else {
        setSubErr(false);
        setSubMsg('Thank you — you are on the list. We will email you about new arrivals and exclusive offers.');
      }
      setSubEmail('');
    } catch (err) {
      setSubErr(true);
      const msg = err && err.message ? err.message : '';
      // A failed request (backend down / offline) surfaces as a bare
      // "Failed to fetch" — show a plain-English message instead.
      setSubMsg(msg === 'Failed to fetch' || (err && err.name === 'TypeError')
        ? 'Could not subscribe — please check your connection and try again.'
        : (msg || 'Could not subscribe — please try again.'));
    } finally {
      setSubSending(false);
    }
  };


  // Contact Us AI agent — one question at a time to /api/ai-chat,
  // answered from the real product list and store facts (no key
  // needed). "End chat" sends ONE summary email with the full
  // transcript to the shop via /api/ai-chat-summary; a failed email
  // never breaks the chat for the customer.
  const sendAiMessage = async (e) => {
    e.preventDefault();
    const text = aiInput.trim();
    if (!text || aiSending || aiEnded) return;
    setAiInput('');
    const next = [...aiMessages, { role: 'user', text }];
    setAiMessages(next);
    setAiSending(true);
    try {
      const r = await fetch(`${API_URL}/api/ai-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Could not reply.');
      setAiMessages([...next, { role: 'ai', text: data.reply || 'Sorry — I could not reply just now. Please try again.' }]);
    } catch (err) {
      setAiMessages([...next, { role: 'ai', text: 'Sorry — I could not reply just now. Please try again.' }]);
    } finally {
      setAiSending(false);
    }
  };
  const endAiChat = async () => {
    if (aiEnded) return;
    const hasQuestion = aiMessages.some(m => m.role === 'user');
    setAiEnded(true);
    setAiEndMsg('Thanks — the shop has your questions and will reply by email.');
    if (!hasQuestion) return;
    try {
      await fetch(`${API_URL}/api/ai-chat-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: aiMessages }),
      });
    } catch {}
  };
  const restartAiChat = () => {
    setAiMessages([{ role: 'ai', text: AI_GREETING }]);
    setAiEnded(false);
    setAiEndMsg('');
    setAiInput('');
  };

  const visible = products.filter(p => p.status !== 'Disabled');
  const featured = visible.find(p => p.id === featuredId) || visible[0] || null;
  // The shop filter is by collection now (set in admin): a product
  // shows under its collection, and under "All" either way.
  const shown = filter === 'All' ? visible : visible.filter(p => (p.collection || '') === filter);
  const total = useMemo(() => cart.reduce((s, i) => s + i.price * i.qty, 0), [cart]);
  const count = useMemo(() => cart.reduce((s, i) => s + i.qty, 0), [cart]);
  const featuredImg = featured ? productImg(featured) : '';
  const visibleIds = visible.map(p => p.id).join(',');
  const visibleIdsRef = useRef('');
  visibleIdsRef.current = visibleIds;
  useEffect(() => {
    if (theme.heroImage) return;
    if (!featuredImg || bubbleImg === featuredImg) return;
    setBubbleSwap(true);
    const t = setTimeout(() => { setBubbleImg(featuredImg); setBubbleSwap(false); }, 220);
    return () => clearTimeout(t);
  }, [featuredImg, theme.heroImage, bubbleImg]);
  // Hero auto-slide (4s, gentle): step to the next visible fragrance
  // and let the existing bubble swap transition animate it. A manual
  // satellite tap resets the timer (featuredId is a dependency), a
  // custom hero image pauses it (same early return as the swap
  // effect), and hovering the hero visual pauses it too.
  useEffect(() => {
    if (theme.heroImage || visible.length < 2 || heroHover) return;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => {
      setFeaturedId(cur => {
        const ids = visibleIdsRef.current ? visibleIdsRef.current.split(',').map(Number) : [];
        if (ids.length < 2) return cur;
        const i = cur == null ? 0 : ids.indexOf(cur);
        return ids[(i + 1) % ids.length];
      });
    }, 4000);
    return () => clearInterval(t);
  }, [visibleIds, visible.length, theme.heroImage, heroHover, featuredId]);
  // Perfume-spray sound: a short filtered-noise "pssh" synthesised
  // with WebAudio — no audio file. Two layers: a bright high hiss
  // plus a lower whoosh, louder and longer than before.
  //
  // WHY THE OLD SOUND WAS SILENT ON iPHONE: the old code called
  // ctx.resume() without awaiting it and started the noise source
  // immediately, while the AudioContext was still suspended — iOS
  // Safari discards sound scheduled while suspended, so the tap
  // stayed silent. This version AWAITS resume() before scheduling
  // anything, and the context is also unlocked on pointerdown (the
  // gesture itself), so by the time the tap lands it is running.
  // One more iPhone gotcha, outside our control: if the hardware
  // silent switch is ON, Safari plays no WebAudio at all — the
  // user must switch it off and turn the volume up.
  const ensureSprayAudio = async () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = sprayAudioRef.current || (sprayAudioRef.current = new AC());
      // Await the resume — this is the fix for the silent iPhone taps.
      if (ctx.state === 'suspended') await ctx.resume();
      if (!sprayNoiseRef.current) {
        const dur = 0.5;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        sprayNoiseRef.current = buffer;
      }
      return ctx;
    } catch (err) { return null; }
  };
  const playSpraySound = async () => {
    const ctx = await ensureSprayAudio();
    if (!ctx || !sprayNoiseRef.current) return;
    try {
      const t = ctx.currentTime + 0.01;
      const layers = [
        { freq: 5800, q: 0.7, peak: 0.22, dur: 0.42 },
        { freq: 1700, q: 0.6, peak: 0.11, dur: 0.5 },
      ];
      layers.forEach(({ freq, q, peak, dur }) => {
        const src = ctx.createBufferSource();
        src.buffer = sprayNoiseRef.current;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(peak, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(t);
        src.stop(t + dur + 0.05);
      });
    } catch (err) { /* spray stays silent — the mist still shows */ }
  };
  // Click spray: a golden mist burst at the tap point on the
  // storefront, plus sound and a vibration where supported.
  // Tap detection uses pointerdown/pointerup so a scroll/drag does
  // NOT spray (only a real tap, finger moved < 14px), and the audio
  // context is unlocked on pointerdown — inside the user gesture.
  // onClick is kept only as a fallback for browsers without pointer
  // events; it is skipped when a pointer tap just fired.
  const fireSpray = (x, y) => {
    sprayLastRef.current = Date.now();
    void playSpraySound();
    // Vibration: works on Android Chrome; iOS Safari does NOT
    // implement navigator.vibrate at all, so on iPhone there is no
    // web vibration — the small visible puff is the feedback there.
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (err) { /* no haptics */ }
    const id = ++sprayIdRef.current;
    const drops = Array.from({ length: 12 }, (_, i) => {
      const angle = (i * 30 + (id % 3) * 11) * Math.PI / 180;
      const dist = 18 + (i % 3) * 10 + (i % 2) * 4;
      return {
        dx: Math.round(Math.cos(angle) * dist),
        dy: Math.round(Math.sin(angle) * dist),
        size: 3 + (i % 3) * 2,
        delay: (i % 4) * 0.02,
      };
    });
    setSprays(s => [...s.slice(-5), { id, x, y, drops }]);
    const t = setTimeout(() => setSprays(s => s.filter(p => p.id !== id)), 1250);
    sprayTimersRef.current.push(t);
  };
  const handleSprayDown = (e) => {
    sprayDownRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    // Unlock audio inside the gesture so the tap sound can play.
    void ensureSprayAudio();
  };
  const handleSprayUp = (e) => {
    const d = sprayDownRef.current;
    sprayDownRef.current = null;
    // A pointer interaction just happened (tap or drag) — the click
    // that follows it must never fire a second spray, and a drag
    // must never spray at all.
    sprayLastPointerRef.current = Date.now();
    if (!d) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (moved < 14 && Date.now() - d.t < 600) fireSpray(e.clientX, e.clientY);
  };
  const handleSprayClick = (e) => {
    // Fallback only, for browsers without pointer events: skip when
    // a pointerdown/pointerup just happened (tap already sprayed,
    // or this click is the tail of a drag/scroll).
    if (Date.now() - sprayLastPointerRef.current < 500) return;
    if (Date.now() - sprayLastRef.current < 400) return;
    fireSpray(e.clientX, e.clientY);
  };
  useEffect(() => () => { sprayTimersRef.current.forEach(clearTimeout); }, []);
  // Bag count bump (preview .bag-count.bump, .45s).
  useEffect(() => {
    const el = cartCountRef.current;
    if (!el || count === 0) return;
    el.classList.remove('fi-bump');
    void el.offsetWidth;
    el.classList.add('fi-bump');
  }, [count]);

  // SEO: per-product title, meta and JSON-LD when a product page is
  // open, so every fragrance has its own shareable title and
  // structured data; the homepage defaults are restored on close.
  // (Lives before the admin early-return: hooks must run in the same
  // order every render, so the product is derived here from detailId
  // instead of the `detail` value defined after that return.)
  useEffect(() => {
    const detail = detailId ? products.find(x => x.id === detailId && x.status !== 'Disabled') : null;
    const SITE = 'https://fragrancesin.vercel.app';
    const setMeta = (attr, value, content) => {
      let el = document.querySelector(`meta[${attr}="${value}"]`);
      if (!el) { el = document.createElement('meta'); el.setAttribute(attr, value); document.head.appendChild(el); }
      el.setAttribute('content', content);
    };
    const setLd = (id, json) => {
      let el = document.getElementById(id);
      if (!json) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('script'); el.id = id; el.type = 'application/ld+json'; document.head.appendChild(el); }
      el.textContent = JSON.stringify(json);
    };
    const absImg = (p) => {
      const img = productImg(p);
      if (!img) return `${SITE}/images/dior-sauvage.webp`;
      return img.startsWith('http') ? img : `${SITE}${img.startsWith('/') ? img : `/${img}`}`;
    };
    if (!detail) {
      document.title = 'Fragrances In — Luxury Perfumes & Designer Fragrances | Buy Online USA';
      setMeta('name', 'description', 'Fragrances In — shop luxury designer perfumes online in the USA: Armani Code, Chanel N°5, Dior Sauvage, Versace Eros, YSL Libre and more. 100% authentic, free shipping over $50, cash on delivery.');
      setMeta('property', 'og:title', 'Fragrances In — Luxury Perfumes & Designer Fragrances');
      setMeta('property', 'og:description', 'Shop luxury designer perfumes online in the USA. 100% authentic fragrances, free shipping over $50, cash on delivery.');
      setMeta('property', 'og:image', `${SITE}/images/dior-sauvage.webp`);
      setLd('fi-product-ld', null);
      return;
    }
    const brand = detail.name.split(' ')[0];
    document.title = `${detail.name} — Fragrances In | Luxury Perfume USA`;
    setMeta('name', 'description', `${detail.name} — ${detail.notes}. ${detail.description || ''} Buy ${detail.name} online at Fragrances In, USA. 100% authentic, free shipping over $50.`);
    setMeta('property', 'og:title', `${detail.name} — Fragrances In`);
    setMeta('property', 'og:description', `${detail.name} — ${detail.notes}. $${detail.price} at Fragrances In, USA.`);
    setMeta('property', 'og:image', absImg(detail));
    setMeta('property', 'og:url', `${SITE}/#product-${detail.id}`);
    setLd('fi-product-ld', {
      '@context': 'https://schema.org', '@type': 'Product',
      name: detail.name, image: absImg(detail),
      description: detail.description || `${detail.name} — ${detail.notes}`,
      brand: { '@type': 'Brand', name: brand },
      offers: { '@type': 'Offer', url: `${SITE}/#product-${detail.id}`, priceCurrency: 'USD', price: detail.price, availability: isOutOfStock(detail) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition' },
    });
  }, [detailId, products]);

  // Product detail opens as a fixed overlay directly in front of the
  // page: the page underneath never scrolls on open or close, and the
  // body is locked while a detail is open.
  useEffect(() => {
    if (!detailId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [detailId]);

  if (admin) return <Admin onBack={() => { window.location.hash = ''; setAdmin(false); }} />;

  const detail = detailId ? visible.find(p => p.id === detailId) : null;
  const openProduct = (p) => { window.location.hash = `product-${p.id}`; };
  const closeProduct = () => { window.location.hash = ''; };



  const isOutOfStock = (p) => (p.stock ?? 0) <= 0;
  const add = (p, qty = 1) => {
    if (isOutOfStock(p)) return;
    setCart(c => {
      const f = c.find(i => i.id === p.id);
      return f ? c.map(i => i.id === p.id ? { ...i, qty: i.qty + qty } : i) : [...c, { ...p, qty }];
    });
    setMenuOpen(false);
    setCartOpen(true);
  };
  const changeQty = (id, d) => setCart(c => c.map(i => i.id === id ? { ...i, qty: Math.max(0, i.qty + d) } : i).filter(i => i.qty > 0));
  const remove = (id) => setCart(c => c.filter(i => i.id !== id));

  const goCheckout = () => { setCartOpen(false); window.location.hash = 'checkout'; window.scrollTo(0, 0); };
  const goHome = () => { setMenuOpen(false); setCartOpen(false); window.location.hash = ''; window.scrollTo(0, 0); };

  // Dedicated checkout page: validates the customer form, posts the
  // order to the existing /api/orders (one order email per order),
  // then shows the confirmation with the order number.
  const placeOrder = async (e) => {
    e.preventDefault();
    setCoErr('');
    // Out-of-stock items can never be checked out: if anything in the
    // bag is out of stock (or the bag is empty), refuse the order.
    if (cart.length === 0) { setCoErr('Your bag is empty.'); return; }
    const oos = cart.find(i => (products.find(p => p.id === i.id)?.stock ?? 0) <= 0);
    if (oos) { setCoErr(`${oos.name} is out of stock and cannot be ordered right now. Please remove it from your bag.`); return; }
    if (!customer.name.trim() || !customer.phone.trim() || !customer.address.trim() || !customer.postalCode.trim()) {
      setCoErr('Please fill in your name, phone, delivery address and postal code.');
      return;
    }
    if (customer.email && !customer.email.includes('@')) { setCoErr('Please enter a valid email address.'); return; }
    setCoPlacing(true);
    try {
      const res = await fetch(`${API_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart.map(i => ({ name: i.name, price: i.price, qty: i.qty })), total, customer }),
      });
      if (!res.ok) throw new Error('Order failed');
      const order = await res.json();
      setPlacedOrder(order);
      setCart([]);
      window.scrollTo(0, 0);
    } catch {
      setCoErr('Could not reach the backend (Render free service may be waking up). Please try again in a minute.');
    }
    setCoPlacing(false);
  };

  return (
    <div className="fi" id="top" onPointerDown={handleSprayDown} onPointerUp={handleSprayUp} onClick={handleSprayClick} style={{ '--fi-primary': theme.colors.primary, '--fi-cream': theme.colors.cream, '--fi-gold': theme.colors.gold, '--fi-button': theme.colors.button }}>
      <div className="fi-spray-layer" aria-hidden="true">
        {sprays.map(s => (
          <span key={s.id} className="fi-spray" style={{ left: s.x, top: s.y }}>
            <span className="fi-spray-cloud" />
            {s.drops.map((d, i) => (
              <i key={i} className="fi-spray-drop" style={{ '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, width: d.size, height: d.size, animationDelay: `${d.delay}s` }} />
            ))}
          </span>
        ))}
      </div>
      <div className="fi-scene" aria-hidden="true">
        <div className="fi-scene-photo" style={{ backgroundImage: 'url(/images/hero.jpg)' }} />
        <div className="fi-scene-glow fi-scene-glow-a" />
        <div className="fi-scene-glow fi-scene-glow-b" />
        <div className="fi-scene-veil" />
        <div className="fi-scene-grain" />
      </div>
      <div className="fi-topbar"><div className="fi-topbar-track">{Array.from({ length: 12 }).map((_, i) => (<span key={i} aria-hidden={i > 0}>{theme.topbarText}</span>))}</div></div>
      <header ref={headerRef} className={`fi-header${navCollapsed ? ' fi-nav-collapsed' : ''}`} style={{ '--fi-header-bg': theme.headerBg }}>
        <button className="fi-menu-btn" aria-label="Menu" onClick={() => { setCartOpen(false); setMenuOpen(o => !o); }}><span /><span /><span /></button>
        <nav ref={navRef} className="fi-nav">{theme.menu.map(m => <a key={`${m.href}|${m.label}`} href={m.href} className={activeSection === m.href ? 'active' : undefined}>{m.label}</a>)}</nav>
        <button type="button" ref={logoRef} className="fi-logo" onClick={goHome} aria-label="Fragrances In — go to home page"><span className="fi-mark">FI</span><span className="fi-name">{theme.logoText}<span className="fi-name-sub">LUXURY SCENTS</span></span></button>
        {/* Desktop header Track Your Order — sits between the centred
            logo and the Bag, styled like the other header menu items.
            Hidden on mobile / collapsed header via CSS. */}
        <a className={`fi-header-track${activeSection === '#track' ? ' active' : ''}`} href="#track">Track</a>
        <button className="fi-cart-btn" onClick={() => { setMenuOpen(false); setCartOpen(!cartOpen); }} aria-label="Your bag">
          <svg className="fi-cart-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 7h12l1 14H5L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
          <span className="fi-cart-text">Bag ({count}) — ${total}</span>
          {count > 0 && <span ref={cartCountRef} className="fi-cart-count">{count}</span>}
        </button>
      </header>
      {menuOpen && (
        <nav className="fi-mobile-menu">
          {theme.menu.map(m => <a key={`${m.href}|${m.label}`} href={m.href} className={activeSection === m.href ? 'active' : undefined} onClick={() => setMenuOpen(false)}>{m.label}</a>)}
          <p>Categories</p>
          {['All', ...collections.map(c => c.name)].map(f => (
            <button key={f} onClick={() => { setFilter(f); setMenuOpen(false); document.getElementById('shop')?.scrollIntoView(); }}>{f}</button>
          ))}
          <button className="fi-mobile-bag" onClick={() => { setMenuOpen(false); setCartOpen(true); }}>🛍 Bag ({count}) — ${total}</button>
        </nav>
      )}

      {detail && (
        <section className="fi-detail">
          <button className="fi-admin-back" onClick={closeProduct}><span aria-hidden="true">←</span> Back to the collection</button>
          <div className="fi-detail-grid">
            {productImg(detail) ? (
              <img className="fi-detail-img" src={productImg(detail)} alt={detail.name} />
            ) : (
              <div className="fi-bottle fi-detail-bottle" style={{ background: detail.shade }}><span>FI</span>{detail.tag && <em>{detail.tag}</em>}</div>
            )}
            <div>
              {detail.tag && <p className="fi-eyebrow">{detail.tag}</p>}
              <h1>{detail.name}</h1>
              <p className="fi-detail-notes">{detail.notes}</p>
              <p className="fi-detail-price">${detail.price}</p>
              {detail.description && <p className="fi-detail-desc">{detail.description}</p>}
              {detail.serial && <p className="fi-note">Serial: {detail.serial}</p>}
              <div className="fi-qty fi-detail-qty">
                <button onClick={() => setDetailQty(q => Math.max(1, q - 1))}>−</button><span>{detailQty}</span><button onClick={() => setDetailQty(q => q + 1)}>+</button>
              </div>
              {isOutOfStock(detail) ? (
                <button className="fi-checkout" disabled>Out of Stock</button>
              ) : (
                <button className="fi-checkout" onClick={() => add(detail, detailQty)}>Add to bag — ${detail.price * detailQty}</button>
              )}
              <p className="fi-note">Free delivery on orders over $50 · Cash on Delivery — pay when your order arrives.</p>
            </div>
          </div>
          <h2>You may also like</h2>
          <div className="fi-grid">
            {visible.filter(p => p.id !== detail.id).slice(0, 3).map(p => (
              <article key={p.id} className="fi-card" onClick={() => openProduct(p)}>
                {productImg(p) ? (
                  <div className="fi-photo"><img src={productImg(p)} alt={p.name} /><span className="fi-no">N° {String(p.id).padStart(2, '0')}</span>{p.tag && <em>{p.tag}</em>}</div>
                ) : (
                  <div className="fi-bottle" style={{ background: p.shade }}><span>FI</span></div>
                )}
                <h3>{p.name}</h3><p>{p.notes}</p>
                {p.serial && <p className="fi-serial">SERIAL · {p.serial}</p>}
                <div className="fi-row"><strong>${p.price}</strong>{isOutOfStock(p) ? (<span className="fi-oos">Out of Stock</span>) : (<button className="fi-add-round" aria-label={`Add ${p.name} to bag`} onClick={(e) => { e.stopPropagation(); add(p); }}>+</button>)}</div>
              </article>
            ))}
          </div>
        </section>
      )}

      {!detail && verify && (
        <section className="fi-verify">
          <p className="fi-eyebrow">AUTHENTICITY CHECK</p>
          <h1>Verify Product</h1>
          <p>Enter the serial code printed on your fragrance to check it is an authentic Fragrances In product.</p>
          <form className="fi-verify-form" onSubmit={doVerify}>
            <input placeholder="Enter serial code, e.g. FI-0001" value={verifyCode} onChange={e => setVerifyCode(e.target.value)} autoFocus />
            <button type="submit">Verify</button>
          </form>
          {verifyResult && verifyResult.status === 'ok' && (
            <div className="fi-verify-result fi-verify-ok">
              <strong>✓ Authentic — genuine Fragrances In product</strong>
              {productImg(verifyResult.product) && <img src={productImg(verifyResult.product)} alt={verifyResult.product.name} />}
              <p><strong>{verifyResult.product.name}</strong> — ${verifyResult.product.price}</p>
              {verifyResult.product.notes && <p>{verifyResult.product.notes}</p>}
            </div>
          )}
          {verifyResult && verifyResult.status === 'bad' && (
            <div className="fi-verify-result fi-verify-bad">
              <strong>✕ Not authentic</strong>
              <p>{verifyResult.message}</p>
            </div>
          )}
        </section>
      )}

      {!detail && trackPage && (
        <section className="fi-verify fi-track">
          <p className="fi-eyebrow">LIVE TRACKING</p>
          <h1>Track Your Order</h1>
          <p>Enter the tracking number from your order to see where your parcel is — right here on the shop, no need to visit another site.</p>
          <form className="fi-verify-form" onSubmit={e => { e.preventDefault(); doTrack(); }}>
            <input ref={trackInputRef} placeholder="Tracking number, e.g. 9400…" value={trackInput} onChange={e => setTrackInput(e.target.value)} autoFocus aria-label="Tracking number" />
            <button type="submit" disabled={trackLoading}>{trackLoading ? 'Checking…' : 'Track'}</button>
          </form>
          {trackErr && <p className="fi-track-err">{trackErr}</p>}
          {trackNotConfigured && <p className="fi-track-note">Live tracking is still being set up — please try again in a little while.</p>}
          {trackResult && trackResult.status && (
            <div className="fi-track-result">
              <p className="fi-track-status"><strong>{trackResult.status}</strong></p>
              <p>Tracking number: <strong>{trackResult.trackingNumber}</strong>{trackResult.carrier ? <> · Courier: {trackResult.carrier}</> : null}</p>
              {trackResult.expectedDelivery && <p>Expected delivery: <strong>{trackResult.expectedDelivery}</strong></p>}
              {trackResult.pendingSync && <p>Just registered with the carrier — the latest info is being fetched, so check again in a few minutes if nothing shows yet.</p>}
              {trackResult.events && trackResult.events.length > 0 && (
                <ul className="fi-track-events">
                  {trackResult.events.map((ev, i) => (
                    <li key={i}>
                      <span>{[ev.date, ev.time].filter(Boolean).join(' · ')}{ev.place ? ` — ${ev.place}` : ''}</span>
                      <strong>{ev.description}</strong>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" className="fi-track-clear" onClick={clearTrack}>Track another parcel ✕</button>
            </div>
          )}
          {trackResult && trackResult.uspsUrl && /usps/i.test(trackResult.carrier || '') && (
            <p className="fi-track-link"><a href={trackResult.uspsUrl} target="_blank" rel="noreferrer">Check on the official USPS site →</a></p>
          )}
        </section>
      )}

      {!detail && contactPage && (
        <section className="fi-verify">
          <p className="fi-eyebrow">GET IN TOUCH</p>
          <h1>Contact Us</h1>
          <p>Have a question about a fragrance or your order? Chat with our assistant — ask about a fragrance, price, delivery, Cash on Delivery or authenticity.</p>
          <p>Waiting on a parcel? <a href="#track">Track Your Order →</a></p>
          {/* Contact Us AI agent — large inline chat panel, the main
              Contact Us experience. Contact Us page only; nowhere else
              on the site. The old form is gone; "End chat" sends one
              summary email of the conversation to the shop. */}
          <div className="fi-ai-panel" role="region" aria-label="Chat with Fragrances In">
            <div className="fi-ai-head">
              <strong>Fragrances In assistant</strong>
              <span className="fi-ai-online">● Online</span>
            </div>
            <div className="fi-ai-body">
              {aiMessages.map((m, i) => (
                <p key={i} className={m.role === 'user' ? 'fi-ai-msg fi-ai-user' : 'fi-ai-msg fi-ai-bot'}>{m.text}</p>
              ))}
              {aiSending && <p className="fi-ai-msg fi-ai-bot">Typing…</p>}
              {aiEnded && aiEndMsg && <p className="fi-ai-ended">{aiEndMsg}</p>}
            </div>
            {aiEnded ? (
              <div className="fi-ai-foot"><button type="button" onClick={restartAiChat}>Start a new chat</button></div>
            ) : (
              <form className="fi-ai-form" onSubmit={sendAiMessage}>
                <input placeholder="Ask about a fragrance, price, delivery…" value={aiInput} onChange={e => setAiInput(e.target.value)} aria-label="Your question" disabled={aiSending} />
                <button type="submit" disabled={aiSending || !aiInput.trim()}>Send</button>
                <button type="button" className="fi-ai-end" onClick={endAiChat} disabled={aiSending}>End chat</button>
              </form>
            )}
          </div>
          {/* Mobile-only Track Your Order — compact, below the chat.
              Same live lookup as the #track page (GET /api/track/:number,
              same state and handler). Hidden on desktop via CSS; desktop
              keeps the full #track page and its links. The chat above is
              untouched. */}
          <div className="fi-track-inline">
            <h2>Track Your Order</h2>
            <p>Waiting on a parcel? Enter your tracking number to see where it is.</p>
            <form className="fi-verify-form" onSubmit={e => { e.preventDefault(); doTrack(); }}>
              <input ref={trackInputRef} placeholder="Tracking number, e.g. 9400…" value={trackInput} onChange={e => setTrackInput(e.target.value)} aria-label="Tracking number" />
              <button type="submit" disabled={trackLoading}>{trackLoading ? 'Checking…' : 'Track'}</button>
            </form>
            {trackErr && <p className="fi-track-err">{trackErr}</p>}
            {trackNotConfigured && <p className="fi-track-note">Live tracking is still being set up — please try again in a little while.</p>}
            {trackResult && trackResult.status && (
              <div className="fi-track-result">
                <p className="fi-track-status"><strong>{trackResult.status}</strong></p>
                <p>Tracking number: <strong>{trackResult.trackingNumber}</strong>{trackResult.carrier ? <> · Courier: {trackResult.carrier}</> : null}</p>
                {trackResult.expectedDelivery && <p>Expected delivery: <strong>{trackResult.expectedDelivery}</strong></p>}
                {trackResult.pendingSync && <p>Just registered with the carrier — the latest info is being fetched, so check again in a few minutes if nothing shows yet.</p>}
                {trackResult.events && trackResult.events.length > 0 && (
                  <ul className="fi-track-events">
                    {trackResult.events.map((ev, i) => (
                      <li key={i}>
                        <span>{[ev.date, ev.time].filter(Boolean).join(' · ')}{ev.place ? ` — ${ev.place}` : ''}</span>
                        <strong>{ev.description}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                <button type="button" className="fi-track-clear" onClick={clearTrack}>Track another parcel ✕</button>
              </div>
            )}
            {trackResult && trackResult.uspsUrl && /usps/i.test(trackResult.carrier || '') && (
              <p className="fi-track-link"><a href={trackResult.uspsUrl} target="_blank" rel="noreferrer">Check on the official USPS site →</a></p>
            )}
          </div>
        </section>
      )}

      {!detail && checkoutPage && (
        <section className="fi-checkout-page">
          {!placedOrder && (<><p className="fi-eyebrow">FRAGRANCES IN</p><h1>Checkout</h1><p className="fi-co-sub">Step 1 — your order &nbsp;·&nbsp; Step 2 — your details &nbsp;·&nbsp; Step 3 — confirmation. No payment is taken online.</p></>)}
          {placedOrder ? (
            <div className="fi-co-card fi-co-confirm">
              <span className="fi-mark fi-co-mark">FI</span>
              <p className="fi-eyebrow">FRAGRANCES IN</p>
              <p className="fi-co-tick">✓</p>
              <h1>Thank you for shopping with Fragrances In</h1>
              <p>Your order is confirmed. Thank you for shopping with us — we will prepare your fragrances with care.</p>
              <p className="fi-co-orderno">Order number <strong>#{placedOrder.id}</strong></p>
              <p>Total: <strong>${placedOrder.total}</strong> — pay on delivery when your order arrives.</p>
              <p className="fi-co-deliver"><strong>Delivering to:</strong><br />{placedOrder.customer?.name} — {placedOrder.customer?.address}{placedOrder.customer?.city ? `, ${placedOrder.customer.city}` : ''}{placedOrder.customer?.postalCode ? ` ${placedOrder.customer.postalCode}` : ''}</p>
              <p>{placedOrder.emailPending ? 'Your order confirmation email is on its way.' : placedOrder.emailSent ? 'A confirmation email has been sent to the shop.' : 'The shop will confirm your order shortly.'}</p>
              <div className="fi-co-actions">
                <a className="fi-cta" href="#shop">Continue shopping →</a>
              </div>
              <p className="fi-note">Questions about your order? <a href="#contact">Contact us</a> — your order number is #{placedOrder.id}.</p>
            </div>
          ) : cart.length === 0 ? (
            <div className="fi-co-card fi-co-confirm">
              <h2>Your bag is empty</h2>
              <p>Add a fragrance first, then come back to checkout.</p>
              <a className="fi-cta" href="#shop">Browse the collection →</a>
            </div>
          ) : (
            <div className="fi-co-grid">
              <div className="fi-co-card">
                <h2>Your order</h2>
                {cart.map(i => (
                  <div key={i.id} className="fi-co-line">
                    <div><strong>{i.name}</strong><span className="fi-co-sub"> ${i.price} each</span></div>
                    <div className="fi-qty">
                      <button type="button" onClick={() => changeQty(i.id, -1)}>−</button><span>{i.qty}</span><button type="button" onClick={() => changeQty(i.id, 1)}>+</button>
                    </div>
                    <strong>${i.price * i.qty}</strong>
                  </div>
                ))}
                <div className="fi-co-line"><span>Subtotal</span><strong>${total}</strong></div>
                <div className="fi-co-line"><span>Delivery</span><span>Free on orders over $50</span></div>
                <div className="fi-co-total"><span>Total</span><strong>${total}</strong></div>
                <p className="fi-note">Free delivery on orders over $50. For smaller orders the shop confirms any delivery charge when your order is placed.</p>
                <button type="button" className="fi-co-continue" onClick={() => { window.location.hash = ''; window.scrollTo(0, 0); }}>← Continue shopping</button>
              </div>
              <form className="fi-co-card fi-co-form" onSubmit={placeOrder}>
                <h2>Your details</h2>
                <h3 className="fi-co-sec">Contact</h3>
                <input placeholder="Full name *" value={customer.name} onChange={e => setCustomer({ ...customer, name: e.target.value })} aria-label="Full name" />
                <input type="email" placeholder="Email address" value={customer.email} onChange={e => setCustomer({ ...customer, email: e.target.value })} aria-label="Email address" />
                <input type="tel" placeholder="Phone *" value={customer.phone} onChange={e => setCustomer({ ...customer, phone: e.target.value })} aria-label="Phone" />
                <h3 className="fi-co-sec">Shipping address</h3>
                <input placeholder="Delivery address *" autoComplete="off" value={customer.address} onChange={e => setCustomer({ ...customer, address: e.target.value })} aria-label="Delivery address" />
                <input placeholder="City" value={customer.city} onChange={e => setCustomer({ ...customer, city: e.target.value })} aria-label="City" />
                <input placeholder="Postal code *" value={customer.postalCode} onChange={e => setCustomer({ ...customer, postalCode: e.target.value })} aria-label="Postal code" />
                <textarea placeholder="Order notes (optional)" rows="3" value={customer.notes} onChange={e => setCustomer({ ...customer, notes: e.target.value })} aria-label="Order notes" />
                <div className="fi-co-pay">
                  <strong>Payment — Cash on Delivery</strong>
                  <p>No payment is taken online yet. Pay when your order arrives. Online payment (Stripe / PayPal) is coming soon.</p>
                </div>
                {coErr && <p className="fi-admin-err">{coErr}</p>}
                <button type="submit" className="fi-checkout" disabled={coPlacing}>{coPlacing ? 'Placing your order…' : `Place order — $${total}`}</button>
                <p className="fi-co-trust">Free delivery over $50 · 14-day easy returns · 100% authentic</p>
              </form>
            </div>
          )}
        </section>
      )}

      {!detail && !verify && !checkoutPage && !contactPage && !trackPage && (<>
      <CustomSectionsAt sections={theme.customSections} after="top" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />
      <section className="fi-hero fi-hero-new">
        <div className="fi-hero-copy">
          <p className="fi-eyebrow">FRAGRANCES IN</p>
          <h1 className={theme.heroHeadingSize === 'large' ? 'fi-hero-large' : ''} style={theme.heroHeadingColor ? { color: theme.heroHeadingColor } : undefined}>{theme.heroHeadline}<br /><em>{theme.heroHeadlineEm}</em></h1>
          <p className="fi-sub">{theme.heroSubtext}</p>
          <a className="fi-cta" href="#shop">{theme.heroButtonText}</a>
        </div>
        <div className="fi-hero-visual" onMouseEnter={() => setHeroHover(true)} onMouseLeave={() => setHeroHover(false)}>
          <div className="fi-hero-stage">
            <div className={`fi-hero-bubble${bubbleSwap ? ' fi-swap' : ''}`}>
              {theme.heroImage ? (
                <img className="fi-hero-bubble-img" src={shopImgSrc(theme.heroImage)} alt="" />
              ) : featured && bubbleImg ? (
                <img className="fi-hero-bubble-img" src={bubbleImg} alt={featured.name} />
              ) : (
                <div className="fi-hero-bottle" style={{ background: featured ? featured.shade : '#111111' }}>
                  <span className="fi-hero-cap" />
                  <span className="fi-hero-label"><strong>FI</strong>FRAGRANCES IN</span>
                </div>
              )}
            </div>
            <span className="fi-hero-bubble-dot fi-hero-bubble-dot-1" aria-hidden="true" />
            <span className="fi-hero-bubble-dot fi-hero-bubble-dot-2" aria-hidden="true" />
            <span className="fi-hero-bubble-dot fi-hero-bubble-dot-3" aria-hidden="true" />
            {featured && <span className="fi-hero-chip">{featured.name} · ${featured.price}</span>}
          </div>
          {visible.length > 1 && (
            <div className="fi-hero-sats" role="group" aria-label="Choose a fragrance to feature">
              {visible.filter(p => !featured || p.id !== featured.id).slice(0, 4).map(p => (
                <button key={p.id} type="button" className="fi-hero-sat" onClick={() => setFeaturedId(p.id)} aria-label={`Feature ${p.name}`} title={p.name}>
                  {productImg(p) ? (
                    <img src={productImg(p)} alt="" />
                  ) : (
                    <span style={{ background: p.shade }}>FI</span>
                  )}
                </button>
              ))}
            </div>
          )}
          {featured && (
            isOutOfStock(featured) ? (
              <button type="button" className="fi-hero-add" disabled>Out of Stock</button>
            ) : (
              <button type="button" className="fi-hero-add" onClick={() => add(featured)}>Add to bag — ${featured.price}</button>
            )
          )}
        </div>
      </section>

      <CustomSectionsAt sections={theme.customSections} after="hero" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />

      <section className="fi-trust" aria-label="Why shop with us">
        {theme.trust.map((t, i) => (
          <div key={i}><span className="fi-trust-ic">{TRUST_ICONS[i] || '\u2713'}</span><strong>{t.title}</strong><span>{t.sub}</span></div>
        ))}
      </section>

      <CustomSectionsAt sections={theme.customSections} after="trust" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />

      <section id="collection" className="fi-best">
        <h2>{theme.bestHeading}</h2>
        <div className="fi-grid fi-best-grid">
          {visible.filter(p => !(theme.hiddenBestIds || []).includes(p.id)).slice(0, 4).map(p => (
            <article key={p.id} className="fi-card" onClick={() => openProduct(p)}>
              {productImg(p) ? (
                <div className="fi-photo"><img src={productImg(p)} alt={p.name} /><span className="fi-no">N° {String(p.id).padStart(2, '0')}</span>{p.tag && <em>{p.tag}</em>}</div>
              ) : (
                <div className="fi-bottle" style={{ background: p.shade }}>
                  <span>FI</span>
                  {p.tag && <em>{p.tag}</em>}
                </div>
              )}
              <h3>{p.name}</h3>
              <p>{p.notes}</p>
              {p.serial && <p className="fi-serial">SERIAL · {p.serial}</p>}
              <div className="fi-row"><strong>${p.price}</strong>{isOutOfStock(p) ? (<span className="fi-oos">Out of Stock</span>) : (<button className="fi-add-round" aria-label={`Add ${p.name} to bag`} onClick={(e) => { e.stopPropagation(); add(p); }}>+</button>)}</div>
            </article>
          ))}
        </div>
      </section>

      <CustomSectionsAt sections={theme.customSections} after="best" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />

      <section id="collections" className="fi-collections">
        <p className="fi-eyebrow">FRAGRANCES IN</p>
        <h2>Shop by Collection</h2>
        <p className="fi-sub">Choose a collection to see its fragrances.</p>
        <div className="fi-collections-grid">
          {collections.map(c => {
            const count = visible.filter(p => (p.collection || '') === c.name).length;
            const photo = collectionPhoto(c);
            return (
              <article key={c.id} className="fi-collection-card" onClick={() => { setFilter(c.name); document.getElementById('shop')?.scrollIntoView(); }}>
                {photo ? (
                  <div className="fi-collection-photo"><img src={photo} alt={c.name} /></div>
                ) : (
                  <div className="fi-collection-photo fi-collection-tile"><span>FI</span></div>
                )}
                <h3>{c.name}</h3>
                {c.description && <p>{c.description}</p>}
                <span className="fi-collection-count">{count} fragrance{count === 1 ? '' : 's'} →</span>
              </article>
            );
          })}
        </div>
      </section>

      <section id="shop" className="fi-shop">
        <div className="fi-shop-head">
          <h2>The Collection</h2>
          <div className="fi-filters">
            {['All', ...collections.map(c => c.name)].map(f => (
              <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
        </div>
        <div className="fi-grid">
          {shown.map(p => (
            <article key={p.id} className="fi-card" onClick={() => openProduct(p)}>
              {productImg(p) ? (
                <div className="fi-photo"><img src={productImg(p)} alt={p.name} /><span className="fi-no">N° {String(p.id).padStart(2, '0')}</span>{p.tag && <em>{p.tag}</em>}</div>
              ) : (
                <div className="fi-bottle" style={{ background: p.shade }}>
                  <span>FI</span>
                  {p.tag && <em>{p.tag}</em>}
                </div>
              )}
              <h3>{p.name}</h3>
              <p>{p.notes}</p>
              {p.serial && <p className="fi-serial">SERIAL · {p.serial}</p>}
              <div className="fi-row"><strong>${p.price}</strong>{isOutOfStock(p) ? (<span className="fi-oos">Out of Stock</span>) : (<button className="fi-add-round" aria-label={`Add ${p.name} to bag`} onClick={(e) => { e.stopPropagation(); add(p); }}>+</button>)}</div>
            </article>
          ))}
        </div>
        {shown.length === 0 && <p className="fi-empty">No products in this filter yet.</p>}
      </section>

      <CustomSectionsAt sections={theme.customSections} after="shop" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />

      <section id="about" className="fi-story">
        <div className="fi-story-copy">
          <p className="fi-eyebrow">FRAGRANCES IN</p>
          <h2>{theme.storyHeading}</h2>
          <p>{theme.storyText}</p>
          <a className="fi-cta fi-cta-light" href="#contact">CONTACT US &rarr;</a>
        </div>
        <div className="fi-story-visual" aria-hidden="true" style={{ backgroundImage: 'linear-gradient(rgba(12,9,6,.2), rgba(12,9,6,.45)), url(/images/tall.webp)' }}>
          {theme.storyImage ? (
            <img className="fi-story-img" src={shopImgSrc(theme.storyImage)} alt="" />
          ) : (
            <>
              <span className="fi-hero-flower">&#10047;</span>
              <div className="fi-story-silk" />
            </>
          )}
        </div>
      </section>

      <CustomSectionsAt sections={theme.customSections} after="story" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />

      <section className="fi-subscribe">
        <div>
          <p className="fi-eyebrow">{theme.subscribeEyebrow}</p>
          <h2>{theme.subscribeHeading}</h2>
        </div>
        <form className="fi-subscribe-form" onSubmit={doSubscribe} noValidate>
          <input type="email" placeholder="Your email address" value={subEmail} onChange={e => setSubEmail(e.target.value)} aria-label="Email address" />
          <button type="submit" disabled={subSending}>{subSending ? 'SUBSCRIBING…' : 'SUBSCRIBE'}</button>
        </form>
        {subMsg && <p className={`fi-note fi-sub-msg${subErr ? ' fi-sub-err' : ' fi-sub-ok'}`}>{subMsg}</p>}
      </section>

      <CustomSectionsAt sections={theme.customSections} after="subscribe" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />
      </>)}

      <CustomSectionsAt sections={theme.customSections} after="footer" products={products} imgSrc={shopImgSrc} colors={theme.colors} onOpen={openProduct} onAdd={add} />
      {/* Bag drawer stays mounted and slides in on transform (preview
         .drawer, .45s cubic-bezier(.22,.9,.3,1)); hidden = translated
         off-canvas + visibility:hidden so it is not focusable. */}
      <aside className={`fi-cart${cartOpen ? ' fi-cart-open' : ''}`} aria-hidden={!cartOpen}>
        <div className="fi-cart-head"><h3>Your bag ({count})</h3><button onClick={() => setCartOpen(false)}>✕</button></div>
          {cart.length === 0 ? <p>Your bag is empty. Add a fragrance to start.</p> : (
            <>
              {cart.map(i => (
                <div key={i.id} className="fi-line">
                  <div><strong>{i.name}</strong><span>${i.price} each</span></div>
                  <div className="fi-qty">
                    <button onClick={() => changeQty(i.id, -1)}>−</button><span>{i.qty}</span><button onClick={() => changeQty(i.id, 1)}>+</button>
                  </div>
                  <strong>${i.price * i.qty}</strong>
                  <button className="fi-del" onClick={() => remove(i.id)}>Remove</button>
                </div>
              ))}
              <div className="fi-total"><span>Total</span><strong>${total}</strong></div>
              <button className="fi-checkout" onClick={goCheckout}>Checkout →</button>
              <p className="fi-note">Payments: Cash on Delivery — pay when your order arrives. {apiLive ? 'Connected to backend.' : 'Showing local products — backend waking up.'}</p>
            </>
          )}
      </aside>
      <footer className="fi-footer fi-footer-new">
        <div className="fi-footer-top">
          <div className="fi-footer-brand"><span className="fi-mark">FI</span><span className="fi-name">{theme.logoText}</span></div>
          <nav className="fi-footer-nav">{theme.menu.map(m => <a key={`${m.href}|${m.label}`} href={m.href}>{m.label}</a>)}</nav>
          <div className="fi-footer-social"><span aria-label="Instagram">IG</span><span aria-label="Pinterest">P</span><span aria-label="X">X</span></div>
        </div>
        <div className="fi-footer-bottom"><span>{theme.footerText}</span><span><a href="#track">Track Your Order</a> &nbsp;|&nbsp; Privacy Policy &nbsp;|&nbsp; Terms of Service</span></div>
      </footer>
      {/* Mobile bottom glass menu — first four menu links + Bag.
          The top header stays clean (centred logo only); on phones
          this bottom menu is the only navigation. */}
      <nav className="fi-bottom-nav" aria-label="Quick menu">
        {theme.menu.slice(0, 4).map(m => <a key={`${m.href}|${m.label}`} href={m.href} className={activeSection === m.href ? 'active' : undefined}>{m.label}</a>)}
        <button type="button" className="fi-bottom-bag" onClick={() => { setMenuOpen(false); setCartOpen(true); }}>Bag{count > 0 && <span className="fi-bottom-bag-count">{count}</span>}</button>
      </nav>
    </div>
  );
}
