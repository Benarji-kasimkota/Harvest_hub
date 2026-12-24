/*
 * HarvestHub demo backend for GitHub Pages.
 *
 * Only used when the app is built with REACT_APP_DEMO=1. It answers the
 * axios calls in the browser, following the same rules as the Express
 * controllers in backend/controllers, over sample data kept in localStorage.
 * Nothing is sent anywhere, no card is charged and no email goes out.
 */
import { SEED_PRODUCTS } from './seedData';

const DB_KEY = 'harvesthub-demo-db-v1';
const PAY_PER_DELIVERY = 5;
const DAY = 24 * 60 * 60 * 1000;

export const DEMO_ACCOUNTS = [
  { role: 'consumer', label: 'Shopper', email: 'shopper@demo.harvesthub.app' },
  { role: 'retailer', label: 'Retailer', email: 'retailer@demo.harvesthub.app' },
  { role: 'delivery', label: 'Delivery driver', email: 'driver@demo.harvesthub.app' },
  { role: 'admin', label: 'Admin', email: 'admin@demo.harvesthub.app' },
];

// ── helpers ────────────────────────────────────────────────────────────────
let counter = 0;
const hex = (n, len) => n.toString(16).padStart(len, '0');
const newId = () => hex(Math.floor(Date.now() / 1000), 8) + hex(Math.floor(Math.random() * 0xffffff), 6) + hex(++counter, 10);
const seedId = (kind, n) => 'de0000' + hex(kind, 2) + hex(n, 16);
const round2 = (n) => Math.round(n * 100) / 100;
const clone = (x) => JSON.parse(JSON.stringify(x));
const iso = (t) => new Date(t).toISOString();

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const priceOrder = (subtotal) => {
  const shippingPrice = subtotal > 50 ? 0 : 5.99;
  const tax = round2(subtotal * 0.08);
  return { subtotal: round2(subtotal), shippingPrice, tax, totalPrice: round2(subtotal + shippingPrice + tax) };
};

