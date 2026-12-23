import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Feather,
  Keyboard,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CollectionPageState, FailedOp } from '../../types/os';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

export { SaveStateBadge } from './SaveStateBadge';

/* ── Canonical Shared OS Patterns ─────────────────────────────────── */

export function PageHeader({
  title,
  subtitle,
  action,
  subnav,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  subnav?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-5 space-y-3', className)}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed max-w-[65ch]">
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
      </div>
      {subnav}
    </div>
  );
}

export function SectionCard({
  title,
  count,
  headerAction,
  compact = false,
  className,
  children,
}: {
  title?: string;
  count?: number;
  headerAction?: React.ReactNode;
  compact?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-lg border border-border bg-card text-card-foreground',
        compact ? 'p-3' : 'p-4',
        className
      )}
    >
      {(title || headerAction) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {title && (
              <h2 className="text-sm font-semibold text-foreground truncate">{title}</h2>
            )}
            {count !== undefined && (
              <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                {count}
              </Badge>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function EntityRow({
  leading,
  title,
  meta,
  chips = [],
  trailing,
  actions,
  onClick,
  className,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  chips?: string[];
  trailing?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const visibleChips = chips.slice(0, 2);
  const extraCount = Math.max(0, chips.length - 2);
  return (
    <div
      className={cn(
        'group flex min-h-12 md:min-h-11 items-center gap-3 rounded-md px-2.5 py-1.5 transition-colors duration-150 hover:bg-muted/60',
        onClick && 'cursor-pointer',
        className
      )}
      onClick={onClick}
    >
      {leading && <div className="shrink-0 flex items-center">{leading}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium leading-5 text-foreground">{title}</div>
        {(meta || visibleChips.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-muted-foreground">
            {meta && <span className="truncate">{meta}</span>}
            {visibleChips.map((chip) => (
              <Badge key={chip} variant="outline" className="px-1.5 py-0 text-[10px]">
                {chip}
              </Badge>
            ))}
            {extraCount > 0 && (
              <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                +{extraCount}
              </span>
            )}
          </div>
        )}
      </div>
      {trailing && (
        <div className="shrink-0 text-xs text-muted-foreground tabular-nums">{trailing}</div>
      )}
      {actions && (
        <div className="shrink-0 flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity duration-150">
          {actions}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-input bg-card p-6 sm:p-8 text-center">
      {Icon && (
        <Icon className="mx-auto mb-2.5 size-5 text-muted-foreground" aria-hidden="true" />
      )}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function FilterToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Filter…',
  filters,
  viewToggle,
  hasActiveFilters = false,
  onClearAll,
  className,
}: {
  searchValue: string;
  onSearchChange: (next: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  viewToggle?: React.ReactNode;
  hasActiveFilters?: boolean;
  onClearAll?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col md:flex-row md:items-center justify-between gap-2.5 mb-4',
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-8"
          />
        </div>
        {filters && <div className="flex flex-wrap items-center gap-1.5">{filters}</div>}
        {hasActiveFilters && onClearAll && (
          <Button variant="ghost" size="sm" onClick={onClearAll}>
            <X className="size-3.5" aria-hidden="true" />
            Clear
          </Button>
        )}
      </div>
      {viewToggle && <div className="shrink-0 flex items-center gap-2">{viewToggle}</div>}
    </div>
  );
}

export function AiProposalCard({
  title,
  sources = [],
  items,
  onApply,
  onDismiss,
  busy = false,
}: {
  title: string;
  sources?: string[];
  items: string[];
  onApply: () => void;
  onDismiss: () => void;
  busy?: boolean;
}) {
  return (
    <div className="rounded-lg border border-info/30 bg-card p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="size-3.5 text-info shrink-0" aria-hidden="true" />
          <p className="text-xs font-semibold text-foreground truncate">{title}</p>
        </div>
      </div>
      {sources.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {sources.map((src) => (
            <Badge key={src} variant="info" className="text-[10px] px-1.5 py-0">
              {src}
            </Badge>
          ))}
        </div>
      )}
      {items.length > 0 && (
        <ul className="rounded-md bg-muted/50 px-3 py-2 space-y-1 text-xs text-foreground">
          {items.map((line, idx) => (
            <li key={`${idx}-${line}`} className="leading-snug">
              {line}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="ghost" size="sm" onClick={onDismiss} disabled={busy}>
          Dismiss
        </Button>
        <Button size="sm" onClick={onApply} disabled={busy}>
          {busy ? 'Applying…' : 'Apply'}
        </Button>
      </div>
    </div>
  );
}

export interface ChartConfigEntry {
  label: string;
  color: string;
}

export type ChartConfig = Record<'work' | 'habits' | 'energy' | 'vault' | 'balance', ChartConfigEntry>;

export const FORMA_CHART_CONFIG: ChartConfig = {
  work: { label: 'Work & execution', color: 'var(--chart-1)' },
  habits: { label: 'Habits & health', color: 'var(--chart-2)' },
  energy: { label: 'Energy & focus', color: 'var(--chart-3)' },
  vault: { label: 'Vault & knowledge', color: 'var(--chart-4)' },
  balance: { label: 'Balance & reserve', color: 'var(--chart-5)' },
};

export function ChartCard({
  title,
  description,
  legendKeys,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  legendKeys?: Array<keyof ChartConfig>;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <SectionCard
      title={title}
      headerAction={action}
      className={cn('space-y-3', className)}
    >
      {description && (
        <p className="-mt-2 text-xs text-muted-foreground">{description}</p>
      )}
      {children}
      {legendKeys && legendKeys.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-border">
          {legendKeys.map((key) => {
            const entry = FORMA_CHART_CONFIG[key];
            return (
              <span
                key={key}
                className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
              >
                <span
                  aria-hidden="true"
                  className="size-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                <span>{entry.label}</span>
              </span>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

/* ── Backward-compatible workspace helpers (re-styled to 10px OKLCH) ─ */

export function RoomCard({
  children,
  inverted = false,
  className,
}: {
  children: React.ReactNode;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-4 sm:p-5 transition-colors duration-150',
        inverted
          ? 'bg-invert border-invert-rule text-invert-ink'
          : 'bg-card border-border text-card-foreground',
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
  const visible = items.filter(
    (i): i is string | number =>
      i !== null && i !== undefined && i !== false && String(i).trim() !== ''
  );
  if (visible.length === 0) return null;
  return (
    <p
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums',
        inverted ? 'text-invert-muted' : 'text-muted-foreground',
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
        'inline-flex items-center gap-1.5 h-9 min-h-9 px-3 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? inverted
            ? 'bg-invert-ink text-invert border-invert-ink'
            : 'bg-primary text-primary-foreground border-primary'
          : inverted
          ? 'bg-invert-chip text-invert-ink border-invert-rule hover:bg-invert-rule'
          : 'bg-card text-foreground border-input hover:bg-accent-surface hover:text-accent-surface-foreground',
        className
      )}
    >
      <Feather className="size-3.5 shrink-0" aria-hidden="true" />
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
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-medium text-muted-foreground mb-0.5">{eyebrow}</p>
        )}
        <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight leading-tight text-foreground text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-xs sm:text-sm text-muted-foreground max-w-[64ch] leading-relaxed">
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
  size = 52,
  stroke = 4,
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
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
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
          stroke={inverted ? 'var(--forma-invert-rule)' : 'var(--muted)'}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={inverted ? 'var(--forma-invert-ink)' : 'var(--chart-1)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 180ms var(--ease-standard)' }}
        />
      </svg>
      <span
        className={cn(
          'absolute font-mono text-[11px] font-medium tabular-nums',
          inverted ? 'text-invert-ink' : 'text-foreground'
        )}
      >
        {label ?? `${Math.round(safe)}%`}
      </span>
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
    <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
      <p className="text-xs font-mono text-muted-foreground tabular-nums">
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
            <Loader2 className="size-3.5 animate-spin" />
            Loading…
          </>
        ) : pageState.error ? (
          <>
            <RefreshCw className="size-3.5" />
            Retry load more
          </>
        ) : (
          `Load more ${label}`
        )}
      </Button>
    </div>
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
      <DialogContent className="p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-destructive" />
            Unsaved changes detected
          </DialogTitle>
          <DialogDescription>
            {errorMessage || 'Some edits could not be synced before signing out.'}
          </DialogDescription>
        </DialogHeader>

        {failedOps.length > 0 && (
          <ul className="mt-3 space-y-2 max-h-40 overflow-y-auto forma-scroll">
            {failedOps.map((op) => (
              <li
                key={op.id}
                className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs"
              >
                <p className="font-medium text-foreground">{op.label}</p>
                <p className="text-muted-foreground mt-0.5">{op.message}</p>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter className="mt-4 flex-col sm:flex-row gap-2">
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
      <DialogContent className="p-5">
        <DialogHeader>
          <DialogTitle>Cloud Sync Status</DialogTitle>
          <DialogDescription>
            Inspect and retry any failed workspace operations.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 space-y-2 max-h-64 overflow-y-auto forma-scroll">
          {failedOps.length === 0 ? (
            <div className="rounded-md border border-border bg-muted/50 p-5 text-center">
              <CheckCircle2 className="size-5 mx-auto text-success mb-1.5" />
              <p className="text-sm font-medium text-foreground">All operations synced</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                No queued or failed cloud writes remain.
              </p>
            </div>
          ) : (
            failedOps.map((op) => (
              <div
                key={op.id}
                className="flex items-start justify-between gap-3 rounded-md border border-border bg-muted/50 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{op.label}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{op.message}</p>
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
                    size="icon-sm"
                    aria-label="Dismiss failed operation"
                    onClick={() => onDismissOp(op.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <DialogFooter className="mt-4">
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
    { keys: ['⌘', 'B'], desc: 'Toggle sidebar rail' },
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
      <DialogContent className="p-5 max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {destructive && <AlertTriangle className="size-4 text-destructive shrink-0" />}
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
      <DialogContent className="p-5 max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-4" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>
            Navigate and act across FORMA without touching the mouse. Single-key shortcuts pause while typing.
          </DialogDescription>
        </DialogHeader>

        <ul className="mt-3 divide-y divide-border">
          {SHORTCUT_ITEMS.map((item) => (
            <li key={item.desc} className="py-2 flex items-center justify-between gap-4 text-xs">
              <span className="text-muted-foreground">{item.desc}</span>
              <span className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-6 px-1.5 py-0.5 rounded-sm border border-input bg-muted font-mono text-[10px] font-medium text-foreground text-center"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>

        <DialogFooter className="mt-4">
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
