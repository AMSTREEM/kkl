import { useState } from 'react';
import { X } from 'lucide-react';
import { WorkspaceView } from '../../types/os';
import { dismissViewTip, readDismissedViewTips, VIEW_INLINE_TIPS } from '../../core/onboarding';

interface ViewInlineTipProps {
  ownerId: string;
  view: WorkspaceView;
}

export function ViewInlineTip({ ownerId, view }: ViewInlineTipProps) {
  const tip = VIEW_INLINE_TIPS[view];
  const [dismissedState, setDismissedState] = useState<{ ownerId: string; views: string[] }>(() => ({
    ownerId,
    views: readDismissedViewTips(ownerId),
  }));

  const dismissedViews =
    dismissedState.ownerId === ownerId ? dismissedState.views : readDismissedViewTips(ownerId);

  if (!tip || dismissedViews.includes(view)) return null;

  const handleDismiss = () => {
    const next = dismissViewTip(ownerId, view);
    setDismissedState({ ownerId, views: next });
  };

  return (
    <div
      role="note"
      className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-3.5 py-2 text-xs text-ink-secondary"
    >
      <span className="leading-snug">{tip}</span>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss tip"
        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
