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
const { sendOrderEmail } = require('./email');

const app = express();
app.use(cors());
app.use(express.json());

const DB_NAME = process.env.DATABASE_NAME || 'Fragrance Database';
const DB_FILE = path.join(__dirname, 'data', 'fragrance-database.json');
const ORDERS_FILE = path.join(__dirname, 'data', 'orders.json');

// Admin password — change it in Render: ADMIN_PASSWORD=<your password>
// Default is only a starter; set your own in Render and in Vercel
// (REACT_APP_ADMIN_PASSWORD) to the same value.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'fragrances-admin';
if (!process.env.ADMIN_PASSWORD) console.log('Warning: using default ADMIN_PASSWORD — set ADMIN_PASSWORD in Render.');
function requireAdmin(req, res, next) {
  if (req.headers['x-admin-password'] !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Admin password required' });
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

app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: DB_NAME, service: 'fragrances-in-server' });
});

// Products — this is what the admin panel will use.
app.get('/api/products', (req, res) => {
  res.json(readJson(DB_FILE, []));
});

app.get('/api/products/:id', (req, res) => {
  const products = readJson(DB_FILE, []);
  const p = products.find(x => String(x.id) === String(req.params.id));
  if (!p) return res.status(404).json({ error: 'Product not found' });
  res.json(p);
});

// Add a product — paste name, price, notes here and it goes live
// once the front end reads from this API. Admin-only.
app.post('/api/products', requireAdmin, (req, res) => {
  const { name, price, notes, tag, shade, image, description } = req.body || {};
  if (!name || price === undefined) {
    return res.status(400).json({ error: 'name and price are required' });
  }
  const products = readJson(DB_FILE, []);
  const product = {
    id: products.length ? Math.max(...products.map(p => p.id)) + 1 : 1,
    name, price: Number(price), notes: notes || '', tag: tag || '', shade: shade || '#111111', image: image || '', description: description || ''
  };
  products.push(product);
  writeJson(DB_FILE, products);
  res.status(201).json(product);
});

app.put('/api/products/:id', requireAdmin, (req, res) => {
  const products = readJson(DB_FILE, []);
  const i = products.findIndex(x => String(x.id) === String(req.params.id));
  if (i === -1) return res.status(404).json({ error: 'Product not found' });
  products[i] = { ...products[i], ...req.body, id: products[i].id };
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

// Orders — checkout will post here later (Stripe / PayPal step).
// Every order also triggers one email to ORDER_EMAIL_TO (see email.js).
// If email is not configured or fails, the order is still saved.
app.post('/api/orders', async (req, res) => {
  const { items, total, customer } = req.body || {};
  if (!items || !items.length) return res.status(400).json({ error: 'items are required' });
  const orders = readJson(ORDERS_FILE, []);
  const order = { id: orders.length + 1, items, total: total || 0, customer: customer || {}, createdAt: new Date().toISOString(), status: 'new' };
  orders.push(order);
  writeJson(ORDERS_FILE, orders);
  const email = await sendOrderEmail(order);
  res.status(201).json({ ...order, emailSent: email.sent, emailReason: email.reason || null });
});

app.get('/api/orders', requireAdmin, (req, res) => {
  res.json(readJson(ORDERS_FILE, []));
});

app.get('/', (req, res) => {
  res.send('Fragrances In backend is running. Try /api/health and /api/products');
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Fragrances In server running on port ${PORT} — database: ${DB_NAME}`));