// ── sample data ────────────────────────────────────────────────────────────
function seed() {
  const now = Date.now();
  const rand = rng(42);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  let u = 0;
  const user = (o) => ({ _id: seedId(1, ++u), status: 'active', isAvailable: true, createdAt: iso(now - (200 - u * 7) * DAY), ...o });

  const admin = user({ name: 'Avery Admin', email: DEMO_ACCOUNTS[3].email, role: 'admin' });
  const shopper = user({ name: 'Sam Shopper', email: DEMO_ACCOUNTS[0].email, role: 'consumer', phone: '302-555-0142',
    address: { street: '100 Main St', city: 'Newark', state: 'DE', zipCode: '19711', country: 'USA' } });
  const retailer = user({ name: 'Rosa Grower', email: DEMO_ACCOUNTS[1].email, role: 'retailer', storeName: 'Green Valley Farm',
    storeDescription: 'Family farm growing greens and vegetables since 1998.' });
  const driver = user({ name: 'Dev Driver', email: DEMO_ACCOUNTS[2].email, role: 'delivery', vehicleType: 'Van', phone: '302-555-0188' });
  const retailer2 = user({ name: 'Omar Orchard', email: 'orchard@demo.harvesthub.app', role: 'retailer', storeName: 'Mountain Orchards' });
  const retailer3 = user({ name: 'Mia Dairy', email: 'dairy@demo.harvesthub.app', role: 'retailer', storeName: 'Meadow Fresh Dairy' });
  const pending = user({ name: 'Hana Hilltop', email: 'hilltop@demo.harvesthub.app', role: 'retailer', storeName: 'Hilltop Growers', status: 'pending' });
  const driver2 = user({ name: 'Chris Courier', email: 'courier@demo.harvesthub.app', role: 'delivery', vehicleType: 'Bike' });
  const others = ['Jordan Lee', 'Priya Nair', 'Alex Kim', 'Taylor Brooks', 'Morgan Diaz'].map((name, i) => user({
    name, email: name.toLowerCase().replace(' ', '.') + '@example.com', role: 'consumer',
    address: { street: `${20 + i * 7} ${['Elm', 'Oak', 'Pine', 'Cedar', 'Maple'][i]} Ave`, city: ['Newark', 'Wilmington', 'Dover', 'Newark', 'Middletown'][i],
      state: 'DE', zipCode: ['19711', '19801', '19901', '19713', '19709'][i], country: 'USA' } }));
  const users = [admin, shopper, retailer, driver, retailer2, retailer3, pending, driver2, ...others];

  const owner = (p) => {
    if (['vegetables', 'grains'].includes(p.category)) return retailer._id;
    if (p.category === 'dairy') return retailer3._id;
    return retailer2._id;
  };
  const products = SEED_PRODUCTS.map((p, i) => ({
    _id: seedId(2, i + 1), numReviews: 0, ...p, retailer: owner(p),
    createdAt: iso(now - (120 - i) * DAY), updatedAt: iso(now - (120 - i) * DAY),
  }));
  // a couple of items running low, so the dashboards have something to flag
  products[3].stock = 6; products[11].stock = 4; products[14].stock = 8;

  const buyers = [shopper, ...others];
  const orders = [];
  for (let i = 0; i < 46; i++) {
    const daysAgo = Math.floor((1 - i / 46) * 170) + 1;
    const created = now - daysAgo * DAY - Math.floor(rand() * DAY);
    const buyer = i % 4 === 0 ? shopper : pick(buyers);
    const items = [];
    const n = 1 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) {
      const p = pick(products);
      if (items.some(it => it.product === p._id)) continue;
      items.push({ _id: newId(), product: p._id, retailer: p.retailer, name: p.name, image: p.image, price: p.price, quantity: 1 + Math.floor(rand() * 3) });
    }
    const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
    let status = 'delivered';
    if (daysAgo <= 2) status = pick(['processing', 'processing', 'shipped', 'out_for_delivery']);
    else if (daysAgo <= 6) status = pick(['delivered', 'shipped', 'processing']);
    else if (rand() < 0.06) status = 'cancelled';
    const paid = status !== 'cancelled';
    const hasDriver = ['shipped', 'out_for_delivery', 'delivered'].includes(status);
    const tip = status === 'delivered' ? pick([0, 2, 3, 5]) : 0;
    orders.push({
      _id: seedId(3, i + 1), user: buyer._id, items,
      shippingAddress: buyer.address || { street: '12 Farm Rd', city: 'Newark', state: 'DE', zipCode: '19711', country: 'USA' },
      deliveryPerson: hasDriver ? (rand() < 0.7 ? driver._id : driver2._id) : null,
      paymentMethod: 'stripe', paymentIntentId: paid ? 'demo' : undefined,
      paymentResult: paid ? { id: 'demo', status: 'demo', update_time: '', email_address: buyer.email } : undefined,
      ...priceOrder(subtotal), tip, status, isPaid: paid, paidAt: paid ? iso(created + 60000) : undefined,
      isDelivered: status === 'delivered', deliveredAt: status === 'delivered' ? iso(created + 2 * DAY) : undefined,
      createdAt: iso(created), updatedAt: iso(created + DAY),
    });
  }
  // Make sure the driver has at least one job in each state, and the board has orders to pick up.
  const recent = orders.slice(-6);
  recent[0].status = 'shipped'; recent[0].deliveryPerson = driver._id; recent[0].isDelivered = false;
  recent[1].status = 'out_for_delivery'; recent[1].deliveryPerson = driver._id; recent[1].isDelivered = false;
  [recent[2], recent[3]].forEach(o => { o.status = 'processing'; o.deliveryPerson = null; o.isDelivered = false; o.isPaid = true; });
  orders.reverse();

  const comments = [
    [5, 'Super fresh, lasted the whole week.'], [4, 'Good quality, a little pricey.'], [5, 'Tastes like it came straight from the farm.'],
    [4, 'Arrived well packed and on time.'], [3, 'Fine, but one or two were bruised.'], [5, 'Will order again!'],
  ];
  const reviews = [];
  products.forEach((p, i) => {
    const k = 1 + (i % 3);
    for (let j = 0; j < k; j++) {
      const reviewer = others[(i + j) % others.length];
      const [rating, comment] = comments[(i * 2 + j) % comments.length];
      reviews.push({ _id: seedId(4, reviews.length + 1), product: p._id, user: reviewer._id, userName: reviewer.name, rating, comment,
        createdAt: iso(now - (30 + i + j * 3) * DAY) });
    }
  });
  products.forEach(p => {
    const rs = reviews.filter(r => r.product === p._id);
    p.numReviews = rs.length;
    p.rating = Math.round(rs.reduce((s, r) => s + r.rating, 0) / rs.length * 10) / 10;
  });

  const tickets = [
    { subject: 'Missing item in my order', message: 'My last order was missing the strawberries.', category: 'order', priority: 'medium', status: 'open', from: others[0] },
    { subject: 'Refund for bruised mangoes', message: 'Two of the mangoes arrived bruised. Can I get a partial refund?', category: 'refund', priority: 'high', status: 'in_progress', from: others[2] },
    { subject: 'Change delivery address', message: 'I moved last week. How do I update my address?', category: 'account', priority: 'medium', status: 'resolved', from: shopper },
  ].map((t, i) => ({
    _id: seedId(5, i + 1), user: t.from._id, userName: t.from.name, userEmail: t.from.email, userRole: t.from.role,
    subject: t.subject, message: t.message, category: t.category, priority: t.priority, status: t.status,
    responses: t.status === 'resolved' ? [{ _id: newId(), message: 'You can update it under My Account > Profile.', from: 'admin', createdAt: iso(now - 3 * DAY) }] : [],
    createdAt: iso(now - (9 - i * 3) * DAY), updatedAt: iso(now - (8 - i * 3) * DAY),
  }));

  return { users, products, orders, reviews, tickets };
}

