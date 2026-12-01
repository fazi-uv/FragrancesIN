// Storage layer for Fragrances In.
//
// Two modes, chosen once at boot by initStorage():
//   - MONGODB_URI set -> Mongoose (MongoDB Atlas). Products, orders,
//     collections, settings and theme survive restarts and redeploys.
//     This fixes the free-Render problem where the JSON files were
//     wiped on every restart (Order #1 was lost that way on 29 Nov).
//   - MONGODB_URI unset -> the original JSON files in server/data/,
//     with behaviour exactly as before, so the live site keeps
//     working until MONGODB_URI is added in Render.
//   - If the MongoDB connection fails at boot, the server logs the
//     failure and falls back to the JSON files instead of crashing.
//
// The rest of the server talks only to the async functions exported
// here, so routes never care which mode is active. Response shapes
// are identical in both modes: numeric `id` fields (max + 1, like
// the JSON files), no Mongo `_id` / `__v` leaking into replies.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const DB_FILE = path.join(__dirname, 'data', 'fragrance-database.json');
const ORDERS_FILE = path.join(__dirname, 'data', 'orders.json');
const SETTINGS_FILE = path.join(__dirname, 'data', 'settings.json');
const THEME_FILE = path.join(__dirname, 'data', 'theme.json');
const COLLECTIONS_FILE = path.join(__dirname, 'data', 'collections.json');
const SUBSCRIBERS_FILE = path.join(__dirname, 'data', 'subscribers.json');

let mode = 'json'; // 'json' | 'mongodb'
function storageMode() { return mode; }
function isMongo() { return mode === 'mongodb'; }

// ---------------------------------------------------------------- JSON ---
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
    collection: typeof p.collection === 'string' ? p.collection : '',
  };
}
function normCollection(c) {
  return {
    id: c.id,
    name: String(c.name || '').trim(),
    description: typeof c.description === 'string' ? c.description : '',
    image: typeof c.image === 'string' ? c.image : '',
  };
}
// Order statuses the admin can set. New orders start as Pending.
// Older orders were stored with status 'new' — those display as
// Pending too, so nothing already saved ever looks status-less.
const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
function normOrder(o) {
  const status = o && typeof o.status === 'string' ? o.status : '';
  // Tracking: courier is USPS for now; the number is whatever the
  // admin pasted when shipping (empty until then). Orders saved
  // before tracking existed simply have no number.
  const trackingNumber = o && typeof o.trackingNumber === 'string' ? o.trackingNumber.trim().slice(0, 40) : '';
  return { ...o, status: ORDER_STATUSES.includes(status) ? status : 'Pending', trackingNumber, courier: trackingNumber ? 'USPS' : (o && typeof o.courier === 'string' ? o.courier : '') };
}

