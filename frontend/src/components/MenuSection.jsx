import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  Sparkles,
  X,
  Check,
  AlertCircle,
  LayoutGrid,
  BookOpen,
  Coffee,
  CupSoda,
  Sandwich,
  Cherry,
  CakeSlice,
} from 'lucide-react';
import { apiRequest, resolveImageUrl } from '../services/api';
import { getSocket } from '../services/socket';
import { useCart } from '../context/CartContext';
import { VintageDivider } from './BrandIllustrations';

const MENU_SECTIONS = [
  {
    key: 'COFFEE',
    label: 'Coffee',
    boardTitle: 'Coffee:',
    tagline: 'Freshly brewed espresso, cold coffee & signature frappes',
    icon: Coffee,
  },
  {
    key: 'SHAKES',
    label: 'Shakes',
    boardTitle: 'Shakes:',
    tagline: 'Rich, creamy thickshakes blended to perfection',
    icon: CupSoda,
  },
  {
    key: 'SANDWICHES',
    label: 'Sandwiches',
    boardTitle: 'Sandwiches:',
    tagline: 'Crispy grilled café sandwiches with fresh fillings',
    icon: Sandwich,
  },
  {
    key: 'STRAWBERRY',
    label: 'Strawberry Specials',
    boardTitle: 'Strawberry:',
    tagline: 'Seasonal strawberry cream & chocolate indulgences',
    icon: Cherry,
  },
  {
    key: 'DESSERTS',
    label: 'Desserts',
    boardTitle: 'Desserts:',
    tagline: 'Warm brownies & sweet treats to pair with your brew',
    icon: CakeSlice,
  },
];

const CATEGORY_TABS = [{ key: 'ALL', label: 'All Sections' }, ...MENU_SECTIONS];

const COMBO_DEALS = [
  {
    key: 'CORN_FRAPPE',
    name: 'Corn & Frappe Combo',
    subtitle: 'Cheese Corn Sandwich + Choco Frost Frappe',
    price: 129,
    regularPrice: 140,
    image: '/combo-corn-frappe.jpg',
    matchKeyword: 'corn',
    bgClass: 'bg-[#FFF5D6]',
  },
  {
    key: 'PANEER_FRAPPE',
    name: 'Paneer & Frappe Combo',
    subtitle: 'Paneer Delight Sandwich + Choco Frost Frappe',
    price: 129,
    regularPrice: 145,
    image: '/combo-paneer-frappe.jpg',
    matchKeyword: 'paneer',
    bgClass: 'bg-[#F0E6F2]',
  },
];

