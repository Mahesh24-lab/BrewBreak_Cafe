import React from 'react';

export function BrewBreakLogo({ className = 'w-10 h-10' }) {
  return (
    <img
      src="/logo-mark.png"
      alt="Brew Break — The Café & Co. Logo"
      className={`${className} rounded-full object-cover border-2 border-caramel/75 bg-cream-primary shadow-sm shrink-0`}
    />
  );
}

export function CoffeeBeanIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <ellipse cx="18" cy="18" rx="11" ry="15" transform="rotate(-25 18 18)" fill="#6B2E0A" />
      <ellipse
        cx="18"
        cy="18"
        rx="9.5"
        ry="13.5"
        transform="rotate(-25 18 18)"
        stroke="#B87538"
        strokeWidth="1.2"
      />
      <path
        d="M12.5 8.5C17 14 17 22 23.5 27.5"
        stroke="#FFF0D5"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function VintageDivider({ label }) {
  return (
    <div className="flex items-center justify-center gap-3 my-3">
      <span className="h-[1px] w-10 sm:w-20 bg-vintage-border" />
      <CoffeeBeanIcon className="w-4 h-4 opacity-80 shrink-0" />
      {label && (
        <span className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-caramel font-semibold text-center">
          {label}
        </span>
      )}
      <CoffeeBeanIcon className="w-4 h-4 opacity-80 -scale-x-100 shrink-0" />
      <span className="h-[1px] w-10 sm:w-20 bg-vintage-border" />
    </div>
  );
}

/**
 * Rich Hero Visual: Iced Chocolate Frappuccino in a transparent café glass
 * paired with the official Brew Break brand crest, mobile-safe sizing.
 */
export function HeroFrappeVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[320px] sm:max-w-[420px] aspect-square flex items-center justify-center">
      {/* Warm layered vintage glow */}
      <div className="absolute inset-6 rounded-full bg-gradient-to-br from-cream-secondary via-[#F3CFA0] to-caramel/30 blur-2xl opacity-80" />
      <div className="absolute inset-6 sm:inset-8 rounded-full border-2 border-dashed border-caramel/40" />

      {/* Floating coffee beans */}
      <div className="absolute top-6 left-4 sm:top-8 sm:left-8 animate-float-slow" style={{ animationDelay: '0s' }}>
        <CoffeeBeanIcon className="w-6 h-6 sm:w-8 sm:h-8 drop-shadow-md" />
      </div>
      <div className="absolute bottom-10 left-2 sm:bottom-12 sm:left-4 animate-float-slow" style={{ animationDelay: '1.2s' }}>
        <CoffeeBeanIcon className="w-5 h-5 sm:w-6 sm:h-6 rotate-45 drop-shadow-md" />
      </div>
      <div className="absolute top-14 right-4 sm:top-16 sm:right-6 animate-float-slow" style={{ animationDelay: '0.6s' }}>
        <CoffeeBeanIcon className="w-6 h-6 sm:w-7 sm:h-7 -rotate-45 drop-shadow-md" />
      </div>
      <div className="absolute bottom-14 right-4 sm:bottom-16 sm:right-8 animate-float-slow" style={{ animationDelay: '1.8s' }}>
        <CoffeeBeanIcon className="w-7 h-7 sm:w-9 sm:h-9 rotate-12 drop-shadow-md" />
      </div>

      {/* Animated steam/aroma wisps */}
      <svg
        viewBox="0 0 120 70"
        className="absolute -top-2 left-1/2 -translate-x-1/2 w-28 sm:w-32 h-16 sm:h-20 pointer-events-none"
        fill="none"
      >
        <path
          d="M35 60 C28 42, 46 30, 38 10"
          stroke="#B87538"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="animate-steam"
        />
        <path
          d="M60 62 C52 40, 72 28, 62 6"
          stroke="#6B2E0A"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="animate-steam"
          style={{ animationDelay: '0.8s' }}
        />
        <path
          d="M85 60 C78 44, 94 32, 86 12"
          stroke="#B87538"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="animate-steam"
          style={{ animationDelay: '1.5s' }}
        />
      </svg>

      {/* Main Signature Card + Label Below Photo (zero overlap anywhere) */}
      <div className="relative z-10 w-60 sm:w-72 flex flex-col gap-2.5">
        <div className="relative h-[300px] sm:h-[360px] rounded-[2rem] sm:rounded-[2.2rem] bg-gradient-to-b from-cream-card to-cream-secondary border-2 border-vintage-border shadow-vintage-lg p-2.5 sm:p-3">
          <img
            src="/hero-brew-break.jpg"
            alt="Brew Break — The Café & Co. signature cold coffee cup"
            className="w-full h-full object-cover object-center rounded-[1.5rem] sm:rounded-[1.7rem] shadow-inner"
          />
          {/* Brand Logo Crest Badge at top-right corner of photo (clear of cup logo & price) */}
          <div className="absolute -top-4 -right-4 sm:-top-5 sm:-right-5 z-20 bg-cream-card border-2 border-coffee-primary rounded-full p-1 shadow-vintage">
            <img
              src="/logo-mark.png"
              alt="Brew Break Estd. 2026"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover"
            />
          </div>
        </div>
        <div className="font-menu-cambria bg-choco-dark/95 backdrop-blur-sm text-cream-card px-4 py-2.5 rounded-2xl border border-caramel/50 shadow-vintage flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-hand text-caramel text-xs sm:text-sm leading-none">
              House Signature
            </p>
            <p className="font-serif text-xs sm:text-sm font-semibold truncate">
              Choco Frost Frappe
            </p>
          </div>
          <span className="bg-caramel text-cream-card text-xs font-bold px-3 py-1 rounded-full shrink-0 whitespace-nowrap">
            ₹59/-
          </span>
        </div>
      </div>
    </div>
  );
}