// Seeded collections — created the first time collections are read,
// so the shop and admin always have the four starter collections
// even before the owner adds their own.
const DEFAULT_COLLECTIONS = [
  { id: 1, name: 'Best Sellers', description: 'Our most-loved fragrances, chosen by customers.', image: '' },
  { id: 2, name: 'New Arrivals', description: 'The latest additions to the collection.', image: '' },
  { id: 3, name: 'Luxury', description: 'Our most premium, indulgent fragrances.', image: '' },
  { id: 4, name: 'Signature', description: 'The signature Fragrances In scents.', image: '' },
];
// The 10 placeholder products, exactly as shipped in
// server/data/fragrance-database.json. Used only as a fallback if
// that file is missing/empty when MongoDB is seeded — the shop must
// never go blank. Real product names/prices are the owner's job.
const SEED_PRODUCTS = [
  { category: 'Signature', id: 1, name: 'Armani Code', notes: 'Cardamom • Lavender • Tonka Bean', price: 49, shade: '#111111', status: 'Available', stock: 12, tag: 'Best Seller', description: 'Armani Code Profumo — a deep, warm and luxurious evening scent. Cardamom and lavender open fresh, tonka bean adds sweetness, and amber and leather linger for hours. Eau de Parfum Pour Homme, 50 ml spray.' },
  { category: 'Signature', id: 2, name: 'Chanel N°5', notes: 'Aldehydes • Jasmine • Rose', price: 45, shade: '#e8ddd0', status: 'Available', stock: 8, tag: 'New', description: 'The world’s most iconic fragrance — sparkling aldehydes, soft jasmine and rose, resting on sandalwood and vanilla. Classic, elegant and timeless. Eau de Parfum, 50 ml spray.' },
  { category: 'Signature', id: 3, name: 'Miss Dior Blooming Bouquet', notes: 'Peony • Rose • White Musk', price: 59, shade: '#c9a86a', status: 'Available', stock: 15, tag: 'Luxury', description: 'A fresh, tender floral bouquet — peony and Damascus rose wrapped in white musk, light as spring air and endlessly romantic. Eau de Toilette, 50 ml spray.' },
  { category: 'Signature', id: 4, name: 'Coco Mademoiselle Intense', notes: 'Orange • Rose • Patchouli', price: 39, shade: '#2e4a3a', status: 'Available', stock: 20, tag: '', description: 'A deeper, warmer take on Coco Mademoiselle — Sicilian orange and bergamot up top, rose and jasmine at the heart, patchouli, vanilla and tonka bean underneath. Bold, elegant and long-lasting. Eau de Parfum Intense, 100 ml spray.' },
  { category: 'Signature', id: 5, name: 'Eternity for Women', notes: 'Freesia • Lily • Sandalwood', price: 55, shade: '#e3c9c9', status: 'Available', stock: 5, tag: 'New' },
  { category: 'Signature', id: 6, name: 'Fragrance 06 — Ocean', notes: 'Sea Salt • Citrus • Driftwood', price: 42, shade: '#2f5d7a', status: 'Available', stock: 18, tag: '' },
  { category: 'Signature', id: 7, name: 'Fragrance 07 — Nuit', notes: 'Black Pepper • Leather • Tonka', price: 65, shade: '#1a1a2e', status: 'Available', stock: 10, tag: 'Luxury' },
  { category: 'Signature', id: 8, name: 'Fragrance 08 — Fleur', notes: 'Lily • Orange Blossom • Musk', price: 38, shade: '#d9a5b3', status: 'Available', stock: 7, tag: '' },
  { category: 'Signature', id: 9, name: 'Fragrance 09 — Ambre', notes: 'Amber • Honey • Benzoin', price: 52, shade: '#8a5a2b', status: 'Available', stock: 14, tag: 'Best Seller' },
  { category: 'Signature', id: 10, name: 'Fragrance 10 — Classic', notes: 'Lavender • Vetiver • Oakmoss', price: 47, shade: '#4a4a4a', status: 'Available', stock: 9, tag: '' },
];

function readCollectionsJson() {
  const list = readJson(COLLECTIONS_FILE, null);
  if (!Array.isArray(list) || !list.length) {
    writeJson(COLLECTIONS_FILE, DEFAULT_COLLECTIONS);
    return DEFAULT_COLLECTIONS.map(normCollection);
  }
  return list.map(normCollection).filter(c => c.name);
}
function readSettingsJson() {
  try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); }
  catch { return {}; }
}
function writeSettingsJson(patch) {
  const next = { ...readSettingsJson(), ...patch };
  writeJson(SETTINGS_FILE, next);
  return next;
}

// -------------------------------------------------------------- MongoDB ---
// Same shapes as the JSON files. Numeric `id` stays the public id
// (max + 1 on insert, like the JSON code). `strict: false` keeps any
// extra fields a product already carries, so nothing is lost.
const productSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  notes: { type: String, default: '' },
  tag: { type: String, default: '' },
  shade: { type: String, default: '#111111' },
  image: { type: String, default: '' },
  description: { type: String, default: '' },
  stock: { type: Number, default: 0 },
  category: { type: String, default: '' },
  status: { type: String, enum: ['Available', 'Disabled'], default: 'Available' },
  serial: { type: String, default: '' },
  collection: { type: String, default: '' },
}, { strict: false, versionKey: false, suppressReservedKeysWarning: true });

const orderSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  // Human-readable unique order code, e.g. FI-20261130-0001. Unique
  // index is the backstop; sparse so orders saved before codes
  // existed (no field at all) never collide with each other.
  orderCode: { type: String, unique: true, sparse: true },
  items: { type: mongoose.Schema.Types.Mixed, default: [] },
  total: { type: Number, default: 0 },
  customer: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now },
  status: { type: String, default: 'new' },
}, { strict: false, versionKey: false });

const collectionSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  image: { type: String, default: '' },
}, { strict: false, versionKey: false });

// Newsletter subscribers — email is unique (lowercased), so the
// same address can never subscribe twice.
const subscriberSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now },
}, { strict: false, versionKey: false });

// Settings are one document per key (adminPassword, resetToken,
// resetTokenExpires, ...), so a new setting never needs a migration.
const settingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: mongoose.Schema.Types.Mixed,
}, { versionKey: false });