// ── storage ────────────────────────────────────────────────────────────────
let db = null;
function load() {
  if (db) return db;
  try { db = JSON.parse(localStorage.getItem(DB_KEY)); } catch { db = null; }
  if (!db || !db.users) { db = seed(); persist(); }
  return db;
}
function persist() { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ } }
export function resetDemoData() { db = seed(); persist(); }

// ── request plumbing ───────────────────────────────────────────────────────
class HttpError extends Error { constructor(status, data) { super(data.message); this.status = status; this.data = data; } }
const fail = (status, message, extra) => { throw new HttpError(status, { message, ...extra }); };

const publicUser = (x) => { if (!x) return null; const { password, ...rest } = x; return clone(rest); };
const brief = (id, fields) => {
  const x = load().users.find(v => v._id === id);
  if (!x) return id;
  const out = { _id: x._id };
  fields.forEach(f => { if (x[f] !== undefined) out[f] = clone(x[f]); });
  return out;
};
const withUser = (o, fields = ['name', 'email']) => ({ ...clone(o), user: brief(o.user, fields) });
const byNewest = (a, b) => (b.createdAt > a.createdAt ? 1 : -1);

function currentUser(headers) {
  const auth = (headers && (headers.Authorization || headers.authorization)) || '';
  const m = /^Bearer demo\.(\w+)$/.exec(String(auth));
  return m ? load().users.find(x => x._id === m[1]) || null : null;
}
const need = (me, ...roles) => {
  if (!me) fail(401, 'Not authorized, no token');
  if (roles.length && !roles.includes(me.role)) fail(403, 'Access denied');
  return me;
};
const loginBody = (x) => ({ _id: x._id, name: x.name, email: x.email, role: x.role, status: x.status, token: 'demo.' + x._id });

function parseBody(data) {
  if (!data) return {};
  if (typeof data === 'string') { try { return JSON.parse(data); } catch { return {}; } }
  if (typeof FormData !== 'undefined' && data instanceof FormData) return { __form: data };
  return data;
}

// ── routes ─────────────────────────────────────────────────────────────────
const routes = [];
const on = (method, pattern, fn) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, fn });
};

// auth
on('post', '/api/auth/login', ({ body }) => {
  const x = load().users.find(v => v.email.toLowerCase() === String(body.email || '').toLowerCase().trim());
  if (!x || !body.password) fail(401, 'Invalid email or password');
  if (x.password && x.password !== body.password) fail(401, 'Invalid email or password');
  if (x.status === 'pending') fail(403, 'Your account is pending admin approval.');
  if (x.status === 'suspended') fail(403, 'Your account has been suspended.');
  return loginBody(x);
});
on('post', '/api/auth/register', ({ body }) => {
  const d = load();
  const email = String(body.email || '').trim().toLowerCase();
  if (!body.name || !email || !body.password) fail(400, 'Name, email and password are required');
  if (d.users.some(v => v.email.toLowerCase() === email)) fail(400, 'User already exists');
  const role = ['consumer', 'retailer'].includes(body.role) ? body.role : 'consumer';
  const x = { _id: newId(), name: String(body.name).trim(), email, password: String(body.password), role,
    status: role === 'retailer' ? 'pending' : 'active', isAvailable: true, createdAt: iso(Date.now()) };
  d.users.push(x); persist();
  if (role === 'retailer') return { __status: 201, message: 'Retailer account created! Awaiting admin approval.' };
  return { __status: 201, ...loginBody(x) };
});
on('post', '/api/auth/logout', () => ({ message: 'Logged out' }));
on('get', '/api/auth/profile', ({ me }) => publicUser(need(me)));
on('put', '/api/auth/profile', ({ me, body }) => {
  need(me);
  if (body.name !== undefined) me.name = body.name;
  if (body.phone !== undefined) me.phone = body.phone;
  if (body.address !== undefined) me.address = body.address;
  persist();
  return publicUser(me);
});
on('put', '/api/auth/change-password', ({ me, body }) => {
  need(me);
  if (me.password && me.password !== body.currentPassword) fail(400, 'Current password is incorrect');
  me.password = String(body.newPassword || '');
  persist();
  return { message: 'Password updated successfully' };
});

