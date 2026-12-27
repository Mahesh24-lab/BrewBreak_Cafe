import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Smartphone,
  Banknote,
  QrCode,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  ExternalLink,
  Copy,
  Check,
  Download,
  Info,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { apiRequest } from '../services/api';

const MOBILE_REGEX = /^[6-9]\d{9}$/;

// Apne naye upi.png QR ka exact UPI ID aur Naam yahan daalo
const STATIC_UPI_ID = 'YAHAN_APNA_UPI_ID_DAALO@okaxis';
const STATIC_PAYEE_NAME = 'Brew Break Cafe';
const STATIC_MERCHANT_CODE = ''; // Optional: agar merchant QR hai toh mc= wala 4-digit code daalo, warna khali chhodo

function buildStaticUpiLinks(order) {
  if (!order || !STATIC_UPI_ID) return null;
  const amount = Number(order.total_amount).toFixed(2);
  const parts = [
    `pa=${encodeURIComponent(STATIC_UPI_ID)}`,
    `pn=${encodeURIComponent(STATIC_PAYEE_NAME)}`,
    `am=${encodeURIComponent(amount)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(`Brew Break Order ${order.order_id}`)}`,
  ];
  if (STATIC_MERCHANT_CODE) {
    parts.push(`mc=${encodeURIComponent(STATIC_MERCHANT_CODE)}`);
  }
  const queryStr = parts.join('&');

  return {
    gpay: `tez://upi/pay?${queryStr}`,
    phonepe: `phonepe://pay?${queryStr}`,
    paytm: `paytmmp://pay?${queryStr}`,
    upi: `upi://pay?${queryStr}`,
  };
}

export default function CheckoutModal({ open, onClose }) {
  const { items, totals, clearCart } = useCart();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Post-order state
  const [placedOrder, setPlacedOrder] = useState(null);

  // Unique idempotency key per checkout session to prevent accidental duplicate orders
  const idempotencyKey = useMemo(
    () => (open ? `bb-${Date.now()}-${Math.random().toString(36).slice(2, 9)}` : ''),
    [open]
  );

  const upiLinks = useMemo(() => buildStaticUpiLinks(placedOrder), [placedOrder]);

  function resetAndClose() {
    setPlacedOrder(null);
    setError('');
    setCopiedUpi(false);
    onClose();
  }

  async function handleCopyUpiId() {
    if (!STATIC_UPI_ID) return;
    try {
      await navigator.clipboard.writeText(STATIC_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch (_err) {
      // Clipboard unsupported
    }
  }

  async function handlePlaceOrder(e) {
    e.preventDefault();
    setError('');

    const cleanMobile = customerMobile.replace(/\D/g, '');
    if (customerName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!MOBILE_REGEX.test(cleanMobile)) {
      setError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerMobile: cleanMobile,
        paymentMethod,
        specialInstructions: specialInstructions.trim(),
        idempotencyKey,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          addonIds: (i.addons || []).map((a) => a.id),
        })),
      };

      const data = await apiRequest('/api/orders', {
        method: 'POST',
        body: payload,
      });

      setPlacedOrder(data.order);
      clearCart();
    } catch (err) {
      setError(err.message || 'Unable to place your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function goToTracking() {
    if (!placedOrder) return;
    const url = `/track?orderId=${encodeURIComponent(placedOrder.order_id)}&mobile=${encodeURIComponent(
      placedOrder.customer_mobile
    )}`;
    resetAndClose();
    navigate(url);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-choco-dark/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 20 }}
            className="font-menu-cambria vintage-card rounded-t-3xl sm:rounded-3xl w-full max-w-lg sm:my-8 overflow-hidden relative"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 bg-cream-secondary border-b border-vintage-border flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-caramel font-bold">
                  BREW BREAK. CHECKOUT
                </p>
                <h2 className="font-serif text-lg sm:text-2xl font-bold text-coffee-primary">
                  {placedOrder ? 'Order Placed' : 'Complete Your Order'}
                </h2>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close checkout"
                className="w-9 h-9 rounded-full bg-cream-card border border-vintage-border flex items-center justify-center text-coffee-primary shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto">
              {!placedOrder ? (
                <form onSubmit={handlePlaceOrder} className="space-y-4">
                  {/* Compact Order Summary */}
                  <div className="bg-cream-primary border border-vintage-border rounded-2xl p-3.5 text-sm">
                    <div className="flex justify-between items-center font-medium text-coffee-primary">
                      <span>{totals.itemCount} item(s) in order</span>
                      <span className="font-serif font-extrabold text-lg">
                        ₹{totals.total.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-xs">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-1.5">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g., Aarav Sharma"
                      className="w-full px-4 py-3 rounded-xl bg-white border border-vintage-border text-sm text-choco-dark focus:outline-none focus:ring-2 focus:ring-caramel"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-1.5">
                      Mobile Number (WhatsApp Receipt & Ready Alerts) *
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={10}
                      value={customerMobile}
                      onChange={(e) => setCustomerMobile(e.target.value.replace(/\D/g, ''))}
                      placeholder="10-digit WhatsApp mobile number"
                      className="w-full px-4 py-3 rounded-xl bg-white border border-vintage-border text-sm text-choco-dark focus:outline-none focus:ring-2 focus:ring-caramel"
                    />
                    <p className="text-[11px] text-choco-dark/65 mt-1">
                      You will receive order confirmation & pickup alerts on WhatsApp.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-1.5">
                      Special Instructions (Optional)
                    </label>
                    <input
                      type="text"
                      value={specialInstructions}
                      onChange={(e) => setSpecialInstructions(e.target.value)}
                      placeholder="e.g., Less sugar, extra hot, no ice..."
                      className="w-full px-4 py-3 rounded-xl bg-white border border-vintage-border text-sm text-choco-dark focus:outline-none focus:ring-2 focus:ring-caramel"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-2">
                      Select Payment Method *
                    </label>
                    <div className="grid grid-cols-1 sm
