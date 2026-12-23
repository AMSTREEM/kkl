import { AlertTriangle, CheckCircle2, CloudOff, Loader2 } from 'lucide-react';
import { SaveState } from '../../types/os';
import { cn } from '../../lib/utils';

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
