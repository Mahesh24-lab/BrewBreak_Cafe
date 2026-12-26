import React from 'react';
import { Instagram, ShieldCheck, ChefHat } from 'lucide-react';
import { BrewBreakLogo } from './BrandIllustrations';

export default function Footer({ onOpenStaffModal }) {
  return (
    <footer className="bg-choco-dark text-cream-primary border-t-4 border-caramel">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="flex flex-col items-center text-center">
          <BrewBreakLogo className="w-14 h-14 mb-4" />

          <h2 className="font-serif text-3xl sm:text-4xl font-extrabold tracking-wider text-cream-primary">
            BREW BREAK.
          </h2>
          <p className="text-xs sm:text-sm tracking-[0.28em] uppercase text-caramel font-semibold mt-1">
            THE CAFÉ &amp; CO. &nbsp;•&nbsp; ESTD. 2026
          </p>

          <p className="font-hand text-2xl sm:text-3xl text-cream-secondary mt-4">
            &ldquo;Good Coffee. Great Moments. Better Breaks.&rdquo;
          </p>

          <p className="mt-4 text-xs sm:text-sm font-serif italic text-cream-primary/90">
            &ldquo;Loved the Taste? Follow us &amp; Share the Love!&rdquo;
          </p>

          <a
            href="https://instagram.com/brewbreak__"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-coffee-primary/70 border border-caramel/40 text-cream-primary hover:bg-caramel hover:text-choco-dark transition-colors text-sm font-medium"
          >
            <Instagram className="w-4 h-4" />
            @brewbreak__
          </a>

          <p className="mt-6 text-xs text-cream-primary/70">
            Copyright © 2026 Brew Break. All Rights Reserved.
          </p>

          {/* Subtle Secondary Staff Access Buttons */}
          <div className="mt-8 pt-6 border-t border-cream-primary/15 w-full max-w-md flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenStaffModal('WORKER')}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs text-cream-primary/75 border border-cream-primary/20 hover:border-caramel hover:text-cream-primary transition-colors"
            >
              <ChefHat className="w-3.5 h-3.5 text-caramel" />
              Worker Dashboard
            </button>
            <button
              type="button"
              onClick={() => onOpenStaffModal('RECEPTIONIST')}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs text-cream-primary/75 border border-cream-primary/20 hover:border-caramel hover:text-cream-primary transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-caramel" />
              Receptionist Dashboard
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