// products
on('get', '/api/products/featured', () => clone(load().products.filter(p => p.featured).slice(0, 8)));
on('get', '/api/products', ({ query }) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 12));
  let list = load().products.slice();
  if (query.category) list = list.filter(p => p.category === query.category);
  if (query.search) { const s = String(query.search).toLowerCase(); list = list.filter(p => p.name.toLowerCase().includes(s)); }
  if (query.sort === 'price_asc') list.sort((a, b) => a.price - b.price);
  else if (query.sort === 'price_desc') list.sort((a, b) => b.price - a.price);
  else list.sort(byNewest);
  return { products: clone(list.slice((page - 1) * limit, page * limit)), total: list.length, page, pages: Math.ceil(list.length / limit) };
});
on('get', '/api/products/:id/reviews', ({ p }) => clone(load().reviews.filter(r => r.product === p.id).sort(byNewest)));
const restat = (pid) => {
  const d = load();
  const rs = d.reviews.filter(r => r.product === pid);
  const prod = d.products.find(x => x._id === pid);
  if (prod) { prod.numReviews = rs.length; prod.rating = rs.length ? Math.round(rs.reduce((s, r) => s + r.rating, 0) / rs.length * 10) / 10 : 0; }
};
on('post', '/api/products/:id/reviews', ({ me, p, body }) => {
  need(me);
  const d = load();
  if (!d.products.some(x => x._id === p.id)) fail(404, 'Product not found');
  if (d.reviews.some(r => r.product === p.id && r.user === me._id)) fail(400, 'You have already reviewed this product');
  const review = { _id: newId(), product: p.id, user: me._id, userName: me.name, rating: Number(body.rating), comment: String(body.comment || '').trim(), createdAt: iso(Date.now()) };
  d.reviews.push(review); restat(p.id); persist();
  return { __status: 201, ...review };
});
on('delete', '/api/products/:id/reviews/:rid', ({ me, p }) => {
  need(me);
  const d = load();
  const r = d.reviews.find(x => x._id === p.rid);
  if (!r) fail(404, 'Review not found');
  if (r.user !== me._id && me.role !== 'admin') fail(403, 'Not authorized');
  d.reviews = d.reviews.filter(x => x !== r); restat(p.id); persist();
  return { message: 'Review deleted' };
});
on('get', '/api/products/:id', ({ p }) => {
  const prod = load().products.find(x => x._id === p.id);
  if (!prod) fail(404, 'Product not found');
  return clone(prod);
});

// orders and payment
on('post', '/api/orders', ({ me, body }) => {
  need(me);
  const d = load();
  const qty = new Map();
  for (const it of body.items || []) qty.set(String(it.product || ''), (qty.get(String(it.product || '')) || 0) + Number(it.quantity));
  if (!qty.size) fail(400, 'Each item must reference a product');
  const items = [];
  for (const [id, quantity] of qty) {
    const prod = d.products.find(x => x._id === id);
    if (!prod) fail(404, 'A product in your cart is no longer available');
    if (prod.stock < quantity) fail(409, `"${prod.name}" only has ${prod.stock} in stock (requested ${quantity})`);
    items.push({ _id: newId(), product: prod._id, retailer: prod.retailer, name: prod.name, image: prod.image, price: prod.price, quantity });
  }
  items.forEach(it => { d.products.find(x => x._id === it.product).stock -= it.quantity; });
  const now = iso(Date.now());
  const order = { _id: newId(), user: me._id, items, shippingAddress: body.shippingAddress || {}, deliveryPerson: null,
    paymentMethod: 'stripe', ...priceOrder(items.reduce((s, it) => s + it.price * it.quantity, 0)), tip: 0,
    status: 'pending', isPaid: false, isDelivered: false, createdAt: now, updatedAt: now };
  d.orders.unshift(order); persist();
  return { __status: 201, ...clone(order) };
});
on('get', '/api/orders/myorders', ({ me }) => clone(load().orders.filter(o => o.user === need(me)._id).sort(byNewest)));
on('get', '/api/orders', ({ me }) => { need(me, 'admin'); return load().orders.slice().sort(byNewest).map(o => withUser(o)); });
const findOrder = (id) => { const o = load().orders.find(x => x._id === id); if (!o) fail(404, 'Order not found'); return o; };
on('get', '/api/orders/:id', ({ me, p }) => {
  need(me);
  const o = findOrder(p.id);
  if (o.user !== me._id && me.role !== 'admin') fail(403, 'Not authorized');
  return withUser(o);
});
on('put', '/api/orders/:id/pay', ({ me, p, body }) => {
  need(me);
  const o = findOrder(p.id);
  if (o.user !== me._id) fail(403, 'Not authorized');
  if (o.isPaid) fail(400, 'Order is already paid');
  if (o.status === 'cancelled') fail(400, 'Order has been cancelled');
  Object.assign(o, { isPaid: true, paidAt: iso(Date.now()), status: 'processing', paymentIntentId: String(body.id || 'demo'),
    paymentResult: { id: String(body.id || 'demo'), status: String(body.status || 'demo'), update_time: '', email_address: String(body.email || '') },
    updatedAt: iso(Date.now()) });
  persist();
  return clone(o);
});
const restock = (o) => o.items.forEach(it => { const prod = load().products.find(x => x._id === it.product); if (prod) prod.stock += it.quantity; });
on('put', '/api/orders/:id/cancel', ({ me, p }) => {
  need(me);
  const o = findOrder(p.id);
  if (o.user !== me._id && me.role !== 'admin') fail(403, 'Not authorized');
  if (['shipped', 'out_for_delivery', 'delivered'].includes(o.status)) fail(400, 'Cannot cancel an order that has already shipped');
  if (o.status === 'cancelled') fail(400, 'Order is already cancelled');
  o.status = 'cancelled'; o.updatedAt = iso(Date.now()); restock(o); persist();
  return clone(o);
});
on('post', '/api/payment/create-payment-intent', () => fail(503, 'Payments are off in this demo.', { demo: true }));

