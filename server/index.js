// Fragrances In — Node.js backend
// Database: "Fragrance Database"
// Storage for this starter: server/data/fragrance-database.json
// (a simple file database — easy to run free on Render. Swap it for
// MongoDB / Postgres later without changing the API routes.)
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const crypto = require('crypto');
const { sendOrderEmail, sendResetEmail, sendContactEmail, isConfigured } = require('./email');

const app = express();
app.use(cors());
app.use(express.json());

const DB_NAME = process.env.DATABASE_NAME || 'Fragrance Database';
const DB_FILE = path.join(__dirname, 'data', 'fragrance-database.json');
const ORDERS_FILE = path.join(__dirname, 'data', 'orders.json');
const SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');
const THEME_FILE = path.join(__dirname, 'data', 'theme.json');

// Admin password — change it in Render: ADMIN_PASSWORD=<your password>
// Default is only a starter; set your own in Render and in Vercel
// (REACT_APP_ADMIN_PASSWORD) to the same value.
// A password changed in the admin panel is stored in
// server/data/settings.json and accepted alongside the env password.
// Note: on the Render free plan the disk can reset on restart, so a
// panel-changed password can be lost on restart — for a permanent
// password, also set ADMIN_PASSWORD in Render and
// REACT_APP_ADMIN_PASSWORD in Vercel to the same value.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'fragrances-admin';
if (!process.env.ADMIN_PASSWORD) console.log('Warning: using default ADMIN_PASSWORD — set ADMIN_PASSWORD in Render.');
function readSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); }
  catch { return {}; }
}
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  writeJson(SETTINGS_FILE, next);
  return next;
}
function storedAdminPassword() {
  const s = readSettings();
  return typeof s.adminPassword === 'string' && s.adminPassword ? s.adminPassword : null;
}
function isAdminPassword(pw) {
  if (!pw) return false;
  return pw === ADMIN_PASSWORD || pw === storedAdminPassword();
}
function requireAdmin(req, res, next) {
  if (!isAdminPassword(req.headers['x-admin-password'])) return res.status(401).json({ error: 'Admin password required' });
  next();
}

// Image uploads — served at /uploads/<file>. On Render free plan the
// disk can reset on restart, so keep your originals; a CDN / cloud
// bucket is the later permanent step.
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR));
const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});
app.post('/api/upload', requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image received' });
  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.jpg';
  const name = `${Date.now()}-${req.file.filename}${ext}`;
  fs.renameSync(req.file.path, path.join(UPLOAD_DIR, name));
  res.json({ url: `/uploads/${name}` });
});

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// Normalise a product: every product the admin table shows has a
// status ('Available' / 'Disabled'), a stock number and a category.
function normProduct(p) {
  return {
    ...p,
    status: p.status === 'Disabled' ? 'Disabled' : 'Available',
    stock: p.stock === undefined || p.stock === null || p.stock === '' ? 0 : Math.max(0, Number(p.stock) || 0),
    category: p.category || '',
    serial: typeof p.serial === 'string' ? p.serial.trim() : '',
  };
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: DB_NAME, service: 'fragrances-in-server' });
});

// Change the admin password — admin-only. Verifies the current
// password (env password or a previously panel-changed one), then
// stores the new one in server/data/settings.json.
app.post('/api/admin/password', requireAdmin, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!isAdminPassword(currentPassword)) return res.status(401).json({ error: 'Current password is wrong' });
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  writeSettings({ adminPassword: newPassword });
  res.json({ ok: true });
});

// Forgot admin password — no login needed. Only the admin email
// (rajputfaraz086@gmail.com, the same address order emails go to)
// can receive a reset link. A secure random token is stored in
// settings.json with a 1-hour expiry, and the link is emailed via
// the same SMTP setup used for order emails. If email is not
// configured, the token is still stored but the reply says so
// clearly (emailSent: false) instead of claiming it worked.
const ADMIN_EMAIL = process.env.ORDER_EMAIL_TO || 'rajputfaraz086@gmail.com';
app.post('/api/admin/forgot-password', (req, res) => {
  const email = String((req.body || {}).email || '').trim().toLowerCase();
  if (email !== ADMIN_EMAIL.toLowerCase()) {
    return res.status(400).json({ error: `Reset links only go to the admin email, ${ADMIN_EMAIL}.` });
  }
  const token = crypto.randomBytes(32).toString('hex');
  writeSettings({ resetToken: token, resetTokenExpires: Date.now() + 60 * 60 * 1000 });
  const link = `https://fragrancesin.vercel.app/#admin?reset=${token}`;
  // Reply immediately — never make the user wait on SMTP. The email
  // goes out in the background (capped at 15s inside email.js).
  // If email is not configured we say so straight away instead.
  if (!isConfigured()) {
    return res.json({ ok: true, emailSent: false, emailPending: false, reason: 'email not configured (set ORDER_EMAIL_TO, SMTP_HOST, SMTP_USER and SMTP_PASS in Render)' });
  }
  res.json({ ok: true, emailSent: false, emailPending: true, reason: null });
  sendResetEmail(ADMIN_EMAIL, link).then(r => {
    if (!r.sent) console.error('Reset email failed in background:', r.reason);
  }).catch(err => console.error('Reset email failed in background:', err.message));
});

// Reset the admin password with a token from a forgot-password email.
// The token is single-use and expires after 1 hour.
app.post('/api/admin/reset-password', (req, res) => {
  const { token, newPassword } = req.body || {};
  const s = readSettings();
  if (!token || !s.resetToken || token !== s.resetToken) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired. Ask for a new one.' });
  }
  if (!s.resetTokenExpires || Date.now() > s.resetTokenExpires) {
    return res.status(400).json({ error: 'This reset link has expired. Ask for a new one.' });
  }
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  writeSettings({ adminPassword: newPassword, resetToken: null, resetTokenExpires: null });
  res.json({ ok: true });
});

