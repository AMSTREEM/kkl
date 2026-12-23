import { AlertCircle, Check, CloudOff, Loader2 } from 'lucide-react';
import { SaveState } from '../../types/os';
import { cn } from '../../lib/utils';

type VisualSaveStatus = 'local' | 'syncing' | 'synced' | 'error';

function resolveVisualStatus(
  saveState: SaveState,
  mode: 'preview' | 'cloud',
  failedCount: number
): VisualSaveStatus {
  if (failedCount > 0 || saveState === 'error') return 'error';
  if (saveState === 'saving') return 'syncing';
  if (mode === 'preview' || saveState === 'offline') return 'local';
  return 'synced';
}

const STATUS_STYLE: Record<VisualSaveStatus, string> = {
  local: 'border-warning/25 bg-warning-subtle text-warning',
  syncing: 'border-info/25 bg-info-subtle text-info',
  synced: 'border-success/25 bg-success-subtle text-success',
  error: 'border-destructive/30 bg-destructive-subtle text-destructive hover:opacity-90',
};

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
  const status = resolveVisualStatus(saveState, mode, failedCount);
  const label =
    status === 'error'
      ? failedCount > 0
        ? `Save failed — Retry (${failedCount})`
        : 'Save failed — Retry'
      : status === 'syncing'
      ? 'Syncing…'
      : status === 'local'
      ? 'Saved locally'
      : 'Synced';

  const icon =
    status === 'error' ? (
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
    ) : status === 'syncing' ? (
      <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
    ) : status === 'local' ? (
      <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
    ) : (
      <Check className="size-3.5 shrink-0" aria-hidden="true" />
    );

  const classes = cn(
    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-1 min-h-7 text-[11px] font-medium leading-none tabular-nums transition-colors duration-150',
    STATUS_STYLE[status]
  );

  if (status === 'error' || mode === 'cloud') {
    return (
      <button
        type="button"
        onClick={onOpenSync}
        role="status"
        aria-live="polite"
        aria-label={label}
        className={cn(
          classes,
          'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span role="status" aria-live="polite" className={classes}>
      {icon}
      <span>{label}</span>
    </span>
  );
}
