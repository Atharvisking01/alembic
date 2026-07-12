import React from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';
import { useToastStore } from '../store/toastStore';

export default function ToastContainer() {
  const toasts = useToastStore((state) => state.toasts);
  const removeToast = useToastStore((state) => state.removeToast);

  if (toasts.length === 0) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-500 shrink-0" />,
  };

  const styleMap = {
    success: 'border-emerald-100 bg-emerald-50/90 text-emerald-900',
    error: 'border-rose-100 bg-rose-50/90 text-rose-900',
    warning: 'border-amber-100 bg-amber-50/90 text-amber-900',
    info: 'border-blue-100 bg-blue-50/90 text-blue-900',
  };

  return (
    <div className="fixed top-5 right-5 z-55 flex flex-col gap-2 max-w-sm w-full pointer-events-none" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start gap-3 p-4 rounded-xl border shadow-lg pointer-events-auto backdrop-blur-sm transition-all duration-200 animate-in slide-in-from-top-4 ${styleMap[toast.type]}`}
        >
          {iconMap[toast.type]}
          <div className="flex-1 text-sm font-medium">{toast.message}</div>
          <button
            onClick={() => removeToast(toast.id)}
            className="text-slate-400 hover:text-slate-600 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
