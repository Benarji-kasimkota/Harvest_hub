const Order = require('../models/Order');

const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  // A real Stripe key follows sk_test_<20+chars> or sk_live_<20+chars>
  if (!key || !/^sk_(test|live)_[A-Za-z0-9]{20,}$/.test(key)) return null;
  return require('stripe')(key);
};

const isStripeConfigured = () => getStripe() !== null;

// Amount in cents for an order, always computed on the server
const orderAmountCents = (order) => Math.round(order.totalPrice * 100);

// POST /api/payment/create-payment-intent  { orderId }
// The amount comes from the saved order, never from the browser.
exports.createPaymentIntent = async (req, res, next) => {
  try {
    const stripe = getStripe();
    if (!stripe) {
      return res.status(503).json({ message: 'Payment not configured. Set STRIPE_SECRET_KEY in .env', demo: true });
    }
    const { orderId } = req.body || {};
    if (!orderId) return res.status(400).json({ message: 'orderId is required' });

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.user.toString() !== req.user.id) return res.status(403).json({ message: 'Not authorized' });
    if (order.isPaid) return res.status(400).json({ message: 'Order is already paid' });
    if (order.status === 'cancelled') return res.status(400).json({ message: 'Order has been cancelled' });

    const paymentIntent = await stripe.paymentIntents.create({
      amount: orderAmountCents(order),
      currency: 'usd',
      payment_method_types: ['card'],
      metadata: { orderId: order.id, userId: req.user.id },
    });
    order.paymentIntentId = paymentIntent.id;
    await order.save();

    res.json({ clientSecret: paymentIntent.client_secret, paymentIntentId: paymentIntent.id });
  } catch (err) { next(err); }
};

// Checks a PaymentIntent against an order: it must have succeeded, be for the
// order's exact amount, and belong to this order.
exports.verifyPaymentForOrder = async (paymentIntentId, order) => {
  const stripe = getStripe();
  if (!stripe) return true; // demo mode: Stripe not configured
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (!pi || pi.status !== 'succeeded') return false;
  if (pi.amount !== orderAmountCents(order)) return false;
  if (pi.metadata?.orderId && pi.metadata.orderId !== order.id) return false;
  return true;
};

// Kept for backwards compatibility
exports.verifyPaymentIntent = async (paymentIntentId) => {
  const stripe = getStripe();
  if (!stripe) return true;
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
  return pi.status === 'succeeded';
};

exports.isStripeConfigured = isStripeConfigured;

// Stripe webhook — server-side payment confirmation (redundant safety net)
exports.handleWebhook = async (req, res) => {
  const stripe = getStripe();
  if (!stripe) return res.status(503).json({ message: 'Stripe not configured' });

  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) return res.status(503).json({ message: 'Webhook secret not configured' });

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    return res.status(400).json({ message: 'Webhook signature verification failed' });
  }

  try {
    if (event.type === 'payment_intent.succeeded') {
      const pi = event.data.object;
      const order = await Order.findOne({ paymentIntentId: pi.id });
      if (order && !order.isPaid && pi.amount === orderAmountCents(order)) {
        order.isPaid = true;
        order.paidAt = new Date();
        if (order.status === 'pending') order.status = 'processing';
        order.paymentResult = {
          id: pi.id,
          status: pi.status,
          update_time: new Date().toISOString(),
          email_address: pi.receipt_email || '',
        };
        await order.save();
      }
    }
  } catch (err) {
    console.error('[webhook] failed to update order:', err.message);
    return res.status(500).json({ message: 'Webhook handling failed' });
  }

  res.json({ received: true });
};
