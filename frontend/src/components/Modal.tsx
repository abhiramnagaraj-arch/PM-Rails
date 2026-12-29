import { useEffect, type ReactNode } from 'react';
import { X, AlertTriangle } from 'lucide-react';

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={`tile relative w-full ${maxWidth} animate-pop overflow-hidden shadow-elevated dark:shadow-elevated-dark`}
      >
        <div className="flex items-center justify-between border-b border-[#E6E4DE] px-6 py-4 dark:border-[#26262B]">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#18181B] dark:text-[#F4F4F5]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Delete',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <p className="text-sm leading-relaxed text-[#5C5A55] dark:text-zinc-300">{message}</p>
      </div>
      <div className="mt-6 flex items-center justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-ghost" disabled={loading}>
          Cancel
        </button>
        <button type="button" onClick={onConfirm} className="btn-danger" disabled={loading}>
          {loading ? 'Working...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
