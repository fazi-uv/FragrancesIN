// Fragrances In — Node.js backend
// Database: "Fragrance Database"
// Storage: MongoDB (Mongoose) when MONGODB_URI is set — orders,
// products, collections, settings and theme then survive restarts
// and redeploys. Without MONGODB_URI it uses the JSON files in
// server/data/, exactly as before. All storage lives in ./db.js;
// the routes below never touch a file or a collection directly.
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const crypto = require('crypto');
const { sendResetEmail, sendContactEmail, sendAiChatSummary, sendSubscribeEmail, isConfigured } = require('./email');
const { sendAdminOrderNotification } = require('./resend');
const { generateSection } = require('./ai-generate');
const { answerChat } = require('./contact-ai');
const tracking = require('./track17');
const store = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const DB_NAME = process.env.DATABASE_NAME || 'Fragrance Database';

// Admin password — there is NO default password in the code.
// Set ADMIN_PASSWORD in Render (and REACT_APP_ADMIN_PASSWORD in
// Vercel to the same value) — that is the permanent password.
// A password changed in the admin panel is stored in settings and
// accepted alongside the env password. In MongoDB mode settings
// survive restarts; in JSON-file mode they live in
// server/data/settings.json and can be lost on a free-plan restart.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
if (!process.env.ADMIN_PASSWORD) console.log('Warning: ADMIN_PASSWORD is not set in Render — set it for a permanent admin password.');
async function isAdminPassword(pw) {
  if (!pw) return false;
  return pw === ADMIN_PASSWORD || pw === (await store.storedAdminPassword());
}
async function requireAdmin(req, res, next) {
  try {
    if (!(await isAdminPassword(req.headers['x-admin-password']))) return res.status(401).json({ error: 'Admin password required' });
    next();
  } catch (err) {
    next(err);
  }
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

app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: DB_NAME, service: 'fragrances-in-server', storage: store.storageMode() });
});

// Change the admin password — admin-only. Verifies the current
// password (env password or a previously panel-changed one), then
// stores the new one in settings.
app.post('/api/admin/password', requireAdmin, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!(await isAdminPassword(currentPassword))) return res.status(401).json({ error: 'Current password is wrong' });
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  await store.updateSettings({ adminPassword: newPassword });
  res.json({ ok: true });
});

