import React, { useCallback, useEffect, useState } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'https://fragrancesin.onrender.com';
// Admin password: set REACT_APP_ADMIN_PASSWORD in Vercel and
// ADMIN_PASSWORD in Render to the same value to change it.
const ADMIN_PASSWORD = process.env.REACT_APP_ADMIN_PASSWORD || 'fragrances-admin';

function imgSrc(image) {
  if (!image) return '';
  return image.startsWith('http') ? image : `${API_URL}${image}`;
}

// Professional admin panel — password protected, separate sections:
// Dashboard | Orders | Add Product | Products. Only the admin (you)
// can open it; the shop itself stays public.
export default function Admin({ onBack }) {
  const [authed, setAuthed] = useState(sessionStorage.getItem('fi-admin') === '1');
  const [pw, setPw] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [tab, setTab] = useState('dashboard');
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ name: '', price: '', notes: '', tag: '', shade: '#111111', image: '', description: '' });
  const [uploading, setUploading] = useState(false);

  const headers = { 'x-admin-password': ADMIN_PASSWORD };
  const load = useCallback(() => {
    fetch(`${API_URL}/api/products`).then(r => r.json()).then(d => Array.isArray(d) && setProducts(d)).catch(() => {});
    fetch(`${API_URL}/api/orders`, { headers }).then(r => r.json()).then(d => Array.isArray(d) && setOrders(d)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (authed) load(); }, [authed, load]);

  const login = (e) => {
    e.preventDefault();
    if (pw === ADMIN_PASSWORD) { sessionStorage.setItem('fi-admin', '1'); setAuthed(true); setPwErr(''); }
    else setPwErr('Wrong password. Try again.');
  };
  const logout = () => { sessionStorage.removeItem('fi-admin'); setAuthed(false); setPw(''); };

  const uploadImage = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', headers, body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setForm(f => ({ ...f, image: data.url }));
      setMsg('Image uploaded — it will show on the product card.');
    } catch { setMsg('Image upload failed. Try a smaller JPG/PNG, or paste an image link below instead.'); }
    setUploading(false);
  };

  const addProduct = async (e) => {
    e.preventDefault();
    if (!form.name || !form.price) { setMsg('Name and price are required.'); return; }
    setMsg('Saving…');
    try {
      const res = await fetch(`${API_URL}/api/products`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ name: form.name, price: Number(form.price), notes: form.notes, tag: form.tag, shade: form.shade, image: form.image, description: form.description }),
      });
      if (res.status === 401) { setMsg('Password changed on the server? Log out and log in again with the new password.'); return; }
      if (!res.ok) throw new Error('Save failed');
      const p = await res.json();
      setMsg(`"${p.name}" is live on the shop now.`);
      setForm({ name: '', price: '', notes: '', tag: '', shade: '#111111', image: '', description: '' });
      load(); setTab('products');
    } catch { setMsg('Could not reach the backend — Render may be waking up. Try again in a minute.'); }
  };

  const deleteProduct = async (id, name) => {
    if (!window.confirm(`Delete "${name}" from the shop?`)) return;
    await fetch(`${API_URL}/api/products/${id}`, { method: 'DELETE', headers });
    load();
  };

  if (!authed) {
    return (
      <div className="fi-admin fi-admin-lock">
        <button className="fi-admin-back" onClick={onBack}>← Back to shop</button>
        <h1>Admin login</h1>
        <p>This area is password protected. Only you can open it.</p>
        <form onSubmit={login} className="fi-admin-form">
          <input type="password" placeholder="Admin password" value={pw} onChange={e => setPw(e.target.value)} autoFocus />
          <button type="submit">Open admin panel</button>
        </form>
        {pwErr && <p className="fi-admin-err">{pwErr}</p>}
      </div>
    );
  }

  const revenue = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const tabs = [['dashboard', 'Dashboard'], ['orders', `Orders (${orders.length})`], ['add', 'Add Product'], ['products', `Products (${products.length})`]];

  return (
    <div className="fi-admin">
      <div className="fi-admin-top">
        <button className="fi-admin-back" onClick={onBack}>← Back to shop</button>
        <button className="fi-admin-back" onClick={logout}>Log out</button>
      </div>
      <h1>Fragrances In — Admin</h1>
      <nav className="fi-admin-tabs">
        {tabs.map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>
      {msg && <p className="fi-admin-msg">{msg}</p>}

      {tab === 'dashboard' && (
        <div>
          <div className="fi-stats">
            <div className="fi-stat"><strong>{products.length}</strong><span>Products live</span></div>
            <div className="fi-stat"><strong>{orders.length}</strong><span>Orders</span></div>
            <div className="fi-stat"><strong>${revenue}</strong><span>Total sales</span></div>
          </div>
          <h2>Latest orders</h2>
          {orders.length === 0 ? <p>No orders yet. When a customer checks out, it appears here and an email goes to rajputfaraz086@gmail.com (once email is set up in Render).</p> : (
            <ul className="fi-admin-list">{orders.slice(-5).reverse().map(o => (
              <li key={o.id}>Order #{o.id} — ${o.total} — {new Date(o.createdAt).toLocaleString()} — {(o.items || []).map(i => `${i.name} x${i.qty || 1}`).join(', ')}</li>
            ))}</ul>
          )}
          <button onClick={() => setTab('add')}>+ Add a product</button>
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

      {tab === 'add' && (
        <div>
          <h2>Add a product</h2>
          <p>Fill this in and press the button — the product goes live on the shop straight away.</p>
          <form className="fi-admin-form" onSubmit={addProduct}>
            <input placeholder="Product name, e.g. Fragrance 11 — Amber" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            <input placeholder="Price, e.g. 55" type="number" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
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
            <button type="submit">Add product — go live</button>
          </form>
        </div>
      )}

      {tab === 'products' && (
        <div>
          <h2>Products on the shop ({products.length})</h2>
          <button onClick={load}>Refresh</button>
          <ul className="fi-admin-list">
            {products.map(p => (
              <li key={p.id}>
                {p.image && <img className="fi-admin-thumb" src={imgSrc(p.image)} alt={p.name} />}
                <strong>{p.name}</strong> — ${p.price} {p.tag ? `(${p.tag})` : ''}
                <button onClick={() => deleteProduct(p.id, p.name)}>Delete</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
