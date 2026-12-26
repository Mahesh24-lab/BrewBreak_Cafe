import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, Coffee } from 'lucide-react';
import { HeroFrappeVisual } from './BrandIllustrations';

export default function Hero({ onOrderNow }) {
  return (
    <section
      id="home"
      className="relative overflow-hidden bg-gradient-to-b from-cream-primary via-cream-primary to-cream-secondary/70 pt-10 pb-16 sm:pt-14 sm:pb-24"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Side */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="lg:col-span-6 text-center lg:text-left"
          >
            <div className="inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2.5 px-5 py-2 sm:py-1.5 rounded-2xl sm:rounded-full bg-gradient-to-r from-cream-card via-[#FFF5E2] to-cream-card border border-caramel/45 shadow-vintage mb-5">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-caramel shrink-0" />
                <span className="font-serif text-[12px] sm:text-xs font-extrabold tracking-[0.2em] uppercase text-coffee-primary whitespace-nowrap">
                  Brew Break
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-caramel shrink-0 sm:hidden" />
              </div>
              <span className="hidden sm:inline-block h-3.5 w-px bg-caramel/45 shrink-0" />
              <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] uppercase whitespace-nowrap">
                <span className="text-caramel">The Café &amp; Co.</span>
                <span className="text-caramel/50">•</span>
                <span className="text-choco-dark/75">Estd. 2026</span>
                <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-caramel shrink-0 ml-0.5" />
              </div>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-extrabold text-coffee-primary leading-[1.12] tracking-tight">
              Your Perfect Coffee Break Starts Here.
            </h1>

            <p className="mt-5 text-base sm:text-lg text-choco-dark/85 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Good coffee, great conversations, and little moments that make your day better.
              Welcome to Brew Break.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
              <a
                href="#menu"
                className="btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 text-sm sm:text-base px-7 py-3.5"
              >
                Explore Our Menu
                <ArrowRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={onOrderNow}
                className="btn-secondary w-full sm:w-auto inline-flex items-center justify-center gap-2 text-sm sm:text-base px-7 py-3.5"
              >
                <Coffee className="w-4 h-4 text-caramel" />
                Order Now
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-vintage-border/70 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <span className="font-menu-cambria inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cream-card border border-vintage-border text-xs sm:text-sm font-medium text-choco-dark shadow-sm">
                <Coffee className="w-4 h-4 text-caramel shrink-0" />
                Our menu just starts from{' '}
                <strong className="font-cambria font-extrabold text-coffee-primary">₹25</strong>
              </span>
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cream-card/70 border border-vintage-border/80 text-xs sm:text-sm font-medium text-choco-dark/85">
                <Sparkles className="w-3.5 h-3.5 text-caramel shrink-0" />
                100% Freshly Brewed
              </span>
            </div>
          </motion.div>

          {/* Right Side */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75, ease: 'easeOut', delay: 0.12 }}
            className="lg:col-span-6"
          >
            <HeroFrappeVisual />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
