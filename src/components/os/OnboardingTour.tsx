import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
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
import {
  EnvironmentConfig,
  OptionalModuleId,
  ProjectQuarter,
  TaskItem,
  TaskPriority,
  WorkspaceView,
} from '../../types/os';
import {
  buildTourSteps,
  FORMA_PILLARS,
  getReflectionGuidance,
  OnboardingArtifacts,
  OnboardingReflection,
  OnboardingStepMeta,
  OnboardingTrack,
  REFLECTION_QUESTIONS,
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
  environmentConfig?: EnvironmentConfig;
  completedStepIds: string[];
  reflection?: OnboardingReflection;
  onUpdateReflection: (patch: OnboardingReflection) => void;
  artifacts?: OnboardingArtifacts;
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
  onOpenCapture: (kind?: 'task' | 'inbox') => void;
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
  environmentConfig,
  completedStepIds,
  reflection,
  onUpdateReflection,
  artifacts,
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
    () => buildTourSteps({ simpleMode, enabledModules, track, environmentConfig }),
    [simpleMode, enabledModules, track, environmentConfig]
  );

  const clampedIndex = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const step: OnboardingStepMeta = steps[clampedIndex] ?? steps[0];
  const isFirst = clampedIndex === 0;
  const isLast = clampedIndex === steps.length - 1;
  const completedSet = useMemo(() => new Set(completedStepIds), [completedStepIds]);
  const isStepDone = completedSet.has(step.id);

  // Pre-fill suggestions from real artifacts saved in earlier stages
  const defaultDraft = useMemo(() => {
    if (step.id === 'essential-organise' && artifacts?.capturedTitle) return artifacts.capturedTitle;
    if (step.id === 'essential-plan' && artifacts?.organisedTitle) return `Focus: ${artifacts.organisedTitle}`;
    return '';
  }, [step.id, artifacts]);

  // Interactive form state keyed by step so inputs cleanly reset without setState-in-effect
  const formKey = `${track}:${step.id}`;
  const [formState, setFormState] = useState<{
    key: string;
    draft: string;
    touched: boolean;
    error: string | null;
    canRetry: boolean;
  }>({
    key: formKey,
    draft: '',
    touched: false,
    error: null,
    canRetry: false,
  });
  const draft = formState.key === formKey && formState.touched ? formState.draft : defaultDraft;
  const actionError = formState.key === formKey ? formState.error : null;
  const canRetry = formState.key === formKey ? formState.canRetry : false;

  const setDraft = (val: string) =>
    setFormState((prev) => ({
      key: formKey,
      draft: val,
      touched: true,
      error: prev.key === formKey ? prev.error : null,
      canRetry: prev.key === formKey ? prev.canRetry : false,
    }));

  const setActionError = (err: string | null, retryable = false) =>
    setFormState((prev) => ({
      key: formKey,
      draft: prev.key === formKey && prev.touched ? prev.draft : defaultDraft,
      touched: prev.key === formKey ? prev.touched : false,
      error: err,
      canRetry: retryable,
    }));

  const [organiseKind, setOrganiseKind] = useState<'task' | 'project'>('task');
  const [planTime, setPlanTime] = useState('14:00');
  const [selectedFocusTaskId, setSelectedFocusTaskId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingExamples, setLoadingExamples] = useState(false);

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [cardH, setCardH] = useState(360);
  const cardRef = useRef<HTMLDivElement>(null);
  const navPillRef = useRef<HTMLDivElement>(null);
  const scrolledForStepRef = useRef<string | null>(null);
  const lastRetryRef = useRef<{ fn: () => Promise<boolean>; emptyMsg: string; retryLabel: string } | null>(null);

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done').slice(0, 6), [tasks]);
  const reflectionGuidance = useMemo(() => getReflectionGuidance(reflection), [reflection]);

  // Navigate to the step's target view when active
  useEffect(() => {
    if (!open || !step.view) return;
    onNavigate(step.view);
  }, [open, step.view, onNavigate]);

  // Keep active step pill scrolled into view
  useEffect(() => {
    if (!open || !step.id) return;
    const container = navPillRef.current;
    const activeBtn = container?.querySelector<HTMLElement>('[data-active-step="true"]');
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [open, step.id]);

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
    if (!open || !cardRef.current || !step.id) return;
    const el = cardRef.current;
    const measure = () => setCardH(el.getBoundingClientRect().height || 360);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, step.id]);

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
    let rafId = 0;

    const scrollAndMeasure = () => {
      if (!step.centered && step.target) {
        const el = document.querySelector<HTMLElement>(step.target);
        if (el && scrolledForStepRef.current !== step.id) {
          scrolledForStepRef.current = step.id;
          const isMobileView = window.innerWidth < 640;
          el.scrollIntoView({
            behavior: 'smooth',
            block: isMobileView ? 'start' : 'center',
            inline: 'nearest',
          });
        }
      }
      measureTarget();
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        measureTarget();
      });
    };

    scheduleMeasure();

    let mo: MutationObserver | null = null;
    if (!step.centered && step.target && typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(scheduleMeasure);
      mo.observe(document.body, { childList: true, subtree: true });
    }

    timers.push(window.setTimeout(scrollAndMeasure, 90));
    timers.push(window.setTimeout(measureTarget, 320));
    timers.push(window.setTimeout(measureTarget, 650));

    window.addEventListener('scroll', measureTarget, { passive: true, capture: true });
    window.addEventListener('resize', measureTarget);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      if (rafId) window.cancelAnimationFrame(rafId);
      mo?.disconnect();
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
      setFormState({ key: formKey, draft: '', touched: true, error: null, canRetry: false });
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

  // Compute safe popover card position without relying on inline transform (which Framer Motion overrides)
  const isMobile = viewport.w < 640;
  const isWideCentered = step.id === 'reflection' || step.id === 'essential-discover' || step.id === 'welcome';
  const cardWidth = Math.min(step.centered ? (isWideCentered ? 620 : 560) : 430, viewport.w - 24);
  const clampedRect = rect
    ? {
        top: Math.max(8, rect.top - PAD),
        left: Math.max(8, rect.left - PAD),
        width: Math.min(viewport.w - 16, rect.width + PAD * 2),
        height: Math.min(viewport.h - 16, rect.height + PAD * 2),
      }
    : null;

  let useCenteredLayout = Boolean(step.centered || !clampedRect);
  let cardStyle: React.CSSProperties = {};

  if (!useCenteredLayout && clampedRect) {
    const safeTop = isMobile ? 12 : 76;
    const safeBottom = isMobile ? 84 : 20;

    if (isMobile) {
      const spaceBelow = viewport.h - safeBottom - (clampedRect.top + clampedRect.height) - 12;
      const spaceAbove = clampedRect.top - safeTop - 12;
      const minComfort = Math.min(cardH, 240);

      if (spaceBelow >= minComfort && spaceBelow >= spaceAbove) {
        const top = clampedRect.top + clampedRect.height + 12;
        cardStyle = {
          position: 'fixed',
          top,
          left: 12,
          right: 12,
          maxHeight: Math.min(Math.max(200, viewport.h - safeBottom - top), 480),
        };
      } else if (spaceAbove >= minComfort) {
        const avail = Math.min(Math.max(200, spaceAbove), 480);
        const top = Math.max(safeTop, clampedRect.top - Math.min(cardH, avail) - 12);
        cardStyle = {
          position: 'fixed',
          top,
          left: 12,
          right: 12,
          maxHeight: avail,
        };
      } else {
        useCenteredLayout = true;
      }
    } else {
      const spaceBelow = viewport.h - safeBottom - (clampedRect.top + clampedRect.height) - 14;
      const spaceAbove = clampedRect.top - safeTop - 14;
      const spaceRight = viewport.w - 16 - (clampedRect.left + clampedRect.width) - 16;
      const spaceLeft = clampedRect.left - 16 - 16;

      if (spaceBelow >= cardH) {
        const top = clampedRect.top + clampedRect.height + 14;
        cardStyle = {
          position: 'fixed',
          top,
          left: Math.max(16, Math.min(viewport.w - cardWidth - 16, clampedRect.left)),
          width: cardWidth,
          maxHeight: Math.min(viewport.h - safeBottom - top, 680),
        };
      } else if (spaceAbove >= cardH) {
        cardStyle = {
          position: 'fixed',
          top: Math.max(safeTop, clampedRect.top - cardH - 14),
          left: Math.max(16, Math.min(viewport.w - cardWidth - 16, clampedRect.left)),
          width: cardWidth,
          maxHeight: Math.min(clampedRect.top - 14 - safeTop, 680),
        };
      } else if (spaceRight >= cardWidth) {
        const maxH = viewport.h - safeTop - safeBottom;
        cardStyle = {
          position: 'fixed',
          top: Math.max(safeTop, Math.min(viewport.h - safeBottom - Math.min(cardH, maxH), clampedRect.top)),
          left: clampedRect.left + clampedRect.width + 16,
          width: cardWidth,
          maxHeight: maxH,
        };
      } else if (spaceLeft >= cardWidth) {
        const maxH = viewport.h - safeTop - safeBottom;
        cardStyle = {
          position: 'fixed',
          top: Math.max(safeTop, Math.min(viewport.h - safeBottom - Math.min(cardH, maxH), clampedRect.top)),
          left: Math.max(16, clampedRect.left - cardWidth - 16),
          width: cardWidth,
          maxHeight: maxH,
        };
      } else {
        useCenteredLayout = true;
      }
    }
  }

  if (useCenteredLayout) {
    cardStyle = {
      width: cardWidth,
      maxHeight: isMobile ? Math.min(viewport.h - 104, 600) : Math.min(viewport.h - 48, 720),
    };
  }

  // Real completed summary for the completion screen (zero fabricated metrics)
  const accomplishedItems = useMemo(() => {
    const out: string[] = [];
    if (completedSet.has('essential-capture')) {
      out.push(
        artifacts?.capturedTitle
          ? `Captured “${artifacts.capturedTitle}” into your Inbox`
          : 'Captured a thought into your Inbox'
      );
    }
    if (completedSet.has('essential-organise')) {
      out.push(
        artifacts?.organisedTitle
          ? `Created ${artifacts.organisedKind === 'project' ? 'project' : 'task'} “${artifacts.organisedTitle}”`
          : 'Turned intent into a task or project'
      );
    }
    if (completedSet.has('essential-plan')) {
      out.push(
        artifacts?.plannedTitle
          ? `Scheduled “${artifacts.plannedTitle}” on your Calendar`
          : 'Blocked time on your Calendar'
      );
    }
    if (completedSet.has('essential-focus')) {
      out.push(
        artifacts?.focusedTitle
          ? `Started a focus session on “${artifacts.focusedTitle}”`
          : 'Started a focus session in Focus Studio'
      );
    }
    return out;
  }, [completedSet, artifacts]);

  const renderDoneBanner = (msg: string) =>
    isStepDone ? (
      <div className="mt-3 rounded-xl border border-rule-strong bg-surface-elevated px-3.5 py-2.5 flex items-center gap-2 text-xs text-ink">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{msg}</span>
      </div>
    ) : null;

  const renderInteractiveControls = () => {
    // WELCOME
    if (step.id === 'welcome') {
      return (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 border-y border-rule py-3.5">
            {FORMA_PILLARS.map((pillar) => (
              <div key={pillar.id} className="space-y-0.5">
                <p className="text-xs font-semibold text-ink">{pillar.label}</p>
                <p className="text-[11px] text-ink-muted leading-snug">{pillar.summary}</p>
              </div>
            ))}
          </div>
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
                <span className={cn('font-mono text-[10px] uppercase tracking-[0.06em]', simpleMode ? 'opacity-80' : 'text-ink-muted')}>
                  Recommended
                </span>
              </div>
              <p className={cn('mt-1 text-xs leading-relaxed', simpleMode ? 'opacity-85' : 'text-ink-secondary')}>
                A calm starting layout covering Overview, Work, Habits and Review. Everything else stays one click away.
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
                <span className={cn('font-mono text-[10px] uppercase tracking-[0.06em]', !simpleMode ? 'opacity-80' : 'text-ink-muted')}>
                  Full OS
                </span>
              </div>
              <p className={cn('mt-1 text-xs leading-relaxed', !simpleMode ? 'opacity-85' : 'text-ink-secondary')}>
                Open Inbox, Knowledge Vault, Personal CRM and optional specialist modules immediately.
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

    // REFLECTION & STARTING POINT
    if (step.id === 'reflection') {
      return (
        <div className="mt-4 space-y-4">
          <div className="space-y-3.5">
            {REFLECTION_QUESTIONS.map((q, qIdx) => {
              const selected = reflection?.[q.key];
              return (
                <div key={q.key} className="space-y-1.5">
                  <p className="text-xs font-medium text-ink">
                    <span className="font-mono text-[10px] text-ink-muted mr-2 tabular-nums">
                      0{qIdx + 1}
                    </span>
                    {q.prompt}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {q.options.map((opt) => {
                      const active = selected === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            onUpdateReflection({
                              ...(reflection ?? {}),
                              [q.key]: opt.value,
                              skipped: false,
                            })
                          }
                          className={cn(
                            'px-3 py-1.5 rounded-full border text-xs transition-colors cursor-pointer',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas text-ink-secondary border-rule hover:border-rule-strong hover:text-ink'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {reflectionGuidance && (
            <div className="rounded-2xl border border-rule-strong bg-surface-elevated px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed">
              {reflectionGuidance}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onUpdateReflection({ ...(reflection ?? {}), skipped: true });
                onStepChange(clampedIndex + 1);
              }}
              className="text-xs text-ink-muted hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              Skip reflection
            </button>
            <span className="font-mono text-[10px] text-ink-muted">
              Saved privately on this device
            </span>
          </div>
        </div>
      );
    }

    // DISCOVER THE REST
    if (step.id === 'essential-discover') {
      return (
        <div className="mt-4 space-y-3">
          <div className="divide-y divide-rule rounded-2xl border border-rule bg-canvas px-4">
            {FORMA_PILLARS.map((pillar) => {
              const needsFull = simpleMode && Boolean(pillar.requiresFullMode);
              return (
                <div
                  key={pillar.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      {pillar.label}
                      {needsFull && (
                        <span className="ml-2 font-mono text-[10px] font-normal text-ink-muted">
                          Full OS
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-ink-secondary leading-snug">{pillar.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (needsFull) onSetSimpleMode(false);
                      onNavigate(pillar.targetView);
                    }}
                    className="text-[11px] font-medium text-ink hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    Preview view
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onSwitchTrack('full', 1)}
            className="w-full rounded-2xl border border-rule bg-surface-elevated px-3.5 py-2.5 text-xs text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors flex items-center justify-between cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Compass className="w-3.5 h-3.5" />
              Optional: walk through the complete Full OS tour
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }

    // READY / COMPLETION
    if (step.id === 'essential-ready' || step.id === 'settings-ready') {
      return (
        <div className="mt-4 space-y-3">
          {accomplishedItems.length > 0 && (
            <div className="rounded-2xl border border-rule bg-canvas p-4 space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                What you created during setup
              </p>
              <ul className="space-y-1.5">
                {accomplishedItems.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-xs text-ink">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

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
              onClick={() => onSwitchTrack('full', 1)}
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

    // STAGE 1: CAPTURE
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
                if (e.key === 'Enter' && draft.trim() && !submitting) {
                  void runAction(
                    () => onQuickCreateInbox(draft.trim()),
                    'Saving failed. Nothing was marked complete — please retry.',
                    'capture'
                  );
                }
              }}
              placeholder="e.g., Plan my week before Sunday evening"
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
              onClick={() => onOpenCapture('inbox')}
              className="text-[11px] text-ink-secondary hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              Or open the Capture dialog (set to Inbox)
            </button>
          )}
          {renderDoneBanner('Saved to your Inbox. That thought now has a reliable place.')}
        </div>
      );
    }

    // STAGE 2: ORGANISE (real Task or Project, pre-filled from Capture!)
    if (step.id === 'essential-organise') {
      return (
        <div className="mt-3 space-y-2.5">
          {artifacts?.capturedTitle && !isStepDone && (
            <p className="text-[11px] text-ink-secondary">
              Pre-filled from your capture: <span className="font-medium text-ink">“{artifacts.capturedTitle}”</span>
            </p>
          )}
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
                if (e.key === 'Enter' && draft.trim() && !submitting) {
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
                  : 'e.g., Portfolio Refresh'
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
              {submitting ? 'Saving…' : organiseKind === 'project' ? 'Create' : 'Add'}
            </Button>
          </div>
          {renderDoneBanner('Saved. That is the difference between remembering something and giving it a clear next action.')}
        </div>
      );
    }

    // STAGE 3: PLAN (real Calendar event)
    if (step.id === 'essential-plan' || step.id === 'work-calendar') {
      return (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim() && !submitting) {
                  void runAction(
                    () => onQuickCreateEvent(draft.trim(), planTime),
                    'Could not save calendar block. Please retry.',
                    'event'
                  );
                }
              }}
              placeholder="Title a focus block for today…"
              aria-label="New event title"
              className="flex-1 h-9 text-xs"
            />
            <input
              type="time"
              value={planTime}
              onChange={(e) => setPlanTime(e.target.value || '14:00')}
              aria-label="Start time"
              className="h-9 rounded-full border border-input bg-surface px-3 text-xs font-mono text-ink shrink-0"
            />
          </div>
          <Button
            size="sm"
            className="w-full justify-center"
            disabled={!draft.trim() || submitting}
            onClick={() =>
              void runAction(
                () => onQuickCreateEvent(draft.trim(), planTime),
                'Could not save calendar block. Please retry.',
                'event'
              )
            }
          >
            <Calendar className="w-3.5 h-3.5" />
            {submitting ? 'Scheduling…' : `Schedule today at ${planTime}`}
          </Button>
          {renderDoneBanner('Scheduled on your real Calendar. Events, deadlines, and tasks now live together.')}
        </div>
      );
    }

    // STAGE 4: FOCUS
    if (step.id === 'essential-focus' || step.id === 'overview-focus') {
      return (
        <div className="mt-3 space-y-2.5">
          {openTasks.length > 0 && (
            <div className="space-y-1">
              <label htmlFor="tour-focus-task" className="text-[11px] text-ink-muted block">
                Link a task to focus on (optional)
              </label>
              <select
                id="tour-focus-task"
                value={selectedFocusTaskId || openTasks[0]?.id || ''}
                onChange={(e) => setSelectedFocusTaskId(e.target.value)}
                className="w-full h-9 rounded-full border border-input bg-surface px-3 text-xs text-ink"
              >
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
            {isStepDone ? 'Focus session started' : 'Start Focus Session'}
          </Button>
          {renderDoneBanner('Session started in Focus Studio. You moved from thought to real action.')}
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
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim() && !submitting) {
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
          {renderDoneBanner('Confirmed saved. Ready to continue.')}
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
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim() && !submitting) {
                  void runAction(
                    () => onQuickCreateProject(draft.trim(), 'Q1'),
                    'Could not save project. Please retry.',
                    'project'
                  );
                }
              }}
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
          {renderDoneBanner('Confirmed saved. Ready to continue.')}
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
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim() && !submitting) {
                  void runAction(
                    () => onQuickCreateHabit(draft.trim()),
                    'Could not save habit. Please retry.',
                    'habit'
                  );
                }
              }}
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
          {renderDoneBanner('Confirmed saved. Ready to continue.')}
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
              onChange={(e) => {
                setDraft(e.target.value);
                if (actionError) setActionError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim() && !submitting) {
                  void runAction(
                    () => onQuickCreateNote(draft.trim(), ''),
                    'Could not save note. Please retry.',
                    'note'
                  );
                }
              }}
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
          {renderDoneBanner('Confirmed saved. Ready to continue.')}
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
          <span className="text-[11px] text-ink-muted">Change anytime in Settings.</span>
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
          {renderDoneBanner('Confirmed. Theme preference updated.')}
        </div>
      );
    }

    return renderDoneBanner('Confirmed saved. Ready to continue.');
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
                className="fixed inset-x-0 top-0 bg-black/50 pointer-events-auto"
                style={{ height: clampedRect.top }}
              />
              <div
                aria-hidden="true"
                className="fixed left-0 bg-black/50 pointer-events-auto"
                style={{
                  top: clampedRect.top,
                  width: clampedRect.left,
                  height: clampedRect.height,
                }}
              />
              <div
                aria-hidden="true"
                className="fixed right-0 bg-black/50 pointer-events-auto"
                style={{
                  top: clampedRect.top,
                  left: clampedRect.left + clampedRect.width,
                  height: clampedRect.height,
                }}
              />
              <div
                aria-hidden="true"
                className="fixed inset-x-0 bottom-0 bg-black/50 pointer-events-auto"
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
                className="fixed rounded-[22px] ring-2 ring-white/95 shadow-[0_0_0_4px_rgba(0,0,0,0.35)] pointer-events-none"
              />
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/55 pointer-events-auto"
              onClick={() => onClose(false)}
            />
          )}

          {/* Tour Card */}
          <div
            className={cn(
              'fixed inset-0 z-10 pointer-events-none',
              useCenteredLayout && 'flex items-center justify-center p-3 sm:p-6 max-sm:pb-20'
            )}
          >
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
                  className="w-10 h-10 -mr-1.5 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors shrink-0 cursor-pointer"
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
                className="mt-1 font-display text-xl sm:text-2xl font-semibold tracking-[-0.03em] text-ink leading-tight text-balance"
              >
                {step.title}
              </h2>
              <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                {step.description}
              </p>

              {(step.lookingAt || step.whatToClick || step.whyItMatters) && (
                <dl className="mt-3 grid grid-cols-1 gap-1.5 rounded-2xl border border-rule bg-surface-elevated px-3.5 py-2.5 text-[11px] leading-snug">
                  {step.lookingAt && (
                    <div>
                      <dt className="inline font-medium text-ink">Where: </dt>
                      <dd className="inline text-ink-secondary">{step.lookingAt}</dd>
                    </div>
                  )}
                  {step.whatToClick && (
                    <div>
                      <dt className="inline font-medium text-ink">Next action: </dt>
                      <dd className="inline text-ink-secondary">{step.whatToClick}</dd>
                    </div>
                  )}
                  {step.whyItMatters && (
                    <div>
                      <dt className="inline font-medium text-ink">Why: </dt>
                      <dd className="inline text-ink-secondary">{step.whyItMatters}</dd>
                    </div>
                  )}
                </dl>
              )}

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
            <div className="px-4 sm:px-5 py-3 border-t border-rule bg-surface-elevated flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1">
                {!isFirst && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onStepChange(clampedIndex - 1)}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </Button>
                )}
                {!isLast && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onClose(true)}
                    className="min-h-[44px] sm:min-h-[36px] text-ink-muted hover:text-ink"
                  >
                    Skip
                  </Button>
                )}
                {!isFirst && !isLast && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onClose(false)}
                    className="hidden sm:inline-flex min-h-[36px] text-ink-muted"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isFirst && !isLast && !isStepDone && step.requiredAction && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onStepChange(clampedIndex + 1)}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    Skip step
                  </Button>
                )}
                {isFirst ? (
                  <Button
                    size="sm"
                    onClick={() => onStepChange(1)}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    Continue
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : step.id === 'reflection' ? (
                  <Button
                    size="sm"
                    onClick={() => onStepChange(clampedIndex + 1)}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    {track === 'essentials' ? 'Begin hands-on setup' : 'Continue'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : isLast ? (
                  <Button
                    size="sm"
                    onClick={() => onClose(true)}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    Enter workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => onStepChange(clampedIndex + 1)}
                    className="min-h-[44px] sm:min-h-[36px]"
                  >
                    Continue
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
