import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const STORAGE_KEY = 'brew_break_cart_v1';

function buildCartKey(productId, addons = []) {
  const addonKey = [...addons]
    .map((a) => a.id)
    .sort()
    .join(',');
  return `${productId}::${addonKey}`;
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  function showToast(message) {
    setToast(message);
    window.clearTimeout(window.__bbToastTimer);
    window.__bbToastTimer = window.setTimeout(() => setToast(null), 2600);
  }

  function addItem(product, selectedAddons = []) {
    if (!product?.is_available) return;
    const key = buildCartKey(product.id, selectedAddons);
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          name: product.name,
          category: product.category,
          price: Number(product.price),
          image_url: product.image_url,
          addons: selectedAddons.map((a) => ({
            id: a.id,
            name: a.name,
            price: Number(a.price),
          })),
          quantity: 1,
        },
      ];
    });
    const addonSuffix =
      selectedAddons.length > 0 ? ` (+${selectedAddons.map((a) => a.name).join(', ')})` : '';
    showToast(`Added ${product.name}${addonSuffix} to your cart`);
  }

  function updateQuantity(key, delta) {
    setItems((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeItem(key) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  function clearCart() {
    setItems([]);
  }

  const totals = useMemo(() => {
    let itemCount = 0;
    let subtotal = 0;
    let addonsTotal = 0;

    for (const item of items) {
      itemCount += item.quantity;
      subtotal += item.price * item.quantity;
      const unitAddon = (item.addons || []).reduce((sum, a) => sum + Number(a.price), 0);
      addonsTotal += unitAddon * item.quantity;
    }

    return {
      itemCount,
      subtotal,
      addonsTotal,
      total: subtotal + addonsTotal,
    };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        totals,
        drawerOpen,
        setDrawerOpen,
        toast,
        showToast,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
