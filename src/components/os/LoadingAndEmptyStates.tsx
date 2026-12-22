import React from 'react';
import { CloudOff, RefreshCw, Sparkles, X, ArrowRight } from 'lucide-react';

export function PendingSyncBanner({
  syncing,
  onRetry,
}: {
  syncing?: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-3 text-sm"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <CloudOff size={16} strokeWidth={1.75} className="text-ink-tertiary shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-ink font-medium leading-snug">
            Environment saved on this device
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
            Cloud sync is waiting to complete. Retry anytime — nothing has been lost.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        disabled={syncing}
        className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-rule bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted transition-colors disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw size={13} strokeWidth={1.75} className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
        {syncing ? 'Retrying…' : 'Retry sync'}
      </button>
    </div>
  );
}

export function TourInviteBanner({
  onStartTour,
  onDismiss,
}: {
  onStartTour: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-accent/25 bg-surface px-4 sm:px-5 py-3.5">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink leading-snug">
            Your workspace is ready — want a quick 1-minute tour?
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
            Tailored strictly to the areas you chose. Skip anytime.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onStartTour}
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer"
        >
          Take tour
          <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss tour invitation"
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-rule text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <X size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PersonalSetupBanner({
  onStartSetup,
  onDismiss,
}: {
  onStartSetup: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-rule bg-surface px-4 sm:px-5 py-3.5">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-canvas border border-rule text-ink">
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink leading-snug">
            Want FORMA tailored to your week?
          </p>
          <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
            Take two quiet minutes to show or hide areas, or start right here at your own pace.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onStartSetup}
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors cursor-pointer"
        >
          Personalise
          <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss setup invitation"
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-rule text-ink-secondary hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
        >
          <X size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-2xl space-y-6 animate-pulse" aria-busy="true" aria-label="Loading workspace">
        <div className="flex items-center justify-between">
          <div className="h-5 w-24 rounded bg-surface-muted" />
          <div className="h-8 w-20 rounded-lg bg-surface-muted" />
        </div>
        <div className="h-10 w-64 rounded-lg bg-surface-muted" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-28 rounded-2xl border border-rule bg-surface" />
          <div className="h-28 rounded-2xl border border-rule bg-surface" />
        </div>
        <div className="h-44 rounded-2xl border border-rule bg-surface" />
      </div>
    </div>
  );
}
