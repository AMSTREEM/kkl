import { ArrowRight, CloudOff, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';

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
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-warning/25 bg-warning-subtle px-4 py-3 text-xs"
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <CloudOff className="size-4 text-warning shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground leading-snug">
            Saved locally on this device
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
            Cloud sync is waiting to complete. Retry anytime — nothing has been lost.
          </p>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={onRetry}
        disabled={syncing}
        className="shrink-0 min-h-9"
      >
        <RefreshCw className={syncing ? 'size-3.5 animate-spin' : 'size-3.5'} aria-hidden="true" />
        {syncing ? 'Retrying…' : 'Retry sync'}
      </Button>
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
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-surface text-accent-surface-foreground">
          <Sparkles className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground leading-snug">
            Your workspace is ready — want a quick 1-minute tour?
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
            Tailored strictly to the areas you chose. Skip anytime.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button size="sm" onClick={onStartTour}>
          Take tour
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onDismiss}
          aria-label="Dismiss tour invitation"
          className="min-h-8 min-w-8"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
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
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
          <Sparkles className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground leading-snug">
            Want FORMA tailored to your week?
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
            Take two quiet minutes to show or hide areas, or start right here at your own pace.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button size="sm" onClick={onStartSetup}>
          Personalise
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onDismiss}
          aria-label="Dismiss setup invitation"
          className="min-h-8 min-w-8"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-4 md:p-6"
      aria-busy="true"
      aria-label="Loading workspace"
    >
      <div className="w-full max-w-3xl space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-8 w-20" />
        </div>
        <Skeleton className="h-8 w-56" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
        <div className="space-y-2 rounded-lg border border-border bg-card p-4">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-4/5" />
        </div>
      </div>
    </div>
  );
}