// support
on('post', '/api/support/ticket', ({ me, body }) => {
  need(me);
  const priorityMap = { payment: 'high', refund: 'high', delivery: 'medium', order: 'medium', technical: 'high', general: 'low', product: 'low', account: 'medium' };
  const t = { _id: newId(), user: me._id, userName: me.name, userEmail: me.email, userRole: me.role, subject: body.subject, message: body.message,
    category: body.category || 'general', orderId: body.orderId, status: 'open', priority: priorityMap[body.category] || 'medium', responses: [],
    createdAt: iso(Date.now()), updatedAt: iso(Date.now()) };
  load().tickets.unshift(t); persist();
  return { __status: 201, message: 'Support ticket submitted! (Demo: no email is sent.)', ticketId: t._id.slice(-6).toUpperCase(), ticket: clone(t) };
});
on('get', '/api/support/my-tickets', ({ me }) => clone(load().tickets.filter(t => t.user === need(me)._id)));
on('get', '/api/support/all', ({ me, query }) => {
  need(me, 'admin');
  return clone(load().tickets.filter(t => (!query.status || t.status === query.status) && (!query.priority || t.priority === query.priority)).sort(byNewest));
});
on('put', '/api/support/:id', ({ me, p, body }) => {
  need(me, 'admin');
  const t = load().tickets.find(x => x._id === p.id);
  if (!t) fail(404, 'Ticket not found');
  if (body.status) t.status = body.status;
  if (body.adminNotes) t.adminNotes = body.adminNotes;
  if (body.status === 'resolved') t.resolvedAt = iso(Date.now());
  if (body.response) t.responses.push({ _id: newId(), message: body.response, from: 'admin', createdAt: iso(Date.now()) });
  t.updatedAt = iso(Date.now()); persist();
  return clone(t);
});

