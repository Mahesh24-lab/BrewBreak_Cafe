import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock, ShieldCheck, ChefHat, AlertCircle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function AccessCodeModal({ role, onClose }) {
  const { verifyAccessCode } = useAuth();
  const navigate = useNavigate();
  const [accessCode, setAccessCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!role) return null;

  const isReceptionist = role === 'RECEPTIONIST';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verifyAccessCode(role, accessCode);
      setAccessCode('');
      onClose();
      navigate(isReceptionist ? '/receptionist' : '/worker');
    } catch (err) {
      setError(err.message || 'Invalid access code.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-choco-dark/65 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.94, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="vintage-card rounded-3xl w-full max-w-md p-6 relative"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-cream-secondary flex items-center justify-center text-coffee-primary"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-12 h-12 rounded-2xl bg-choco-dark text-cream-primary flex items-center justify-center mb-4">
            {isReceptionist ? <ShieldCheck className="w-6 h-6" /> : <ChefHat className="w-6 h-6" />}
          </div>

          <h2 className="font-serif text-2xl font-bold text-coffee-primary">
            {isReceptionist ? 'Receptionist Dashboard' : 'Worker Dashboard'}
          </h2>
          <p className="text-xs text-choco-dark/75 mt-1">
            Enter your authorized Brew Break {isReceptionist ? 'receptionist' : 'kitchen staff'}{' '}
            access code. Verified securely on the server.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                  required
                  autoFocus
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Enter staff access code"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-vintage-border text-sm text-choco-dark focus:outline-none focus:ring-2 focus:ring-caramel"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !accessCode.trim()}
              className="btn-primary w-full py-3 text-sm font-semibold flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                'Unlock Dashboard'
              )}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
