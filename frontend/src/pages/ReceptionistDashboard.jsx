import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Receipt,
  Search,
  Plus,
  Edit3,
  MessageSquare,
  RotateCw,
  Package,
  ClipboardList,
  IndianRupee,
  Clock,
  ShieldCheck,
  X,
  Send,
  BellRing,
  ExternalLink,
  Copy,
  Download,
  Check,
} from 'lucide-react';
import { apiRequest, resolveImageUrl } from '../services/api';
import { getSocket, joinStaffRoom } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { BrewBreakLogo } from '../components/BrandIllustrations';
import ReceiptModal from '../components/ReceiptModal';
import ConfirmDialog from '../components/ConfirmDialog';

const QUICK_CUSTOM_NOTES = [
  'Ready in ~10 minutes!',
  'Ready in ~15 minutes!',
  'Please collect at Counter 1.',
  'Freshly brewed for you — see you shortly!',
];

const PRODUCT_CATEGORIES = ['COFFEE', 'SHAKES', 'SANDWICHES', 'STRAWBERRY', 'DESSERTS', 'COMBOS'];

const STATUS_BADGE = {
  ORDER_PLACED: 'bg-amber-100 text-amber-900 border-amber-300',
  PAYMENT_VERIFICATION: 'bg-amber-100 text-amber-900 border-amber-300',
  ORDER_ACCEPTED: 'bg-blue-100 text-blue-900 border-blue-300',
  PREPARING: 'bg-indigo-100 text-indigo-900 border-indigo-300',
  READY_FOR_PICKUP: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  COMPLETED: 'bg-stone-200 text-stone-800 border-stone-300',
  REJECTED: 'bg-red-100 text-red-900 border-red-300',
  CANCELLED: 'bg-red-100 text-red-900 border-red-300',
};