// Theme — the shop front end reads this on load (GET, public).
// The admin Theme tab saves it here (POST, admin-only).
// Stored in server/data/theme.json. On the Render free plan the
// disk can reset on restart/redeploy, so a saved theme can be lost
// — a permanent database is the later step.
app.get('/api/theme', (req, res) => {
  res.json(readJson(THEME_FILE, {}));
});
app.post('/api/theme', requireAdmin, (req, res) => {
  const theme = req.body || {};
  if (typeof theme !== 'object' || Array.isArray(theme)) {
    return res.status(400).json({ error: 'Theme must be an object' });
  }
  writeJson(THEME_FILE, theme);
  res.json({ ok: true, theme });
});

// Products — this is what the admin panel will use.
app.get('/api/products', (req, res) => {
  res.json(readJson(DB_FILE, []).map(normProduct));
});

app.get('/api/products/:id', (req, res) => {
  const products = readJson(DB_FILE, []);
  const p = products.find(x => String(x.id) === String(req.params.id));
  if (!p) return res.status(404).json({ error: 'Product not found' });
  res.json(normProduct(p));
});

// Add a product — paste name, price, notes here and it goes live
// once the front end reads from this API. Admin-only.
app.post('/api/products', requireAdmin, (req, res) => {
  const { name, price, notes, tag, shade, image, description, stock, category, status, serial } = req.body || {};
  if (!name || price === undefined) {
    return res.status(400).json({ error: 'name and price are required' });
  }
  const products = readJson(DB_FILE, []);
  const product = normProduct({
    id: products.length ? Math.max(...products.map(p => p.id)) + 1 : 1,
    name, price: Number(price), notes: notes || '', tag: tag || '', shade: shade || '#111111', image: image || '', description: description || '',
    stock, category, status, serial,
  });
  products.push(product);
  writeJson(DB_FILE, products);
  res.status(201).json(product);
});

app.put('/api/products/:id', requireAdmin, (req, res) => {
  const products = readJson(DB_FILE, []);
  const i = products.findIndex(x => String(x.id) === String(req.params.id));
  if (i === -1) return res.status(404).json({ error: 'Product not found' });
  const body = { ...req.body };
  delete body.id;
  if (body.price !== undefined) body.price = Number(body.price);
  products[i] = normProduct({ ...products[i], ...body });
  writeJson(DB_FILE, products);
  res.json(products[i]);
});

app.delete('/api/products/:id', requireAdmin, (req, res) => {
  const products = readJson(DB_FILE, []);
  const next = products.filter(x => String(x.id) !== String(req.params.id));
  if (next.length === products.length) return res.status(404).json({ error: 'Product not found' });
  writeJson(DB_FILE, next);
  res.json({ ok: true });
});

// Orders — checkout posts here. The order is saved FIRST and the
// reply (with the order number) goes back immediately — the customer
// never waits on the order email. The email is sent in the
// background (capped at 15s inside email.js); if email is slow or
// fails, the order is still saved and the failure is only logged.
// If email is not configured or fails, the order is still saved.
app.post('/api/orders', (req, res) => {
  const { items, total, customer } = req.body || {};
  if (!items || !items.length) return res.status(400).json({ error: 'items are required' });
  const orders = readJson(ORDERS_FILE, []);
  const order = { id: orders.length + 1, items, total: total || 0, customer: customer || {}, createdAt: new Date().toISOString(), status: 'new' };
  orders.push(order);
  writeJson(ORDERS_FILE, orders);
  res.status(201).json({ ...order, emailSent: false, emailPending: isConfigured(), emailReason: null });
  sendOrderEmail(order).then(email => {
    if (!email.sent) console.error(`Order #${order.id} email failed in background:`, email.reason);
  }).catch(err => console.error(`Order #${order.id} email failed in background:`, err.message));
});

app.get('/api/orders', requireAdmin, (req, res) => {
  res.json(readJson(ORDERS_FILE, []));
});

// Contact Us — a customer message goes to the shop email
// (ORDER_EMAIL_TO). Same rule as orders: reply immediately, send
// the email in the background (capped at 15s inside email.js), so
// the form never hangs on "Sending..." if SMTP is slow or wrong.
app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Please enter your name.' });
  if (!email || !String(email).includes('@')) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (!message || !String(message).trim()) return res.status(400).json({ error: 'Please write your message.' });
  if (!isConfigured()) {
    return res.json({ ok: true, emailSent: false, emailPending: false, reason: 'email not configured (set ORDER_EMAIL_TO, SMTP_HOST, SMTP_USER and SMTP_PASS in Render)' });
  }
  res.json({ ok: true, emailSent: false, emailPending: true, reason: null });
  sendContactEmail({ name: String(name).trim(), email: String(email).trim(), message: String(message).trim() }).then(r => {
    if (!r.sent) console.error('Contact email failed in background:', r.reason);
  }).catch(err => console.error('Contact email failed in background:', err.message));
});

// Delete one order — admin-only. Lets the shop owner remove test
// orders (or cancelled ones) from the Orders list.
app.delete('/api/orders/:id', requireAdmin, (req, res) => {
  const orders = readJson(ORDERS_FILE, []);
  const next = orders.filter(x => String(x.id) !== String(req.params.id));
  if (next.length === orders.length) return res.status(404).json({ error: 'Order not found' });
  writeJson(ORDERS_FILE, next);
  res.json({ ok: true });
});

app.get('/', (req, res) => {
  res.send('Fragrances In backend is running. Try /api/health and /api/products');
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Fragrances In server running on port ${PORT} — database: ${DB_NAME}`));
