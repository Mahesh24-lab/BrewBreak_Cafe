import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Minus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { resolveImageUrl } from '../services/api';

export default function CartDrawer({ onProceedToCheckout }) {
  const { items, totals, drawerOpen, setDrawerOpen, updateQuantity, removeItem, clearCart } =
    useCart();

  return (
    <AnimatePresence>
      {drawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-choco-dark/55 backdrop-blur-sm flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            onClick={(e) => e.stopPropagation()}
            className="font-menu-cambria w-full max-w-md bg-cream-primary h-full flex flex-col shadow-2xl border-l border-vintage-border"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-4 bg-cream-card border-b border-vintage-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-cream-secondary border border-vintage-border flex items-center justify-center text-coffee-primary shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-serif text-lg sm:text-xl font-bold text-coffee-primary leading-tight whitespace-nowrap truncate">
                    Your Brew Cart
                  </h2>
                  <p className="text-[11px] font-medium text-caramel mt-0.5 whitespace-nowrap">
                    {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'} selected
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="inline-flex items-center gap-1 text-[11px] text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 font-semibold px-2.5 py-1.5 rounded-full whitespace-nowrap transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close Cart"
                  className="w-9 h-9 rounded-full bg-cream-secondary border border-vintage-border/70 flex items-center justify-center text-coffee-primary hover:bg-vintage-border/40 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6">
                  <div className="w-16 h-16 rounded-full bg-cream-secondary flex items-center justify-center text-caramel mb-4">
                    <ShoppingBag className="w-8 h-8" />
                  </div>
                  <p className="font-serif text-xl font-bold text-coffee-primary">
                    Your cart is empty
                  </p>
                  <p className="text-sm text-choco-dark/70 mt-1">
                    Explore our freshly brewed coffees, thickshakes, sandwiches, and desserts.
                  </p>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="btn-primary mt-5 text-sm"
                  >
                    Browse Menu
                  </button>
                </div>
              ) : (
                items.map((item) => {
                  const unitAddonCost = (item.addons || []).reduce(
                    (sum, a) => sum + Number(a.price),
                    0
                  );
                  const lineTotal = (Number(item.price) + unitAddonCost) * item.quantity;

                  return (
                    <div
                      key={item.key}
                      className="vintage-card rounded-2xl p-3.5 flex gap-3 items-start"
                    >
                      <img
                        src={resolveImageUrl(item.image_url)}
                        alt={item.name}
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-vintage-border"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif font-bold text-sm text-coffee-primary truncate">
                            {item.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeItem(item.key)}
                            aria-label="Remove item"
                            className="text-choco-dark/45 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-xs text-choco-dark/75">
                          ₹{Number(item.price).toFixed(0)} each
                        </p>

                        {item.addons && item.addons.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.addons.map((addon) => (
                              <span
                                key={addon.id}
                                className="text-[10px] bg-cream-secondary text-coffee-primary px-2 py-0.5 rounded-full border border-vintage-border/70"
                              >
                                + {addon.name} (₹{Number(addon.price).toFixed(0)})
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-full border border-vintage-border bg-cream-primary">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, -1)}
                              aria-label="Decrease quantity"
                              className="w-7 h-7 flex items-center justify-center text-coffee-primary hover:bg-cream-secondary rounded-l-full"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-bold text-choco-dark">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, 1)}
                              aria-label="Increase quantity"
                              className="w-7 h-7 flex items-center justify-center text-coffee-primary hover:bg-cream-secondary rounded-r-full"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="font-serif font-bold text-base text-choco-dark">
                            ₹{lineTotal.toFixed(0)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Totals & Checkout CTA */}
            {items.length > 0 && (
              <div className="p-5 bg-cream-card border-t border-vintage-border space-y-3">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-choco-dark/80">
                    <span>Items Subtotal</span>
                    <span>₹{totals.subtotal.toFixed(2)}</span>
                  </div>
                  {totals.addonsTotal > 0 && (
                    <div className="flex justify-between text-choco-dark/80">
                      <span>Add-Ons</span>
                      <span>₹{totals.addonsTotal.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-serif text-lg font-extrabold text-coffee-primary pt-2 border-t border-vintage-border">
                    <span>Total Amount</span>
                    <span>₹{totals.total.toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onProceedToCheckout();
                  }}
                  className="btn-primary w-full py-3.5 text-sm font-semibold tracking-wide flex items-center justify-center gap-2"
                >
                  CONFIRM &amp; PLACE YOUR ORDER
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