// retailer
const mine = (me) => load().products.filter(x => x.retailer === me._id);
on('get', '/api/retailer/products', ({ me }) => clone(mine(need(me, 'retailer', 'admin')).sort(byNewest)));
const RETAILER_FIELDS = ['name', 'description', 'price', 'category', 'image', 'stock', 'unit'];
const pickFields = (b, fields) => fields.reduce((a, k) => { if (k in b) a[k] = b[k]; return a; }, {});
const cleanProduct = (data) => {
  if ('price' in data) data.price = Number(data.price);
  if ('stock' in data) data.stock = Number(data.stock);
  return data;
};
on('post', '/api/retailer/products', ({ me, body }) => {
  need(me, 'retailer', 'admin');
  const prod = { _id: newId(), rating: 0, numReviews: 0, featured: false,
    image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=600', unit: 'kg',
    ...cleanProduct(pickFields(body, RETAILER_FIELDS)), retailer: me._id, farmer: me.storeName || me.name,
    createdAt: iso(Date.now()), updatedAt: iso(Date.now()) };
  if (!prod.name || !prod.description || !(prod.price >= 0) || !prod.category) fail(400, 'Name, description, price and category are required');
  load().products.unshift(prod); persist();
  return { __status: 201, ...clone(prod) };
});
on('put', '/api/retailer/products/:id', ({ me, p, body }) => {
  need(me, 'retailer', 'admin');
  const prod = load().products.find(x => x._id === p.id && (me.role === 'admin' || x.retailer === me._id));
  if (!prod) fail(404, 'Product not found');
  Object.assign(prod, cleanProduct(pickFields(body, RETAILER_FIELDS)), { updatedAt: iso(Date.now()) }); persist();
  return clone(prod);
});
on('delete', '/api/retailer/products/:id', ({ me, p }) => {
  need(me, 'retailer', 'admin');
  const d = load();
  const prod = d.products.find(x => x._id === p.id && (me.role === 'admin' || x.retailer === me._id));
  if (!prod) fail(404, 'Product not found');
  d.products = d.products.filter(x => x !== prod); persist();
  return { message: 'Product deleted' };
});
const monthKey = (t) => new Date(t).toLocaleString('default', { month: 'short', year: 'numeric' });
on('get', '/api/retailer/dashboard', ({ me }) => {
  need(me, 'retailer', 'admin');
  const prods = mine(me);
  const ids = new Set(prods.map(x => x._id));
  const orders = load().orders.filter(o => o.isPaid && o.items.some(it => ids.has(it.product))).sort(byNewest);
  let totalRevenue = 0, totalItemsSold = 0;
  const per = {}, monthlyRevenue = {};
  orders.forEach(o => {
    const m = monthKey(o.createdAt);
    monthlyRevenue[m] = monthlyRevenue[m] || 0;
    o.items.forEach(it => {
      if (!ids.has(it.product)) return;
      const r = it.price * it.quantity;
      totalRevenue += r; totalItemsSold += it.quantity; monthlyRevenue[m] += r;
      per[it.product] = per[it.product] || { name: it.name, revenue: 0, sold: 0 };
      per[it.product].revenue += r; per[it.product].sold += it.quantity;
    });
  });
  return {
    productCount: prods.length, lowStock: prods.filter(x => x.stock < 10).length, totalRevenue, totalItemsSold, totalOrders: orders.length,
    topProducts: Object.values(per).sort((a, b) => b.revenue - a.revenue).slice(0, 5), monthlyRevenue,
    recentOrders: orders.slice(0, 5).map(o => ({ id: o._id, customer: brief(o.user, ['name']).name, date: o.createdAt,
      items: clone(o.items.filter(it => ids.has(it.product))), status: o.status })),
  };
});
on('post', '/api/upload', ({ me }) => {
  need(me);
  return { url: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=500&q=80', message: 'Demo: uploads are not stored, so a sample photo is used.' };
});

// delivery
on('get', '/api/delivery/assigned', ({ me }) => {
  need(me, 'delivery', 'admin');
  return load().orders.filter(o => o.deliveryPerson === me._id).sort(byNewest).map(o => withUser(o, ['name', 'email', 'phone', 'address']));
});
on('get', '/api/delivery/available', ({ me }) => {
  need(me, 'delivery', 'admin');
  return load().orders.filter(o => o.status === 'processing' && !o.deliveryPerson).sort(byNewest).map(o => withUser(o, ['name', 'address']));
});
on('put', '/api/delivery/orders/:id/accept', ({ me, p }) => {
  need(me, 'delivery', 'admin');
  const o = load().orders.find(x => x._id === p.id && x.status === 'processing' && !x.deliveryPerson);
  if (!o) fail(404, 'Order not available for pickup');
  o.deliveryPerson = me._id; o.status = 'shipped'; o.updatedAt = iso(Date.now()); persist();
  return clone(o);
});
on('put', '/api/delivery/orders/:id/status', ({ me, p, body }) => {
  need(me, 'delivery', 'admin');
  const o = load().orders.find(x => x._id === p.id && x.deliveryPerson === me._id);
  if (!o) fail(404, 'Order not found or not assigned to you');
  const allowed = { shipped: ['out_for_delivery'], out_for_delivery: ['delivered'] };
  if (!(allowed[o.status] || []).includes(body.status)) fail(400, `Cannot transition from '${o.status}' to '${body.status}'`);
  o.status = body.status;
  if (body.status === 'delivered') {
    o.isDelivered = true; o.deliveredAt = iso(Date.now());
    if (body.tip != null && !Number.isNaN(parseFloat(body.tip))) o.tip = parseFloat(body.tip);
  }
  o.updatedAt = iso(Date.now()); persist();
  return clone(o);
});
on('get', '/api/delivery/dashboard', ({ me }) => {
  need(me, 'delivery', 'admin');
  const all = load().orders.filter(o => o.deliveryPerson === me._id).sort(byNewest).map(o => withUser(o));
  const delivered = all.filter(o => o.status === 'delivered');
  const active = all.filter(o => ['shipped', 'out_for_delivery'].includes(o.status));
  const totalBasePay = delivered.length * PAY_PER_DELIVERY;
  const totalTips = delivered.reduce((s, o) => s + (o.tip || 0), 0);
  const monthlyStats = {};
  delivered.forEach(o => {
    const m = monthKey(o.createdAt);
    monthlyStats[m] = monthlyStats[m] || { deliveries: 0, earnings: 0, tips: 0 };
    monthlyStats[m].deliveries++; monthlyStats[m].earnings += PAY_PER_DELIVERY + (o.tip || 0); monthlyStats[m].tips += o.tip || 0;
  });
  return { totalDeliveries: delivered.length, activeDeliveries: active.length, totalEarnings: totalBasePay + totalTips, totalBasePay, totalTips,
    monthlyStats, recentDeliveries: delivered.slice(0, 5), allOrders: all.slice(0, 10) };
});
on('put', '/api/delivery/toggle-availability', ({ me }) => { need(me, 'delivery', 'admin'); me.isAvailable = !me.isAvailable; persist(); return { isAvailable: me.isAvailable }; });
on('post', '/api/delivery/support', ({ me, body }) => {
  need(me, 'delivery', 'admin');
  const t = { _id: newId(), user: me._id, userName: me.name, userEmail: me.email, userRole: me.role, subject: body.subject, message: body.message,
    category: 'delivery', orderId: body.orderId, status: 'open', priority: 'medium', responses: [], createdAt: iso(Date.now()), updatedAt: iso(Date.now()) };
  load().tickets.unshift(t); persist();
  return { __status: 201, message: 'Support ticket submitted! (Demo: no email is sent.)', ticketId: t._id.slice(-6).toUpperCase() };
});

// admin
on('get', '/api/admin/dashboard', ({ me }) => {
  need(me, 'admin');
  const d = load();
  const paid = d.orders.filter(o => o.isPaid);
  const months = {};
  paid.forEach(o => {
    const t = new Date(o.createdAt);
    const k = t.getFullYear() * 100 + t.getMonth() + 1;
    months[k] = months[k] || { _id: { month: t.getMonth() + 1, year: t.getFullYear() }, total: 0, count: 0 };
    months[k].total = round2(months[k].total + o.totalPrice); months[k].count++;
  });
  return {
    totalUsers: d.users.length, totalOrders: d.orders.length, totalProducts: d.products.length,
    pendingRetailers: d.users.filter(x => x.role === 'retailer' && x.status === 'pending').length,
    revenue: round2(paid.reduce((s, o) => s + o.totalPrice, 0)),
    revenueByMonth: Object.keys(months).sort((a, b) => b - a).slice(0, 6).map(k => months[k]),
    recentOrders: d.orders.slice().sort(byNewest).slice(0, 5).map(o => withUser(o)),
  };
});
on('get', '/api/admin/users', ({ me, query }) => {
  need(me, 'admin');
  return load().users.filter(x => (!query.role || x.role === query.role) && (!query.status || x.status === query.status)).sort(byNewest).map(publicUser);
});
on('post', '/api/admin/users', ({ me, body }) => {
  need(me, 'admin');
  const d = load();
  const email = String(body.email || '').trim().toLowerCase();
  if (!body.name || !email) fail(400, 'Name and email are required');
  if (d.users.some(x => x.email.toLowerCase() === email)) fail(400, 'Email already exists');
  const x = { _id: newId(), name: body.name, email, phone: body.phone, role: body.role || 'consumer', status: 'active', isAvailable: true,
    password: body.password || undefined, createdAt: iso(Date.now()) };
  d.users.push(x); persist();
  return { __status: 201, ...publicUser(x) };
});
on('put', '/api/admin/users/:id', ({ me, p, body }) => {
  need(me, 'admin');
  if (p.id === me._id && ((body.role && body.role !== 'admin') || (body.status && body.status !== 'active'))) fail(400, 'You cannot change your own admin role or status');
  const x = load().users.find(v => v._id === p.id);
  if (!x) fail(404, 'User not found');
  if (body.status) x.status = body.status;
  if (body.role) x.role = body.role;
  persist();
  return publicUser(x);
});
on('delete', '/api/admin/users/:id', ({ me, p }) => {
  need(me, 'admin');
  if (p.id === me._id) fail(400, 'You cannot delete your own account');
  if (DEMO_ACCOUNTS.some(a => brief(p.id, ['email']).email === a.email)) fail(400, 'The demo sign-in accounts cannot be deleted.');
  const d = load();
  if (!d.users.some(v => v._id === p.id)) fail(404, 'User not found');
  d.users = d.users.filter(v => v._id !== p.id); persist();
  return { message: 'User deleted' };
});
on('get', '/api/admin/orders', ({ me }) => { need(me, 'admin'); return load().orders.slice().sort(byNewest).map(o => withUser(o)); });
on('put', '/api/admin/orders/:id/status', ({ me, p, body }) => {
  need(me, 'admin');
  if (!['pending', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].includes(body.status)) fail(400, 'Invalid order status');
  const o = findOrder(p.id);
  const wasCancelled = o.status === 'cancelled';
  o.status = body.status;
  if (body.status === 'delivered' && !o.isDelivered) { o.isDelivered = true; o.deliveredAt = iso(Date.now()); }
  if (body.status === 'cancelled' && !wasCancelled) restock(o);
  o.updatedAt = iso(Date.now()); persist();
  return clone(o);
});
on('put', '/api/admin/orders/:id/reassign', ({ me, p, body }) => {
  need(me, 'admin');
  if (!body.deliveryPersonId) fail(400, 'deliveryPersonId is required');
  const drv = load().users.find(x => x._id === body.deliveryPersonId && x.role === 'delivery');
  if (!drv) fail(404, 'Delivery person not found');
  const o = findOrder(p.id);
  o.deliveryPerson = drv._id; o.status = 'shipped'; o.updatedAt = iso(Date.now()); persist();
  return { ...clone(o), deliveryPerson: brief(drv._id, ['name', 'email']) };
});
on('get', '/api/admin/products', ({ me, query }) => {
  need(me, 'admin');
  return load().products.filter(x => (!query.category || x.category === query.category) && (!query.retailer || x.retailer === query.retailer))
    .sort(byNewest).map(x => ({ ...clone(x), retailer: x.retailer ? brief(x.retailer, ['name', 'email']) : null }));
});
on('delete', '/api/admin/products/:id', ({ me, p }) => {
  need(me, 'admin');
  const d = load();
  if (!d.products.some(x => x._id === p.id)) fail(404, 'Product not found');
  d.products = d.products.filter(x => x._id !== p.id); persist();
  return { message: 'Product deleted by admin' };
});
on('get', '/api/admin/delivery', ({ me }) => {
  need(me, 'admin');
  const d = load();
  const drivers = d.users.filter(x => x.role === 'delivery');
  const activeStates = ['shipped', 'out_for_delivery'];
  return {
    drivers: drivers.map(x => ({ ...publicUser(x),
      deliveredCount: d.orders.filter(o => o.deliveryPerson === x._id && o.status === 'delivered').length,
      activeCount: d.orders.filter(o => o.deliveryPerson === x._id && activeStates.includes(o.status)).length })),
    assignedOrders: d.orders.filter(o => o.deliveryPerson && activeStates.includes(o.status))
      .map(o => ({ ...withUser(o, ['name']), deliveryPerson: brief(o.deliveryPerson, ['name']) })),
    unassignedOrders: d.orders.filter(o => o.status === 'processing' && !o.deliveryPerson)
      .sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1)).map(o => withUser(o, ['name'])),
  };
});
on('get', '/api/admin/analytics', ({ me }) => {
  need(me, 'admin');
  const d = load();
  return d.users.filter(x => x.role === 'retailer').map(r => {
    const prods = d.products.filter(x => x.retailer === r._id);
    const ids = new Set(prods.map(x => x._id));
    const orders = d.orders.filter(o => o.isPaid && o.items.some(it => ids.has(it.product)));
    let revenue = 0, itemsSold = 0;
    orders.forEach(o => o.items.forEach(it => { if (ids.has(it.product)) { revenue += it.price * it.quantity; itemsSold += it.quantity; } }));
    return { retailer: { id: r._id, name: r.name, email: r.email, status: r.status, joinedAt: r.createdAt },
      productCount: prods.length, lowStockCount: prods.filter(x => x.stock < 10).length, orderCount: orders.length, revenue: round2(revenue), itemsSold };
  }).sort((a, b) => b.revenue - a.revenue);
});

