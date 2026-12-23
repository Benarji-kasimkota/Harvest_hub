import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import axios from '../utils/axios';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import AddressAutocomplete from '../components/common/AddressAutocomplete';
import toast from 'react-hot-toast';
import './CheckoutPage.css';
import { PLACEHOLDER_IMG, onImgError } from '../utils/imageFallback';

// Without a publishable key, loadStripe() throws; run checkout in demo mode instead
const RAW_STRIPE_KEY = process.env.REACT_APP_STRIPE_PUBLIC_KEY || '';
// Treat the placeholder from .env.example as "not set"
const STRIPE_KEY = /^pk_(test|live)_/.test(RAW_STRIPE_KEY) && !RAW_STRIPE_KEY.includes('your_') ? RAW_STRIPE_KEY : '';
const stripePromise = STRIPE_KEY ? loadStripe(STRIPE_KEY) : null;
const DEMO_MODE = !STRIPE_KEY;

// Same rules as the server (backend/controllers/orderController.js)
const round2 = (n) => Math.round(n * 100) / 100;

const CheckoutForm = () => {
  const stripe = useStripe();
  const elements = useElements();
  const { items, totalPrice, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [address, setAddress] = useState({
    street: '', city: '', state: '', zipCode: '', country: 'USA'
  });
  const [addressValidated, setAddressValidated] = useState(false);

  const subtotal = round2(totalPrice);
  const shipping = subtotal > 50 ? 0 : 5.99;
  const tax = round2(subtotal * 0.08);
  const total = round2(subtotal + shipping + tax);

  const handleAddressSelect = (addr) => {
    setAddress(addr);
    setAddressValidated(true);
    toast.success('Address verified! ✅');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!items.length) { toast.error('Your cart is empty'); return; }
    if (!addressValidated) { toast.error('Please select a valid address from suggestions'); return; }
    if (!DEMO_MODE && (!stripe || !elements)) return;
    setLoading(true);
    let order = null;
    try {
      // 1. Create the order first: the server checks stock and works out the
      //    price, so the customer is never charged for an order that fails
      const { data } = await axios.post('/api/orders', {
        items: items.map(i => ({ product: i._id, quantity: i.quantity })),
        shippingAddress: address,
      });
      order = data;

      let paymentRef = { id: 'demo', status: 'demo' };
      if (!DEMO_MODE) {
        // 2. Charge the amount the server worked out for this order
        const { data: pi } = await axios.post('/api/payment/create-payment-intent', { orderId: order._id });
        const result = await stripe.confirmCardPayment(pi.clientSecret, {
          payment_method: { card: elements.getElement(CardElement) }
        });
        if (result.error) throw Object.assign(new Error(result.error.message), { cardError: true });
        paymentRef = { id: result.paymentIntent.id, status: result.paymentIntent.status };
      }

      // 3. Mark it paid (the server re-checks the payment with Stripe)
      await axios.put(`/api/orders/${order._id}/pay`, { ...paymentRef, email: user?.email || '' });
      clearCart();
      toast.success('Order placed! 🎉');
      navigate('/orders');
    } catch (err) {
      // Release the reserved stock if the order was created but not paid
      if (order?._id) {
        await axios.put(`/api/orders/${order._id}/cancel`).catch(() => {});
      }
      const msg = err.cardError ? err.message : (err.response?.data?.message || 'Payment failed. Please try again.');
      toast.error(msg);
    } finally { setLoading(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="checkout-form">
      <div className="checkout-layout">
        <div className="checkout-left">
          <div className="checkout-section card">
            <h3>📦 Shipping Address</h3>
            <p className="addr-hint">Type your address below and select from suggestions for validation</p>
            <AddressAutocomplete onAddressSelect={handleAddressSelect} />
            {addressValidated && (
              <div className="addr-confirmed">
                <p>✅ <strong>{address.street}</strong></p>
                <p>{address.city}, {address.state} {address.zipCode}</p>
                <p>{address.country}</p>
              </div>
            )}
          </div>
          <div className="checkout-section card">
            <h3>💳 Payment Details</h3>
            {DEMO_MODE ? (
              <p className="stripe-note demo-note">
                Demo mode: no Stripe key is set, so no card is charged. Add
                REACT_APP_STRIPE_PUBLIC_KEY to take real payments.
              </p>
            ) : (
              <>
                <p className="stripe-note">🔒 Secured by Stripe</p>
                <div className="card-element-wrapper">
                  <CardElement options={{ style: { base: { fontSize: '16px', color: '#1b1b1b', fontFamily: 'DM Sans, sans-serif', '::placeholder': { color: '#adb5bd' } } } }} />
                </div>
              </>
            )}
          </div>
        </div>
        <div className="checkout-right">
          <div className="card order-review">
            <h3>🛒 Order Review</h3>
            {items.map(item => (
              <div key={item._id} className="review-item">
                <img src={item.image || PLACEHOLDER_IMG} alt={item.name} onError={onImgError} />
                <div><p>{item.name}</p><p className="review-qty">× {item.quantity}</p></div>
                <span>${(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
            <div className="review-totals">
              <div className="summary-row"><span>Subtotal</span><span>${subtotal.toFixed(2)}</span></div>
              <div className="summary-row"><span>Shipping</span><span>{shipping === 0 ? 'FREE' : `$${shipping.toFixed(2)}`}</span></div>
              <div className="summary-row"><span>Tax</span><span>${tax.toFixed(2)}</span></div>
              <div className="summary-total"><span>Total</span><span>${total.toFixed(2)}</span></div>
            </div>
            <button type="submit" className="btn-primary pay-btn" disabled={loading || !items.length || (!DEMO_MODE && !stripe)}>
              {loading ? '⏳ Processing...' : DEMO_MODE ? `Place order $${total.toFixed(2)}` : `🔒 Pay $${total.toFixed(2)}`}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

const CheckoutPage = () => (
  <div>
    <div className="page-header"><h1>Checkout</h1><p>Complete your order securely</p></div>
    <div className="container" style={{ padding: '40px 20px' }}>
      <Elements stripe={stripePromise}><CheckoutForm /></Elements>
    </div>
  </div>
);

export default CheckoutPage;
