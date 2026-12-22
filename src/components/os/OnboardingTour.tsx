import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  FolderKanban,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { OptionalModuleId, ProjectQuarter, TaskItem, TaskPriority, WorkspaceView } from '../../types/os';
import {
  buildTourSteps,
  OnboardingStepMeta,
  OnboardingTrack,
} from '../../core/onboarding';
import { MOTION_EASE, MOTION_SPRING } from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  open: boolean;
  track: OnboardingTrack;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onSwitchTrack: (nextTrack: OnboardingTrack, startIndex?: number) => void;
  onClose: (markCompleted: boolean) => void;
  onNavigate: (view: WorkspaceView) => void;
  simpleMode: boolean;
  onSetSimpleMode: (simple: boolean) => void;
  enabledModules: OptionalModuleId[];
  onToggleModule: (mod: OptionalModuleId) => void;
  completedStepIds: string[];
  isDark: boolean;
  onToggleTheme: () => void;
  tasks: TaskItem[];
  onStartFocusPreview: (taskId?: string | null) => void;
  onQuickCreateInbox: (title: string) => Promise<boolean>;
  onQuickCreateProject: (title: string, quarter: ProjectQuarter) => Promise<boolean>;
  onQuickCreateTask: (title: string, priority?: TaskPriority) => Promise<boolean>;
  onQuickCreateEvent: (title: string, startTime: string) => Promise<boolean>;
  onQuickCreateHabit: (title: string, cue?: string) => Promise<boolean>;
  onQuickCreateNote: (title: string, body: string) => Promise<boolean>;
  onOpenCapture: () => void;
  onOpenSearch: () => void;
  isWorkspaceEmpty: boolean;
  onLoadStarterData: () => Promise<void>;
}

const MODULE_META: { id: OptionalModuleId; label: string }[] = [
  { id: 'academics', label: 'Academics' },
  { id: 'agency', label: 'Agency' },
  { id: 'finance', label: 'Finance' },
];

const PAD = 10;

