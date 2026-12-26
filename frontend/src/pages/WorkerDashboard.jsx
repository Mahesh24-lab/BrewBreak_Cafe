import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChefHat,
  Flame,
  BellRing,
  CheckCircle2,
  Clock,
  LogOut,
  RefreshCw,
  MessageSquareText,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { getSocket, joinStaffRoom } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { BrewBreakLogo } from '../components/BrandIllustrations';

const STATUS_SORT_ORDER = {
  ORDER_ACCEPTED: 1,
  PREPARING: 2,
  READY_FOR_PICKUP: 3,
  COMPLETED: 4,
};

function sortKitchenOrders(list) {
  return [...list].sort((a, b) => {
    const rankA = STATUS_SORT_ORDER[a.order_status] || 99;
    const rankB = STATUS_SORT_ORDER[b.order_status] || 99;
    if (rankA !== rankB) return rankA - rankB;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });
}

function isSameKolkataDate(dateValue) {
  if (!dateValue) return false;
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(new Date(dateValue)) === fmt.format(new Date());
  } catch (_err) {
    return true;
  }
}

export default function WorkerDashboard() {
  const { staff, token, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [banner, setBanner] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [socketConnected, setSocketConnected] = useState(() => getSocket().connected);
  const hasLoadedOnceRef = useRef(false);

  function showBanner(type, text) {
    setBanner({ type, text });
    window.clearTimeout(window.__workerBanner);
    window.__workerBanner = window.setTimeout(() => setBanner(null), 5000);
  }

  const loadKitchenOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      if (!hasLoadedOnceRef.current) setLoading(true);
      else setRefreshing(true);
    }
    try {
      const data = await apiRequest('/api/orders/worker');
      setOrders(sortKitchenOrders(data.orders || []));
      setLoadError('');
      hasLoadedOnceRef.current = true;
    } catch (err) {
      const msg = err.message || 'Unable to load kitchen orders. Please check your connection.';
      setLoadError(msg);
      if (!silent) {
        showBanner('error', msg);
      }
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  const loadKitchenOrdersRef = useRef(loadKitchenOrders);
  useEffect(() => {
    loadKitchenOrdersRef.current = loadKitchenOrders;
  }, [loadKitchenOrders]);

  // Wait until auth token/session is hydrated before fetching kitchen orders
  useEffect(() => {
    if (authLoading || !staff) return;
    loadKitchenOrders({ silent: false });
  }, [authLoading, staff, token, loadKitchenOrders]);

  // Real-time Socket.IO subscription with connect/reconnect rejoin & instant state updates
  useEffect(() => {
    if (authLoading || !staff) return;
    const socket = getSocket();

    const handleConnect = () => {
      setSocketConnected(true);
      joinStaffRoom(token);
      loadKitchenOrdersRef.current({ silent: true });
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const upsertWorkerOrder = (incoming) => {
      if (!incoming || !incoming.id) {
        loadKitchenOrdersRef.current({ silent: true });
        return;
      }

      setOrders((prev) => {
        const shouldKeep =
          ['ORDER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(incoming.order_status) ||
          (incoming.order_status === 'COMPLETED' &&
            isSameKolkataDate(incoming.updated_at || incoming.created_at));

        if (!shouldKeep) {
          return prev.filter((o) => o.id !== incoming.id);
        }

        const sanitized = {
          id: incoming.id,
          order_id: incoming.order_id,
          customer_name: incoming.customer_name,
          special_instructions: incoming.special_instructions,
          order_status: incoming.order_status,
          assigned_worker: incoming.assigned_worker,
          created_at: incoming.created_at,
          updated_at: incoming.updated_at,
          items: incoming.items || [],
        };

        const exists = prev.some((o) => o.id === sanitized.id);
        const next = exists
          ? prev.map((o) => (o.id === sanitized.id ? { ...o, ...sanitized } : o))
          : [...prev, sanitized];
        return sortKitchenOrders(next);
      });
      setLoadError('');
      // Silently reconcile with DB in background (no spinner/flicker)
      loadKitchenOrdersRef.current({ silent: true });
    };

    // Join immediately on mount AND on every reconnect
    if (socket.connected) {
      setSocketConnected(true);
      joinStaffRoom(token);
    } else {
      joinStaffRoom(token);
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('order:new', upsertWorkerOrder);
    socket.on('order:updated', upsertWorkerOrder);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('order:new', upsertWorkerOrder);
      socket.off('order:updated', upsertWorkerOrder);
    };
  }, [authLoading, staff, token]);

  // Lightweight 10s silent fallback poll + refresh on window focus / tab visibility
  useEffect(() => {
    if (authLoading || !staff) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadKitchenOrdersRef.current({ silent: true });
      }
    }, 10000);

    const handleFocus = () => {
      joinStaffRoom(token);
      loadKitchenOrdersRef.current({ silent: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        joinStaffRoom(token);
        loadKitchenOrdersRef.current({ silent: true });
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

  async function advanceOrder(order, nextStatus) {
    setUpdatingId(order.id);
    try {
      const data = await apiRequest(`/api/orders/${order.id}/kitchen-status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      if (data.order) {
        setOrders((prev) =>
          sortKitchenOrders(
            prev.map((o) =>
              o.id === data.order.id
                ? {
                    ...o,
                    order_status: data.order.order_status,
                    assigned_worker: data.order.assigned_worker,
                    updated_at: data.order.updated_at,
                  }
                : o
            )
          )
        );
      }
      const waNote =
        nextStatus === 'READY_FOR_PICKUP' && data.notification
          ? data.notification.delivery_status === 'SENT'
            ? ' WhatsApp ready alert sent!'
            : ' Receptionist can also send the ready alert on WhatsApp.'
          : '';
      showBanner(
        'success',
        `Order ${order.order_id} updated to ${nextStatus.replace(/_/g, ' ')}.${waNote}`
      );
      loadKitchenOrders({ silent: true });
    } catch (err) {
      showBanner('error', err.message);
    } finally {
      setUpdatingId(null);
    }
  }

  const stats = useMemo(() => {
    const newOrders = orders.filter((o) => o.order_status === 'ORDER_ACCEPTED').length;
    const preparing = orders.filter((o) => o.order_status === 'PREPARING').length;
    const ready = orders.filter((o) => o.order_status === 'READY_FOR_PICKUP').length;
    const completed = orders.filter((o) => o.order_status === 'COMPLETED').length;
    return {
      newOrders,
      toPrepare: newOrders + preparing,
      preparing,
      ready,
      completed,
    };
  }, [orders]);

  const activeKitchenOrders = useMemo(
    () => orders.filter((o) => o.order_status !== 'COMPLETED'),
    [orders]
  );

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-cream-primary overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-choco-dark text-cream-primary border-b-2 border-caramel">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrewBreakLogo className="w-9 h-9" />
            <div className="min-w-0">
              <h1 className="font-serif text-base sm:text-lg font-bold leading-none truncate">
                Worker Kitchen Display
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadKitchenOrders({ silent: false })}
              className="p-2 rounded-full bg-coffee-primary/70 hover:bg-caramel/40 text-cream-primary"
              title="Refresh Queue"
              aria-label="Refresh kitchen queue"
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
        {loadError && (
          <div className="rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium border bg-red-50 border-red-300 text-red-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-700" />
              <span>Failed to load kitchen queue: {loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadKitchenOrders({ silent: false })}
              className="px-3 py-1 rounded-full bg-red-700 text-white text-xs font-bold hover:bg-red-800"
            >
              Retry Now
            </button>
          </div>
        )}

        {banner && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium border ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* 5 Overview KPI Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'New Orders', value: stats.newOrders, icon: Clock },
            { label: 'Orders to Prepare', value: stats.toPrepare, icon: ChefHat },
            { label: 'Currently Preparing', value: stats.preparing, icon: Flame },
            { label: 'Ready for Pickup', value: stats.ready, icon: BellRing },
            { label: 'Completed Today', value: stats.completed, icon: CheckCircle2 },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="vintage-card rounded-2xl p-3.5 sm:p-4">
                <Icon className="w-4 h-4 text-caramel mb-1.5" />
                <p className="font-serif text-xl sm:text-2xl font-extrabold text-coffee-primary">
                  {card.value}
                </p>
                <p className="text-[11px] text-choco-dark/75">{card.label}</p>
              </div>
            );
          })}
        </section>

        {/* Active Kitchen Order Cards */}
        <section>
          <h2 className="font-serif text-lg sm:text-xl font-bold text-coffee-primary mb-4">
            Active Kitchen Queue ({activeKitchenOrders.length})
          </h2>

          {loading && !hasLoadedOnceRef.current ? (
            <div className="vintage-card rounded-3xl p-10 sm:p-12 text-center">
              <div className="w-8 h-8 border-4 border-caramel border-t-choco-dark rounded-full animate-spin mx-auto mb-3" />
              <p className="font-serif text-lg font-bold text-coffee-primary">
                Loading kitchen orders...
              </p>
            </div>
          ) : activeKitchenOrders.length === 0 ? (
            <div className="vintage-card rounded-3xl p-10 sm:p-12 text-center">
              <ChefHat className="w-10 h-10 text-caramel mx-auto mb-3" />
              <p className="font-serif text-xl font-bold text-coffee-primary">
                All caught up in the kitchen!
              </p>
              <p className="text-xs text-choco-dark/70 mt-1">
                Receptionist-accepted orders will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {activeKitchenOrders.map((order) => {
                const isAccepted = order.order_status === 'ORDER_ACCEPTED';
                const isPreparing = order.order_status === 'PREPARING';
                const isReady = order.order_status === 'READY_FOR_PICKUP';

                return (
                  <article
                    key={order.id}
                    className={`vintage-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between border-2 ${
                      isReady
                        ? 'border-emerald-500'
                        : isPreparing
                        ? 'border-caramel'
                        : 'border-coffee-primary/40'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-sm sm:text-base text-coffee-primary bg-cream-secondary px-3 py-1 rounded-xl border border-vintage-border">
                          {order.order_id}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                            isReady
                              ? 'bg-emerald-100 text-emerald-900'
                              : isPreparing
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {order.order_status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-choco-dark/80 gap-2">
                        <span className="font-semibold text-coffee-primary truncate">
                          Customer: {order.customer_name}
                        </span>
                        <span className="shrink-0">
                          {new Date(order.created_at).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      {/* Items List */}
                      <div className="bg-white border border-vintage-border rounded-2xl p-3 space-y-2">
                        {(order.items || []).map((item) => (
                          <div key={item.id} className="text-sm">
                            <div className="flex justify-between items-center gap-2 font-bold text-choco-dark">
                              <span>{item.product_name}</span>
                              <span className="bg-choco-dark text-cream-card text-xs px-2 py-0.5 rounded-full shrink-0">
                                × {item.quantity}
                              </span>
                            </div>
                            {Array.isArray(item.addons_json) && item.addons_json.length > 0 && (
                              <p className="text-xs text-caramel font-medium mt-0.5">
                                Add-ons: {item.addons_json.map((a) => a.name).join(', ')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {order.special_instructions && (
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-xs text-amber-950 flex items-start gap-2">
                          <MessageSquareText className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                          <span>
                            <strong>Note:</strong> {order.special_instructions}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Preparation Workflow Buttons */}
                    <div className="mt-5 pt-3 border-t border-vintage-border">
                      {isAccepted && (
                        <button
                          type="button"
                          disabled={updatingId === order.id}
                          onClick={() => advanceOrder(order, 'PREPARING')}
                          className="btn-primary w-full py-3 text-sm font-bold flex items-center justify-center gap-2"
                        >
                          <Flame className="w-4 h-4" />
                          Start Preparing
                        </button>
                      )}

                      {isPreparing && (
                        <button
                          type="button"
                          disabled={updatingId === order.id}
                          onClick={() => advanceOrder(order, 'READY_FOR_PICKUP')}
                          className="w-full py-3 rounded-full bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 transition-all flex items-center justify-center gap-2"
                        >
                          <BellRing className="w-4 h-4" />
                          Mark as Ready for Pickup
                        </button>
                      )}

                      {isReady && (
                        <button
                          type="button"
                          disabled={updatingId === order.id}
                          onClick={() => advanceOrder(order, 'COMPLETED')}
                          className="btn-secondary w-full py-3 text-sm font-bold flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          Mark as Completed / Handed Over
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
