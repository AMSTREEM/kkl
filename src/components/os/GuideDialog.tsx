import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  FolderKanban,
  GraduationCap,
  Inbox,
  Keyboard,
  LayoutGrid,
  Play,
  RefreshCcw,
  RotateCcw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { OptionalModuleId, UserLifeProfile, WorkspaceView } from '../../types/os';
import { FORMA_PILLARS } from '../../core/onboarding';
import { getAreaMeta } from '../../core/lifeProfile';
import { SlidingPillTabs } from '../MotionPrimitives';
import { getShortcutItems } from './OsPrimitives';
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

type GuideTab = 'flow' | 'spotlights' | 'shortcuts';

interface GuideDialogProps {
  open: boolean;
  initialTab?: GuideTab;
  onClose: () => void;
  simpleMode: boolean;
  enabledModules: OptionalModuleId[];
  userLifeProfile?: UserLifeProfile;
  completedStepIds: string[];
  tourCompleted: boolean;
  hasPausedProgress: boolean;
  pausedStepLabel?: string;
  onResumeTour: () => void;
  onRestartTour: () => void;
  onStartFullTour?: () => void;
  onStartFeatureTour: (featureKey: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onSwitchToFullMode?: () => void;
}

interface FeatureSpotlightCard {
  key: string;
  stepIds: string[];
  label: string;
  summary: string;
  icon: typeof Compass;
  fullOnly?: boolean;
  moduleId?: OptionalModuleId;
}

const FEATURE_SPOTLIGHTS: FeatureSpotlightCard[] = [
  {
    key: 'overview',
    stepIds: ['overview-today', 'overview-next', 'overview-focus', 'overview-habits'],
    label: 'Overview & Focus Studio',
    summary: 'Daily momentum summary, quick tasks, habits check-in, and focus timer.',
    icon: LayoutGrid,
  },
  {
    key: 'inbox',
    stepIds: ['inbox-capture'],
    label: 'Inbox Triage',
    summary: 'Drop unrouted ideas first and convert them to tasks, projects, or notes.',
    icon: Inbox,
    fullOnly: true,
  },
  {
    key: 'work-projects',
    stepIds: ['work-projects'],
    label: 'Projects & Goals',
    summary: 'Track multi-step milestones, quarterly targets, and action steps.',
    icon: FolderKanban,
  },
  {
    key: 'work-tasks',
    stepIds: ['work-tasks'],
    label: 'Tasks & Kanban Board',
    summary: 'Switch smoothly between filtered lists and drag-ready workflow columns.',
    icon: Sparkles,
  },
  {
    key: 'work-calendar',
    stepIds: ['work-calendar'],
    label: 'Calendar & Time Blocks',
    summary: 'Schedule focused blocks alongside tasks, exams, and habit logs.',
    icon: Calendar,
  },
  {
    key: 'habits',
    stepIds: ['habits-matrix'],
    label: 'Habits Matrix',
    summary: 'Track build & break streaks without penalizing neutral unlogged days.',
    icon: Activity,
  },
  {
    key: 'vault',
    stepIds: ['vault-workspace'],
    label: 'Knowledge Vault & CRM',
    summary: 'Markdown folios with [[wikilinks]], backlinks, and personal contacts.',
    icon: BookOpen,
    fullOnly: true,
  },
  {
    key: 'module-academics',
    stepIds: ['module-academics'],
    label: 'Academics & GPA',
    summary: 'Course credits, weighted GPA calculator, What-If simulator, and exams.',
    icon: GraduationCap,
    fullOnly: true,
    moduleId: 'academics',
  },
  {
    key: 'module-agency',
    stepIds: ['module-agency'],
    label: 'Agency Pipeline',
    summary: 'Client stages, monthly retainers, follow-ups, and pipeline value.',
    icon: Briefcase,
    fullOnly: true,
    moduleId: 'agency',
  },
  {
    key: 'module-finance',
    stepIds: ['module-finance'],
    label: 'Finance Ledger',
    summary: 'Liquid accounts, 6-month cashflow charts, and recurring subscriptions.',
    icon: Wallet,
    fullOnly: true,
    moduleId: 'finance',
  },
  {
    key: 'review',
    stepIds: ['review-checklist'],
    label: 'Weekly Review',
    summary: '5-minute weekly reset checklist, reflection notes, and balance snapshot.',
    icon: RefreshCcw,
  },
];

const DAILY_FLOW = [
  {
    step: '01',
    title: 'Capture fast, sort later',
    detail: 'Use Capture (C) or Inbox so loose reminders stop taking mental bandwidth.',
  },
  {
    step: '02',
    title: 'Pick your Next Actions',
    detail: 'Focus on the top 3–5 priority items in Overview and pair one with Focus Studio.',
  },
  {
    step: '03',
    title: 'Check off daily habits',
    detail: 'Log build or break habits with one tap; blank days remain neutral.',
  },
  {
    step: '04',
    title: 'Reset once a week',
    detail: 'Spend 5 minutes in Weekly Review to clear Inbox and set next week’s focus.',
  },
];

export function GuideDialog({
  open,
  initialTab = 'flow',
  onClose,
  simpleMode,
  enabledModules,
  userLifeProfile,
  completedStepIds,
  tourCompleted,
  hasPausedProgress,
  pausedStepLabel,
  onResumeTour,
  onRestartTour,
  onStartFullTour,
  onStartFeatureTour,
  onNavigate,
  onSwitchToFullMode,
}: GuideDialogProps) {
  const [tab, setTab] = useState<GuideTab>(initialTab);
  const pinnedAreaLabels = (userLifeProfile?.primaryAreas ?? []).map((id) => getAreaMeta(id).shortLabel);
  const hasPinnedTour = pinnedAreaLabels.length > 0;

  const visibleFeatures = FEATURE_SPOTLIGHTS.filter((f) => {
    if (simpleMode && f.fullOnly) return false;
    if (f.moduleId && !enabledModules.includes(f.moduleId)) return false;
    return true;
  });

  const completedSet = new Set(completedStepIds);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="p-6 md:p-7 max-w-2xl max-h-[88vh] flex flex-col">
        <DialogHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2">
                <Compass className="w-4 h-4" />
                FORMA Guide &amp; Learning Center
              </DialogTitle>
              <DialogDescription className="mt-1">
                Understand how everything fits together, replay any feature spotlight, or check shortcuts.
              </DialogDescription>
            </div>
          </div>
          <div>
            <SlidingPillTabs
              layoutId="forma-guide-tabs-pill"
              size="sm"
              className="bg-canvas"
              value={tab}
              onChange={setTab}
              options={[
                { id: 'flow', label: 'How It Works', icon: Compass },
                { id: 'spotlights', label: 'Feature Spotlights', icon: Play },
                { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
              ]}
            />
          </div>
        </DialogHeader>

        <div className="mt-4 flex-1 overflow-y-auto forma-scroll pr-1 space-y-4">
          {tab === 'flow' && (
            <>
              <div className="rounded-2xl border border-rule bg-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Guided Walkthroughs
                  </p>
                  <p className="text-sm font-semibold text-ink mt-0.5">
                    {hasPausedProgress
                      ? `Paused at: ${pausedStepLabel || 'Walkthrough'}`
                      : tourCompleted
                      ? 'Setup complete — replay anytime'
                      : 'Choose a quick 2-minute setup or full tour'}
                  </p>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {hasPinnedTour
                      ? `Pinned Tour walks through ${pinnedAreaLabels.join(' & ')} only. You can skip any step or replay anytime.`
                      : 'Quick Start covers Capture, Organise, and Focus. The optional Full OS tour explores every module.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasPausedProgress && (
                    <Button
                      size="sm"
                      className="min-h-[40px] sm:min-h-[36px]"
                      onClick={() => {
                        onClose();
                        onResumeTour();
                      }}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Resume
                    </Button>
                  )}
                  {hasPinnedTour && onStartFullTour ? (
                    <>
                      <Button
                        variant={hasPausedProgress ? 'outline' : 'default'}
                        size="sm"
                        className="min-h-[40px] sm:min-h-[36px]"
                        onClick={() => {
                          onClose();
                          onStartFullTour();
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Pinned Tour
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-[40px] sm:min-h-[36px]"
                        onClick={() => {
                          onClose();
                          onRestartTour();
                        }}
                      >
                        Quick Start (2 min)
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant={hasPausedProgress ? 'outline' : 'default'}
                        size="sm"
                        className="min-h-[40px] sm:min-h-[36px]"
                        onClick={() => {
                          onClose();
                          onRestartTour();
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Quick Start (2 min)
                      </Button>
                      {onStartFullTour && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[40px] sm:min-h-[36px]"
                          onClick={() => {
                            onClose();
                            onStartFullTour();
                          }}
                        >
                          Full OS Tour
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted mb-2">
                  The 5 Pillars of FORMA
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {FORMA_PILLARS.map((pillar) => {
                    const needsFull =
                      simpleMode &&
                      (pillar.targetView === 'vault' || pillar.targetView === 'student');
                    return (
                      <button
                        key={pillar.id}
                        type="button"
                        onClick={() => {
                          if (needsFull) onSwitchToFullMode?.();
                          onNavigate(pillar.targetView);
                          onClose();
                        }}
                        className="rounded-2xl border border-rule bg-surface-elevated p-3 text-left hover:border-rule-strong transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-ink">{pillar.label}</p>
                          {needsFull && (
                            <span className="font-mono text-[9px] uppercase text-ink-muted">Full OS</span>
                          )}
                        </div>
                        <p className="text-[11px] text-ink-secondary mt-1 leading-snug">{pillar.summary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted mb-2">
                  Calm Daily Loop
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DAILY_FLOW.map((item) => (
                    <div key={item.step} className="rounded-2xl border border-rule bg-canvas p-3.5">
                      <span className="font-mono text-[10px] text-ink-muted">{item.step}</span>
                      <p className="text-xs font-semibold text-ink mt-0.5">{item.title}</p>
                      <p className="text-[11px] text-ink-secondary mt-1 leading-relaxed">{item.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'spotlights' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleFeatures.map((feat) => {
                const FeatIcon = feat.icon;
                const explored = feat.stepIds.some((id) => completedSet.has(id));
                return (
                  <div
                    key={feat.key}
                    data-feature-key={feat.key}
                    className="rounded-2xl border border-rule bg-canvas p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                          <FeatIcon className="w-3.5 h-3.5 text-ink-secondary" />
                          {feat.label}
                        </span>
                        {explored && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-rule font-mono text-[9px] uppercase text-ink">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Tried
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-ink-secondary leading-relaxed">
                        {feat.summary}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => {
                        onClose();
                        onStartFeatureTour(feat.key);
                      }}
                    >
                      <span>Spotlight this feature</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'shortcuts' && (
            <div>
              <p className="text-xs text-ink-secondary mb-3">
                Navigate and act across FORMA without touching the mouse. Single-key shortcuts pause while typing.
              </p>
              <ul className="divide-y divide-rule rounded-2xl border border-rule bg-canvas px-4">
                {getShortcutItems(simpleMode).map((item) => (
                  <li key={item.desc} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <span className="text-ink-secondary">{item.desc}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className={cn(
                            'min-w-[24px] px-1.5 py-0.5 rounded-md border border-rule-strong bg-surface font-mono text-[10px] font-medium text-ink text-center'
                          )}
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter className="mt-4 pt-3 border-t border-rule">
          <Button onClick={onClose}>Close Guide</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