// AI: the live Gemini features are off in the demo. Search and chat get simple stand-ins.
on('post', '/api/ai/search', ({ me, body }) => {
  need(me);
  const words = String(body.query || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2);
  const cats = ['vegetables', 'fruits', 'meat', 'dairy', 'grains'];
  const hits = load().products.filter(x => words.some(w => x.name.toLowerCase().includes(w) || x.description.toLowerCase().includes(w)
    || cats.some(c => c.startsWith(w) && x.category === c)));
  return { products: clone(hits), interpretation: 'Demo search: matched words in product names and descriptions. The AI search is off in this demo.', filters: {} };
});
on('post', '/api/ai/chat', ({ me }) => {
  need(me);
  return { reply: 'This is a demo, so the AI assistant is not connected. In the full app it answers questions about orders, delivery and produce. You can still browse the shop, place a test order and track it under My Orders.',
    suggestedAction: 'Open My Orders to see your sample orders' };
});
on('post', '/api/ai/restock', ({ me, body }) => {
  need(me, 'retailer', 'admin');
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) fail(400, 'items array is required');
  const results = [];
  items.forEach(it => {
    const prod = load().products.find(x => x._id === it.productId && (me.role === 'admin' || x.retailer === me._id));
    if (prod) { prod.stock += Math.max(0, parseInt(it.quantity, 10) || 0); results.push({ productId: prod._id, name: prod.name, newStock: prod.stock }); }
  });
  persist();
  return { restocked: results, count: results.length };
});
['get /api/ai/insights', 'get /api/ai/pricing', 'post /api/ai/generate-description', 'get /api/ai/sentiment', 'post /api/ai/recommendations',
  'post /api/ai/freshness', 'post /api/ai/recipes', 'post /api/ai/route-optimize', 'get /api/ai/earnings-tips'].forEach(r => {
  const [m, path] = r.split(' ');
  on(m, path, () => fail(503, 'The AI tools are off in this demo. They need a Gemini key on the server.', { demo: true }));
});