// Theme is one free-form object, kept as a single document.
const themeSchema = new mongoose.Schema({
  _id: { type: String, default: 'theme' },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { versionKey: false });

const Product = mongoose.model('Product', productSchema);
const Order = mongoose.model('Order', orderSchema);
const Collection = mongoose.model('Collection', collectionSchema);
const Subscriber = mongoose.model('Subscriber', subscriberSchema);
const Setting = mongoose.model('Setting', settingSchema);
const Theme = mongoose.model('Theme', themeSchema);

function toPlain(doc) {
  if (!doc) return null;
  const o = doc.toObject ? doc.toObject() : { ...doc };
  delete o._id;
  delete o.__v;
  if (o.createdAt instanceof Date) o.createdAt = o.createdAt.toISOString();
  return o;
}
async function nextId(Model) {
  const top = await Model.findOne().sort({ id: -1 }).lean();
  return top && typeof top.id === 'number' ? top.id + 1 : 1;
}
// Find one document by its numeric public `id`. Returns the lean
// object (with _id) or null. A non-numeric id simply finds nothing.
async function findById(Model, id) {
  const n = Number(id);
  if (!Number.isFinite(n)) return null;
  try {
    return await Model.findOne({ id: n }).lean();
  } catch {
    return null;
  }
}

// ------------------------------------------------------- Unique order codes ---
// Every order gets a human-readable, never-reused code like
// FI-20261130-0001 (FI prefix + the order's creation date + a
// per-day sequence). The numeric `id` stays the internal key used
// by the PUT/DELETE routes and the admin panel, but the code is
// what the owner sees everywhere — so two orders can never mix up.
// The per-day sequence is a persistent counter (a Setting in Mongo,
// settings.json in JSON mode), so deleting an order never frees its
// code for reuse. The unique index on `orderCode` is the backstop.
function orderCodeDateKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}
function formatOrderCode(dateKey, seq) {
  return `FI-${dateKey}-${String(seq).padStart(4, '0')}`;
}
// Next per-day sequence number, from the persistent counter. In
// MongoDB the $inc is atomic, so two orders created at the same
// moment still get different numbers.
async function nextOrderSequence(dateKey) {
  const key = `orderSeq:${dateKey}`;
  if (isMongo()) {
    const doc = await Setting.findOneAndUpdate(
      { key },
      { $inc: { value: 1 } },
      { upsert: true, new: true }
    ).lean();
    return typeof doc.value === 'number' ? doc.value : 1;
  }
  const settings = readSettingsJson();
  const next = (Number(settings[key]) || 0) + 1;
  writeSettingsJson({ [key]: next });
  return next;
}
// A fresh code for an order, from its creation date.
async function assignOrderCode(order) {
  const dateKey = orderCodeDateKey(order.createdAt) || orderCodeDateKey(new Date());
  const seq = await nextOrderSequence(dateKey);
  return formatOrderCode(dateKey, seq);
}
// Orders saved before codes existed (e.g. the live test Order #1)
// get a code the first time orders are read, in id order, and the
// code is saved back — so every order ends up with a unique code
// without the owner doing anything.
async function ensureOrderCodes() {
  if (!isMongo()) {
    const orders = readJson(ORDERS_FILE, []);
    let changed = false;
    for (const o of [...orders].sort((a, b) => (a.id || 0) - (b.id || 0))) {
      if (o && !o.orderCode) {
        o.orderCode = await assignOrderCode(o);
        changed = true;
      }
    }
    if (changed) writeJson(ORDERS_FILE, orders);
    return;
  }
  const missing = await Order.find({ $or: [{ orderCode: { $exists: false } }, { orderCode: null }, { orderCode: '' }] }).sort({ id: 1 }).lean();
  for (const o of missing) {
    const code = await assignOrderCode(o);
    await Order.updateOne({ _id: o._id }, { $set: { orderCode: code } });
  }
}