export function OnboardingTour({
  open,
  track,
  stepIndex,
  onStepChange,
  onSwitchTrack,
  onClose,
  onNavigate,
  simpleMode,
  onSetSimpleMode,
  enabledModules,
  onToggleModule,
  completedStepIds,
  isDark,
  onToggleTheme,
  tasks,
  onStartFocusPreview,
  onQuickCreateInbox,
  onQuickCreateProject,
  onQuickCreateTask,
  onQuickCreateEvent,
  onQuickCreateHabit,
  onQuickCreateNote,
  onOpenCapture,
  onOpenSearch,
  isWorkspaceEmpty,
  onLoadStarterData,
}: OnboardingTourProps) {
  const steps = useMemo(
    () => buildTourSteps({ simpleMode, enabledModules, track }),
    [simpleMode, enabledModules, track]
  );

  const clampedIndex = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const step: OnboardingStepMeta = steps[clampedIndex] ?? steps[0];
  const isFirst = clampedIndex === 0;
  const isLast = clampedIndex === steps.length - 1;
  const completedSet = useMemo(() => new Set(completedStepIds), [completedStepIds]);
  const isStepDone = completedSet.has(step.id);

  // Interactive form state keyed by step so inputs cleanly reset without setState-in-effect
  const formKey = `${track}:${step.id}`;
  const [formState, setFormState] = useState<{ key: string; draft: string; error: string | null; canRetry: boolean }>({
    key: formKey,
    draft: '',
    error: null,
    canRetry: false,
  });
  const draft = formState.key === formKey ? formState.draft : '';
  const actionError = formState.key === formKey ? formState.error : null;
  const canRetry = formState.key === formKey ? formState.canRetry : false;
  const setDraft = (val: string) =>
    setFormState((prev) => ({
      key: formKey,
      draft: val,
      error: prev.key === formKey ? prev.error : null,
      canRetry: prev.key === formKey ? prev.canRetry : false,
    }));
  const setActionError = (err: string | null, retryable = false) =>
    setFormState((prev) => ({
      key: formKey,
      draft: prev.key === formKey ? prev.draft : '',
      error: err,
      canRetry: retryable,
    }));

  const [organiseKind, setOrganiseKind] = useState<'task' | 'project'>('task');
  const [selectedFocusTaskId, setSelectedFocusTaskId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingExamples, setLoadingExamples] = useState(false);

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [cardH, setCardH] = useState(340);
  const cardRef = useRef<HTMLDivElement>(null);
  const navPillRef = useRef<HTMLDivElement>(null);
  const scrolledForStepRef = useRef<string | null>(null);
  const lastRetryRef = useRef<{ fn: () => Promise<boolean>; emptyMsg: string; retryLabel: string } | null>(null);

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done').slice(0, 4), [tasks]);

  // Navigate to the step's target view when active
  useEffect(() => {
    if (!open || !step.view) return;
    onNavigate(step.view);
  }, [open, step.view, onNavigate]);

  // Keep active step pill scrolled into view
  useEffect(() => {
    if (!open) return;
    const container = navPillRef.current;
    const activeBtn = container?.querySelector<HTMLElement>('[data-active-step="true"]');
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [open]);

  // Viewport + card height observer
  useLayoutEffect(() => {
    if (!open) return;
    const syncViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const el = cardRef.current;
    const measure = () => setCardH(el.getBoundingClientRect().height || 340);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  // Measure target element & keep spotlight locked
  const measureTarget = useCallback(() => {
    if (!open || step.centered || !step.target) {
      setRect(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(step.target);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setRect(null);
      return;
    }
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [open, step.centered, step.target]);

  useEffect(() => {
    if (!open) return;
    scrolledForStepRef.current = null;
    const timers: number[] = [];

    const scrollAndMeasure = () => {
      if (!step.centered && step.target) {
        const el = document.querySelector<HTMLElement>(step.target);
        if (el && scrolledForStepRef.current !== step.id) {
          scrolledForStepRef.current = step.id;
          const isMobile = window.innerWidth < 640;
          el.scrollIntoView({
            behavior: 'smooth',
            block: isMobile ? 'start' : 'center',
            inline: 'nearest',
          });
        }
      }
      measureTarget();
    };

    timers.push(window.setTimeout(scrollAndMeasure, 110));
    timers.push(window.setTimeout(measureTarget, 340));
    timers.push(window.setTimeout(measureTarget, 680));

    window.addEventListener('scroll', measureTarget, { passive: true, capture: true });
    window.addEventListener('resize', measureTarget);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('scroll', measureTarget, { capture: true });
      window.removeEventListener('resize', measureTarget);
    };
  }, [open, step.id, step.centered, step.target, measureTarget]);

  // Keyboard navigation inside walkthrough (ignore while typing in inputs)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (typing) return;
      if (e.key === 'ArrowRight' && !isLast) {
        e.preventDefault();
        onStepChange(clampedIndex + 1);
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        onStepChange(clampedIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, clampedIndex, isFirst, isLast, onStepChange]);

  const runAction = async (fn: () => Promise<boolean>, emptyMsg: string, retryLabel: string) => {
    if (submitting) return;
    setActionError(null, false);
    setSubmitting(true);
    lastRetryRef.current = { fn, emptyMsg, retryLabel };
    try {
      const ok = await fn();
      if (!ok) {
        setActionError(
          emptyMsg || `Could not save ${retryLabel}. Please check your connection and try again.`,
          true
        );
        return;
      }
      lastRetryRef.current = null;
      setFormState({ key: formKey, draft: '', error: null, canRetry: false });
    } catch (err) {
      setActionError(
        err instanceof Error && err.message
          ? err.message
          : `Could not complete ${retryLabel}. Please try again.`,
        true
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryLastAction = () => {
    const saved = lastRetryRef.current;
    if (!saved) return;
    void runAction(saved.fn, saved.emptyMsg, saved.retryLabel);
  };

  const handleLoadExamples = async () => {
    if (loadingExamples) return;
    setLoadingExamples(true);
    setActionError(null);
    try {
      await onLoadStarterData();
    } catch {
      setActionError('Could not load example records. Please try again.');
    } finally {
      setLoadingExamples(false);
    }
  };

  // Compute safe popover card position (bottom sheet on mobile, anchored near spotlight on desktop)
  const isMobile = viewport.w < 640;
  const cardWidth = Math.min(step.centered ? 560 : 420, viewport.w - 24);
  const clampedRect = rect
    ? {
        top: Math.max(8, rect.top - PAD),
        left: Math.max(8, rect.left - PAD),
        width: Math.min(viewport.w - 16, rect.width + PAD * 2),
        height: Math.min(viewport.h - 16, rect.height + PAD * 2),
      }
    : null;

  let cardStyle: React.CSSProperties = {};
  if (step.centered) {
    cardStyle = {
      position: 'fixed',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      width: cardWidth,
      maxHeight: Math.min(viewport.h - 24, 680),
    };
  } else if (isMobile || !clampedRect) {
    cardStyle = {
      position: 'fixed',
      left: 12,
      right: 12,
      bottom: 12,
      maxHeight: Math.min(viewport.h * 0.62, 480),
    };
  } else {
    const spaceBelow = viewport.h - (clampedRect.top + clampedRect.height);
    const spaceAbove = clampedRect.top;
    const spaceRight = viewport.w - (clampedRect.left + clampedRect.width);
    const spaceLeft = clampedRect.left;

    if (spaceBelow >= cardH + 20) {
      cardStyle = {
        position: 'fixed',
        top: Math.min(viewport.h - cardH - 16, clampedRect.top + clampedRect.height + 14),
        left: Math.max(16, Math.min(viewport.w - cardWidth - 16, clampedRect.left)),
        width: cardWidth,
      };
    } else if (spaceAbove >= cardH + 20) {
      cardStyle = {
        position: 'fixed',
        top: Math.max(16, clampedRect.top - cardH - 14),
        left: Math.max(16, Math.min(viewport.w - cardWidth - 16, clampedRect.left)),
        width: cardWidth,
      };
    } else if (spaceRight >= cardWidth + 24) {
      cardStyle = {
        position: 'fixed',
        top: Math.max(16, Math.min(viewport.h - cardH - 16, clampedRect.top)),
        left: clampedRect.left + clampedRect.width + 16,
        width: cardWidth,
      };
    } else if (spaceLeft >= cardWidth + 24) {
      cardStyle = {
        position: 'fixed',
        top: Math.max(16, Math.min(viewport.h - cardH - 16, clampedRect.top)),
        left: Math.max(16, clampedRect.left - cardWidth - 16),
        width: cardWidth,
      };
    } else {
      cardStyle = {
        position: 'fixed',
        left: Math.max(12, Math.min(viewport.w - cardWidth - 12, viewport.w / 2 - cardWidth / 2)),
        bottom: 16,
        width: cardWidth,
        maxHeight: Math.min(viewport.h * 0.56, 460),
      };
    }
  }

  const renderInteractiveControls = () => {
    // WELCOME
    if (step.id === 'welcome') {
      return (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSetSimpleMode(true)}
              className={cn(
                'rounded-2xl border p-3.5 text-left transition-colors cursor-pointer',
                simpleMode
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-canvas text-ink border-rule hover:border-rule-strong'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Start Simple</span>
                <span
                  className={cn(
                    'font-mono text-[10px] uppercase tracking-[0.06em]',
                    simpleMode ? 'opacity-80' : 'text-ink-muted'
                  )}
                >
                  Recommended
                </span>
              </div>
              <p
                className={cn(
                  'mt-1 text-xs leading-relaxed',
                  simpleMode ? 'opacity-85' : 'text-ink-secondary'
                )}
              >
                Overview, Work, Habits and Review. Calm and focused with room to grow.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSetSimpleMode(false)}
              className={cn(
                'rounded-2xl border p-3.5 text-left transition-colors cursor-pointer',
                !simpleMode
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-canvas text-ink border-rule hover:border-rule-strong'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Explore Everything</span>
                <span
                  className={cn(
                    'font-mono text-[10px] uppercase tracking-[0.06em]',
                    !simpleMode ? 'opacity-80' : 'text-ink-muted'
                  )}
                >
                  Full OS
                </span>
              </div>
              <p
                className={cn(
                  'mt-1 text-xs leading-relaxed',
                  !simpleMode ? 'opacity-85' : 'text-ink-secondary'
                )}
              >
                Unlocks Inbox, Knowledge Vault, Contacts and optional specialist modules.
              </p>
            </button>
          </div>

          {!simpleMode && (
            <div className="rounded-2xl border border-rule bg-surface-elevated p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted mb-2">
                Optional modules (change anytime in Settings)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {MODULE_META.map((mod) => {
                  const active = enabledModules.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => onToggleModule(mod.id)}
                      className={cn(
                        'px-3 py-1 rounded-full border text-xs transition-colors cursor-pointer',
                        active
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-surface text-ink-secondary border-rule hover:border-rule-strong'
                      )}
                    >
                      {active ? '✓ ' : '+ '}
                      {mod.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    // READY / COMPLETION
    if (step.id === 'essential-ready' || step.id === 'settings-ready') {
      return (
        <div className="mt-4 space-y-3">
          {isWorkspaceEmpty && (
            <div className="rounded-2xl border border-rule bg-canvas p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink">Want optional example records?</p>
                <p className="text-[11px] text-ink-muted">
                  Adds clearly labeled sample items without overwriting anything you created.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={loadingExamples}
                onClick={() => void handleLoadExamples()}
                className="shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {loadingExamples ? 'Adding…' : 'Load examples'}
              </Button>
            </div>
          )}
          {step.id === 'essential-ready' && (
            <button
              type="button"
              onClick={() => {
                onSwitchTrack('full', 1);
              }}
              className="w-full rounded-2xl border border-rule bg-surface-elevated px-3.5 py-2.5 text-xs text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Compass className="w-3.5 h-3.5" />
                Optional: explore the Full OS walkthrough
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      );
    }

    // Completed confirmation
    const doneBanner = isStepDone ? (
      <div className="mt-3 rounded-xl border border-rule-strong bg-surface-elevated px-3 py-2 flex items-center gap-2 text-xs text-ink">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Confirmed saved. Ready to continue.</span>
      </div>
    ) : null;

    // ESSENTIALS 1: CAPTURE
    if (step.id === 'essential-capture' || step.id === 'inbox-capture') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim()) {
                  void runAction(
                    () => onQuickCreateInbox(draft.trim()),
                    'Saving failed. Nothing was marked complete — please retry.',
                    'capture'
                  );
                }
              }}
              placeholder="Write a thought or idea to capture…"
              aria-label="Capture thought"
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () => onQuickCreateInbox(draft.trim()),
                  'Saving failed. Nothing was marked complete — please retry.',
                  'capture'
                )
              }
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Saving…' : 'Save'}
            </Button>
          </div>
          {step.id === 'essential-capture' && (
            <button
              type="button"
              onClick={onOpenCapture}
              className="text-[11px] text-ink-secondary hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              Or open the Capture dialog directly
            </button>
          )}
          {doneBanner}
        </div>
      );
    }

    // ESSENTIALS 2: ORGANISE (real Task or Project)
    if (step.id === 'essential-organise') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="inline-flex rounded-full border border-rule bg-canvas p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setOrganiseKind('task')}
              className={cn(
                'px-3 py-1 rounded-full transition-colors cursor-pointer',
                organiseKind === 'task' ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink'
              )}
            >
              Task
            </button>
            <button
              type="button"
              onClick={() => setOrganiseKind('project')}
              className={cn(
                'px-3 py-1 rounded-full transition-colors cursor-pointer',
                organiseKind === 'project' ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink'
              )}
            >
              Project
            </button>
          </div>
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim()) {
                  void runAction(
                    () =>
                      organiseKind === 'task'
                        ? onQuickCreateTask(draft.trim(), 'high')
                        : onQuickCreateProject(draft.trim(), 'Q1'),
                    `Could not save ${organiseKind}. Nothing was marked complete — please retry.`,
                    organiseKind
                  );
                }
              }}
              placeholder={
                organiseKind === 'task'
                  ? 'e.g., Draft outline for Friday review'
                  : 'e.g., Q1 Portfolio Refresh'
              }
              aria-label={organiseKind === 'task' ? 'New task title' : 'New project title'}
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () =>
                    organiseKind === 'task'
                      ? onQuickCreateTask(draft.trim(), 'high')
                      : onQuickCreateProject(draft.trim(), 'Q1'),
                  `Could not save ${organiseKind}. Nothing was marked complete — please retry.`,
                  organiseKind
                )
              }
            >
              {organiseKind === 'project' ? <FolderKanban className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {submitting ? 'Saving…' : 'Add'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    // ESSENTIALS 3 & FULL FOCUS
    if (step.id === 'essential-focus' || step.id === 'overview-focus') {
      return (
        <div className="mt-3 space-y-2.5">
          {openTasks.length > 0 && (
            <div className="space-y-1">
              <label htmlFor="tour-focus-task" className="text-[11px] text-ink-muted block">
                Focus on an existing task (optional)
              </label>
              <select
                id="tour-focus-task"
                value={selectedFocusTaskId}
                onChange={(e) => setSelectedFocusTaskId(e.target.value)}
                className="w-full h-9 rounded-full border border-input bg-surface px-3 text-xs text-ink"
              >
                <option value="">Open Focus Studio</option>
                {openTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Button
            size="sm"
            className="w-full justify-center"
            onClick={() => onStartFocusPreview(selectedFocusTaskId || openTasks[0]?.id || null)}
          >
            <Play className="w-3.5 h-3.5" />
            {isStepDone ? 'Focus session active' : 'Start Focus Session'}
          </Button>
          {doneBanner}
        </div>
      );
    }

    // FULL TOUR: Tasks
    if (step.id === 'overview-next' || step.id === 'work-tasks') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim()) {
                  void runAction(
                    () => onQuickCreateTask(draft.trim(), 'high'),
                    'Could not save task. Please retry.',
                    'task'
                  );
                }
              }}
              placeholder="Add a real task…"
              aria-label="New task title"
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () => onQuickCreateTask(draft.trim(), 'high'),
                  'Could not save task. Please retry.',
                  'task'
                )
              }
            >
              {submitting ? 'Saving…' : 'Add'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    // FULL TOUR: Projects
    if (step.id === 'work-projects') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Name a project or goal…"
              aria-label="New project title"
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () => onQuickCreateProject(draft.trim(), 'Q1'),
                  'Could not save project. Please retry.',
                  'project'
                )
              }
            >
              {submitting ? 'Saving…' : 'Add'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    // FULL TOUR: Calendar event
    if (step.id === 'work-calendar') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Title a focus block for today…"
              aria-label="New event title"
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () => onQuickCreateEvent(draft.trim(), '14:00'),
                  'Could not save event. Please retry.',
                  'event'
                )
              }
            >
              {submitting ? 'Saving…' : 'Block'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    // FULL TOUR: Habits
    if (step.id === 'overview-habits' || step.id === 'habits-matrix') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add a simple daily habit…"
              aria-label="New habit title"
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () => onQuickCreateHabit(draft.trim()),
                  'Could not save habit. Please retry.',
                  'habit'
                )
              }
            >
              {submitting ? 'Saving…' : 'Add'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    // FULL TOUR: Vault note
    if (step.id === 'vault-workspace') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Title a permanent note…"
              aria-label="New note title"
              className="flex-1 h-9 text-xs"
            />
            <Button
              size="sm"
              disabled={!draft.trim() || submitting}
              onClick={() =>
                void runAction(
                  () => onQuickCreateNote(draft.trim(), ''),
                  'Could not save note. Please retry.',
                  'note'
                )
              }
            >
              {submitting ? 'Saving…' : 'Save'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    // FULL TOUR: Modules toggle
    if (step.moduleId) {
      const active = enabledModules.includes(step.moduleId);
      return (
        <div className="mt-3 flex items-center gap-2">
          <Button
            variant={active ? 'default' : 'outline'}
            size="sm"
            onClick={() => onToggleModule(step.moduleId!)}
          >
            {active ? (
              <>
                <Check className="w-3.5 h-3.5" /> Enabled
              </>
            ) : (
              'Enable module'
            )}
          </Button>
          <span className="text-[11px] text-ink-muted">You can change this anytime in Settings.</span>
        </div>
      );
    }

    // FULL TOUR: Global controls
    if (step.id === 'global-controls') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onOpenSearch}>
              <Search className="w-3.5 h-3.5" />
              Try Search
            </Button>
            <Button variant="outline" size="sm" onClick={onToggleTheme}>
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {isDark ? 'Light mode' : 'Dark mode'}
            </Button>
          </div>
          {doneBanner}
        </div>
      );
    }

    return doneBanner;
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 pointer-events-none"
          role="dialog"
          aria-modal="false"
          aria-labelledby="forma-tour-title"
        >
          {/* Dimmed backdrop with pass-through spotlight hole */}
          {clampedRect ? (
            <>
              <div
                aria-hidden="true"
                className="fixed inset-x-0 top-0 bg-black/48 pointer-events-auto"
                style={{ height: clampedRect.top }}
              />
              <div
                aria-hidden="true"
                className="fixed left-0 bg-black/48 pointer-events-auto"
                style={{
                  top: clampedRect.top,
                  width: clampedRect.left,
                  height: clampedRect.height,
                }}
              />
              <div
                aria-hidden="true"
                className="fixed right-0 bg-black/48 pointer-events-auto"
                style={{
                  top: clampedRect.top,
                  left: clampedRect.left + clampedRect.width,
                  height: clampedRect.height,
                }}
              />
              <div
                aria-hidden="true"
                className="fixed inset-x-0 bottom-0 bg-black/48 pointer-events-auto"
                style={{ top: clampedRect.top + clampedRect.height }}
              />
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{
                  top: clampedRect.top,
                  left: clampedRect.left,
                  width: clampedRect.width,
                  height: clampedRect.height,
                }}
                transition={{ duration: 0.24, ease: MOTION_EASE }}
                className="fixed rounded-[22px] ring-2 ring-white/90 pointer-events-none"
              />
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/48 backdrop-blur-[2px] pointer-events-auto"
              onClick={() => onClose(false)}
            />
          )}

          {/* Tour Card */}
          <motion.div
            ref={cardRef}
            key={`${track}-${step.id}`}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={MOTION_SPRING}
            style={cardStyle}
            className="pointer-events-auto rounded-[26px] border border-rule-strong bg-surface forma-float-shadow flex flex-col overflow-hidden"
          >
            {/* Header Strip */}
            <div className="px-5 pt-4 pb-3 border-b border-rule flex items-center justify-between gap-2 shrink-0">
              <div ref={navPillRef} className="flex items-center gap-1 overflow-x-auto forma-scroll min-w-0">
                {steps.map((s, idx) => {
                  const active = idx === clampedIndex;
                  const done = completedSet.has(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-active-step={active ? 'true' : undefined}
                      onClick={() => onStepChange(idx)}
                      className={cn(
                        'px-2 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0',
                        active
                          ? 'bg-accent text-accent-ink'
                          : done
                          ? 'text-ink bg-surface-muted'
                          : 'text-ink-muted hover:text-ink hover:bg-canvas'
                      )}
                    >
                      {s.sectionLabel}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => onClose(false)}
                aria-label="Pause and close walkthrough"
                title="Pause walkthrough (Esc)"
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="px-5 py-4 overflow-y-auto forma-scroll flex-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                {step.eyebrow}
              </p>
              <h2
                id="forma-tour-title"
                className="mt-1 font-display text-xl sm:text-2xl font-semibold tracking-[-0.03em] text-ink leading-tight"
              >
                {step.title}
              </h2>
              <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                {step.description}
              </p>

              {renderInteractiveControls()}

              {actionError && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2.5 flex items-start justify-between gap-2 text-xs text-danger"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{actionError}</span>
                  </div>
                  {canRetry && (
                    <button
                      type="button"
                      onClick={handleRetryLastAction}
                      className="inline-flex items-center gap-1 font-medium underline underline-offset-2 shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Retry
                    </button>
                  )}
                </div>
              )}

              <p className="mt-3 text-[11px] text-ink-muted leading-relaxed">
                {step.tip}
              </p>
            </div>

            {/* Footer Controls */}
            <div className="px-5 py-3 border-t border-rule bg-surface-elevated flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                {!isFirst ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onStepChange(clampedIndex - 1)}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onClose(true)}
                  >
                    Skip for now
                  </Button>
                )}
                {!isFirst && !isLast && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onClose(false)}
                    className="hidden sm:inline-flex text-ink-muted"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isFirst && !isLast && !isStepDone && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onStepChange(clampedIndex + 1)}
                  >
                    Skip step
                  </Button>
                )}
                {isFirst ? (
                  <Button
                    size="sm"
                    onClick={() => onStepChange(1)}
                  >
                    {track === 'essentials' ? 'Start 2-min setup' : 'Begin tour'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : isLast ? (
                  <Button
                    size="sm"
                    onClick={() => onClose(true)}
                  >
                    Enter workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => onStepChange(clampedIndex + 1)}
                  >
                    Continue
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
