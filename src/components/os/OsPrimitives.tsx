import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Feather, Keyboard, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { ANIME_EASE, useAnimePulse, useAnimeSvgDraw } from '../../lib/animeMotion';
import { CollectionPageState, FailedOp } from '../../types/os';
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

export function RoomCard({
  children,
  inverted = false,
  interactive = false,
  className,
}: {
  children: React.ReactNode;
  inverted?: boolean;
  interactive?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-5 sm:p-6 transition-[transform,colors,border-color] duration-150',
        inverted
          ? 'bg-invert border-invert-rule text-invert-ink'
          : 'bg-surface border-rule text-ink',
        interactive && 'hover:border-rule-strong hover:-translate-y-0.5 active:scale-[0.995]',
        className
      )}
    >
      {children}
    </div>
  );
}

export function RoomMetaLine({
  items,
  inverted = false,
  className,
}: {
  items: Array<string | number | null | undefined | false>;
  inverted?: boolean;
  className?: string;
}) {
  const visible = items.filter((i): i is string | number => i !== null && i !== undefined && i !== false && String(i).trim() !== '');
  if (visible.length === 0) return null;
  return (
    <p
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums',
        inverted ? 'text-invert-muted' : 'text-ink-muted',
        className
      )}
    >
      {visible.map((item, idx) => (
        <React.Fragment key={`${idx}-${String(item)}`}>
          {idx > 0 && <span aria-hidden="true">·</span>}
          <span>{item}</span>
        </React.Fragment>
      ))}
    </p>
  );
}

export function LightDaySwitch({
  active,
  onToggle,
  inverted = false,
  className,
}: {
  active: boolean;
  onToggle: () => void;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      title={active ? 'Return to full view' : 'Narrow today to 1 habit and 1 priority without losing anything'}
      className={cn(
        'inline-flex items-center gap-2 min-h-[36px] px-3.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-[transform,colors] duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
        active
          ? inverted
            ? 'bg-invert-ink text-invert border-invert-ink'
            : 'bg-accent text-accent-ink border-accent'
          : inverted
          ? 'bg-invert-chip text-invert-ink border-invert-rule hover:bg-invert-rule'
          : 'bg-surface text-ink-secondary border-rule hover:text-ink hover:border-rule-strong',
        className
      )}
    >
      <Feather className="w-3.5 h-3.5 shrink-0" />
      <span>{active ? 'Light Day on' : 'Light Day'}</span>
    </button>
  );
}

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
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-medium text-ink-muted mb-1">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-3xl md:text-[2.25rem] font-semibold tracking-[-0.035em] leading-[1.06] text-ink text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-ink-secondary max-w-[62ch] leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function MiniRing({
  percent,
  size = 56,
  stroke = 5,
  inverted = false,
  brighten = false,
  label,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  inverted?: boolean;
  brighten?: boolean;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const { ref: ringRef, pulse } = useAnimePulse<HTMLDivElement>({ scale: 1.07, duration: 340 });
  const prevSafeRef = useRef(safe);

  useEffect(() => {
    const prev = prevSafeRef.current;
    prevSafeRef.current = safe;
    if (safe >= 100 && prev < 100) pulse();
  }, [safe, pulse]);

  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (safe / 100) * circ;
  const highLuminance = brighten && !inverted && safe >= 75;
  const strokeColor = inverted
    ? 'var(--forma-invert-ink)'
    : highLuminance
    ? safe >= 100
      ? 'var(--forma-emerald)'
      : 'var(--forma-cobalt)'
    : 'var(--forma-accent)';

  return (
    <div ref={ringRef} className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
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
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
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

export type EmptyStateVariant = 'default' | 'tasks' | 'habits' | 'projects' | 'inbox' | 'search' | 'review' | 'gym';

function EmptyStateIllustration({ variant }: { variant: EmptyStateVariant }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useAnimeSvgDraw(svgRef, [variant], {
    selector: 'path, circle, rect',
    duration: 560,
    staggerMs: 65,
    delay: 40,
    ease: ANIME_EASE.outQuart,
  });

  return (
    <svg
      ref={svgRef}
      width="56"
      height="44"
      viewBox="0 0 56 44"
      fill="none"
      aria-hidden="true"
      className="mx-auto mb-3 text-ink-muted/70"
    >
      {variant === 'habits' ? (
        <>
          <circle cx="28" cy="22" r="14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M22.5 22.5L26.2 26.2L33.8 18" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : variant === 'tasks' ? (
        <>
          <rect x="10" y="9" width="36" height="26" rx="6" stroke="currentColor" strokeWidth="1.2" />
          <path d="M17 18h14M17 26h9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="38" cy="22" r="3.5" stroke="currentColor" strokeWidth="1.2" />
        </>
      ) : variant === 'projects' ? (
        <>
          <circle cx="19" cy="24" r="9" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="37" cy="20" r="9" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
          <path d="M28 16v12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </>
      ) : variant === 'inbox' ? (
        <>
          <path d="M11 24l4.5-11h25L45 24v9a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4v-9z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M11 24h10l2.5 4h9L35 24h10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : variant === 'search' ? (
        <>
          <circle cx="25" cy="20" r="10" stroke="currentColor" strokeWidth="1.2" />
          <path d="M32.5 27.5L40 35" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      ) : variant === 'review' ? (
        <>
          <path d="M12 30l8-9 7 5 9-12 8 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="36" cy="14" r="2.2" fill="currentColor" />
        </>
      ) : variant === 'gym' ? (
        <>
          <path d="M18 22h20" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <rect x="13" y="14" width="5" height="16" rx="1.8" stroke="currentColor" strokeWidth="1.25" />
          <rect x="38" y="14" width="5" height="16" rx="1.8" stroke="currentColor" strokeWidth="1.25" />
          <path d="M9 17.5v9M47 17.5v9" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </>
      ) : (
        <>
          <rect x="12" y="10" width="32" height="24" rx="7" stroke="currentColor" strokeWidth="1.2" />
          <path d="M28 17v10M23 22h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function EmptyState({
  title,
  description,
  action,
  variant = 'default',
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  variant?: EmptyStateVariant;
}) {
  return (
    <div className="rounded-2xl border border-rule bg-surface p-7 sm:p-8 text-center">
      <EmptyStateIllustration variant={variant} />
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      <p className="mt-1.5 text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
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
      <p className="text-xs text-ink-muted tabular-nums">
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

export { SaveStateBadge } from './SaveStateBadge';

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