// First MongoDB connect only: import the current JSON files (which
// on a fresh deploy are the seed data) into the empty database, then
// leave a marker so a later restart never re-seeds or resurrects
// products/orders the owner deleted on purpose.
async function seedIfEmpty() {
  if (await Setting.exists({ key: 'seeded_v1' })) return;
  if ((await Product.countDocuments()) === 0) {
    const fromFile = readJson(DB_FILE, []);
    const seed = Array.isArray(fromFile) && fromFile.length ? fromFile : SEED_PRODUCTS;
    await Product.insertMany(seed.map(normProduct));
    console.log(`Seeded ${seed.length} products into MongoDB`);
  }
  if ((await Collection.countDocuments()) === 0) {
    const fromFile = readJson(COLLECTIONS_FILE, null);
    const seed = Array.isArray(fromFile) && fromFile.length ? fromFile : DEFAULT_COLLECTIONS;
    await Collection.insertMany(seed.map(normCollection));
    console.log(`Seeded ${seed.length} collections into MongoDB`);
  }
  if ((await Order.countDocuments()) === 0) {
    const fromFile = readJson(ORDERS_FILE, []);
    if (Array.isArray(fromFile) && fromFile.length) {
      await Order.insertMany(fromFile.map(o => ({ ...o, createdAt: o.createdAt ? new Date(o.createdAt) : new Date() })));
      console.log(`Imported ${fromFile.length} orders into MongoDB`);
    }
  }
  const fileSettings = readSettingsJson();
  for (const [key, value] of Object.entries(fileSettings)) {
    if (value !== undefined) await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
  }
  await Setting.updateOne({ key: 'seeded_v1' }, { $set: { value: '1' } }, { upsert: true });
}

async function initStorage() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    mode = 'json';
    console.log('MONGODB_URI not set — using JSON files in server/data (data resets on Render restart).');
    return mode;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    mode = 'mongodb';
    console.log('MongoDB connected — persistent storage active.');
    await seedIfEmpty();
  } catch (err) {
    mode = 'json';
    console.error('MongoDB connection failed, falling back to JSON files:', err.message);
  }
  return mode;
}

// ------------------------------------------------------------- Products ---
async function getProducts() {
  if (!isMongo()) return readJson(DB_FILE, []).map(normProduct);
  return (await Product.find().sort({ id: 1 }).lean()).map(p => normProduct(toPlain(p)));
}
async function getProduct(id) {
  if (!isMongo()) {
    const p = readJson(DB_FILE, []).find(x => String(x.id) === String(id));
    return p ? normProduct(p) : null;
  }
  const doc = await findById(Product, id);
  return doc ? normProduct(toPlain(doc)) : null;
}
async function addProduct(data) {
  if (!isMongo()) {
    const products = readJson(DB_FILE, []);
    const product = normProduct({
      id: products.length ? Math.max(...products.map(p => p.id)) + 1 : 1,
      ...data,
    });
    products.push(product);
    writeJson(DB_FILE, products);
    return product;
  }
  const product = normProduct({ id: await nextId(Product), ...data });
  await new Product(product).save();
  return product;
}
async function updateProduct(id, patch) {
  if (!isMongo()) {
    const products = readJson(DB_FILE, []);
    const i = products.findIndex(x => String(x.id) === String(id));
    if (i === -1) return null;
    products[i] = normProduct({ ...products[i], ...patch });
    writeJson(DB_FILE, products);
    return products[i];
  }
  const existing = await findById(Product, id);
  if (!existing) return null;
  const merged = normProduct({ ...existing, ...patch, id: existing.id });
  delete merged._id;
  await Product.updateOne({ _id: existing._id }, { $set: merged });
  return merged;
}
async function deleteProduct(id) {
  if (!isMongo()) {
    const products = readJson(DB_FILE, []);
    const next = products.filter(x => String(x.id) !== String(id));
    if (next.length === products.length) return false;
    writeJson(DB_FILE, next);
    return true;
  }
  const n = Number(id);
  if (!Number.isFinite(n)) return false;
  const r = await Product.deleteOne({ id: n });
  return r.deletedCount > 0;
}
async function renameCollectionOnProducts(oldName, newName) {
  if (!isMongo()) {
    const products = readJson(DB_FILE, []);
    let changed = false;
    for (const p of products) {
      if ((p.collection || '') === oldName) { p.collection = newName; changed = true; }
    }
    if (changed) writeJson(DB_FILE, products);
    return;
  }
  await Product.updateMany({ collection: oldName }, { $set: { collection: newName } });
}
async function clearCollectionOnProducts(name) {
  if (!isMongo()) {
    const products = readJson(DB_FILE, []);
    let changed = false;
    for (const p of products) {
      if ((p.collection || '') === name) { p.collection = ''; changed = true; }
    }
    if (changed) writeJson(DB_FILE, products);
    return;
  }
  await Product.updateMany({ collection: name }, { $set: { collection: '' } });
}

