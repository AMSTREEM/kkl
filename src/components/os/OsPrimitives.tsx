import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, CloudOff, Keyboard, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { CollectionPageState, FailedOp, SaveState } from '../../types/os';
import { MOTION_EASE } from '../MotionPrimitives';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: MOTION_EASE }}
      className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6"
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted mb-1">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-3xl md:text-[2.4rem] font-semibold tracking-[-0.04em] leading-[1.02] text-ink">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-ink-secondary max-w-[60ch] leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </motion.div>
  );
}

export function MiniRing({
  percent,
  size = 56,
  stroke = 5,
  inverted = false,
  label,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  inverted?: boolean;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (safe / 100) * circ;
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={inverted ? 'var(--forma-invert-rule)' : 'var(--forma-surface-muted)'}
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={inverted ? 'var(--forma-invert-ink)' : 'var(--forma-accent)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: 'spring', stiffness: 220, damping: 28, mass: 0.7 }}
        />
      </svg>
      <span
        className={cn(
          'absolute font-mono text-[11px] font-medium tabular-nums',
          inverted ? 'text-invert-ink' : 'text-ink'
        )}
      >
        {label ?? `${Math.round(safe)}%`}
      </span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[26px] border border-dashed border-rule-strong bg-surface-elevated p-8 text-center">
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      <p className="mt-1.5 text-xs text-ink-muted max-w-sm mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadMoreBar({
  label,
  loadedCount,
  pageState,
  onLoadMore,
}: {
  label: string;
  loadedCount: number;
  pageState: CollectionPageState;
  onLoadMore: () => void;
}) {
  if (!pageState.hasMore && !pageState.error) return null;
  return (
    <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-rule bg-surface px-4 py-3">
      <p className="text-xs font-mono text-ink-muted">
        Showing {loadedCount} {label}
        {pageState.error ? ` · ${pageState.error}` : ' · more available in cloud'}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={onLoadMore}
        disabled={pageState.loading}
        className="shrink-0"
      >
        {pageState.loading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Loading…
          </>
        ) : pageState.error ? (
          <>
            <RefreshCw className="w-3.5 h-3.5" />
            Retry load more
          </>
        ) : (
          `Load more ${label}`
        )}
      </Button>
    </div>
  );
}

export function SaveStateBadge({
  saveState,
  mode,
  failedCount,
  onOpenSync,
}: {
  saveState: SaveState;
  mode: 'preview' | 'cloud';
  failedCount: number;
  onOpenSync: () => void;
}) {
  if (mode === 'preview') {
    return (
      <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-canvas border border-rule font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
        Local Preview
      </span>
    );
  }
  const hasErr = failedCount > 0 || saveState === 'error' || saveState === 'offline';
  return (
    <button
      type="button"
      onClick={onOpenSync}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[10px] uppercase tracking-[0.08em] transition-colors cursor-pointer whitespace-nowrap',
        hasErr
          ? 'border-danger/40 text-danger bg-danger/5 hover:bg-danger/10'
          : 'border-rule bg-canvas text-ink-secondary hover:text-ink'
      )}
      aria-label="Inspect sync status"
    >
      {saveState === 'saving' ? (
        <>
          <Loader2 className="w-3 h-3 animate-spin" />
          Saving
        </>
      ) : saveState === 'offline' ? (
        <>
          <CloudOff className="w-3 h-3" />
          Offline
        </>
      ) : hasErr ? (
        <>
          <AlertTriangle className="w-3 h-3" />
          {failedCount} issue{failedCount === 1 ? '' : 's'}
        </>
      ) : (
        <>
          <CheckCircle2 className="w-3 h-3" />
          Synced
        </>
      )}
    </button>
  );
}

