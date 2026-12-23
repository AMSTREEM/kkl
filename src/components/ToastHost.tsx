import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { MOTION_SPRING } from './MotionPrimitives';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'neutral' | 'positive' | 'danger';
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastHostProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastHost({ toasts, onDismiss }: ToastHostProps) {
  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-4 sm:top-auto sm:bottom-20 sm:right-6 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-[calc(100vw-3rem)] pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={MOTION_SPRING}
            role={t.tone === 'danger' ? 'alert' : 'status'}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 bg-surface border border-rule-strong rounded-full shadow-lg text-sm text-ink"
          >
            <span className="font-medium truncate">{t.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    onDismiss(t.id);
                  }}
                  className="text-xs font-medium text-ink underline underline-offset-2 whitespace-nowrap cursor-pointer"
                >
                  {t.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-full text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