// ----------------------------------------------------------- Collections ---
async function getCollections() {
  if (!isMongo()) return readCollectionsJson();
  const list = await Collection.find().sort({ id: 1 }).lean();
  if (!list.length) {
    await Collection.insertMany(DEFAULT_COLLECTIONS.map(normCollection));
    return DEFAULT_COLLECTIONS.map(normCollection);
  }
  return list.map(normCollection).filter(c => c.name);
}
async function addCollection(data) {
  if (!isMongo()) {
    const collections = readCollectionsJson();
    const collection = normCollection({
      id: collections.length ? Math.max(...collections.map(c => c.id)) + 1 : 1,
      ...data,
    });
    collections.push(collection);
    writeJson(COLLECTIONS_FILE, collections);
    return collection;
  }
  const collection = normCollection({ id: await nextId(Collection), ...data });
  await new Collection(collection).save();
  return collection;
}
async function updateCollection(id, patch) {
  if (!isMongo()) {
    const collections = readCollectionsJson();
    const i = collections.findIndex(x => String(x.id) === String(id));
    if (i === -1) return null;
    collections[i] = normCollection({ ...collections[i], ...patch });
    writeJson(COLLECTIONS_FILE, collections);
    return collections[i];
  }
  const existing = await findById(Collection, id);
  if (!existing) return null;
  const merged = normCollection({ ...existing, ...patch, id: existing.id });
  await Collection.updateOne({ _id: existing._id }, { $set: merged });
  return merged;
}
async function deleteCollection(id) {
  if (!isMongo()) {
    const collections = readCollectionsJson();
    const found = collections.find(x => String(x.id) === String(id));
    if (!found) return null;
    writeJson(COLLECTIONS_FILE, collections.filter(x => String(x.id) !== String(id)));
    return normCollection(found);
  }
  const existing = await findById(Collection, id);
  if (!existing) return null;
  await Collection.deleteOne({ _id: existing._id });
  return normCollection(existing);
}

// ---------------------------------------------------------- Subscribers ---
// Newsletter list. Email is stored lowercased and unique, so the
// same address can never subscribe twice. In MongoDB mode this is a
// real collection (survives restarts, like orders); in JSON mode it
// is server/data/subscribers.json, like orders.
function normEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}
function readSubscribersJson() {
  const list = readJson(SUBSCRIBERS_FILE, []);
  return Array.isArray(list) ? list : [];
}
// Returns { subscriber, already } — already:true when the address
// was on the list already (never an error, never a duplicate row).
async function addSubscriber(email) {
  const clean = normEmail(email);
  if (!clean) return null;
  if (!isMongo()) {
    const list = readSubscribersJson();
    const found = list.find(s => normEmail(s.email) === clean);
    if (found) return { subscriber: found, already: true };
    const subscriber = { id: list.length ? Math.max(...list.map(s => s.id || 0)) + 1 : 1, email: clean, createdAt: new Date().toISOString() };
    list.push(subscriber);
    writeJson(SUBSCRIBERS_FILE, list);
    return { subscriber, already: false };
  }
  const found = await Subscriber.findOne({ email: clean }).lean();
  if (found) return { subscriber: toPlain(found), already: true };
  const subscriber = { id: await nextId(Subscriber), email: clean, createdAt: new Date() };
  try {
    await new Subscriber(subscriber).save();
  } catch (err) {
    // Two subscribes at the same moment: the unique index rejects
    // the second — treat it as already subscribed, not a failure.
    if (err && err.code === 11000) {
      const again = await Subscriber.findOne({ email: clean }).lean();
      if (again) return { subscriber: toPlain(again), already: true };
    }
    throw err;
  }
  return { subscriber: { ...subscriber, createdAt: subscriber.createdAt.toISOString() }, already: false };
}
async function getSubscribers() {
  if (!isMongo()) return readSubscribersJson();
  return (await Subscriber.find().sort({ id: 1 }).lean()).map(s => toPlain(s));
}

