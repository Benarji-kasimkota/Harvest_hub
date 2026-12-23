const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { verifyPaymentForOrder, isStripeConfigured } = require('./paymentController');

// Pricing rules (kept in one place; the checkout page shows the same numbers)
const FREE_SHIPPING_OVER = 50;
const SHIPPING_FEE = 5.99;
const TAX_RATE = 0.08;
const round2 = (n) => Math.round(n * 100) / 100;

const priceOrder = (subtotal) => {
  const shippingPrice = subtotal > FREE_SHIPPING_OVER ? 0 : SHIPPING_FEE;
  const tax = round2(subtotal * TAX_RATE);
  return { subtotal: round2(subtotal), shippingPrice, tax, totalPrice: round2(subtotal + shippingPrice + tax) };
};
exports.priceOrder = priceOrder;

exports.createOrder = async (req, res, next) => {
  try {
    const { items, shippingAddress } = req.body;

    // Merge repeated lines for the same product and check every id
    const qtyById = new Map();
    for (const item of items) {
      const id = String(item.product || '');
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Each item must reference a product' });
      }
      qtyById.set(id, (qtyById.get(id) || 0) + Number(item.quantity));
    }

    // Prices, names and images come from the database, never from the browser
    const products = await Product.find({ _id: { $in: [...qtyById.keys()] } });
    const byId = new Map(products.map(p => [p._id.toString(), p]));
    const orderItems = [];
    for (const [id, quantity] of qtyById) {
      const p = byId.get(id);
      if (!p) return res.status(404).json({ message: 'A product in your cart is no longer available' });
      orderItems.push({
        product: p._id, retailer: p.retailer || undefined,
        name: p.name, image: p.image, price: p.price, quantity,
      });
    }

    // Check and atomically decrement stock for each item
    const decremented = [];
    try {
      for (const item of orderItems) {
        const updated = await Product.findOneAndUpdate(
          { _id: item.product, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { new: true }
        );
        if (!updated) {
          // Restore any already-decremented stock
          for (const done of decremented) {
            await Product.findByIdAndUpdate(done.id, { $inc: { stock: done.qty } });
          }
          const prod = await Product.findById(item.product).select('name stock');
          const msg = prod
            ? `"${prod.name}" only has ${prod.stock} in stock (requested ${item.quantity})`
            : 'A product is out of stock';
          return res.status(409).json({ message: msg });
        }
        decremented.push({ id: item.product, qty: item.quantity });
      }
    } catch (stockErr) {
      for (const done of decremented) {
        await Product.findByIdAndUpdate(done.id, { $inc: { stock: done.qty } }).catch(() => {});
      }
      throw stockErr;
    }

    const subtotal = orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const order = await Order.create({
      user: req.user.id,
      items: orderItems,
      shippingAddress,
      ...priceOrder(subtotal),
    });
    res.status(201).json(order);
  } catch (err) { next(err); }
};

exports.getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user.id }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { next(err); }
};

exports.getOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('user', 'name email');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const ownerId = order.user?._id?.toString();
    if (ownerId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    res.json(order);
  } catch (err) { next(err); }
};

exports.updateOrderToPaid = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (order.isPaid) {
      return res.status(400).json({ message: 'Order is already paid' });
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({ message: 'Order has been cancelled' });
    }

    const { id, status, update_time, payer, email } = req.body || {};
    const piId = String(id || '').slice(0, 100);

    if (isStripeConfigured()) {
      // With Stripe on, an order is only paid when Stripe says so, for this
      // order's exact amount
      if (!piId.startsWith('pi_')) {
        return res.status(400).json({ message: 'A Stripe payment is required for this order' });
      }
      if (order.paymentIntentId && order.paymentIntentId !== piId) {
        return res.status(400).json({ message: 'Payment does not match this order' });
      }
      const reused = await Order.exists({ paymentIntentId: piId, isPaid: true, _id: { $ne: order._id } });
      if (reused) return res.status(400).json({ message: 'Payment does not match this order' });
      const verified = await verifyPaymentForOrder(piId, order);
      if (!verified) return res.status(400).json({ message: 'Payment not confirmed by Stripe' });
    }

    order.isPaid = true;
    order.paidAt = Date.now();
    order.status = 'processing';
    order.paymentIntentId = piId;
    order.paymentResult = {
      id: piId,
      status: String(status || '').slice(0, 50),
      update_time: String(update_time || '').slice(0, 50),
      email_address: String(payer?.email_address || email || '').slice(0, 254)
    };

    const updated = await order.save();
    res.json(updated);
  } catch (err) { next(err); }
};

exports.cancelOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (['shipped', 'out_for_delivery', 'delivered'].includes(order.status)) {
      return res.status(400).json({ message: 'Cannot cancel an order that has already shipped' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ message: 'Order is already cancelled' });
    }

    order.status = 'cancelled';
    await order.save();

    // Restore stock for cancelled orders
    for (const item of order.items) {
      if (item.product && item.quantity) {
        await Product.findByIdAndUpdate(item.product, { $inc: { stock: item.quantity } }).catch(() => {});
      }
    }

    res.json(order);
  } catch (err) { next(err); }
};

exports.getAllOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({}).populate('user', 'name email').sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { next(err); }
};
