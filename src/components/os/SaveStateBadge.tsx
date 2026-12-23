import { CheckCircle2, CloudOff, Loader2, RefreshCw } from 'lucide-react';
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
    const savingLocal = saveState === 'saving';
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] text-[11px] font-medium text-ink-muted whitespace-nowrap"
      >
        {savingLocal ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Saving locally</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span>Saved on device</span>
          </>
        )}
      </span>
    );
  }

  const hasErr = failedCount > 0 || saveState === 'error';
  const isOffline = saveState === 'offline';

  return (
    <button
      type="button"
      onClick={onOpenSync}
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full border text-[11px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
        hasErr
          ? 'border-danger/35 text-danger bg-danger/8 hover:bg-danger/12'
          : isOffline
          ? 'border-rule-strong text-ink-secondary bg-surface hover:bg-canvas'
          : 'border-transparent text-ink-muted hover:text-ink hover:bg-surface/80'
      )}
      aria-label={
        hasErr
          ? `${failedCount} change${failedCount === 1 ? '' : 's'} need retry. Open sync status`
          : isOffline
          ? 'Offline — kept safe on device. Open sync status'
          : saveState === 'saving'
          ? 'Syncing changes'
          : 'Saved to your account'
      }
    >
      {saveState === 'saving' ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>Syncing</span>
        </>
      ) : isOffline ? (
        <>
          <CloudOff className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden xl:inline">Offline — kept safe on device</span>
          <span className="xl:hidden">Offline · safe</span>
        </>
      ) : hasErr ? (
        <>
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span>
            {failedCount > 0 ? `Retry (${failedCount})` : 'Retry sync'}
          </span>
        </>
      ) : (
        <>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
          <span>Saved</span>
        </>
      )}
    </button>
  );
}
