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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('UPI')}
                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                          paymentMethod === 'UPI'
                            ? 'bg-cream-secondary border-coffee-primary ring-1 ring-coffee-primary'
                            : 'bg-white border-vintage-border hover:bg-cream-primary'
                        }`}
                      >
                        <Smartphone className="w-5 h-5 text-coffee-primary shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-coffee-primary">
                            Online Payment (UPI)
                          </p>
                          <p className="text-[11px] text-choco-dark/70 mt-0.5">
                            QR Code + Direct GPay, PhonePe & Paytm pay
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('CASH')}
                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                          paymentMethod === 'CASH'
                            ? 'bg-cream-secondary border-coffee-primary ring-1 ring-coffee-primary'
                            : 'bg-white border-vintage-border hover:bg-cream-primary'
                        }`}
                      >
                        <Banknote className="w-5 h-5 text-coffee-primary shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-coffee-primary">
                            Offline (Cash at Counter)
                          </p>
                          <p className="text-[11px] text-choco-dark/70 mt-0.5">
                            Pay cash directly at the Brew Break counter
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || items.length === 0}
                    className="btn-primary w-full py-3.5 text-sm font-semibold flex items-center justify-center gap-2 mt-2"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Placing Order...
                      </>
                    ) : (
                      <>
                        Place Order • ₹{totals.total.toFixed(2)}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <div className="space-y-4 sm:space-y-5 text-center">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8" />
                  </div>

                  <div>
                    <h3 className="font-serif text-xl sm:text-2xl font-extrabold text-coffee-primary">
                      Thank You for Choosing Brew Break!
                    </h3>
                    <p className="text-sm text-choco-dark/80 mt-1">
                      Order ID:{' '}
                      <span className="font-mono font-bold text-coffee-primary bg-cream-secondary px-2.5 py-0.5 rounded-lg border border-vintage-border">
                        {placedOrder.order_id}
                      </span>
                    </p>
                  </div>

                  {/* Static UPI QR + Direct UPI App Redirection Block */}
                  {placedOrder.payment_method === 'UPI' && (
                    <div className="bg-cream-primary border-2 border-caramel/60 rounded-2xl p-4 space-y-3.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-coffee-primary">
                        <QrCode className="w-4 h-4 text-caramel" />
                        Scan QR or Pay Directly • ₹{Number(placedOrder.total_amount).toFixed(2)}
                      </div>

                      <img
                        src="/upi.png"
                        alt={`UPI QR Code for Order ${placedOrder.order_id}`}
                        className="w-48 h-48 sm:w-56 sm:h-56 mx-auto rounded-2xl border border-vintage-border bg-white p-3 shadow-sm object-contain"
                      />

                      <div className="flex items-center justify-center gap-2">
                        <span className="text-[11px] text-coffee-primary font-mono bg-cream-card py-1 px-3 rounded-full border border-vintage-border">
                          UPI ID: {STATIC_UPI_ID}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpiId}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-cream-secondary border border-vintage-border text-coffee-primary hover:bg-vintage-border/40"
                        >
                          {copiedUpi ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>

                      {/* Direct UPI App Redirection Buttons */}
                      {upiLinks && (
                        <div className="pt-2 border-t border-vintage-border/80 space-y-2.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-coffee-primary">
                            Pay ₹{Number(placedOrder.total_amount).toFixed(2)} Directly via UPI App
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            <a
                              href={upiLinks.gpay}
                              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-white border border-vintage-border hover:border-coffee-primary hover:bg-cream-secondary transition-all shadow-sm active:scale-95"
                            >
                              <span className="text-xs font-extrabold text-[#1A73E8]">GPay</span>
                              <span className="text-[10px] text-choco-dark/70 inline-flex items-center gap-0.5">
                                Google Pay <ExternalLink className="w-2.5 h-2.5" />
                              </span>
                            </a>

                            <a
                              href={upiLinks.phonepe}
                              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-white border border-vintage-border hover:border-coffee-primary hover:bg-cream-secondary transition-all shadow-sm active:scale-95"
                            >
                              <span className="text-xs font-extrabold text-[#5F259F]">PhonePe</span>
                              <span className="text-[10px] text-choco-dark/70 inline-flex items-center gap-0.5">
                                Open App <ExternalLink className="w-2.5 h-2.5" />
                              </span>
                            </a>

                            <a
                              href={upiLinks.paytm}
                              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-white border border-vintage-border hover:border-coffee-primary hover:bg-cream-secondary transition-all shadow-sm active:scale-95"
                            >
                              <span className="text-xs font-extrabold text-[#00BAF2]">Paytm</span>
                              <span className="text-[10px] text-choco-dark/70 inline-flex items-center gap-0.5">
                                Open App <ExternalLink className="w-2.5 h-2.5" />
                              </span>
                            </a>
                          </div>

                          <a
                            href={upiLinks.upi}
                            className="w-full py-2.5 px-4 rounded-xl bg-choco-dark text-cream-card text-xs font-semibold hover:bg-coffee-primary transition-all inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            Pay ₹{Number(placedOrder.total_amount).toFixed(2)} via Any UPI App
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}

                      <a
                        href="/upi.png"
                        download="BrewBreak-UPI-QR.png"
                        className="w-full py-2 px-4 rounded-xl bg-cream-secondary border border-vintage-border text-coffee-primary text-xs font-semibold hover:bg-vintage-border/40 transition-all inline-flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download QR Code (Scan from Gallery)
                      </a>

                      <div className="flex items-start gap-2 text-left bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-[11px] text-emerald-900">
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                        <span>
                          After completing payment, confirm with our receptionist at the counter.
                          Once accepted, you'll get your <strong>Receipt</strong> to show at
                          the pickup counter.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Order Summary Card */}
                  <div className="bg-white border border-vintage-border rounded-2xl p-4 text-left text-xs space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-choco-dark/70">Customer</span>
                      <span className="font-semibold text-choco-dark text-right">
                        {placedOrder.customer_name} ({placedOrder.customer_mobile})
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-choco-dark/70">Payment Method</span>
                      <span className="font-semibold text-choco-dark">
                        {placedOrder.payment_method}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-choco-dark/70">Order Status</span>
                      <span className="font-bold text-coffee-primary">
                        {placedOrder.order_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-vintage-border flex justify-between font-serif text-base font-extrabold text-coffee-primary">
                      <span>Total Amount</span>
                      <span>₹{Number(placedOrder.total_amount).toFixed(2)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={goToTracking}
                    className="btn-primary w-full py-3.5 text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    Track Live Order Status
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