// ── axios adapter ──────────────────────────────────────────────────────────
export function handle(method, url, headers, data) {
  const u = new URL(url, 'http://demo.local');
  const query = Object.fromEntries(u.searchParams.entries());
  const path = u.pathname;
  const route = routes.find(r => r.method === method && r.re.test(path));
  if (!route) return { status: 404, data: { message: 'Not available in this demo' } };
  const m = route.re.exec(path);
  const p = {};
  route.keys.forEach((k, i) => { p[k] = decodeURIComponent(m[i + 1]); });
  try {
    const out = route.fn({ me: currentUser(headers), p, query, body: parseBody(data) });
    if (out && typeof out === 'object' && !Array.isArray(out) && out.__status) {
      const { __status, ...rest } = out;
      return { status: __status, data: rest };
    }
    return { status: 200, data: out };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, data: e.data };
    return { status: 500, data: { message: 'Demo error: ' + e.message } };
  }
}

export default function demoAdapter(config) {
  const url = (config.baseURL && !/^https?:/.test(config.url) ? config.baseURL.replace(/\/$/, '') : '') + config.url;
  const qs = config.params ? '?' + new URLSearchParams(config.params).toString() : '';
  const headers = typeof config.headers?.toJSON === 'function' ? config.headers.toJSON() : (config.headers || {});
  const res = handle(String(config.method || 'get').toLowerCase(), url + qs, headers, config.data);
  const response = { data: res.data, status: res.status, statusText: String(res.status), headers: {}, config, request: {} };
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (res.status >= 200 && res.status < 300) resolve(response);
      else {
        const err = new Error('Request failed with status code ' + res.status);
        err.config = config; err.response = response; err.isAxiosError = true;
        reject(err);
      }
    }, 120 + Math.random() * 180);
  });
}
