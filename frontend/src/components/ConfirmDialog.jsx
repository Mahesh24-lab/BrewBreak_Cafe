import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-choco-dark/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="vintage-card rounded-3xl w-full max-w-sm p-6 text-center"
      >
        <div
          className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center mb-3 ${
            danger ? 'bg-red-100 text-red-700' : 'bg-cream-secondary text-coffee-primary'
          }`}
        >
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h3 className="font-serif text-xl font-bold text-coffee-primary">{title}</h3>
        <p className="text-xs text-choco-dark/80 mt-2 leading-relaxed">{message}</p>

        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onCancel} className="btn-secondary flex-1 text-xs py-2.5">
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 text-xs font-semibold py-2.5 rounded-full text-white transition-all ${
              danger
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-choco-dark hover:bg-coffee-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
