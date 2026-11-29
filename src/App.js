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
  const [admin, setAdmin] = useState(window.location.hash === '#admin');

  useEffect(() => {
    const onHash = () => setAdmin(window.location.hash === '#admin');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    fetch(`${API_URL}/api/products`)
      .then(r => { if (!r.ok) throw new Error('API error'); return r.json(); })
      .then(data => { if (Array.isArray(data) && data.length) { setProducts(data); setApiLive(true); } })
      .catch(() => { /* fallback to localProducts — site still works */ });
  }, []);

  const shown = filter === 'All' ? products : products.filter(p => p.tag === filter);
  const total = useMemo(() => cart.reduce((s, i) => s + i.price * i.qty, 0), [cart]);
  const count = useMemo(() => cart.reduce((s, i) => s + i.qty, 0), [cart]);

  if (admin) return <Admin onBack={() => { window.location.hash = ''; setAdmin(false); }} />;

  const add = (p) => {
    setCart(c => {
      const f = c.find(i => i.id === p.id);
      return f ? c.map(i => i.id === p.id ? { ...i, qty: i.qty + 1 } : i) : [...c, { ...p, qty: 1 }];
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
    <div className="fi">
      <header className="fi-header">
        <nav className="fi-nav"><a href="#shop">Shop</a><a href="#collection">Collection</a><a href="#about">About</a></nav>
        <div className="fi-logo"><span className="fi-mark">FI</span><span className="fi-name">FRAGRANCES IN</span></div>
        <button className="fi-cart-btn" onClick={() => setCartOpen(!cartOpen)}>Bag ({count}) — ${total}</button>
      </header>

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
            <article key={p.id} className="fi-card">
              <div className="fi-bottle" style={{ background: p.shade }}>
                <span>FI</span>
                {p.tag && <em>{p.tag}</em>}
              </div>
              <h3>{p.name}</h3>
              <p>{p.notes}</p>
              <div className="fi-row"><strong>${p.price}</strong><button onClick={() => add(p)}>Add to bag</button></div>
            </article>
          ))}
        </div>
        {shown.length === 0 && <p className="fi-empty">No products in this filter yet.</p>}
      </section>

      <section id="about" className="fi-about">
        <h2>Simple luxury.</h2>
        <p>Black, cream and gold. Nothing extra — just the fragrance, the bottle, and you.</p>
      </section>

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
      <footer className="fi-footer">© Fragrances In — fragrancesin.com · <a href="#admin">Admin</a></footer>
    </div>
  );
}