export function SignOutGuardDialog({
  open,
  errorMessage,
  failedOps,
  onClose,
  onRetrySave,
  onDiscardAndSignOut,
}: {
  open: boolean;
  errorMessage: string | null;
  failedOps: FailedOp[];
  onClose: () => void;
  onRetrySave: () => void;
  onDiscardAndSignOut: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="p-6 md:p-7">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-danger" />
            Unsaved changes detected
          </DialogTitle>
          <DialogDescription>
            {errorMessage || 'Some edits could not be synced before signing out.'}
          </DialogDescription>
        </DialogHeader>

        {failedOps.length > 0 && (
          <ul className="mt-4 space-y-2 max-h-40 overflow-y-auto forma-scroll">
            {failedOps.map((op) => (
              <li
                key={op.id}
                className="rounded-2xl border border-rule bg-canvas px-3.5 py-2.5 text-xs"
              >
                <p className="font-medium text-ink">{op.label}</p>
                <p className="text-ink-muted mt-0.5">{op.message}</p>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter className="mt-5 flex-col sm:flex-row gap-2">
          <Button variant="ghost" onClick={onClose}>
            Stay Signed In
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructiveOutline" onClick={onDiscardAndSignOut}>
              Discard &amp; Sign Out
            </Button>
            <Button onClick={onRetrySave}>Retry Save</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SyncStatusDialog({
  open,
  failedOps,
  onClose,
  onRetryOp,
  onDismissOp,
  onFlushNow,
}: {
  open: boolean;
  failedOps: FailedOp[];
  onClose: () => void;
  onRetryOp: (id: string) => void;
  onDismissOp: (id: string) => void;
  onFlushNow: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="p-6 md:p-7">
        <DialogHeader>
          <DialogTitle>Cloud Sync Status</DialogTitle>
          <DialogDescription>
            Inspect and retry any failed workspace operations.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-2.5 max-h-64 overflow-y-auto forma-scroll">
          {failedOps.length === 0 ? (
            <div className="rounded-2xl border border-rule bg-canvas p-5 text-center">
              <CheckCircle2 className="w-5 h-5 mx-auto text-ink mb-1.5" />
              <p className="text-sm font-medium text-ink">All operations synced</p>
              <p className="text-xs text-ink-muted mt-0.5">
                No queued or failed cloud writes remain.
              </p>
            </div>
          ) : (
            failedOps.map((op) => (
              <div
                key={op.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-rule bg-canvas p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink truncate">{op.label}</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">{op.message}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={op.retrying}
                    onClick={() => onRetryOp(op.id)}
                  >
                    {op.retrying ? 'Retrying…' : 'Retry'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Dismiss failed operation"
                    onClick={() => onDismissOp(op.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <DialogFooter className="mt-5">
          <Button variant="outline" onClick={onFlushNow}>
            Flush Pending Saves
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function getShortcutItems(_simpleMode = false): { keys: string[]; desc: string }[] {
  return [
    { keys: ['⌘', 'K'], desc: 'Open global search & quick jump' },
    { keys: ['⌘', 'J'], desc: 'Open FORMA AI assistant' },
    { keys: ['C'], desc: 'Quick capture anything' },
    { keys: ['D'], desc: 'Toggle light / dark theme' },
    { keys: ['1'], desc: 'Go to Overview' },
    { keys: ['2'], desc: 'Go to Organise' },
    { keys: ['3'], desc: 'Go to Knowledge' },
    { keys: ['4'], desc: 'Go to Create' },
    { keys: ['5'], desc: 'Go to Growth' },
    { keys: ['?'], desc: 'Open Guide & Shortcuts' },
    { keys: ['Esc'], desc: 'Close open dialogs & drawers' },
  ];
}

export const SHORTCUT_ITEMS: { keys: string[]; desc: string }[] = getShortcutItems(false);

export function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  destructive = true,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onCancel()}>
      <DialogContent className="p-6 max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {destructive && <AlertTriangle className="w-4 h-4 text-danger shrink-0" />}
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="pt-1 leading-relaxed">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-4 flex-row justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            onClick={() => void onConfirm()}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="p-6 md:p-7 max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="w-4 h-4" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>
            Navigate and act across FORMA without touching the mouse. Single-key shortcuts pause while typing.
          </DialogDescription>
        </DialogHeader>

        <ul className="mt-4 divide-y divide-rule">
          {SHORTCUT_ITEMS.map((item) => (
            <li key={item.desc} className="py-2 flex items-center justify-between gap-4 text-xs">
              <span className="text-ink-secondary">{item.desc}</span>
              <span className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-[24px] px-1.5 py-0.5 rounded-md border border-rule-strong bg-canvas font-mono text-[10px] font-medium text-ink text-center"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>

        <DialogFooter className="mt-5">
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