export default function ReceptionistDashboard() {
  const { staff, token, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('ORDERS');
  const [summary, setSummary] = useState({
    total_orders_today: 0,
    pending_orders: 0,
    accepted_orders: 0,
    completed_orders_today: 0,
    total_revenue_today: 0,
  });
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState(null);
  const [sendingActionKey, setSendingActionKey] = useState('');
  const [acceptingId, setAcceptingId] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);
  const [utrDrafts, setUtrDrafts] = useState({});
  const [socketConnected, setSocketConnected] = useState(() => getSocket().connected);
  const hasLoadedOnceRef = useRef(false);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [searching, setSearching] = useState(false);
  const ordersRequestSeqRef = useRef(0);

  // Modals
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [waConfirmOrder, setWaConfirmOrder] = useState(null);
  const [waCustomNote, setWaCustomNote] = useState('');
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [confirmState, setConfirmState] = useState({ open: false });

  // Product Form Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    category: 'COFFEE',
    price: '',
    description: '',
    image_url: '',
    is_available: true,
    imageFile: null,
  });

  function showBanner(type, text, actionUrl = null, actionLabel = '') {
    setBanner({ type, text, actionUrl, actionLabel });
    window.clearTimeout(window.__recepBanner);
    window.__recepBanner = window.setTimeout(() => setBanner(null), 8000);
  }

  const filtersRef = useRef({ search: '', statusFilter: 'ALL', dateFilter: '' });
  useEffect(() => {
    filtersRef.current = { search, statusFilter, dateFilter };
  }, [search, statusFilter, dateFilter]);

  const loadOrdersAndSummary = useCallback(async ({ silent = false, overrides = null } = {}) => {
    const activeFilters = overrides
      ? { ...filtersRef.current, ...overrides }
      : filtersRef.current;
    const { search: s, statusFilter: st, dateFilter: d } = activeFilters;
    const qs = new URLSearchParams();
    if (s.trim()) qs.set('search', s.trim());
    if (st !== 'ALL') qs.set('status', st);
    if (d) qs.set('date', d);

    const summaryQs = d ? `?date=${encodeURIComponent(d)}` : '';

    const seq = ++ordersRequestSeqRef.current;
    try {
      const [sumData, ordData] = await Promise.all([
        apiRequest(`/api/orders/receptionist/summary${summaryQs}`),
        apiRequest(`/api/orders/receptionist?${qs.toString()}`),
      ]);
      // Ignore stale responses from earlier searches/polls
      if (seq !== ordersRequestSeqRef.current) return;
      setSummary(sumData.summary || {});
      setOrders(ordData.orders || []);
      if (!silent) hasLoadedOnceRef.current = true;
    } catch (err) {
      if (seq !== ordersRequestSeqRef.current) return;
      if (!silent) showBanner('error', err.message || 'Failed to load orders.');
      throw err;
    }
  }, []);

  const loadProducts = useCallback(async () => {
    const data = await apiRequest('/api/products?includeInactive=true');
    setProducts(data.products || []);
  }, []);

  const loadNotifications = useCallback(async () => {
    const data = await apiRequest('/api/notifications');
    setNotifications(data.notifications || []);
  }, []);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      if (!hasLoadedOnceRef.current) setLoading(true);
      else setRefreshing(true);
    }
    try {
      await Promise.all([loadOrdersAndSummary({ silent }), loadProducts(), loadNotifications()]);
      hasLoadedOnceRef.current = true;
    } catch (err) {
      if (!silent) showBanner('error', err.message || 'Failed to load dashboard data.');
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [loadOrdersAndSummary, loadProducts, loadNotifications]);

  // Initial load once auth session is ready
  useEffect(() => {
    if (authLoading || !staff) return;
    loadAll({ silent: false });
  }, [authLoading, staff, loadAll]);

  // Reload orders smoothly when filters change (debounced for typing)
  useEffect(() => {
    if (authLoading || !staff) return;
    const nextFilters = { search, statusFilter, dateFilter };
    filtersRef.current = nextFilters;
    const timer = window.setTimeout(() => {
      setSearching(true);
      loadOrdersAndSummary({ silent: true, overrides: nextFilters })
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [authLoading, staff, search, statusFilter, dateFilter, loadOrdersAndSummary]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const nextFilters = { search, statusFilter, dateFilter };
    filtersRef.current = nextFilters;
    setSearching(true);
    loadOrdersAndSummary({ silent: false, overrides: nextFilters })
      .catch(() => {})
      .finally(() => setSearching(false));
  }

  function handleClearFilters() {
    const cleared = { search: '', statusFilter: 'ALL', dateFilter: '' };
    setSearch('');
    setStatusFilter('ALL');
    setDateFilter('');
    filtersRef.current = cleared;
    setSearching(true);
    loadOrdersAndSummary({ silent: false, overrides: cleared })
      .catch(() => {})
      .finally(() => setSearching(false));
  }

  const loadOrdersRef = useRef(loadOrdersAndSummary);
  const loadProductsRef = useRef(loadProducts);
  const loadNotificationsRef = useRef(loadNotifications);
  useEffect(() => {
    loadOrdersRef.current = loadOrdersAndSummary;
    loadProductsRef.current = loadProducts;
    loadNotificationsRef.current = loadNotifications;
  }, [loadOrdersAndSummary, loadProducts, loadNotifications]);

  // Real-time Socket.IO subscription (never tears down on filter keystrokes!)
  useEffect(() => {
    if (authLoading || !staff) return;
    const socket = getSocket();

    const handleConnect = () => {
      setSocketConnected(true);
      joinStaffRoom(token);
      loadOrdersRef.current({ silent: true }).catch(() => {});
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const matchesCurrentFilters = (ord) => {
      const { search: s, statusFilter: st, dateFilter: d } = filtersRef.current;
      if (st !== 'ALL' && ord.order_status !== st) return false;
      if (s.trim()) {
        const needle = s.trim().toLowerCase();
        const hay = `${ord.order_id || ''} ${ord.customer_mobile || ''} ${ord.customer_name || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (d) {
        try {
          const orderDate = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date(ord.created_at));
          if (orderDate !== d) return false;
        } catch (_err) {
          // Ignore date parse error; server refresh will reconcile
        }
      }
      return true;
    };

    const onNewOrder = (newOrder) => {
      if (newOrder?.id && matchesCurrentFilters(newOrder)) {
        setOrders((prev) => {
          if (prev.some((o) => o.id === newOrder.id)) {
            return prev.map((o) => (o.id === newOrder.id ? newOrder : o));
          }
          return [newOrder, ...prev];
        });
      }
      loadOrdersRef.current({ silent: true }).catch(() => {});
    };

    const onOrderUpdated = (updatedOrder) => {
      if (updatedOrder?.id) {
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === updatedOrder.id);
          const matches = matchesCurrentFilters(updatedOrder);
          if (exists && !matches) {
            return prev.filter((o) => o.id !== updatedOrder.id);
          }
          if (exists && matches) {
            return prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
          }
          if (!exists && matches) {
            return [updatedOrder, ...prev];
          }
          return prev;
        });
      }
      loadOrdersRef.current({ silent: true }).catch(() => {});
    };

    const onProductChange = () => {
      loadProductsRef.current().catch(() => {});
    };

    const onNotificationChange = () => {
      loadNotificationsRef.current().catch(() => {});
    };

    if (socket.connected) {
      setSocketConnected(true);
    }
    joinStaffRoom(token);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('order:new', onNewOrder);
    socket.on('order:updated', onOrderUpdated);
    socket.on('product:updated', onProductChange);
    socket.on('notification:updated', onNotificationChange);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('order:new', onNewOrder);
      socket.off('order:updated', onOrderUpdated);
      socket.off('product:updated', onProductChange);
      socket.off('notification:updated', onNotificationChange);
    };
  }, [authLoading, staff, token]);

  // Lightweight 10s silent fallback poll + refresh on focus/visibilitychange
  useEffect(() => {
    if (authLoading || !staff) return;

    const refreshSilently = () => {
      loadOrdersRef.current({ silent: true }).catch(() => {});
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshSilently();
      }
    }, 10000);

    const handleFocus = () => {
      joinStaffRoom(token);
      refreshSilently();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        joinStaffRoom(token);
        refreshSilently();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authLoading, staff, token]);

  async function handleVerifyPayment(order) {
    const draft =
      utrDrafts[order.id] !== undefined
        ? utrDrafts[order.id]
        : order.payment?.transaction_reference || '';
    const cleanUtr = String(draft || '').replace(/\s+/g, '').toUpperCase();

    setVerifyingId(order.id);
    try {
      const data = await apiRequest(`/api/payments/${order.id}/verify`, {
        method: 'PATCH',
        body: {
          status: 'PAID',
          transactionReference: cleanUtr || undefined,
          verifiedAmount: Number(order.total_amount),
        },
      });
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
      }
      showBanner(
        'success',
        `Payment verified (PAID) for ${order.order_id} • ₹${Number(order.total_amount).toFixed(2)}.`
      );
      loadOrdersAndSummary({ silent: true }).catch(() => {});
    } catch (err) {
      showBanner('error', err.message || 'Payment verification failed.');
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleAcceptOrder(order) {
    setAcceptingId(order.id);
    try {
      const data = await apiRequest(`/api/orders/${order.id}/accept`, {
        method: 'PATCH',
        body: {},
      });
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
      }
      const sentViaApi = data.notification?.delivery_status === 'SENT';
      if (sentViaApi) {
        showBanner(
          'success',
          `Order ${order.order_id} accepted & sent to Kitchen! Confirmed WhatsApp message delivered.`
        );
      } else {
        showBanner(
          'success',
          `Order ${order.order_id} accepted & sent to Kitchen! Use "Send Order Confirmed (WhatsApp)" to message the customer (with optional custom note).`,
          data.whatsappUrl || data.notification?.whatsapp_url || null,
          'Send Order Confirmed on WhatsApp'
        );
      }
      loadOrdersAndSummary({ silent: true }).catch(() => {});
      loadNotifications().catch(() => {});
    } catch (err) {
      console.error('[Accept Order Failed]', err);
      showBanner('error', `Could not accept ${order.order_id}: ${err.message}`);
    } finally {
      setAcceptingId(null);
    }
  }

  function openWaConfirmModal(order) {
    setWaConfirmOrder(order);
    setWaCustomNote('');
    setCopiedBanner(false);
  }

  async function handleCopyWaBanner() {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = '/whatsapp-order-confirmed.jpg';
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob || !window.ClipboardItem || !navigator.clipboard?.write) {
        throw new Error('Clipboard image copy not supported in this browser. Use Download instead.');
      }
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      setCopiedBanner(true);
      window.setTimeout(() => setCopiedBanner(false), 3000);
      showBanner('success', 'Confirmation banner copied! Paste (Ctrl+V) it into WhatsApp.');
    } catch (err) {
      showBanner('error', err.message || 'Could not copy image. Click Download Banner instead.');
    }
  }

  async function handleSendReceiptWhatsApp(order, customNote = '') {
    const key = `receipt-${order.id}`;
    setSendingActionKey(key);
    try {
      const data = await apiRequest(`/api/orders/${order.id}/send-receipt`, {
        method: 'POST',
        body: { customNote: customNote.trim() },
      });
      const waUrl = data.whatsappUrl || data.notification?.whatsapp_url;
      setWaConfirmOrder(null);
      setWaCustomNote('');
      if (data.notification?.delivery_status === 'SENT') {
        showBanner(
          'success',
          `Order Confirmed WhatsApp message sent via Cloud API to ${order.customer_mobile}.`
        );
      } else if (waUrl) {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        showBanner(
          'success',
          `Opened WhatsApp with the Order Confirmed message for ${order.order_id} (${order.customer_mobile}).`,
          waUrl,
          'Open WhatsApp'
        );
      } else {
        showBanner('error', data.notification?.error_message || 'Could not prepare WhatsApp message.');
      }
      loadNotifications().catch(() => {});
    } catch (err) {
      showBanner('error', err.message);
    } finally {
      setSendingActionKey('');
    }
  }

  async function handleSendReadyWhatsApp(order) {
    const key = `ready-${order.id}`;
    setSendingActionKey(key);
    try {
      const data = await apiRequest(`/api/orders/${order.id}/send-ready`, { method: 'POST' });
      const waUrl = data.whatsappUrl || data.notification?.whatsapp_url;
      if (data.notification?.delivery_status === 'SENT') {
        showBanner(
          'success',
          `Ready to Pick Up WhatsApp alert sent to ${order.customer_name} (${order.customer_mobile}).`
        );
      } else if (waUrl) {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        showBanner(
          'success',
          `Opened WhatsApp with Ready to Pick Up alert for ${order.order_id} (${order.customer_mobile}).`,
          waUrl,
          'Open WhatsApp'
        );
      } else {
        showBanner('error', data.notification?.error_message || 'Could not prepare WhatsApp alert.');
      }
      loadNotifications().catch(() => {});
    } catch (err) {
      showBanner('error', err.message);
    } finally {
      setSendingActionKey('');
    }
  }

  async function handleRejectOrder(e) {
    e.preventDefault();
    if (!rejectModalOrder) return;
    try {
      await apiRequest(`/api/orders/${rejectModalOrder.id}/reject`, {
        method: 'PATCH',
        body: {
          reason: rejectReason.trim(),
          action: ['ORDER_PLACED', 'PAYMENT_VERIFICATION'].includes(rejectModalOrder.order_status)
            ? 'REJECT'
            : 'CANCEL',
        },
      });
      setRejectModalOrder(null);
      setRejectReason('');
      showBanner('success', `Order ${rejectModalOrder.order_id} updated.`);
      loadOrdersAndSummary();
    } catch (err) {
      showBanner('error', err.message);
    }
  }

  async function handleCompleteOrder(order) {
    try {
      await apiRequest(`/api/orders/${order.id}/kitchen-status`, {
        method: 'PATCH',
        body: { status: 'COMPLETED' },
      });
      showBanner('success', `Order ${order.order_id} marked Completed.`);
      loadOrdersAndSummary();
    } catch (err) {
      showBanner('error', err.message);
    }
  }

  function openNewProductModal() {
    setEditingProduct(null);
    setProdForm({
      name: '',
      category: 'COFFEE',
      price: '',
      description: '',
      image_url: '',
      is_available: true,
      imageFile: null,
    });
    setProductModalOpen(true);
  }

  function openEditProductModal(product) {
    setEditingProduct(product);
    setProdForm({
      name: product.name,
      category: product.category,
      price: String(product.price),
      description: product.description || '',
      image_url: product.image_url || '',
      is_available: product.is_available,
      imageFile: null,
    });
    setProductModalOpen(true);
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append('name', prodForm.name.trim());
      formData.append('category', prodForm.category);
      formData.append('price', prodForm.price);
      formData.append('description', prodForm.description.trim());
      formData.append('is_available', String(prodForm.is_available));
      if (prodForm.imageFile) {
        formData.append('image', prodForm.imageFile);
      } else if (prodForm.image_url.trim()) {
        formData.append('image_url', prodForm.image_url.trim());
      }

      if (editingProduct) {
        await apiRequest(`/api/products/${editingProduct.id}`, {
          method: 'PUT',
          body: formData,
          isFormData: true,
        });
        showBanner('success', `Updated "${prodForm.name}" on the live menu.`);
      } else {
        await apiRequest('/api/products', {
          method: 'POST',
          body: formData,
          isFormData: true,
        });
        showBanner('success', `Added "${prodForm.name}" to the live menu.`);
      }
      setProductModalOpen(false);
      loadProducts();
    } catch (err) {
      showBanner('error', err.message);
    }
  }

  async function toggleStock(product) {
    try {
      await apiRequest(`/api/products/${product.id}/availability`, {
        method: 'PATCH',
        body: { is_available: !product.is_available },
      });
      showBanner(
        'success',
        `"${product.name}" is now ${!product.is_available ? 'In Stock' : 'Out of Stock'}.`
      );
      loadProducts();
    } catch (err) {
      showBanner('error', err.message);
    }
  }

  async function toggleEnabled(product) {
    try {
      await apiRequest(`/api/products/${product.id}/availability`, {
        method: 'PATCH',
        body: { is_active: !product.is_active },
      });
      showBanner(
        'success',
        `"${product.name}" ${!product.is_active ? 'enabled' : 'disabled'} on storefront.`
      );
      loadProducts();
    } catch (err) {
      showBanner('error', err.message);
    }
  }

  async function handleRetryNotification(notifId) {
    try {
      const data = await apiRequest(`/api/notifications/${notifId}/retry`, { method: 'POST' });
      const n = data.notification;
      if (n.delivery_status === 'SENT') {
        showBanner('success', `WhatsApp retry succeeded for ${n.order_id}.`);
      } else {
        showBanner(
          'error',
          `API Retry: ${n.delivery_status} — ${n.error_message || 'Failed'}`,
          data.whatsappUrl || n.whatsapp_url || null,
          'Send Directly via WhatsApp'
        );
      }
      loadNotifications();
    } catch (err) {
      showBanner('error', err.message);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const dateLabel = (() => {
    if (!dateFilter || dateFilter === todayIst) return 'Today';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(`${dateFilter}T00:00:00+05:30`));
    } catch (_err) {
      return dateFilter;
    }
  })();

  const kpis = [
    {
      label: dateLabel === 'Today' ? 'Total Orders Today' : `Total Orders (${dateLabel})`,
      value: summary.total_orders_today || 0,
      icon: ClipboardList,
    },
    {
      label: dateLabel === 'Today' ? 'New / Pending' : `New / Pending (${dateLabel})`,
      value: summary.pending_orders || 0,
      icon: Clock,
    },
    {
      label: dateLabel === 'Today' ? 'In Kitchen / Ready' : `In Kitchen / Ready (${dateLabel})`,
      value: summary.accepted_orders || 0,
      icon: ShieldCheck,
    },
    {
      label: dateLabel === 'Today' ? 'Completed Today' : `Completed (${dateLabel})`,
      value: summary.completed_orders_today || 0,
      icon: CheckCircle2,
    },
    {
      label: dateLabel === 'Today' ? 'Revenue Today' : `Revenue (${dateLabel})`,
      value: `₹${Number(summary.total_revenue_today || 0).toFixed(0)}`,
      icon: IndianRupee,
    },
  ];

  return (
    <div className="min-h-screen bg-cream-primary overflow-x-hidden">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-choco-dark text-cream-primary border-b-2 border-caramel">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrewBreakLogo className="w-9 h-9" />
            <div className="min-w-0">
              <h1 className="font-serif text-base sm:text-lg font-bold leading-none truncate">
                Receptionist Dashboard
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadAll({ silent: false })}
              className="p-2 rounded-full bg-coffee-primary/70 hover:bg-caramel/40 text-cream-primary"
              title="Refresh"
              aria-label="Refresh dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full bg-cream-card text-choco-dark text-xs font-bold hover:bg-cream-secondary"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-6 space-y-5 sm:space-y-6">
        {banner && (
          <div
            className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 shadow-xl rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium border flex flex-col gap-2.5 ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-300 text-red-900'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss notification"
                className="shrink-0 opacity-60 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {banner.actionUrl && (
              <a
                href={banner.actionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EB857] shrink-0 shadow-sm"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {banner.actionLabel || 'Open WhatsApp'}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="vintage-card rounded-2xl p-3.5 sm:p-4">
                <div className="flex items-center justify-between text-caramel mb-1.5">
                  <Icon className="w-4 h-4" />
                </div>
                <p className="font-serif text-xl sm:text-2xl font-extrabold text-coffee-primary">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-choco-dark/75 mt-0.5">{kpi.label}</p>
              </div>
            );
          })}
        </section>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-vintage-border pb-3">
          {[
            { key: 'ORDERS', label: 'Orders Queue', icon: ClipboardList },
            { key: 'PRODUCTS', label: 'Menu & Stock', icon: Package },
            { key: 'NOTIFICATIONS', label: 'WhatsApp Logs', icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-choco-dark text-cream-card shadow'
                    : 'bg-cream-card text-coffee-primary border border-vintage-border hover:bg-cream-secondary'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: ORDERS */}
        {activeTab === 'ORDERS' && (
          <section className="space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="vintage-card rounded-2xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
            >
              <div className="relative sm:col-span-5">
                <Search className="w-4 h-4 text-caramel absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Order ID, mobile, or customer name..."
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-white border border-vintage-border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-caramel"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-choco-dark/50 hover:text-coffee-primary"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="sm:col-span-3 px-3 py-2.5 rounded-xl bg-white border border-vintage-border text-xs sm:text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="ORDER_PLACED">New / Placed</option>
                <option value="ORDER_ACCEPTED">Accepted</option>
                <option value="PREPARING">Preparing</option>
                <option value="READY_FOR_PICKUP">Ready for Pickup</option>
                <option value="COMPLETED">Completed</option>
                <option value="REJECTED">Rejected</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-white border border-vintage-border text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={searching}
                className="sm:col-span-2 btn-primary text-xs sm:text-sm py-2.5 px-4 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Search className={`w-4 h-4 ${searching ? 'animate-pulse' : ''}`} />
                {searching ? 'Searching...' : 'Search'}
              </button>
            </form>

            {(search.trim() || statusFilter !== 'ALL' || dateFilter) && (
              <div className="flex items-center justify-between text-xs text-choco-dark/75 px-1">
                <span>
                  Showing <strong>{orders.length}</strong> matching order
                  {orders.length === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="font-semibold text-coffee-primary underline hover:text-caramel"
                >
                  Clear filters
                </button>
              </div>
            )}

            {loading && !hasLoadedOnceRef.current ? (
              <div className="vintage-card rounded-2xl p-10 text-center">
                <div className="w-8 h-8 border-4 border-caramel border-t-choco-dark rounded-full animate-spin mx-auto mb-3" />
                <p className="font-serif text-lg text-coffee-primary">Loading orders...</p>
              </div>
            ) : orders.length === 0 ? (
              <div className="vintage-card rounded-2xl p-10 text-center space-y-2">
                <p className="font-serif text-xl text-coffee-primary">No orders found</p>
                <p className="text-xs text-choco-dark/70">
                  {search.trim() || statusFilter !== 'ALL' || dateFilter
                    ? 'No orders matched your current search or filters.'
                    : 'New customer orders will appear here automatically in real time.'}
                </p>
                {(search.trim() || statusFilter !== 'ALL' || dateFilter) && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="btn-secondary text-xs px-4 py-2 mt-2"
                  >
                    Clear search &amp; filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => {
                  const isIncoming = ['ORDER_PLACED', 'PAYMENT_VERIFICATION'].includes(
                    order.order_status
                  );
                  const isAcceptedOrActive = [
                    'ORDER_ACCEPTED',
                    'PREPARING',
                    'READY_FOR_PICKUP',
                  ].includes(order.order_status);
                  const canSendReady = ['PREPARING', 'READY_FOR_PICKUP'].includes(
                    order.order_status
                  );

                  return (
                    <div
                      key={order.id}
                      className="vintage-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-extrabold text-sm text-coffee-primary bg-cream-secondary px-2.5 py-0.5 rounded-lg border border-vintage-border">
                            {order.order_id}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                              STATUS_BADGE[order.order_status] || 'bg-cream-secondary'
                            }`}
                          >
                            {order.order_status === 'PAYMENT_VERIFICATION'
                              ? 'ORDER PLACED'
                              : order.order_status.replace(/_/g, ' ')}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              order.payment_status === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-cream-secondary text-coffee-primary border border-vintage-border'
                            }`}
                          >
                            {order.payment_method}
                            {order.payment_status === 'PAID' ? ' • PAID' : ''}
                          </span>
                          <span className="text-[11px] text-choco-dark/60">
                            {new Date(order.created_at).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <div className="text-xs sm:text-sm text-choco-dark">
                          <strong>{order.customer_name}</strong> • {order.customer_mobile}
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-xs min-w-0">
                          {(order.items || []).map((item) => (
                            <span
                              key={item.id}
                              className="bg-white border border-vintage-border px-2.5 py-1 rounded-xl text-choco-dark max-w-full break-words"
                            >
                              {item.product_name} × {item.quantity}
                              {Array.isArray(item.addons_json) && item.addons_json.length > 0 && (
                                <span className="text-caramel">
                                  {' '}
                                  (+{item.addons_json.map((a) => a.name).join(', ')})
                                </span>
                              )}
                            </span>
                          ))}
                        </div>

                        {/* UPI UTR Verification Panel (for pending UPI orders) */}
                        {order.payment_method === 'UPI' &&
                          order.payment_status !== 'PAID' &&
                          !['REJECTED', 'CANCELLED'].includes(order.order_status) && (
                            <div className="mt-2 bg-amber-50 border border-amber-300 rounded-2xl p-3 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-amber-950">
                                  Expected: ₹{Number(order.total_amount).toFixed(2)} — Confirm credit
                                  on Paytm for Business app / Soundbox first
                                </span>
                                {order.payment?.transaction_reference && (
                                  <span className="font-mono font-bold text-[11px] bg-white border border-amber-300 text-coffee-primary px-2 py-0.5 rounded-full">
                                    Customer UTR: {order.payment.transaction_reference}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={
                                    utrDrafts[order.id] !== undefined
                                      ? utrDrafts[order.id]
                                      : order.payment?.transaction_reference || ''
                                  }
                                  onChange={(e) =>
                                    setUtrDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value.toUpperCase(),
                                    }))
                                  }
                                  placeholder="Enter verified 12-digit UTR..."
                                  className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-caramel"
                                />
                                <button
                                  type="button"
                                  disabled={verifyingId === order.id}
                                  onClick={() => handleVerifyPayment(order)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-coffee-primary text-cream-card text-xs font-bold hover:bg-choco-dark disabled:opacity-60 shrink-0"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {verifyingId === order.id ? 'Verifying...' : 'Verify Payment (PAID)'}
                                </button>
                              </div>
                            </div>
                          )}
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 border-t lg:border-t-0 pt-3 lg:pt-0 border-vintage-border/70">
                        <p className="font-serif text-xl font-extrabold text-coffee-primary">
                          ₹{Number(order.total_amount).toFixed(2)}
                        </p>

                        <div className="flex flex-wrap gap-2">
                          {/* Direct Accept Button — No Payment Verification Gate */}
                          {isIncoming && (
                            <button
                              type="button"
                              disabled={acceptingId === order.id}
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: `Accept Order ${order.order_id}?`,
                                  message:
                                    'This confirms the order, sends it straight to the Worker Kitchen Display, and prepares the "Your order is confirmed" WhatsApp message (no receipt sent on WhatsApp).',
                                  confirmLabel: 'Accept Order',
                                  onConfirm: () => {
                                    setConfirmState({ open: false });
                                    handleAcceptOrder(order);
                                  },
                                })
                              }
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 shadow-sm active:scale-95 disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {acceptingId === order.id ? 'Accepting...' : 'Accept Order'}
                            </button>
                          )}

                          {/* WhatsApp #1: Send Order Confirmed (with optional custom note) */}
                          {isAcceptedOrActive && (
                            <button
                              type="button"
                              disabled={sendingActionKey === `receipt-${order.id}`}
                              onClick={() => openWaConfirmModal(order)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EB857] shadow-sm active:scale-95 disabled:opacity-60"
                              title="Send Order Confirmed & optional custom message to customer on WhatsApp"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {sendingActionKey === `receipt-${order.id}`
                                ? 'Sending...'
                                : 'Send Order Confirmed (WhatsApp)'}
                            </button>
                          )}

                          {/* WhatsApp #2: Send Ready to Pick Up (when PREPARING or READY_FOR_PICKUP) */}
                          {canSendReady && (
                            <button
                              type="button"
                              disabled={sendingActionKey === `ready-${order.id}`}
                              onClick={() => handleSendReadyWhatsApp(order)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-coffee-primary text-cream-card text-xs font-bold hover:bg-choco-dark shadow-sm active:scale-95 disabled:opacity-60"
                              title="Notify customer on WhatsApp that their order is ready to pick up at the counter"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                              {sendingActionKey === `ready-${order.id}`
                                ? 'Sending...'
                                : 'Send Ready to Pick Up (WhatsApp)'}
                            </button>
                          )}

                          {order.order_status === 'READY_FOR_PICKUP' && (
                            <button
                              type="button"
                              onClick={() => handleCompleteOrder(order)}
                              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-full bg-choco-dark text-cream-card text-xs font-semibold hover:bg-coffee-primary"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Complete
                            </button>
                          )}

                          {!['COMPLETED', 'REJECTED', 'CANCELLED'].includes(order.order_status) && (
                            <button
                              type="button"
                              onClick={() => {
                                setRejectModalOrder(order);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {isIncoming ? 'Reject' : 'Cancel'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setReceiptOrder(order)}
                            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-full bg-cream-secondary border border-vintage-border text-coffee-primary text-xs font-semibold hover:bg-vintage-border/40"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            Receipt
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: PRODUCT MANAGEMENT */}
        {activeTab === 'PRODUCTS' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-coffee-primary">
                Live Menu &amp; Stock Control ({products.length} items)
              </h2>
              <button
                type="button"
                onClick={openNewProductModal}
                className="btn-primary text-xs sm:text-sm inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="vintage-card rounded-2xl p-4 flex gap-3.5 items-start"
                >
                  <img
                    src={resolveImageUrl(product.image_url)}
                    alt={product.name}
                    className="w-16 h-16 rounded-xl object-cover border border-vintage-border shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif font-bold text-sm text-coffee-primary truncate">
                        {product.name}
                      </h3>
                      <span className="font-bold text-sm text-choco-dark shrink-0">
                        ₹{Number(product.price).toFixed(0)}
                      </span>
                    </div>
                    <p className="text-[11px] text-caramel font-semibold">{product.category}</p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleStock(product)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                          product.is_available
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {product.is_available ? 'In Stock' : 'Out of Stock'}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleEnabled(product)}
                        className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-cream-secondary text-coffee-primary border border-vintage-border"
                      >
                        {product.is_active ? 'Visible' : 'Hidden'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditProductModal(product)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-vintage-border text-choco-dark hover:bg-cream-secondary"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: WHATSAPP NOTIFICATIONS */}
        {activeTab === 'NOTIFICATIONS' && (
          <section className="space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-coffee-primary">
              WhatsApp Business Notification Log
            </h2>
            {notifications.length === 0 ? (
              <div className="vintage-card rounded-2xl p-10 text-center text-sm text-choco-dark/70">
                No WhatsApp notifications dispatched yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="vintage-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-coffee-primary">{n.order_id}</span>
                      <span className="font-semibold text-choco-dark">
                        {n.message_type.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          n.delivery_status === 'SENT'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {n.delivery_status}
                      </span>
                      <span className="text-choco-dark/60">{n.mobile_number}</span>
                    </div>
                    {n.error_message && (
                      <p className="text-red-700 text-[11px] break-words">{n.error_message}</p>
                    )}
                    <p className="text-[11px] text-choco-dark/60">
                      Retries: {n.retry_count} •{' '}
                      {new Date(n.created_at).toLocaleString('en-IN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {n.whatsapp_url && (
                      <a
                        href={n.whatsapp_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EB857]"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Open in WhatsApp
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {n.delivery_status !== 'SENT' && (
                      <button
                        type="button"
                        onClick={() => handleRetryNotification(n.id)}
                        className="btn-primary text-xs px-3.5 py-2 inline-flex items-center gap-1.5"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        Retry API
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        )}
      </main>

      {/* WhatsApp Order Confirmed Modal (Banner + EatSure-style Confirmation Message) */}
      {waConfirmOrder && (
        <div
          className="fixed inset-0 z-50 bg-choco-dark/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setWaConfirmOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="vintage-card rounded-3xl w-full max-w-md p-5 sm:p-6 space-y-4 relative my-6"
          >
            <button
              type="button"
              onClick={() => setWaConfirmOrder(null)}
              aria-label="Close WhatsApp modal"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-cream-secondary flex items-center justify-center text-coffee-primary"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-[#1EB857]">
                WhatsApp Message #1
              </p>
              <h3 className="font-serif text-xl font-bold text-coffee-primary mt-0.5">
                Send Order Confirmed — {waConfirmOrder.order_id}
              </h3>
              <p className="text-xs text-choco-dark/75 mt-1">
                To: <strong>{waConfirmOrder.customer_name}</strong> ({waConfirmOrder.customer_mobile})
              </p>
            </div>

            {/* WhatsApp-style card preview with banner image + caption */}
            <div className="bg-[#111B21] rounded-2xl overflow-hidden shadow-md border border-choco-dark/20">
              <img
                src="/whatsapp-order-confirmed.jpg"
                alt="Thank you for your Brew Break order"
                className="w-full h-auto block"
              />
              <div className="p-3.5 text-xs text-[#E9EDEF] leading-relaxed space-y-2">
                <p>
                  Thanks, <strong className="capitalize">{waConfirmOrder.customer_name}</strong>!
                  Your order: <strong>{waConfirmOrder.order_id}</strong> is{' '}
                  <strong>CONFIRMED</strong> and our team is preparing your order. You can track
                  your order status on the Brew Break website.
                </p>
                {waCustomNote.trim() && (
                  <p className="pt-1.5 border-t border-white/15 text-[#D1F4CC]">
                    Note from Reception: {waCustomNote.trim()}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWaBanner}
                className="btn-secondary flex-1 text-xs py-2 inline-flex items-center justify-center gap-1.5 font-semibold"
              >
                {copiedBanner ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied Banner!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Banner Image
                  </>
                )}
              </button>
              <a
                href="/whatsapp-order-confirmed.jpg"
                download="BrewBreak-Order-Confirmed.jpg"
                className="btn-secondary flex-1 text-xs py-2 inline-flex items-center justify-center gap-1.5 font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download Banner
              </a>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-1">
                Optional Custom Message / Note
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={waCustomNote}
                onChange={(e) => setWaCustomNote(e.target.value)}
                placeholder="Leave blank to send default message, or add a note (e.g., Ready in ~10 minutes)..."
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-vintage-border text-sm"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_CUSTOM_NOTES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWaCustomNote(preset)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-cream-secondary border border-vintage-border text-coffee-primary hover:bg-vintage-border/40"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                disabled={sendingActionKey === `receipt-${waConfirmOrder.id}`}
                onClick={() => handleSendReceiptWhatsApp(waConfirmOrder, '')}
                className="btn-secondary flex-1 text-xs py-2.5 font-semibold disabled:opacity-60"
              >
                Send Default Only
              </button>
              <button
                type="button"
                disabled={sendingActionKey === `receipt-${waConfirmOrder.id}`}
                onClick={() => handleSendReceiptWhatsApp(waConfirmOrder, waCustomNote)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#25D366] text-white py-2.5 text-xs font-bold hover:bg-[#1EB857] disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingActionKey === `receipt-${waConfirmOrder.id}`
                  ? 'Sending...'
                  : waCustomNote.trim()
                  ? 'Send with Custom Note'
                  : 'Send Order Confirmed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject / Cancel Modal */}
      {rejectModalOrder && (
        <div
          className="fixed inset-0 z-50 bg-choco-dark/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRejectModalOrder(null)}
        >
          <form
            onSubmit={handleRejectOrder}
            onClick={(e) => e.stopPropagation()}
            className="vintage-card rounded-3xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="font-serif text-xl font-bold text-red-800">
              Cancel / Reject Order {rejectModalOrder.order_id}
            </h3>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-1">
                Reason (Required) *
              </label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Customer requested cancellation / Ingredient unavailable"
                className="w-full px-3.5 py-2 rounded-xl bg-white border border-vintage-border text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="btn-secondary flex-1 text-xs"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 bg-red-700 text-white rounded-full py-2.5 text-xs font-bold hover:bg-red-800"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-choco-dark/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setProductModalOpen(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="vintage-card rounded-3xl w-full max-w-md p-6 space-y-3.5 my-6 relative"
          >
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-cream-secondary flex items-center justify-center text-coffee-primary"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="font-serif text-xl font-bold text-coffee-primary">
              {editingProduct ? 'Edit Product' : 'Add New Product'}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-coffee-primary mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-vintage-border text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-coffee-primary mb-1">
                  Category *
                </label>
                <select
                  value={prodForm.category}
                  onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-vintage-border text-sm"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-coffee-primary mb-1">
                  Price (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={prodForm.price}
                  onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-vintage-border text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-coffee-primary mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-white border border-vintage-border text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-coffee-primary mb-1">
                Image URL (or upload file below)
              </label>
              <input
                type="url"
                value={prodForm.image_url}
                onChange={(e) => setProdForm({ ...prodForm, image_url: e.target.value })}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl bg-white border border-vintage-border text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-coffee-primary mb-1">
                Upload Product Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setProdForm({ ...prodForm, imageFile: e.target.files?.[0] || null })
                }
                className="text-xs text-choco-dark"
              />
            </div>

            <button type="submit" className="btn-primary w-full py-2.5 text-sm">
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </form>
        </div>
      )}

      <ReceiptModal
        order={receiptOrder}
        onClose={() => setReceiptOrder(null)}
        onNotificationSent={() => loadNotifications()}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState({ open: false })}
      />
    </div>
  );
}