// --------------------------------------------------------------- Orders ---
async function getOrders() {
  await ensureOrderCodes();
  if (!isMongo()) return readJson(ORDERS_FILE, []).map(normOrder);
  return (await Order.find().sort({ id: 1 }).lean()).map(o => normOrder(toPlain(o)));
}
async function addOrder({ items, total, customer }) {
  const order = {
    id: 0, // assigned below
    items, total: total || 0, customer: customer || {},
    createdAt: new Date().toISOString(), status: 'Pending',
  };
  if (!isMongo()) {
    const orders = readJson(ORDERS_FILE, []);
    order.id = orders.length + 1;
    // Never reuse a code: the persistent counter only goes up, and
    // a code already in the file is skipped over, so a deleted
    // order's code is never handed to a new one.
    const used = new Set(orders.map(o => o.orderCode).filter(Boolean));
    order.orderCode = await assignOrderCode(order);
    while (used.has(order.orderCode)) order.orderCode = await assignOrderCode(order);
    orders.push(order);
    writeJson(ORDERS_FILE, orders);
    return order;
  }
  order.id = await nextId(Order);
  // Save with the unique orderCode index as the backstop: on a
  // duplicate-key error, draw a fresh code and try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    order.orderCode = await assignOrderCode(order);
    try {
      await new Order({ ...order, createdAt: new Date(order.createdAt) }).save();
      return order;
    } catch (err) {
      if (err && err.code !== 11000) throw err;
    }
  }
  throw new Error('Could not save order — could not assign a unique order code');
}
async function updateOrder(id, patch) {
  if (patch && patch.status !== undefined && !ORDER_STATUSES.includes(patch.status)) {
    throw new Error(`Invalid status — use one of: ${ORDER_STATUSES.join(', ')}`);
  }
  if (patch && patch.trackingNumber !== undefined && (typeof patch.trackingNumber !== 'string' || patch.trackingNumber.trim().length > 40)) {
    throw new Error('Invalid tracking number — it must be a short text value');
  }
  if (patch && patch.courier !== undefined && patch.courier !== 'USPS') {
    throw new Error('Invalid courier — only USPS is supported for now');
  }
  if (!isMongo()) {
    const orders = readJson(ORDERS_FILE, []);
    const i = orders.findIndex(x => String(x.id) === String(id));
    if (i === -1) return null;
    orders[i] = normOrder({ ...orders[i], ...patch });
    writeJson(ORDERS_FILE, orders);
    return orders[i];
  }
  const existing = await findById(Order, id);
  if (!existing) return null;
  const merged = normOrder({ ...existing, ...patch, id: existing.id });
  delete merged._id;
  await Order.updateOne({ _id: existing._id }, { $set: merged });
  return merged;
}
async function deleteOrder(id) {
  if (!isMongo()) {
    const orders = readJson(ORDERS_FILE, []);
    const next = orders.filter(x => String(x.id) !== String(id));
    if (next.length === orders.length) return false;
    writeJson(ORDERS_FILE, next);
    return true;
  }
  const n = Number(id);
  if (!Number.isFinite(n)) return false;
  const r = await Order.deleteOne({ id: n });
  return r.deletedCount > 0;
}

// ------------------------------------------------------------- Settings ---
async function getSettings() {
  if (!isMongo()) return readSettingsJson();
  const docs = await Setting.find().lean();
  const out = {};
  for (const d of docs) out[d.key] = d.value;
  return out;
}
async function updateSettings(patch) {
  if (!isMongo()) return writeSettingsJson(patch);
  for (const [key, value] of Object.entries(patch)) {
    await Setting.updateOne({ key }, { $set: { value } }, { upsert: true });
  }
  return getSettings();
}
async function storedAdminPassword() {
  const s = await getSettings();
  return typeof s.adminPassword === 'string' && s.adminPassword ? s.adminPassword : null;
}

// ----------------------------------------------------------------- Theme ---
async function getTheme() {
  if (!isMongo()) return readJson(THEME_FILE, {});
  const doc = await Theme.findById('theme').lean();
  return doc && typeof doc.data === 'object' && doc.data !== null ? doc.data : {};
}
async function setTheme(theme) {
  if (!isMongo()) {
    writeJson(THEME_FILE, theme);
    return theme;
  }
  await Theme.findByIdAndUpdate('theme', { $set: { data: theme } }, { upsert: true, new: true });
  return theme;
}

module.exports = {
  initStorage,
  storageMode,
  isMongo,
  normProduct,
  normCollection,
  ORDER_STATUSES,
  normOrder,
  DEFAULT_COLLECTIONS,
  getProducts,
  getProduct,
  addProduct,
  updateProduct,
  deleteProduct,
  renameCollectionOnProducts,
  clearCollectionOnProducts,
  getCollections,
  addCollection,
  updateCollection,
  deleteCollection,
  addSubscriber,
  getSubscribers,
  getOrders,
  addOrder,
  updateOrder,
  deleteOrder,
  getSettings,
  updateSettings,
  storedAdminPassword,
  getTheme,
  setTheme,
};
