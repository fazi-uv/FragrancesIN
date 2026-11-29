import React, { useEffect, useState } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'https://fragrancesin.onrender.com';

// Admin panel — paste a product, it saves to the backend and goes
// live on the shop (the shop reads /api/products).
// No login yet — keep the link private. Add a password in the
// backend later if you share the site widely.
export default function Admin({ onBack }) {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ name: '', price: '', notes: '', tag: '', shade: '#111111' });

  const load = () => {
    fetch(`${API_URL}/api/products`).then(r => r.json()).then(d => Array.isArray(d) && setProducts(d)).catch(() => {});
    fetch(`${API_URL}/api/orders`).then(r => r.json()).then(d => Array.isArray(d) && setOrders(d)).catch(() => {});
  };
  useEffect(load, []);

  const addProduct = async (e) => {
    e.preventDefault();
    if (!form.name || !form.price) { setMsg('Name and price are required.'); return; }
    setMsg('Saving…');
    try {
      const res = await fetch(`${API_URL}/api/products`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name, price: Number(form.price), notes: form.notes, tag: form.tag, shade: form.shade }),
      });
      if (!res.ok) throw new Error('Save failed');
      const p = await res.json();
      setMsg(`"${p.name}" is live on the shop now.`);
      setForm({ name: '', price: '', notes: '', tag: '', shade: '#111111' });
      load();
    } catch { setMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const deleteProduct = async (id, name) => {
    if (!window.confirm(`Delete "${name}" from the shop?`)) return;
    await fetch(`${API_URL}/api/products/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="fi-admin">
      <button className="fi-admin-back" onClick={onBack}>← Back to shop</button>
      <h1>Admin — Fragrances In</h1>
      <p>Products added here go live on the shop. Orders come in by email to rajputfaraz086@gmail.com once email is set up in Render.</p>
      {msg && <p className="fi-admin-msg">{msg}</p>}

      <h2>Add a product</h2>
      <form className="fi-admin-form" onSubmit={addProduct}>
        <input placeholder="Product name, e.g. Fragrance 11 — Amber" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
        <input placeholder="Price, e.g. 55" type="number" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
        <input placeholder="Notes, e.g. Oud • Amber • Vanilla" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
        <input placeholder="Tag (optional): Best Seller / New / Luxury" value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} />
        <label>Colour <input type="color" value={form.shade} onChange={e => setForm({ ...form, shade: e.target.value })} /></label>
        <button type="submit">Add product — go live</button>
      </form>

      <h2>Products ({products.length})</h2>
      <button onClick={load}>Refresh</button>
      <ul className="fi-admin-list">
        {products.map(p => (
          <li key={p.id}><strong>{p.name}</strong> — ${p.price} {p.tag ? `(${p.tag})` : ''} <button onClick={() => deleteProduct(p.id, p.name)}>Delete</button></li>
        ))}
      </ul>

      <h2>Orders ({orders.length})</h2>
      <ul className="fi-admin-list">
        {orders.length === 0 && <li>No orders yet.</li>}
        {orders.map(o => (
          <li key={o.id}>Order #{o.id} — ${o.total} — {new Date(o.createdAt).toLocaleString()} — {(o.items || []).map(i => `${i.name} x${i.qty || 1}`).join(', ')}</li>
        ))}
      </ul>
    </div>
  );
}
