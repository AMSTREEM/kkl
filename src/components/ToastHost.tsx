import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Toaster } from './ui/sonner';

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

/**
 * Bridges FORMA's existing ToastItem state cleanly into standardized Sonner toasts
 * (5s duration, single Undo action, bottom-right desktop / above bottomnav mobile).
 */
export function ToastHost({ toasts, onDismiss }: ToastHostProps) {
  const seenIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const activeIds = new Set(toasts.map((t) => t.id));
    for (const id of seenIdsRef.current) {
      if (!activeIds.has(id)) {
        seenIdsRef.current.delete(id);
      }
    }

    for (const item of toasts) {
      if (seenIdsRef.current.has(item.id)) continue;
      seenIdsRef.current.add(item.id);

      const options = {
        id: item.id,
        duration: 5000,
        onDismiss: () => onDismiss(item.id),
        onAutoClose: () => onDismiss(item.id),
        action:
          item.actionLabel && item.onAction
            ? {
                label: item.actionLabel,
                onClick: () => {
                  item.onAction?.();
                  onDismiss(item.id);
                },
              }
            : undefined,
      };

      if (item.tone === 'positive') {
        toast.success(item.message, options);
      } else if (item.tone === 'danger') {
        toast.error(item.message, options);
      } else {
        toast(item.message, options);
      }
    }
  }, [toasts, onDismiss]);

  return <Toaster />;
}
