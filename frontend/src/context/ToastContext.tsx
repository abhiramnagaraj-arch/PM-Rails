import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X, RotateCcw } from 'lucide-react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  showToast: (
    message: string,
    variant?: ToastVariant,
    options?: { actionLabel?: string; onAction?: () => void; durationMs?: number },
  ) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
let toastSeq = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      variant: ToastVariant = 'info',
      options?: { actionLabel?: string; onAction?: () => void; durationMs?: number },
    ) => {
      const id = toastSeq++;
      const duration = options?.durationMs ?? (options?.onAction ? 5200 : 2800);
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, message, variant, actionLabel: options?.actionLabel, onAction: options?.onAction },
      ]);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto animate-rise flex items-center gap-2.5 rounded-2xl border border-slate-700/80 bg-[#12151E] px-4 py-2.5 text-xs font-medium text-white shadow-elevated-dark dark:border-slate-600/60"
          >
            {toast.variant === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
            {toast.variant === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />}
            {toast.variant === 'info' && <Info className="h-4 w-4 shrink-0 text-teal-300" />}
            <span className="flex-1 truncate">{toast.message}</span>
            {toast.onAction && toast.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  dismiss(toast.id);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
              >
                <RotateCcw className="h-3 w-3" />
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
              className="rounded-md p-0.5 text-slate-400 transition hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
