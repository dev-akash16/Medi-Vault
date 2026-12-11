import React from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, CheckCircle2, AlertCircle, X } from 'lucide-react';

/**
 * Bootstrap-inspired floating bottom-right toast with zero layout shift (CLS = 0).
 */
export const showActionToast = ({
  title = 'MediVault Update',
  message,
  variant = 'success',
  timestamp = 'Just now',
}) => {
  const accentMap = {
    success: {
      dot: 'bg-emerald-500',
      badgeText: 'text-emerald-400',
      border: 'border-emerald-500/40',
      Icon: CheckCircle2,
    },
    info: {
      dot: 'bg-cyan-400',
      badgeText: 'text-cyan-400',
      border: 'border-cyan-500/40',
      Icon: ShieldCheck,
    },
    error: {
      dot: 'bg-rose-500',
      badgeText: 'text-rose-400',
      border: 'border-rose-500/40',
      Icon: AlertCircle,
    },
  };

  const theme = accentMap[variant] || accentMap.success;
  const Icon = theme.Icon;

  return toast.custom(
    (t) => (
      <div
        role="alert"
        aria-live="assertive"
        className={`pointer-events-auto w-80 sm:w-96 rounded-2xl bg-[#0F172A] text-slate-100 border ${theme.border} shadow-2xl overflow-hidden transition-opacity duration-150 ${
          t.visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-sm ${theme.dot}`} />
            <Icon className={`w-4 h-4 ${theme.badgeText}`} />
            <strong className="text-xs font-bold tracking-tight text-white">{title}</strong>
          </div>
          <div className="flex items-center gap-2.5">
            <small className="text-[10px] text-slate-400">{timestamp}</small>
            <button
              type="button"
              onClick={() => toast.dismiss(t.id)}
              aria-label="Close notification"
              className="text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="px-3.5 py-2.5 text-xs text-slate-200 leading-relaxed">{message}</div>
      </div>
    ),
    { duration: 3500 }
  );
};
