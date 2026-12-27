import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ShoppingBag, ArrowRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import MenuSection from '../components/MenuSection';
import AboutSection from '../components/AboutSection';
import Footer from '../components/Footer';
import CartDrawer from '../components/CartDrawer';
import CheckoutModal from '../components/CheckoutModal';
import AccessCodeModal from '../components/AccessCodeModal';
import { useCart } from '../context/CartContext';

export default function CustomerHome() {
  const { toast, setDrawerOpen, totals } = useCart();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [staffModalRole, setStaffModalRole] = useState(null);

  function handleOrderNow() {
    if (totals.itemCount > 0) {
      setDrawerOpen(true);
    } else {
      const el = document.getElementById('menu');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream-primary overflow-x-hidden">
      <Navbar />
      <main className={`flex-1 ${totals.itemCount > 0 ? 'pb-20 sm:pb-0' : ''}`}>
        <Hero onOrderNow={handleOrderNow} />
        <MenuSection />
        <AboutSection />
      </main>
      <Footer onOpenStaffModal={(role) => setStaffModalRole(role)} />

      {/* Mobile Sticky Bottom Cart Bar */}
      <AnimatePresence>
        {totals.itemCount > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="sm:hidden fixed bottom-3 inset-x-3 z-40"
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="w-full bg-choco-dark text-cream-card px-4 py-3.5 rounded-2xl shadow-vintage-lg border border-caramel/60 flex items-center justify-between gap-3 active:scale-[0.98] transition-transform"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-caramel text-cream-card flex items-center justify-center font-bold text-xs">
                  {totals.itemCount}
                </span>
                <div className="text-left">
                  <p className="text-[11px] text-caramel font-semibold leading-none">
                    {totals.itemCount} {totals.itemCount === 1 ? 'Item' : 'Items'} in Cart
                  </p>
                  <p className="font-serif text-base font-extrabold leading-tight">
                    ₹{totals.total.toFixed(2)}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-cream-card text-choco-dark px-3.5 py-2 rounded-full">
                <ShoppingBag className="w-3.5 h-3.5" />
                View Cart
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cart Drawer */}
      <CartDrawer onProceedToCheckout={() => setCheckoutOpen(true)} />

      {/* Checkout Modal */}
      <CheckoutModal open={checkoutOpen} onClose={() => setCheckoutOpen(false)} />

      {/* Staff Access Code Modal (Footer Triggered Only) */}
      <AccessCodeModal role={staffModalRole} onClose={() => setStaffModalRole(null)} />

      {/* Success Toast Notification */}
      <AnimatePresence>
        {toast && (
          <div
            className={`fixed inset-x-0 z-50 flex justify-center px-4 pointer-events-none ${
              totals.itemCount > 0 ? 'bottom-24 sm:bottom-6' : 'bottom-6'
            }`}
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="pointer-events-auto bg-choco-dark text-cream-card px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl sm:rounded-full shadow-vintage-lg border border-caramel/50 flex items-center gap-2 text-xs sm:text-sm font-medium max-w-full sm:max-w-md w-fit"
            >
              <CheckCircle2 className="w-4 h-4 text-caramel shrink-0" />
              <span className="leading-snug">{toast}</span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
