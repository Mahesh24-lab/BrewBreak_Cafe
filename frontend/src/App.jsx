import React, { useState } from 'react';
import { Routes, Route, Navigate, Link } from 'react-router-dom';
import { Lock, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import CustomerHome from './pages/CustomerHome';
import OrderTrackingPage from './pages/OrderTrackingPage';
import ReceptionistDashboard from './pages/ReceptionistDashboard';
import WorkerDashboard from './pages/WorkerDashboard';
import { useAuth } from './context/AuthContext';
import { BrewBreakLogo } from './components/BrandIllustrations';

function InlineStaffLogin({ role }) {
  const { verifyAccessCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isReceptionist = role === 'RECEPTIONIST';

  async function handleSubmit(e) {
    e.preventDefault();
    if (!code.trim()) return;
    setError('');
    setLoading(true);
    try {
      await verifyAccessCode(role, code.trim());
    } catch (err) {
      setError(err.message || 'Invalid access code. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream-primary vintage-sunburst flex items-center justify-center p-4">
      <div className="vintage-card rounded-3xl w-full max-w-md p-6 sm:p-8 space-y-5">
        <div className="flex flex-col items-center text-center">
          <BrewBreakLogo className="w-16 h-16 shadow-md" />
          <p className="mt-3 text-[11px] uppercase tracking-[0.22em] text-caramel font-bold">
            BREW BREAK. • STAFF PORTAL
          </p>
          <h1 className="font-serif text-2xl font-extrabold text-coffee-primary mt-1">
            {isReceptionist ? 'Receptionist Dashboard' : 'Worker Kitchen Display'}
          </h1>
          <p className="text-xs text-choco-dark/75 mt-1">
            Enter your {isReceptionist ? 'receptionist' : 'kitchen worker'} access code to continue
            directly on this dashboard.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-coffee-primary mb-1.5">
              Access Code
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-caramel absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                autoFocus
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter staff passcode..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-vintage-border text-sm text-choco-dark focus:outline-none focus:ring-2 focus:ring-caramel"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-3 text-sm font-semibold flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying...
              </>
            ) : (
              `Unlock ${isReceptionist ? 'Receptionist' : 'Worker'} Dashboard`
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-vintage-border/70 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-coffee-primary hover:text-caramel transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Customer Menu
          </Link>
        </div>
      </div>
    </div>
  );
}

function ProtectedStaffRoute({ role, children }) {
  const { staff, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-cream-primary flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-caramel border-t-choco-dark rounded-full animate-spin mx-auto mb-3" />
          <p className="font-serif text-coffee-primary text-lg">Verifying Brew Break Session...</p>
        </div>
      </div>
    );
  }
  // Keep user on /receptionist or /worker even if unauthenticated instead of redirecting to /
  if (!staff || staff.role !== role) {
    return <InlineStaffLogin role={role} />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      {/* Default public landing page: Customer Dashboard */}
      <Route path="/" element={<CustomerHome />} />
      <Route path="/track" element={<OrderTrackingPage />} />

      {/* Protected Staff Dashboards (stay on route on refresh) */}
      <Route
        path="/receptionist"
        element={
          <ProtectedStaffRoute role="RECEPTIONIST">
            <ReceptionistDashboard />
          </ProtectedStaffRoute>
        }
      />
      <Route
        path="/worker"
        element={
          <ProtectedStaffRoute role="WORKER">
            <WorkerDashboard />
          </ProtectedStaffRoute>
        }
      />

      {/* Fallback to Customer Home */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
