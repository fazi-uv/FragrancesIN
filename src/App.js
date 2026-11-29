import React, { useEffect, useMemo, useState } from 'react';
import { products as localProducts } from './data/products';
import Admin from './Admin';
import './App.css';

// Backend (Render) — products and orders come from here.
// If the backend is asleep / unreachable, the shop falls back to
// the local product list so the site never goes blank.
const API_URL = process.env.REACT_APP_API_URL || 'https://fragrancesin.onrender.com';

export default function App() {
  const [products, setProducts] = useState(localProducts);
  const [apiLive, setApiLive] = useState(false);
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [filter, setFilter] = useState('All');
  const [orderMsg, setOrderMsg] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [admin, setAdmin] = useState(window.location.hash === '#admin');
  const [detailId, setDetailId] = useState(() => {
    const m = window.location.hash.match(/^#product-(\d+)$/);
    return m ? Number(m[1]) : null;
  });
  const [detailQty, setDetailQty] = useState(1);
  const [verify, setVerify] = useState(window.location.hash === '#verify');
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  useEffect(() => {
    const onHash = () => {
      setAdmin(window.location.hash === '#admin');
      setVerify(window.location.hash === '#verify');
      if (window.location.hash !== '#verify') setVerifyResult(null);
      const m = window.location.hash.match(/^#product-(\d+)$/);
      setDetailId(m ? Number(m[1]) : null);
      setDetailQty(1);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    fetch(`${API_URL}/api/products`)
      .then(r => { if (!r.ok) throw new Error('API error'); return r.json(); })
      .then(data => { if (Array.isArray(data) && data.length) { setProducts(data); setApiLive(true); } })
      .catch(() => { /* fallback to localProducts — site still works */ });
  }, []);

  const doVerify = (e) => {
    e.preventDefault();
    const code = verifyCode.trim().toLowerCase();
    if (!code) { setVerifyResult({ status: 'bad', message: 'Please enter a serial code.' }); return; }
    const found = products.find(p => (p.serial || '').trim().toLowerCase() === code);
    if (found && found.status !== 'Disabled') setVerifyResult({ status: 'ok', product: found });
    else setVerifyResult({ status: 'bad', message: found ? 'This code belongs to a product that is no longer available.' : 'Code not found — this is not an authentic Fragrances In product.' });
  };

  const visible = products.filter(p => p.status !== 'Disabled');
  const shown = filter === 'All' ? visible : visible.filter(p => p.tag === filter);
  const total = useMemo(() => cart.reduce((s, i) => s + i.price * i.qty, 0), [cart]);
  const count = useMemo(() => cart.reduce((s, i) => s + i.qty, 0), [cart]);

  if (admin) return <Admin onBack={() => { window.location.hash = ''; setAdmin(false); }} />;

  const detail = detailId ? visible.find(p => p.id === detailId) : null;
  const openProduct = (p) => { window.location.hash = `product-${p.id}`; window.scrollTo(0, 0); };
  const closeProduct = () => { window.location.hash = ''; };

  const add = (p, qty = 1) => {
    setCart(c => {
      const f = c.find(i => i.id === p.id);
      return f ? c.map(i => i.id === p.id ? { ...i, qty: i.qty + qty } : i) : [...c, { ...p, qty }];
    });
    setCartOpen(true);
  };
  const changeQty = (id, d) => setCart(c => c.map(i => i.id === id ? { ...i, qty: Math.max(0, i.qty + d) } : i).filter(i => i.qty > 0));
  const remove = (id) => setCart(c => c.filter(i => i.id !== id));

  const checkout = async () => {
    setOrderMsg('Placing your order…');
    try {
      const res = await fetch(`${API_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart.map(i => ({ name: i.name, price: i.price, qty: i.qty })), total, customer: {} }),
      });
      if (!res.ok) throw new Error('Order failed');
      const order = await res.json();
      setOrderMsg(`Order #${order.id} placed! ${order.emailSent ? 'Email sent.' : 'Email not configured yet.'}`);
      setCart([]);
    } catch {
      setOrderMsg('Could not reach the backend (Render free service may be waking up). Please try again in a minute.');
    }
  };

  return (
    <div className="fi" id="top">
      <header className="fi-header">
        <button className="fi-menu-btn" aria-label="Menu" onClick={() => setMenuOpen(o => !o)}><span /><span /><span /></button>
        <nav className="fi-nav"><a href="#top">Home</a><a href="#shop">Shop</a><a href="#collection">Collection</a><a href="#about">About</a><a href="#verify">Verify Product</a></nav>
        <div className="fi-logo"><span className="fi-mark">FI</span><span className="fi-name">FRAGRANCES IN</span></div>
        <button className="fi-cart-btn" onClick={() => setCartOpen(!cartOpen)} aria-label="Your bag">
          <svg className="fi-cart-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 7h12l1 14H5L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
          <span className="fi-cart-text">Bag ({count}) — ${total}</span>
          {count > 0 && <span className="fi-cart-count">{count}</span>}
        </button>
      </header>
      {menuOpen && (
        <nav className="fi-mobile-menu">
          <a href="#top" onClick={() => setMenuOpen(false)}>Home</a>
          <a href="#shop" onClick={() => setMenuOpen(false)}>Shop</a>
          <a href="#collection" onClick={() => setMenuOpen(false)}>Collection</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          <p>Categories</p>
          {['All', 'Best Seller', 'New', 'Luxury'].map(f => (
            <button key={f} onClick={() => { setFilter(f); setMenuOpen(false); document.getElementById('shop')?.scrollIntoView(); }}>{f}</button>
          ))}
          <button className="fi-mobile-bag" onClick={() => { setMenuOpen(false); setCartOpen(true); }}>🛍 Bag ({count}) — ${total}</button>
          <a href="#verify" onClick={() => setMenuOpen(false)}>Verify Product</a>
        </nav>
      )}

      {detail && (
        <section className="fi-detail">
          <button className="fi-admin-back" onClick={closeProduct}>← Back to the collection</button>
          <div className="fi-detail-grid">
            {detail.image ? (
              <img className="fi-detail-img" src={detail.image.startsWith('http') ? detail.image : `https://fragrancesin.onrender.com${detail.image}`} alt={detail.name} />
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
              <button className="fi-checkout" onClick={() => add(detail, detailQty)}>Add to bag — ${detail.price * detailQty}</button>
              <p className="fi-note">Free delivery over $75 · Payments: Stripe / PayPal — direct to your account.</p>
            </div>
          </div>
          <h2>You may also like</h2>
          <div className="fi-grid">
            {visible.filter(p => p.id !== detail.id).slice(0, 3).map(p => (
              <article key={p.id} className="fi-card" onClick={() => openProduct(p)}>
                {p.image ? (
                  <div className="fi-photo"><img src={p.image.startsWith('http') ? p.image : `https://fragrancesin.onrender.com${p.image}`} alt={p.name} /></div>
                ) : (
                  <div className="fi-bottle" style={{ background: p.shade }}><span>FI</span></div>
                )}
                <h3>{p.name}</h3><p>{p.notes}</p>
                <div className="fi-row"><strong>${p.price}</strong><button onClick={(e) => { e.stopPropagation(); add(p); }}>Add to bag</button></div>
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
              {verifyResult.product.image && <img src={verifyResult.product.image.startsWith('http') ? verifyResult.product.image : `https://fragrancesin.onrender.com${verifyResult.product.image}`} alt={verifyResult.product.name} />}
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

      {!detail && !verify && (<>
      <section className="fi-hero">
        <p className="fi-eyebrow">LUXURY • MINIMAL • EYE-CATCHING</p>
        <h1>Find a scent<br />that speaks<br />for you.</h1>
        <p className="fi-sub">Ten signature fragrances. Clean bottles, honest prices, no noise.</p>
        <a className="fi-cta" href="#shop">Shop the collection ↓</a>
      </section>

      <section id="shop" className="fi-shop">
        <div className="fi-shop-head">
          <h2>The Collection</h2>
          <div className="fi-filters">
            {['All', 'Best Seller', 'New', 'Luxury'].map(f => (
              <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
        </div>
        <div className="fi-grid">
          {shown.map(p => (
            <article key={p.id} className="fi-card" onClick={() => openProduct(p)}>
              {p.image ? (
                <div className="fi-photo"><img src={p.image.startsWith('http') ? p.image : `https://fragrancesin.onrender.com${p.image}`} alt={p.name} />{p.tag && <em>{p.tag}</em>}</div>
              ) : (
                <div className="fi-bottle" style={{ background: p.shade }}>
                  <span>FI</span>
                  {p.tag && <em>{p.tag}</em>}
                </div>
              )}
              <h3>{p.name}</h3>
              <p>{p.notes}</p>
              <div className="fi-row"><strong>${p.price}</strong><button onClick={(e) => { e.stopPropagation(); add(p); }}>Add to bag</button></div>
            </article>
          ))}
        </div>
        {shown.length === 0 && <p className="fi-empty">No products in this filter yet.</p>}
      </section>

      <section id="about" className="fi-about">
        <h2>Simple luxury.</h2>
        <p>Black, cream and gold. Nothing extra — just the fragrance, the bottle, and you.</p>
      </section>
      </>)}

      {cartOpen && (
        <aside className="fi-cart">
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
              <button className="fi-checkout" onClick={checkout}>Checkout →</button>
              {orderMsg && <p className="fi-note">{orderMsg}</p>}
              <p className="fi-note">Payments: Stripe / PayPal — direct to your account. {apiLive ? 'Connected to backend.' : 'Showing local products — backend waking up.'}</p>
            </>
          )}
        </aside>
      )}
      <footer className="fi-footer">© Fragrances In — fragrancesin.com</footer>
    </div>
  );
}