export default function MenuSection() {
  const { addItem } = useCart();
  const [products, setProducts] = useState([]);
  const [addons, setAddons] = useState([]);
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [viewMode, setViewMode] = useState('CARDS'); // 'CARDS' or 'MENU_CARD'
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [customizeProduct, setCustomizeProduct] = useState(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState([]);
  const [comboNotice, setComboNotice] = useState('');

  function handleAddCombo(combo) {
    if (!combo.product) {
      setComboNotice(
        'This combo is currently unavailable. Please refresh the page or try again shortly.'
      );
      window.clearTimeout(window.__comboNoticeTimer);
      window.__comboNoticeTimer = window.setTimeout(() => setComboNotice(''), 5000);
      return;
    }
    if (!combo.product.is_available) return;
    setComboNotice('');
    handleAddClick(combo.product);
  }

  async function fetchMenu(attempt = 0) {
    try {
      if (attempt === 0) setLoading(true);
      setError('');
      const data = await apiRequest('/api/products');
      if (!Array.isArray(data?.products)) {
        throw new Error('Menu response was invalid. Please tap Retry.');
      }
      setProducts(data.products);
      setAddons(Array.isArray(data.addons) ? data.addons : []);
      setLoading(false);
    } catch (err) {
      // Automatically retry once in case the Render backend is waking from sleep
      if (attempt < 1) {
        window.setTimeout(() => {
          fetchMenu(attempt + 1);
        }, 2500);
        return;
      }
      setError(err.message || 'Unable to load menu right now.');
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMenu();
    const socket = getSocket();
    const handleProductUpdate = (updatedProduct) => {
      if (!updatedProduct?.id) return;
      setProducts((prev) => {
        if (!updatedProduct.is_active) {
          return prev.filter((p) => p.id !== updatedProduct.id);
        }
        const exists = prev.some((p) => p.id === updatedProduct.id);
        if (exists) {
          return prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p));
        }
        return [...prev, updatedProduct];
      });
    };
    socket.on('product:updated', handleProductUpdate);
    return () => {
      socket.off('product:updated', handleProductUpdate);
    };
  }, []);

  function handleSearchChange(val) {
    setSearch(val);
    if (val.trim() && activeCategory !== 'ALL') {
      setActiveCategory('ALL');
    }
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    if (search.trim() && activeCategory !== 'ALL') {
      setActiveCategory('ALL');
    }
    const el = document.getElementById('menu-results');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.category === 'COMBOS') return false;
      const catOk = activeCategory === 'ALL' || p.category === activeCategory;
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [products, activeCategory, search]);

  // Resolved combo products from NeonDB matched to the two featured combo offers
  const comboItems = useMemo(() => {
    const dbCombos = products.filter((p) => p.category === 'COMBOS');
    return COMBO_DEALS.map((deal) => {
      const dbMatch = dbCombos.find((p) =>
        p.name.toLowerCase().includes(deal.matchKeyword)
      );
      return {
        ...deal,
        product: dbMatch || null,
        isAvailable: dbMatch ? dbMatch.is_available : true,
        price: dbMatch ? Number(dbMatch.price) : deal.price,
      };
    });
  }, [products]);

  // Count per category (before category tab filter, respecting search)
  const categoryCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const counts = { ALL: 0 };
    for (const p of products) {
      if (p.category === 'COMBOS') continue;
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      if (!searchOk) continue;
      counts.ALL += 1;
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [products, search]);

  // Section-wise grouped menu (ordered cleanly, plus any custom categories at the end)
  const groupedSections = useMemo(() => {
    const knownKeys = new Set(MENU_SECTIONS.map((s) => s.key));
    const sections = MENU_SECTIONS.map((sec) => ({
      ...sec,
      items: filteredProducts.filter((p) => p.category === sec.key),
    })).filter((sec) => sec.items.length > 0);

    const extraCategories = Array.from(
      new Set(filteredProducts.map((p) => p.category).filter((c) => !knownKeys.has(c)))
    );
    for (const cat of extraCategories) {
      sections.push({
        key: cat,
        label: cat.charAt(0) + cat.slice(1).toLowerCase(),
        boardTitle: `${cat}:`,
        tagline: 'Chef specials',
        icon: Sparkles,
        items: filteredProducts.filter((p) => p.category === cat),
      });
    }
    return sections;
  }, [filteredProducts]);

  function getApplicableAddons(category) {
    return addons.filter(
      (a) =>
        a.is_available &&
        Array.isArray(a.applicable_categories) &&
        a.applicable_categories.includes(category)
    );
  }

  function handleAddClick(product) {
    if (!product.is_available) return;
    const applicable = getApplicableAddons(product.category);
    if (applicable.length > 0) {
      setCustomizeProduct(product);
      setSelectedAddonIds([]);
    } else {
      addItem(product, []);
    }
  }

  function toggleAddon(addonId) {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  }

  function confirmAddWithAddons() {
    if (!customizeProduct) return;
    const chosen = addons.filter((a) => selectedAddonIds.includes(a.id));
    addItem(customizeProduct, chosen);
    setCustomizeProduct(null);
    setSelectedAddonIds([]);
  }

  return (
    <section id="menu" className="font-menu-cambria py-12 sm:py-20 vintage-sunburst border-t border-vintage-border/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Authentic Brew Break Menu Pill Heading */}
        <div className="text-center max-w-2xl mx-auto">
          <p className="font-script text-caramel text-2xl sm:text-3xl">Crafted Fresh Daily</p>
          <div className="inline-block bg-coffee-primary text-cream-primary px-7 sm:px-12 py-2 sm:py-3 rounded-2xl shadow-vintage mt-2">
            <h2 className="font-serif text-2xl sm:text-5xl font-extrabold tracking-widest">
              OUR MENU
            </h2>
          </div>
          <VintageDivider label="Organized Section-Wise" />
          <p className="text-xs sm:text-base text-choco-dark/80 mt-1.5">
            Freshly prepared. Perfectly brewed. Browse by section and tap to order.
          </p>
        </div>

        {/* Sticky Mobile-Friendly Section Navigation & Search */}
        <div className="sticky top-16 sm:top-20 z-20 mt-6 -mx-4 px-4 sm:mx-0 sm:px-0 py-3 bg-cream-primary/95 backdrop-blur-md border-y sm:border border-vintage-border/80 sm:rounded-2xl shadow-sm">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:px-3">
            {/* Section Pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORY_TABS.map((cat) => {
                const active = activeCategory === cat.key;
                const count = categoryCounts[cat.key] || 0;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveCategory(cat.key)}
                    className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all inline-flex items-center gap-1.5 shrink-0 ${
                      active
                        ? 'bg-choco-dark text-cream-card shadow-md'
                        : 'bg-cream-card text-coffee-primary border border-vintage-border hover:bg-cream-secondary'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        active ? 'bg-caramel text-cream-card' : 'bg-cream-secondary text-coffee-primary'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search & View Switcher */}
            <div className="flex items-center gap-2">
              <form onSubmit={handleSearchSubmit} className="relative flex-1 lg:w-64">
                <Search className="w-4 h-4 text-caramel absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search coffee, shakes, sandwiches..."
                  className="w-full pl-9 pr-8 py-2 rounded-full bg-cream-card border border-vintage-border text-xs sm:text-sm text-choco-dark placeholder:text-choco-dark/50 focus:outline-none focus:ring-2 focus:ring-caramel"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-coffee-primary/60 hover:text-coffee-primary"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              <div className="inline-flex rounded-full bg-cream-card border border-vintage-border p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('CARDS')}
                  title="Section Cards View"
                  className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-all ${
                    viewMode === 'CARDS'
                      ? 'bg-choco-dark text-cream-card'
                      : 'text-coffee-primary hover:bg-cream-secondary'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('MENU_CARD')}
                  title="Classic Menu Card View"
                  className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-all ${
                    viewMode === 'MENU_CARD'
                      ? 'bg-choco-dark text-cream-card'
                      : 'text-coffee-primary hover:bg-cream-secondary'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Menu Card</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Official Add-Ons Banner */}
        <div className="mt-5 bg-cream-secondary/90 border border-vintage-border rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm text-center">
          <span className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wide text-coffee-primary underline decoration-caramel underline-offset-4">
            <Sparkles className="w-3.5 h-3.5 text-caramel" />
            ADD-ONS:
          </span>
          <span className="font-bold text-choco-dark uppercase tracking-wide">
            {addons.length > 0
              ? `${addons.map((a) => a.name).join(' / ')} AT ₹${Number(addons[0].price).toFixed(0)}/-`
              : 'FRESH CREAM / CHOCO SYRUP / EXTRA CHEESE SPREAD AT ₹19/-'}
          </span>
        </div>

        {/* Live Search Result Summary */}
        {search.trim() && !loading && !error && (
          <div
            id="menu-results"
            className="scroll-mt-36 mt-4 flex items-center justify-between gap-2 px-1 text-xs sm:text-sm text-coffee-primary"
          >
            <span>
              Showing <strong>{filteredProducts.length}</strong> result
              {filteredProducts.length === 1 ? '' : 's'} for &ldquo;
              <strong>{search.trim()}</strong>&rdquo;
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setActiveCategory('ALL');
              }}
              className="font-semibold underline hover:text-caramel shrink-0"
            >
              Clear search
            </button>
          </div>
        )}

        {/* Loading / Error / Content */}
        {loading ? (
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="vintage-card rounded-3xl p-4 animate-pulse h-72 flex flex-col justify-between"
              >
                <div className="h-40 rounded-2xl bg-cream-secondary" />
                <div className="h-4 bg-cream-secondary rounded w-3/4" />
                <div className="h-3 bg-cream-secondary rounded w-full" />
                <div className="h-9 bg-cream-secondary rounded-full w-full" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 vintage-card rounded-2xl p-8 text-center max-w-md mx-auto">
            <AlertCircle className="w-8 h-8 text-red-700 mx-auto mb-2" />
            <p className="text-sm text-choco-dark font-medium">{error}</p>
            <button type="button" onClick={() => fetchMenu(0)} className="btn-primary mt-4 text-sm">
              Retry Loading Menu
            </button>
          </div>
        ) : groupedSections.length === 0 ? (
          <div className="mt-8 vintage-card rounded-2xl p-10 text-center space-y-2">
            <p className="font-serif text-xl text-coffee-primary">No matching café items found</p>
            <p className="text-sm text-choco-dark/70">
              {products.length === 0
                ? 'Menu items did not load yet. Tap below to refresh.'
                : 'Try clearing your search or selecting another section.'}
            </p>
            {products.length === 0 ? (
              <button
                type="button"
                onClick={() => fetchMenu(0)}
                className="btn-primary text-xs px-4 py-2 mt-2"
              >
                Refresh Menu
              </button>
            ) : (search.trim() || activeCategory !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setActiveCategory('ALL');
                }}
                className="btn-secondary text-xs px-4 py-2 mt-2"
              >
                Show All Menu Items
              </button>
            )}
          </div>
        ) : viewMode === 'MENU_CARD' ? (
          /* Classic Printed Menu Card View (Section-Wise) */
          <div className="mt-8 vintage-card rounded-3xl p-5 sm:p-10 max-w-4xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8 md:divide-x md:divide-vintage-border">
              {/* Left Column: Coffee + Sandwiches */}
              <div className="space-y-8">
                {groupedSections
                  .filter((g) => ['COFFEE', 'SANDWICHES'].includes(g.key))
                  .map((group) => (
                    <div key={group.key}>
                      <h3 className="font-script text-3xl text-coffee-primary underline decoration-coffee-primary decoration-2 underline-offset-4 mb-4">
                        {group.boardTitle}
                      </h3>
                      <ul className="space-y-3">
                        {group.items.map((product) => (
                          <li
                            key={product.id}
                            className="flex items-center justify-between gap-3 border-b border-dashed border-vintage-border/70 pb-2.5"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-sm uppercase tracking-wide text-coffee-primary">
                                {product.name}
                              </p>
                              {!product.is_available && (
                                <span className="text-[10px] font-bold uppercase text-red-700">
                                  Out of Stock
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-extrabold text-sm text-choco-dark">
                                ₹{Number(product.price).toFixed(0)}/-
                              </span>
                              <button
                                type="button"
                                disabled={!product.is_available}
                                onClick={() => handleAddClick(product)}
                                aria-label={`Add ${product.name}`}
                                className="w-8 h-8 rounded-full bg-choco-dark text-cream-card flex items-center justify-center hover:bg-coffee-primary disabled:bg-stone-400 active:scale-95"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>

              {/* Right Column: Shakes + Strawberry */}
              <div className="space-y-8 md:pl-10">
                {groupedSections
                  .filter((g) => ['SHAKES', 'STRAWBERRY'].includes(g.key))
                  .map((group) => (
                    <div key={group.key}>
                      <h3 className="font-script text-3xl text-coffee-primary underline decoration-coffee-primary decoration-2 underline-offset-4 mb-4">
                        {group.boardTitle}
                      </h3>
                      <ul className="space-y-3">
                        {group.items.map((product) => (
                          <li
                            key={product.id}
                            className="flex items-center justify-between gap-3 border-b border-dashed border-vintage-border/70 pb-2.5"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-sm uppercase tracking-wide text-coffee-primary">
                                {product.name}
                              </p>
                              {!product.is_available && (
                                <span className="text-[10px] font-bold uppercase text-red-700">
                                  Out of Stock
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-extrabold text-sm text-choco-dark">
                                ₹{Number(product.price).toFixed(0)}/-
                              </span>
                              <button
                                type="button"
                                disabled={!product.is_available}
                                onClick={() => handleAddClick(product)}
                                aria-label={`Add ${product.name}`}
                                className="w-8 h-8 rounded-full bg-choco-dark text-cream-card flex items-center justify-center hover:bg-coffee-primary disabled:bg-stone-400 active:scale-95"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            </div>

            {/* Centered Desserts & Extra Sections */}
            {groupedSections
              .filter((g) => !['COFFEE', 'SANDWICHES', 'SHAKES', 'STRAWBERRY'].includes(g.key))
              .map((group) => (
                <div
                  key={group.key}
                  className="mt-8 pt-7 border-t border-vintage-border max-w-md mx-auto"
                >
                  <h3 className="font-script text-3xl text-center text-coffee-primary underline decoration-coffee-primary decoration-2 underline-offset-4 mb-4">
                    {group.boardTitle}
                  </h3>
                  <ul className="space-y-3">
                    {group.items.map((product) => (
                      <li
                        key={product.id}
                        className="flex items-center justify-between gap-3 border-b border-dashed border-vintage-border/70 pb-2.5"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm uppercase tracking-wide text-coffee-primary">
                            {product.name}
                          </p>
                          {!product.is_available && (
                            <span className="text-[10px] font-bold uppercase text-red-700">
                              Out of Stock
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-extrabold text-sm text-choco-dark">
                            ₹{Number(product.price).toFixed(0)}/-
                          </span>
                          <button
                            type="button"
                            disabled={!product.is_available}
                            onClick={() => handleAddClick(product)}
                            aria-label={`Add ${product.name}`}
                            className="w-8 h-8 rounded-full bg-choco-dark text-cream-card flex items-center justify-center hover:bg-coffee-primary disabled:bg-stone-400 active:scale-95"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        ) : (
          /* Organized Section-Wise Product Cards View */
          <div id={!search.trim() ? 'menu-results' : undefined} className="scroll-mt-36 mt-8 space-y-10 sm:space-y-12">
            {groupedSections.map((section) => {
              const SectionIcon = section.icon;
              return (
                <div
                  key={section.key}
                  id={`menu-section-${section.key}`}
                  className="scroll-mt-36"
                >
                  {/* Section Header */}
                  <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5 pb-2.5 border-b-2 border-vintage-border">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-2xl bg-coffee-primary text-cream-primary flex items-center justify-center shadow-sm shrink-0">
                        <SectionIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-serif text-xl sm:text-2xl font-extrabold text-coffee-primary leading-tight">
                          {section.label}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-choco-dark/70 truncate">
                          {section.tagline}
                        </p>
                      </div>
                    </div>
                    <span className="bg-cream-secondary border border-vintage-border text-coffee-primary text-[11px] sm:text-xs font-bold px-3 py-1 rounded-full shrink-0">
                      {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  {/* Responsive Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                    {section.items.map((product) => {
                      const outOfStock = !product.is_available;
                      return (
                        <article
                          key={product.id}
                          className={`vintage-card rounded-2xl sm:rounded-3xl overflow-hidden flex flex-row sm:flex-col transition-all duration-300 ${
                            outOfStock
                              ? 'opacity-75'
                              : 'hover:-translate-y-0.5 hover:shadow-vintage-lg'
                          }`}
                        >
                          {/* Image: square thumb on mobile, wide banner on sm+ */}
                          <div className="relative w-24 sm:w-full h-auto sm:h-44 shrink-0 overflow-hidden bg-cream-secondary">
                            <img
                              src={resolveImageUrl(product.image_url)}
                              alt={product.name}
                              loading="lazy"
                              className={`w-full h-full object-cover transition-transform duration-500 ${
                                outOfStock ? 'grayscale' : 'hover:scale-105'
                              }`}
                            />
                            {outOfStock && (
                              <div className="absolute inset-0 bg-choco-dark/55 flex items-center justify-center p-1">
                                <span className="bg-red-700 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow text-center">
                                  Out of Stock
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Card Body */}
                          <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between min-w-0">
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="font-serif text-base sm:text-lg font-bold text-coffee-primary leading-snug">
                                  {product.name}
                                </h4>
                                <span className="font-serif text-base sm:text-lg font-extrabold text-choco-dark shrink-0">
                                  ₹{Number(product.price).toFixed(0)}/-
                                </span>
                              </div>
                              {product.description && (
                                <p className="mt-1 text-xs text-choco-dark/75 leading-relaxed line-clamp-2">
                                  {product.description}
                                </p>
                              )}
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-vintage-border/60 flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[11px] text-caramel font-medium whitespace-nowrap">
                                {outOfStock ? 'Unavailable' : 'Add-ons ₹19/-'}
                              </span>
                              <button
                                type="button"
                                disabled={outOfStock}
                                onClick={() => handleAddClick(product)}
                                aria-label={`Add ${product.name} to cart`}
                                className="inline-flex items-center gap-1 bg-choco-dark text-cream-card text-xs font-semibold px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full hover:bg-coffee-primary transition-all active:scale-95 disabled:bg-stone-400 disabled:cursor-not-allowed shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                {outOfStock ? 'Sold Out' : 'Add'}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Featured Combo Deals Offer Section (Bottom of Menu) */}
        <div id="combo-deals" className="scroll-mt-36 mt-14 sm:mt-16 pt-10 border-t-2 border-dashed border-vintage-border">
          <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-8">
            <p className="font-script text-caramel text-2xl sm:text-3xl">Best Value Pairs</p>
            <div className="inline-flex items-center gap-2 bg-choco-dark text-cream-primary px-6 sm:px-9 py-2 rounded-2xl shadow-vintage mt-1.5">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-caramel" />
              <h3 className="text-xl sm:text-3xl font-extrabold tracking-widest uppercase">
                Combo Deals
              </h3>
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-caramel" />
            </div>
            <p className="text-xs sm:text-sm text-choco-dark/80 mt-2.5">
              Pair your favorite grilled sandwich with our signature{' '}
              <strong className="text-coffee-primary">Choco Frost Frappe</strong> and save on every
              order.
            </p>
          </div>

          {comboNotice && (
            <div className="mb-5 max-w-2xl mx-auto rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 px-4 py-3 text-xs sm:text-sm text-center font-medium">
              {comboNotice}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 max-w-5xl mx-auto">
            {comboItems.map((combo) => {
              const savings = Math.max(0, combo.regularPrice - combo.price);
              const outOfStock = combo.product && !combo.product.is_available;
              return (
                <article
                  key={combo.key}
                  className={`vintage-card rounded-3xl overflow-hidden flex flex-col sm:flex-row transition-all duration-300 ${
                    outOfStock ? 'opacity-75' : 'hover:-translate-y-1 hover:shadow-vintage-lg'
                  }`}
                >
                  {/* Combo Photo */}
                  <div className={`relative sm:w-48 lg:w-56 h-56 sm:h-auto shrink-0 overflow-hidden ${combo.bgClass}`}>
                    <img
                      src={combo.image}
                      alt={combo.name}
                      loading="lazy"
                      className={`w-full h-full object-cover object-center transition-transform duration-500 ${
                        outOfStock ? 'grayscale' : 'hover:scale-105'
                      }`}
                    />
                    {savings > 0 && (
                      <span className="absolute top-3 left-3 bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow">
                        Save ₹{savings}
                      </span>
                    )}
                    {outOfStock && (
                      <div className="absolute inset-0 bg-choco-dark/55 flex items-center justify-center p-2">
                        <span className="bg-red-700 text-white text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow">
                          Out of Stock
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Combo Content */}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cream-secondary border border-vintage-border text-[10px] font-bold uppercase tracking-wider text-caramel">
                        <Sparkles className="w-3 h-3" />
                        Combo Offer
                      </span>
                      <h4 className="text-xl sm:text-2xl font-extrabold text-coffee-primary mt-2 leading-tight">
                        {combo.name}
                      </h4>
                      <p className="text-xs sm:text-sm text-choco-dark/80 mt-1.5 leading-relaxed">
                        {combo.subtitle}
                      </p>
                      <p className="text-[11px] text-caramel font-medium mt-1.5">
                        {outOfStock ? 'Unavailable' : 'Add-ons ₹19/- available'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-dashed border-vintage-border flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-extrabold text-coffee-primary leading-none">
                          ₹{combo.price.toFixed(0)}/-
                        </span>
                        <span className="text-xs sm:text-sm text-choco-dark/50 line-through">
                          ₹{combo.regularPrice}/-
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(outOfStock)}
                        onClick={() => handleAddCombo(combo)}
                        className="inline-flex items-center justify-center gap-1.5 bg-choco-dark text-cream-card text-xs sm:text-sm font-bold px-4 py-2.5 rounded-full hover:bg-coffee-primary transition-all active:scale-95 shadow-sm disabled:bg-stone-400 disabled:cursor-not-allowed shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        {outOfStock ? 'Sold Out' : 'Add Combo'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add-On Customization Modal */}
      <AnimatePresence>
        {customizeProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-choco-dark/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setCustomizeProduct(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="vintage-card rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 sm:p-6 relative"
            >
              <button
                type="button"
                onClick={() => setCustomizeProduct(null)}
                aria-label="Close customization"
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-cream-secondary flex items-center justify-center text-coffee-primary hover:bg-vintage-border/50"
              >
                <X className="w-4 h-4" />
              </button>

              <p className="text-xs uppercase tracking-widest text-caramel font-bold">
                Customize Your Break
              </p>
              <h3 className="font-serif text-2xl font-bold text-coffee-primary mt-0.5 pr-8">
                {customizeProduct.name}
              </h3>
              <p className="text-sm text-choco-dark/80 mt-1">
                Base Price: <strong>₹{Number(customizeProduct.price).toFixed(0)}/-</strong>
              </p>

              <div className="mt-5 space-y-2.5 max-h-[45vh] overflow-y-auto">
                <p className="text-xs font-semibold uppercase tracking-wider text-coffee-primary">
                  Optional Add-Ons (₹19/- each)
                </p>
                {getApplicableAddons(customizeProduct.category).map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon.id)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border text-left transition-all ${
                        checked
                          ? 'bg-cream-secondary border-coffee-primary shadow-sm'
                          : 'bg-cream-card border-vintage-border hover:bg-cream-secondary/50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                            checked
                              ? 'bg-coffee-primary border-coffee-primary text-cream-card'
                              : 'border-vintage-border bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className="text-sm font-medium text-choco-dark">{addon.name}</span>
                      </div>
                      <span className="text-sm font-bold text-coffee-primary">
                        +₹{Number(addon.price).toFixed(0)}/-
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    addItem(customizeProduct, []);
                    setCustomizeProduct(null);
                  }}
                  className="btn-secondary flex-1 text-sm py-3"
                >
                  Skip Add-Ons
                </button>
                <button
                  type="button"
                  onClick={confirmAddWithAddons}
                  className="btn-primary flex-1 text-sm py-3"
                >
                  Add • ₹
                  {(
                    Number(customizeProduct.price) +
                    addons
                      .filter((a) => selectedAddonIds.includes(a.id))
                      .reduce((sum, a) => sum + Number(a.price), 0)
                  ).toFixed(0)}
                  /-
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