// Forgot admin password — no login needed. Only the admin email
// (rajputfaraz086@gmail.com, the same address order emails go to)
// can receive a reset link. A secure random token is stored in
// settings with a 1-hour expiry, and the link is emailed via
// the same Resend setup used for order emails. If email is not
// configured, the token is still stored but the reply says so
// clearly (emailSent: false) instead of claiming it worked.
const ADMIN_EMAIL = process.env.ORDER_EMAIL_TO || 'rajputfaraz086@gmail.com';
app.post('/api/admin/forgot-password', async (req, res) => {
  const email = String((req.body || {}).email || '').trim().toLowerCase();
  if (email !== ADMIN_EMAIL.toLowerCase()) {
    return res.status(400).json({ error: `Reset links only go to the admin email, ${ADMIN_EMAIL}.` });
  }
  const token = crypto.randomBytes(32).toString('hex');
  await store.updateSettings({ resetToken: token, resetTokenExpires: Date.now() + 15 * 60 * 1000 });
  const link = `https://fragrancesin.vercel.app/#admin?reset=${token}`;
  // Reply immediately — never make the user wait on email. The email
  // goes out in the background (capped at 15s inside email.js).
  // If email is not configured we say so straight away instead.
  if (!isConfigured()) {
    return res.json({ ok: true, emailSent: false, emailPending: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' });
  }
  res.json({ ok: true, emailSent: false, emailPending: true, reason: null });
  sendResetEmail(ADMIN_EMAIL, link).then(r => {
    if (!r.sent) console.error('Reset email failed in background:', r.reason);
  }).catch(err => console.error('Reset email failed in background:', err.message));
});

// Reset the admin password with a token from a forgot-password email.
// The token is single-use and expires after 15 minutes.
app.post('/api/admin/reset-password', async (req, res) => {
  const { token, newPassword } = req.body || {};
  const s = await store.getSettings();
  if (!token || !s.resetToken || token !== s.resetToken) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired. Ask for a new one.' });
  }
  if (!s.resetTokenExpires || Date.now() > s.resetTokenExpires) {
    return res.status(400).json({ error: 'This reset link has expired. Ask for a new one.' });
  }
  if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  await store.updateSettings({ adminPassword: newPassword, resetToken: null, resetTokenExpires: null });
  res.json({ ok: true });
});

// Newsletter subscribe — public. Validates the email, saves it
// permanently (MongoDB subscribers collection when MONGODB_URI is
// set — the same storage as orders — JSON file otherwise), and
// emails the new subscriber to the admin in the background via the
// same Resend setup as order emails. A duplicate email is not an
// error: it just says the address is already subscribed.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
app.post('/api/subscribe', async (req, res) => {
  const email = typeof (req.body || {}).email === 'string' ? req.body.email.trim() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  const clean = email.toLowerCase();
  let result;
  try {
    result = await store.addSubscriber(clean);
  } catch (err) {
    console.error('Subscribe save failed:', err.message);
    return res.status(500).json({ error: 'Could not subscribe — please try again.' });
  }
  if (!result || !result.subscriber) return res.status(500).json({ error: 'Could not subscribe — please try again.' });
  if (result.already) return res.json({ ok: true, subscribed: false, already: true });
  // Reply immediately — the admin email goes out in the background
  // (capped at 15s inside email.js), like the reset link.
  if (!isConfigured()) {
    return res.json({ ok: true, subscribed: true, already: false, emailSent: false, emailPending: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' });
  }
  res.json({ ok: true, subscribed: true, already: false, emailSent: false, emailPending: true, reason: null });
  sendSubscribeEmail(clean).then(r => {
    if (!r.sent) console.error('Subscribe email failed in background:', r.reason);
  }).catch(err => console.error('Subscribe email failed in background:', err.message));
});

// Admin-only: list newsletter subscribers, oldest first.
app.get('/api/subscribers', requireAdmin, async (req, res) => {
  res.json({ subscribers: await store.getSubscribers() });
});

// Theme — the shop front end reads this on load (GET, public).
// The admin Theme tab saves it here (POST, admin-only).
// "Add with AI" — the Theme editor sends a plain-words prompt plus
// where it should go (anchor) and what it edits (target, if any).
// With no OPENAI_API_KEY set this uses the built-in template matcher
// in server/ai-generate.js, so it works immediately. With the key set
// in Render it asks the model first and validates the reply the same
// way. Admin-only; never returns or accepts an API key.
app.post('/api/ai-generate', requireAdmin, async (req, res) => {
  const { prompt, anchor, target } = req.body || {};
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Tell the AI what to add or change.' });
  }
  try {
    const result = await generateSection({
      prompt: prompt.trim(),
      anchor: typeof anchor === 'string' ? anchor : 'hero',
      target: target && typeof target === 'object' ? target : null,
      theme: await store.getTheme(),
      products: await store.getProducts(),
      collections: await store.getCollections(),
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('AI generate failed:', err.message);
    res.status(500).json({ error: 'Could not generate — try again, or reword your request.' });
  }
});

app.get('/api/theme', async (req, res) => {
  res.json(await store.getTheme());
});
app.post('/api/theme', requireAdmin, async (req, res) => {
  const theme = req.body || {};
  if (typeof theme !== 'object' || Array.isArray(theme)) {
    return res.status(400).json({ error: 'Theme must be an object' });
  }
  await store.setTheme(theme);
  res.json({ ok: true, theme });
});

// Products — this is what the admin panel will use.
app.get('/api/products', async (req, res) => {
  res.json(await store.getProducts());
});

app.get('/api/products/:id', async (req, res) => {
  const p = await store.getProduct(req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  res.json(p);
});

// Add a product — paste name, price, notes here and it goes live
// once the front end reads from this API. Admin-only.
app.post('/api/products', requireAdmin, async (req, res) => {
  const { name, price, notes, tag, shade, image, description, stock, category, status, serial, collection } = req.body || {};
  if (!name || price === undefined) {
    return res.status(400).json({ error: 'name and price are required' });
  }
  const product = await store.addProduct({
    name, price: Number(price), notes: notes || '', tag: tag || '', shade: shade || '#111111', image: image || '', description: description || '',
    stock, category, status, serial, collection,
  });
  res.status(201).json(product);
});

app.put('/api/products/:id', requireAdmin, async (req, res) => {
  const body = { ...req.body };
  delete body.id;
  if (body.price !== undefined) body.price = Number(body.price);
  const updated = await store.updateProduct(req.params.id, body);
  if (!updated) return res.status(404).json({ error: 'Product not found' });
  res.json(updated);
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
  if (!(await store.deleteProduct(req.params.id))) return res.status(404).json({ error: 'Product not found' });
  res.json({ ok: true });
});

// Collections — groups of products (e.g. Best Sellers, Luxury).
// GET is public (the shop reads it); writes are admin-only.
// Products carry a `collection` field holding the collection name,
// so renaming a collection renames it on its products, and deleting
// a collection clears it from its products (they stay live, under
// "All").
app.get('/api/collections', async (req, res) => {
  res.json(await store.getCollections());
});

app.post('/api/collections', requireAdmin, async (req, res) => {
  const { name, description, image } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Collection name is required' });
  const collection = await store.addCollection({
    name: String(name).trim(), description, image,
  });
  res.status(201).json(collection);
});

app.put('/api/collections/:id', requireAdmin, async (req, res) => {
  const collections = await store.getCollections();
  const existing = collections.find(x => String(x.id) === String(req.params.id));
  if (!existing) return res.status(404).json({ error: 'Collection not found' });
  const oldName = existing.name;
  const body = { ...req.body };
  delete body.id;
  const updated = await store.updateCollection(req.params.id, body);
  if (!updated) return res.status(404).json({ error: 'Collection not found' });
  if (!updated.name) return res.status(400).json({ error: 'Collection name is required' });
  // Renaming a collection renames it on every product in it.
  if (updated.name !== oldName) {
    await store.renameCollectionOnProducts(oldName, updated.name);
  }
  res.json(updated);
});

app.delete('/api/collections/:id', requireAdmin, async (req, res) => {
  const found = await store.deleteCollection(req.params.id);
  if (!found) return res.status(404).json({ error: 'Collection not found' });
  // Its products stay live — they just lose the collection.
  await store.clearCollectionOnProducts(found.name);
  res.json({ ok: true });
});

// Orders — checkout posts here. The order is saved FIRST, then
// the admin notification email is sent via resend.js (Resend API,
// fetch, 15s timeout) and only then does the reply go back. If the
// email fails, the order is still saved — the failure is only logged
// and emailSent comes back false.
app.post('/api/orders', async (req, res) => {
  const { items, total, customer } = req.body || {};
  if (!items || !items.length) return res.status(400).json({ error: 'items are required' });
  const order = await store.addOrder({ items, total: total || 0, customer: customer || {} });
  const emailResult = await sendAdminOrderNotification({
    orderNumber: order.orderCode || order.id,
    customerName: (order.customer && order.customer.name) || '',
    total: order.total
  });
  res.status(201).json({ ...order, emailSent: Boolean(emailResult), emailPending: false, emailReason: emailResult ? null : 'email failed' });
});

app.get('/api/orders', requireAdmin, async (req, res) => {
  res.json(await store.getOrders());
});

// Update an order's status — admin-only. Validates against the four
// statuses; anything else is a 400. Persists in MongoDB or in the
// JSON file, exactly like the rest of the order. A tracking number
// (USPS, courier fixed to USPS for now) can be saved the same way —
// the admin pastes the tracking ID from the shipment, and the
// customer then tracks it live on the #track page.
app.put('/api/orders/:id', requireAdmin, async (req, res) => {
  const { status, trackingNumber, courier } = req.body || {};
  const patch = {};
  if (status !== undefined) {
    if (!store.ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'status must be one of: Pending, Processing, Shipped, Delivered, Cancelled' });
    }
    patch.status = status;
  }
  if (trackingNumber !== undefined) {
    if (typeof trackingNumber !== 'string' || trackingNumber.trim().length > 40) {
      return res.status(400).json({ error: 'trackingNumber must be a short text value' });
    }
    patch.trackingNumber = trackingNumber.trim();
    patch.courier = 'USPS';
  }
  if (courier !== undefined && courier !== 'USPS') {
    return res.status(400).json({ error: 'courier must be USPS for now' });
  }
  if (!Object.keys(patch).length) {
    return res.status(400).json({ error: 'Nothing to update — send status or trackingNumber' });
  }
  try {
    const updated = await store.updateOrder(req.params.id, patch);
    if (!updated) return res.status(404).json({ error: 'Order not found' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Live tracking via 17TRACK — public, so a customer can check
// their parcel on the shop itself (#track). With no 17TRACK key set
// in Render the endpoint answers 503 with configured: false and the
// official USPS tracking link, so the front end can fall back
// gracefully instead of breaking. Never returns or accepts a key
// or secret.
app.get('/api/track/:number', async (req, res) => {
  try {
    const result = await tracking.track(req.params.number);
    res.json({ ok: true, ...result });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({
      ok: false,
      configured: err.configured !== undefined ? err.configured : tracking.isConfigured(),
      error: err.message || 'Could not check tracking just now.',
      trackingNumber: err.trackingNumber || tracking.cleanNumber(req.params.number) || '',
      uspsUrl: err.uspsUrl || (tracking.cleanNumber(req.params.number) ? tracking.uspsTrackingUrl(tracking.cleanNumber(req.params.number)) : ''),
    });
  }
});

// Contact Us — a customer message goes to the shop email
// (ORDER_EMAIL_TO). Same rule as orders: reply immediately, send
// the email in the background (capped at 15s inside email.js), so
// the form never hangs on "Sending..." if email is slow or fails.
app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Please enter your name.' });
  if (!email || !String(email).includes('@')) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (!message || !String(message).trim()) return res.status(400).json({ error: 'Please write your message.' });
  if (!isConfigured()) {
    return res.json({ ok: true, emailSent: false, emailPending: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' });
  }
  res.json({ ok: true, emailSent: false, emailPending: true, reason: null });
  sendContactEmail({ name: String(name).trim(), email: String(email).trim(), message: String(message).trim() }).then(r => {
    if (!r.sent) console.error('Contact email failed in background:', r.reason);
  }).catch(err => console.error('Contact email failed in background:', err.message));
});

// Contact Us AI agent — one question at a time, answered from the
// REAL product list and store facts (no key needed; see
// server/contact-ai.js). Public — this is the shop's own chat, not
// an admin feature. Never returns an API key.
app.post('/api/ai-chat', async (req, res) => {
  const { message } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please type a question.' });
  }
  if (message.length > 500) return res.status(400).json({ error: 'Please keep your question shorter.' });
  try {
    const reply = await answerChat({ message: message.trim(), products: await store.getProducts() });
    res.json({ ok: true, reply });
  } catch (err) {
    console.error('AI chat failed:', err.message);
    res.status(500).json({ error: 'Sorry — please send your question through the Contact Us form below.' });
  }
});

// Contact Us AI agent — end of conversation. The customer ends the
// chat; if they asked at least one question, ONE summary email with
// the full transcript goes to the shop (ORDER_EMAIL_TO) via Resend.
// Same rule as the contact form: reply immediately, send in the
// background, so a slow or failed email never breaks the chat.
app.post('/api/ai-chat-summary', (req, res) => {
  const { transcript } = req.body || {};
  if (!Array.isArray(transcript) || !transcript.length) {
    return res.status(400).json({ error: 'No conversation to send.' });
  }
  const clean = transcript.slice(0, 50).map(m => ({
    role: m && m.role === 'user' ? 'user' : 'ai',
    text: String((m && m.text) || '').slice(0, 1000),
  })).filter(m => m.text.trim());
  const questions = clean.filter(m => m.role === 'user').map(m => m.text);
  if (!questions.length) return res.json({ ok: true, emailSent: false, emailPending: false, reason: 'No questions were asked.' });
  if (!isConfigured()) {
    return res.json({ ok: true, emailSent: false, emailPending: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' });
  }
  res.json({ ok: true, emailSent: false, emailPending: true, reason: null });
  sendAiChatSummary({ transcript: clean, questions }).then(r => {
    if (!r.sent) console.error('AI chat summary failed in background:', r.reason);
  }).catch(err => console.error('AI chat summary failed in background:', err.message));
});

// Delete one order — admin-only. Lets the shop owner remove test
// orders (or cancelled ones) from the Orders list.
app.delete('/api/orders/:id', requireAdmin, async (req, res) => {
  if (!(await store.deleteOrder(req.params.id))) return res.status(404).json({ error: 'Order not found' });
  res.json({ ok: true });
});

app.get('/', (req, res) => {
  res.send('Fragrances In backend is running. Try /api/health and /api/products');
});

const PORT = process.env.PORT || 3001;
// Connect storage first (MongoDB if MONGODB_URI is set, otherwise
// the JSON files), then start listening.
store.initStorage().then(() => {
  app.listen(PORT, () => console.log(`Fragrances In server running on port ${PORT} — database: ${DB_NAME} — storage: ${store.storageMode()}`));
}).catch(err => {
  console.error('Storage init failed:', err.message);
  app.listen(PORT, () => console.log(`Fragrances In server running on port ${PORT} — database: ${DB_NAME} — storage: ${store.storageMode()}`));
});
