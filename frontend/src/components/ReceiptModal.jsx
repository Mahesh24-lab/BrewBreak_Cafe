import React, { useState } from 'react';
import { X, Download, Printer, MessageSquare, Loader2, ExternalLink } from 'lucide-react';
import { apiRequest, getReceiptPdfUrl, getStoredStaffToken } from '../services/api';
import { BrewBreakLogo } from './BrandIllustrations';

export default function ReceiptModal({ order, onClose, onNotificationSent }) {
  const [sendingWa, setSendingWa] = useState(false);
  const [waFeedback, setWaFeedback] = useState(null);

  if (!order) return null;

  async function handleDownloadPdf() {
    setWaFeedback(null);
    try {
      const token = getStoredStaffToken('RECEPTIONIST');
      const res = await fetch(getReceiptPdfUrl(order.id), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setWaFeedback({
          ok: false,
          text: errData.error || `Failed to download PDF (${res.status}).`,
          waUrl: null,
        });
        return;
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
      setWaFeedback({ ok: false, text: err.message || 'Could not download PDF.', waUrl: null });
    }
  }

  async function handleSendWhatsApp() {
    setSendingWa(true);
    setWaFeedback(null);
    try {
      const data = await apiRequest(`/api/orders/${order.id}/send-receipt`, {
        method: 'POST',
        role: 'RECEPTIONIST',
      });
      const notif = data.notification;
      const waUrl = data.whatsappUrl || notif?.whatsapp_url || null;

      if (notif?.delivery_status === 'SENT') {
        setWaFeedback({
          ok: true,
          text: `Order confirmed WhatsApp message sent to ${order.customer_mobile}.`,
          waUrl,
        });
      } else {
        if (waUrl) {
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
        setWaFeedback({
          ok: Boolean(waUrl),
          text: waUrl
            ? `Opened WhatsApp with the "Your order is confirmed" message for ${order.customer_mobile}.`
            : `WhatsApp status: ${notif?.delivery_status || 'FAILED'} — ${
                notif?.error_message || 'Check WhatsApp API credentials.'
              }`,
          waUrl,
        });
      }
      if (onNotificationSent) onNotificationSent(notif);
    } catch (err) {
      setWaFeedback({ ok: false, text: err.message, waUrl: null });
    } finally {
      setSendingWa(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-choco-dark/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="vintage-card rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden sm:my-6"
      >
        <div className="px-5 py-3.5 bg-cream-secondary border-b border-vintage-border flex items-center justify-between">
          <h3 className="font-serif font-bold text-lg text-coffee-primary">Digital Receipt</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="w-8 h-8 rounded-full bg-cream-card flex items-center justify-center text-coffee-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Receipt Content */}
        <div
          id="printable-receipt"
          className="p-5 sm:p-6 bg-cream-card text-choco-dark text-xs space-y-4 max-h-[65vh] overflow-y-auto"
        >
          <div className="text-center border-b border-dashed border-vintage-border pb-4">
            <BrewBreakLogo className="w-14 h-14 mx-auto mb-2" />
            <h2 className="font-serif text-2xl font-extrabold text-coffee-primary tracking-wider">
              BREW BREAK.
            </h2>
            <p className="text-[10px] tracking-[0.25em] uppercase font-semibold text-caramel">
              THE CAFÉ &amp; CO. • ESTD. 2026
            </p>
            <p className="text-[11px] italic text-choco-dark/75 mt-1">
              Good Coffee. Great Moments. Better Breaks.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-y-1.5 text-xs">
            <span className="text-choco-dark/70">Order ID:</span>
            <span className="font-mono font-bold text-right">{order.order_id}</span>

            <span className="text-choco-dark/70">Date &amp; Time:</span>
            <span className="text-right">
              {new Date(order.created_at).toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>

            <span className="text-choco-dark/70">Customer:</span>
            <span className="font-semibold text-right">{order.customer_name}</span>

            <span className="text-choco-dark/70">Mobile:</span>
            <span className="text-right">{order.customer_mobile}</span>

            <span className="text-choco-dark/70">Payment Method:</span>
            <span className="font-semibold text-right">{order.payment_method}</span>

            <span className="text-choco-dark/70">Status:</span>
            <span className="font-bold text-right text-emerald-800">
              {order.order_status.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="border-t border-b border-dashed border-vintage-border py-3 space-y-2">
            {(order.items || []).map((item) => (
              <div key={item.id} className="space-y-0.5">
                <div className="flex justify-between font-medium">
                  <span>
                    {item.product_name} × {item.quantity}
                  </span>
                  <span>₹{Number(item.line_total).toFixed(2)}</span>
                </div>
                {Array.isArray(item.addons_json) && item.addons_json.length > 0 && (
                  <p className="text-[11px] text-caramel pl-2">
                    Add-ons: {item.addons_json.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-between items-center font-serif text-lg font-extrabold text-coffee-primary">
            <span>TOTAL AMOUNT</span>
            <span>₹{Number(order.total_amount).toFixed(2)}</span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-center text-[11px] text-emerald-900 font-medium">
            Show this confirmed receipt at the pickup counter to collect your order from our team.
          </div>
        </div>

        {/* Action Buttons */}
        <div className="px-5 py-4 bg-cream-primary border-t border-vintage-border space-y-3">
          {waFeedback && (
            <div
              className={`text-xs p-2.5 rounded-xl border flex flex-col gap-1.5 ${
                waFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <span>{waFeedback.text}</span>
              {waFeedback.waUrl && (
                <a
                  href={waFeedback.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline"
                >
                  Open in WhatsApp <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="btn-secondary text-xs px-2 py-2.5 flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-secondary text-xs px-2 py-2.5 flex items-center justify-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              disabled={sendingWa}
              onClick={handleSendWhatsApp}
              className="bg-[#25D366] hover:bg-[#1EB857] text-white font-semibold rounded-full text-xs px-2 py-2.5 flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-60"
            >
              {sendingWa ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MessageSquare className="w-3.5 h-3.5" />
              )}
              WhatsApp
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
