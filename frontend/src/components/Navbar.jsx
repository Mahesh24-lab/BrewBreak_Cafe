import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShoppingBag, Menu as MenuIcon, X, MapPin } from 'lucide-react';
import { BrewBreakLogo } from './BrandIllustrations';
import { useCart } from '../context/CartContext';

export default function Navbar() {
  const { totals, setDrawerOpen } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === '/';

  const navLinks = [
    { label: 'Home', href: isHome ? '#home' : '/' },
    { label: 'Menu', href: isHome ? '#menu' : '/#menu' },
    { label: 'About', href: isHome ? '#about' : '/#about' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-cream-primary/95 backdrop-blur-md border-b border-vintage-border shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
        {/* Left: Brand Logo & Name */}
        <Link to="/" className="flex items-center gap-2.5 sm:gap-3 group shrink-0">
          <BrewBreakLogo className="w-10 h-10 sm:w-11 sm:h-11 transition-transform duration-300 group-hover:rotate-6" />
          <div>
            <span className="block font-serif text-lg sm:text-xl font-extrabold tracking-wide text-coffee-primary leading-none">
              BREW BREAK.
            </span>
            <span className="block text-[10px] sm:text-[11px] tracking-[0.22em] font-semibold text-caramel uppercase mt-0.5">
              THE CAFÉ &amp; CO.
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links + Cart */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="text-sm font-medium text-choco-dark hover:text-caramel transition-colors"
            >
              {item.label}
            </a>
          ))}
          <Link
            to="/track"
            className="text-sm font-medium text-choco-dark hover:text-caramel transition-colors flex items-center gap-1.5"
          >
            <MapPin className="w-4 h-4 text-caramel" />
            Track Order
          </Link>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open Cart"
            className="relative flex items-center gap-2 bg-choco-dark text-cream-card px-4 py-2 rounded-full hover:bg-coffee-primary transition-all shadow-sm active:scale-95"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="text-sm font-medium">Cart</span>
            <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-caramel text-cream-card text-xs font-bold flex items-center justify-center">
              {totals.itemCount}
            </span>
          </button>
        </nav>

        {/* Mobile Right: Cart + Hamburger */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open Cart"
            className="relative flex items-center justify-center w-10 h-10 rounded-full bg-choco-dark text-cream-card shadow-sm active:scale-95"
          >
            <ShoppingBag className="w-5 h-5" />
            {totals.itemCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-caramel text-cream-card text-[11px] font-bold flex items-center justify-center border border-cream-primary">
                {totals.itemCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle Menu"
            className="w-10 h-10 rounded-full border border-vintage-border bg-cream-card flex items-center justify-center text-coffee-primary"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Compact Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-cream-card border-b border-vintage-border px-4 py-3 space-y-2">
          {navLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block py-2 px-3 rounded-xl text-sm font-medium text-choco-dark hover:bg-cream-secondary"
            >
              {item.label}
            </a>
          ))}
          <Link
            to="/track"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 py-2 px-3 rounded-xl text-sm font-medium text-choco-dark hover:bg-cream-secondary"
          >
            <MapPin className="w-4 h-4 text-caramel" />
            Track Your Order
          </Link>
        </div>
      )}
    </header>
  );
}
