import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  Clock,
  Coffee,
  BellRing,
  XCircle,
  ArrowLeft,
  AlertCircle,
  Download,
  Loader2,
  FileText,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { apiRequest, getTrackedReceiptPdfUrl } from '../services/api';
import { getSocket } from '../services/socket';

const RECEIPT_UNLOCKED_STATUSES = [
  'ORDER_ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
];

const TRACKING_STEPS = [
  { key: 'ORDER_PLACED', label: 'Order Placed', icon: Clock },
  { key: 'ORDER_ACCEPTED', label: 'Order Confirmed & Accepted', icon: CheckCircle2 },
  { key: 'PREPARING', label: 'Preparing in Kitchen', icon: Coffee },
  { key: 'READY_FOR_PICKUP', label: 'Ready for Pickup', icon: BellRing },
  { key: 'COMPLETED', label: 'Completed', icon: CheckCircle2 },
];

const STEP_INDEX = TRACKING_STEPS.reduce((acc, step, idx) => {
  acc[step.key] = idx;
  return acc;
}, {});

export default function OrderTrackingPage() {
  const [searchParams] = useSearchParams();
  const [orderId, setOrderId] = useState(searchParams.get('orderId') || '');
  const [mobile, setMobile] = useState(searchParams.get('mobile') || '');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const lookupOrder = useCallback(async (idVal, mobileVal, { silent = false } = {}) => {
    const cleanId = String(idVal || '').trim();
    const cleanMobile = String(mobileVal || '').replace(/\D/g, '');
    if (!cleanId || cleanMobile.length !== 10) {
      if (!silent) {
        setError('Enter both your Order ID (e.g., BB20260001) and 10-digit registered mobile number.');
      }
      return;
    }
    if (!silent) {
      setLoading(true);
      setError('');
      setPdfError('');
    }
    try {
      const data = await apiRequest(
        `/api/orders/track?orderId=${encodeURIComponent(cleanId)}&mobile=${encodeURIComponent(
          cleanMobile
        )}`
      );
      setOrder(data.order);
      if (!silent) setError('');
    } catch (err) {
      if (!silent) {
        setOrder(null);
        setError(err.message || 'Order not found.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const trackedMobileRef = useRef('');
  useEffect(() => {
    trackedMobileRef.current = order?.customer_mobile || mobile.replace(/\D/g, '');
  }, [order?.customer_mobile, mobile]);

  useEffect(() => {
    const qId = searchParams.get('orderId');
    const qMob = searchParams.get('mobile');
    if (qId && qMob) {
      lookupOrder(qId, qMob);
    }
  }, [searchParams, lookupOrder]);

  // Real-time Socket.IO live tracking subscription (auto-resubscribes on reconnect)
  useEffect(() => {
    if (!order?.order_id) return;
    const socket = getSocket();
    const targetOrderId = order.order_id;

    const subscribeOrder = () => {
      socket.emit('order:subscribe', { orderId: targetOrderId });
    };

    const handleConnect = () => {
      subscribeOrder();
      if (trackedMobileRef.current.length === 10) {
        lookupOrder(targetOrderId, trackedMobileRef.current, { silent: true });
      }
    };

    const handleLiveStatus = (payload) => {
      if (payload.orderId === targetOrderId) {
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                order_status: payload.orderStatus,
                payment_status: payload.paymentStatus,
                updated_at: payload.updatedAt,
                cancellation_reason: payload.cancellationReason,
              }
            : prev
        );
        setPdfError('');
      }
    };

    subscribeOrder();
    socket.on('connect', handleConnect);
    socket.on('order:status', handleLiveStatus);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('order:status', handleLiveStatus);
    };
  }, [order?.order_id, lookupOrder]);

  // Silent fallback poll every 10s + on focus/visibilitychange while order is active
  useEffect(() => {
    if (!order?.order_id) return;
    if (['COMPLETED', 'REJECTED', 'CANCELLED'].includes(order.order_status)) return;

    const targetOrderId = order.order_id;
    const refreshSilently = () => {
      if (trackedMobileRef.current.length === 10) {
        lookupOrder(targetOrderId, trackedMobileRef.current, { silent: true });
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshSilently();
      }
    }, 10000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshSilently();
    };

    window.addEventListener('focus', refreshSilently);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshSilently);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [order?.order_id, order?.order_status, lookupOrder]);

  async function handleDownloadReceiptPdf() {
    if (!order) return;
    const cleanMobile = order.customer_mobile || mobile.replace(/\D/g, '');
    setDownloadingPdf(true);
    setPdfError('');
    try {
      const res = await fetch(getTrackedReceiptPdfUrl(order.order_id, cleanMobile));
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Could not download payment receipt PDF.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BrewBreak-Receipt-${order.order_id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setPdfError(err.message || 'Could not download payment receipt PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  }

  const normalizedStatus = order?.order_status === 'PAYMENT_VERIFICATION' ? 'ORDER_PLACED' : order?.order_status;
  const currentIdx = order ? STEP_INDEX[normalizedStatus] ?? -1 : -1;
  const isCancelledOrRejected =
    order && ['REJECTED', 'CANCELLED'].includes(order.order_status);
  const canDownloadReceipt =
    order && RECEIPT_UNLOCKED_STATUSES.includes(order.order_status);

  return (
    <div className="min-h-screen bg-cream-primary flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-10 sm:py-14">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-coffee-primary hover:text-caramel mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Brew Break Menu
        </Link>

        <div className="vintage-card rounded-3xl p-6 sm:p-8">
          <p className="font-script text-caramel text-2xl">Live Café Status</p>
          <h1 className="font-serif text-3xl font-extrabold text-coffee-primary mt-0.5">
            Track Your Order
          </h1>
          <p className="text-xs sm:text-sm text-choco-dark/75 mt-1">
            Enter your unique Order ID and registered mobile number for real-time updates.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupOrder(orderId, mobile);
            }}
            className="mt-6 grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <input
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value.toUpperCase())}
              placeholder="Order ID (e.g. BB20260001)"
              className="sm:col-span-5 px-4 py-2.5 rounded-xl bg-white border border-vintage-border text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-caramel"
            />
            <input
              type="tel"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
              placeholder="10-digit Mobile Number"
              className="sm:col-span-4 px-4 py-2.5 rounded-xl bg-white border border-vintage-border text-sm focus:outline-none focus:ring-2 focus:ring-caramel"
            />
            <button
              type="submit"
              disabled={loading}
              className="sm:col-span-3 btn-primary text-sm flex items-center justify-center gap-1.5"
            >
              <Search className="w-4 h-4" />
              {loading ? 'Checking...' : 'Track'}
            </button>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {order && (
            <div className="mt-8 pt-6 border-t border-vintage-border space-y-6">
              <div className="bg-cream-primary border border-vintage-border rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-caramel font-bold">
                      Order ID
                    </p>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold tracking-wide bg-choco-dark text-cream-card whitespace-nowrap shrink-0">
                      {(normalizedStatus || order.order_status).replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="font-mono text-xl sm:text-2xl font-extrabold text-coffee-primary tracking-wide leading-tight break-all">
                    {order.order_id}
                  </p>
                </div>

                <div className="pt-3 border-t border-dashed border-vintage-border/90 flex items-end justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-choco-dark capitalize truncate">
                      {order.customer_name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-full bg-cream-secondary border border-vintage-border/80 font-semibold text-coffee-primary">
                        {order.payment_method}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          order.payment_status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {order.payment_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] uppercase tracking-wider text-choco-dark/55 font-semibold">
                      Total
                    </p>
                    <p className="font-serif text-xl sm:text-2xl font-extrabold text-coffee-primary leading-none mt-0.5">
                      ₹{Number(order.total_amount).toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Payment Receipt PDF Download (unlocks immediately once confirmed/accepted) */}
              {canDownloadReceipt ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <FileText className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-emerald-900">
                        Payment Receipt Ready
                      </p>
                      <p className="text-xs text-emerald-800/80">
                        Your order is confirmed! Download your official Brew Break receipt PDF to
                        keep or show at pickup.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={handleDownloadReceiptPdf}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 shadow-sm shrink-0 disabled:opacity-60"
                  >
                    {downloadingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    {downloadingPdf ? 'Downloading...' : 'Download Payment Receipt (PDF)'}
                  </button>
                </div>
              ) : !isCancelledOrRejected ? (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 shrink-0 text-amber-700" />
                  <span>
                    Your <strong>Payment Receipt (PDF)</strong> download will unlock here
                    automatically as soon as the receptionist confirms your order.
                  </span>
                </div>
              ) : null}

              {pdfError && (
                <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pdfError}</span>
                </div>
              )}

              {/* Status Timeline */}
              {isCancelledOrRejected ? (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
                  <XCircle className="w-6 h-6 text-red-700 shrink-0" />
                  <div>
                    <p className="font-bold text-red-800 text-sm">
                      Order {order.order_status === 'REJECTED' ? 'Rejected' : 'Cancelled'}
                    </p>
                    <p className="text-xs text-red-700 mt-0.5">
                      Reason: {order.cancellation_reason || 'Cancelled by café counter.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {TRACKING_STEPS.map((step, idx) => {
                    const Icon = step.icon;
                    const done = currentIdx >= idx;
                    const active = currentIdx === idx;
                    return (
                      <div
                        key={step.key}
                        className={`flex items-center gap-3.5 p-3 rounded-2xl border transition-all ${
                          active
                            ? 'bg-cream-secondary border-coffee-primary shadow-sm'
                            : done
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : 'bg-white/60 border-vintage-border/60 opacity-60'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-choco-dark text-cream-card'
                              : done
                              ? 'bg-emerald-600 text-white'
                              : 'bg-cream-secondary text-coffee-primary/60'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-bold text-coffee-primary">{step.label}</p>
                          {active && (
                            <p className="text-[11px] text-caramel font-medium">
                              Current live stage • Updates automatically
                            </p>
                          )}
                        </div>
                        {done && (
                          <span className="text-[11px] font-bold text-emerald-700">✓</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Ordered Items */}
              <div className="bg-white border border-vintage-border rounded-2xl p-4">
                <h3 className="font-serif font-bold text-coffee-primary text-sm mb-3">
                  Ordered Items
                </h3>
                <div className="space-y-2 text-xs">
                  {(order.items || []).map((item) => (
                    <div key={item.id} className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-semibold text-choco-dark">
                          {item.product_name} × {item.quantity}
                        </p>
                        {Array.isArray(item.addons_json) && item.addons_json.length > 0 && (
                          <p className="text-[11px] text-caramel">
                            + {item.addons_json.map((a) => a.name).join(', ')}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-coffee-primary">
                        ₹{Number(item.line_total).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
