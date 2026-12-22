import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  FolderKanban,
  GraduationCap,
  Inbox,
  Layers,
  LayoutGrid,
  Moon,
  Pause,
  Play,
  Plus,
  Radar,
  RefreshCcw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Timer,
  Wallet,
  X,
} from 'lucide-react';
import {
  OptionalModuleId,
  ProjectQuarter,
  TaskPriority,
  WorkspaceView,
} from '../../types/os';
import {
  buildTourSteps,
  FORMA_PILLARS,
  OnboardingStepMeta,
  STARTER_PRESETS,
  StarterPresetId,
} from '../../core/onboarding';
import {
  AnimatedCheck,
  MOTION_EASE,
  SpringProgressBar,
  TACTILE_SPRING,
} from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

const STEP_ICONS: Record<string, typeof Compass> = {
  welcome: Compass,
  'overview-today': LayoutGrid,
  'overview-next': Target,
  'overview-focus': Timer,
  'overview-habits': Activity,
  'overview-radar': Radar,
  'inbox-capture': Inbox,
  'work-projects': FolderKanban,
  'work-tasks': Target,
  'work-calendar': Calendar,
  'habits-matrix': CheckCircle2,
  'vault-workspace': BookOpen,
  'module-academics': GraduationCap,
  'module-agency': Briefcase,
  'module-finance': Wallet,
  'review-checklist': RefreshCcw,
  'global-controls': Search,
  'settings-ready': Settings,
};

const QUICK_DUMP_CHIPS = [
  'Reply to an overdue message',
  'Sketch out top 3 priorities',
  'Archive old desktop notes',
];

const QUICK_OVERVIEW_TASKS = [
  'Review top priorities for today',
  'Clear 5 unread messages',
];

const MODULE_CHOICES: Array<{
  id: OptionalModuleId;
  label: string;
  caption: string;
  icon: typeof GraduationCap;
}> = [
  { id: 'academics', label: 'Academics', caption: 'Courses & GPA', icon: GraduationCap },
  { id: 'agency', label: 'Agency', caption: 'Clients & MRR', icon: Briefcase },
  { id: 'finance', label: 'Finance', caption: 'Ledger & cash', icon: Wallet },
];

interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const SPOT_PAD = 10;

interface OnboardingTourProps {
  open: boolean;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onClose: (markCompleted: boolean) => void;
  onNavigate: (view: WorkspaceView) => void;
  simpleMode: boolean;
  onSetSimpleMode: (simple: boolean) => void;
  enabledModules: OptionalModuleId[];
  onToggleModule: (mod: OptionalModuleId) => void;
  onApplyStarterPreset: (presetId: StarterPresetId) => void;
  completedStepIds: string[];
  onMarkStepDone: (stepId: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onStartFocusPreview: () => void;
  onQuickCreateInbox: (title: string) => Promise<boolean>;
  onQuickCreateProject: (title: string, quarter: ProjectQuarter) => Promise<boolean>;
  onQuickCreateTask: (title: string, priority?: TaskPriority) => Promise<boolean>;
  onQuickCreateEvent: (title: string, startTime: string) => Promise<boolean>;
  onQuickCreateHabit: (title: string, cue?: string) => Promise<boolean>;
  onQuickCreateNote: (title: string, body: string) => Promise<boolean>;
  onOpenSearch: () => void;
  isWorkspaceEmpty: boolean;
  onLoadStarterData: () => Promise<void>;
}

export function OnboardingTour({
  open,
  stepIndex,
  onStepChange,
  onClose,
  onNavigate,
  simpleMode,
  onSetSimpleMode,
  enabledModules,
  onToggleModule,
  onApplyStarterPreset,
  completedStepIds,
  onMarkStepDone,
  isDark,
  onToggleTheme,
  onStartFocusPreview,
  onQuickCreateInbox,
  onQuickCreateProject,
  onQuickCreateTask,
  onQuickCreateEvent,
  onQuickCreateHabit,
  onQuickCreateNote,
  onOpenSearch,
  isWorkspaceEmpty,
  onLoadStarterData,
}: OnboardingTourProps) {
  const steps: OnboardingStepMeta[] = useMemo(
    () => buildTourSteps({ simpleMode, enabledModules }),
    [simpleMode, enabledModules]
  );

  const safeIndex = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const step = steps[safeIndex];
  const Icon = STEP_ICONS[step.id] ?? Compass;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;
  const progressPct = Math.round(((safeIndex + 1) / steps.length) * 100);
  const completedSet = useMemo(() => new Set(completedStepIds), [completedStepIds]);

  const sections = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ key: string; label: string; firstIdx: number }> = [];
    steps.forEach((s, idx) => {
      if (!seen.has(s.sectionKey)) {
        seen.add(s.sectionKey);
        out.push({ key: s.sectionKey, label: s.sectionLabel, firstIdx: idx });
      }
    });
    return out;
  }, [steps]);

  const [direction, setDirection] = useState<1 | -1>(1);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [cardH, setCardH] = useState(430);
  const [activePreset, setActivePreset] = useState<StarterPresetId | null>(null);

  // Follow-along drafts
  const [overviewTaskDraft, setOverviewTaskDraft] = useState('');
  const [inboxDraft, setInboxDraft] = useState('');
  const [projectDraft, setProjectDraft] = useState('');
  const [projectQuarter, setProjectQuarter] = useState<ProjectQuarter>('Q1');
  const [taskDraft, setTaskDraft] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('now');
  const [eventDraft, setEventDraft] = useState('Focus Work Block');
  const [eventTime, setEventTime] = useState('14:00');
  const [habitDraft, setHabitDraft] = useState('');
  const [habitCue, setHabitCue] = useState('After morning coffee');
  const [noteTitle, setNoteTitle] = useState('My Operating Principles');
  const [noteBody, setNoteBody] = useState('Keep priorities visible, clear inbox weekly, and protect deep focus.');

  const rafRef = useRef<number | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const dialogRootRef = useRef<HTMLDivElement | null>(null);
  const sectionStripRef = useRef<HTMLDivElement | null>(null);
  const targetPendingSinceRef = useRef<number>(0);

  useEffect(() => {
    if (!open || !sectionStripRef.current) return;
    const activeBtn = sectionStripRef.current.querySelector('[data-active-section="true"]') as HTMLElement | null;
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [open, step.sectionKey]);

  const goToStep = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(steps.length - 1, next));
      setDirection(clamped >= safeIndex ? 1 : -1);
      onStepChange(clamped);
    },
    [steps.length, safeIndex, onStepChange]
  );

  useEffect(() => {
    if (!open || !step.view) return;
    onNavigate(step.view);
  }, [open, step.view, onNavigate]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport((prev) => (prev.w === vw && prev.h === vh ? prev : { w: vw, h: vh }));

    if (cardRef.current) {
      const h = Math.round(cardRef.current.getBoundingClientRect().height);
      if (h > 100) {
        setCardH((prev) => (Math.abs(prev - h) <= 3 ? prev : h));
      }
    }
    if (!open || step.centered || !step.target) {
      setRect((prev) => (prev === null ? prev : null));
      return;
    }
    const el = document.querySelector(step.target) as HTMLElement | null;
    if (!el) {
      if (performance.now() - targetPendingSinceRef.current > 750) {
        setRect((prev) => (prev === null ? prev : null));
      }
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      if (performance.now() - targetPendingSinceRef.current > 750) {
        setRect((prev) => (prev === null ? prev : null));
      }
      return;
    }
    const left = Math.round(Math.max(4, r.left - SPOT_PAD));
    const top = Math.round(Math.max(4, r.top - SPOT_PAD));
    const width = Math.round(Math.max(28, Math.min(vw - 4 - left, r.right + SPOT_PAD - left)));
    const height = Math.round(Math.max(28, Math.min(vh - 4 - top, r.bottom + SPOT_PAD - top)));
    const next: TargetRect = { x: left, y: top, width, height };
    setRect((prev) => {
      if (
        prev &&
        Math.abs(prev.x - next.x) <= 1 &&
        Math.abs(prev.y - next.y) <= 1 &&
        Math.abs(prev.width - next.width) <= 1 &&
        Math.abs(prev.height - next.height) <= 1
      ) {
        return prev;
      }
      return next;
    });
  }, [open, step.centered, step.target]);

  useLayoutEffect(() => {
    if (!open) return;
    targetPendingSinceRef.current = performance.now();

    if (!step.centered && step.target) {
      let scrolledThisStep = false;
      const tryScrollTarget = () => {
        if (scrolledThisStep) return;
        const el = document.querySelector(step.target!) as HTMLElement | null;
        if (!el) return;
        scrolledThisStep = true;
        const r = el.getBoundingClientRect();
        const needsTopRoom =
          r.width > window.innerWidth * 0.55 &&
          window.innerHeight - r.bottom < 495 &&
          r.top > 120;
        if (r.top < 84 || r.bottom > window.innerHeight - 90 || needsTopRoom) {
          const targetScrollTop = Math.max(0, window.scrollY + r.top - 96);
          window.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
        }
      };
      const scrollTimers = [80, 320].map((ms) => window.setTimeout(tryScrollTarget, ms));
      const timers = [0, 150, 320, 600, 880].map((ms) => window.setTimeout(measureTarget, ms));
      const scheduleMeasure = () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(measureTarget);
      };
      const observeRoot = document.querySelector('main') ?? document.body;
      const observer = new MutationObserver((mutations) => {
        const relevant = mutations.some(
          (m) => !dialogRootRef.current || !dialogRootRef.current.contains(m.target)
        );
        if (relevant) scheduleMeasure();
      });
      observer.observe(observeRoot, { childList: true, subtree: true });
      window.addEventListener('resize', scheduleMeasure);
      window.addEventListener('scroll', scheduleMeasure, true);
      return () => {
        scrollTimers.forEach((t) => window.clearTimeout(t));
        timers.forEach((t) => window.clearTimeout(t));
        observer.disconnect();
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        window.removeEventListener('resize', scheduleMeasure);
        window.removeEventListener('scroll', scheduleMeasure, true);
      };
    }

    const t = window.setTimeout(measureTarget, 40);
    const onResize = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(measureTarget);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(t);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResize);
    };
  }, [open, step.centered, step.target, measureTarget]);

  // Keyboard navigation (Escape pauses & saves progress; Arrows navigate)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === 'Escape') {
        onClose(false);
        return;
      }
      if (typing) return;
      if (e.key === 'ArrowRight' && !isLast) {
        e.preventDefault();
        goToStep(safeIndex + 1);
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        goToStep(safeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isFirst, isLast, safeIndex, goToStep, onClose]);

  const handleQuickOverviewTask = async (val?: string) => {
    const clean = (val ?? overviewTaskDraft).trim();
    if (!clean) return;
    const ok = await onQuickCreateTask(clean, 'now');
    if (!ok) return;
    if (!val) setOverviewTaskDraft('');
    onMarkStepDone('overview-next');
  };

  const handleDumpInbox = async (val?: string) => {
    const clean = (val ?? inboxDraft).trim();
    if (!clean) return;
    const ok = await onQuickCreateInbox(clean);
    if (!ok) return;
    if (!val) setInboxDraft('');
    onMarkStepDone('inbox-capture');
  };

  const handleAddProject = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = projectDraft.trim();
    if (!clean) return;
    const ok = await onQuickCreateProject(clean, projectQuarter);
    if (!ok) return;
    setProjectDraft('');
    onMarkStepDone('work-projects');
  };

  const handleAddTask = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = taskDraft.trim();
    if (!clean) return;
    const ok = await onQuickCreateTask(clean, taskPriority);
    if (!ok) return;
    setTaskDraft('');
    onMarkStepDone('work-tasks');
  };

  const handleAddEvent = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = eventDraft.trim();
    if (!clean) return;
    const ok = await onQuickCreateEvent(clean, eventTime || '14:00');
    if (!ok) return;
    onMarkStepDone('work-calendar');
  };

  const handleAddHabit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = habitDraft.trim();
    if (!clean) return;
    const ok = await onQuickCreateHabit(clean, habitCue.trim());
    if (!ok) return;
    setHabitDraft('');
    onMarkStepDone('habits-matrix');
  };

  const handleAddNote = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = noteTitle.trim();
    if (!clean) return;
    const ok = await onQuickCreateNote(clean, noteBody.trim());
    if (!ok) return;
    onMarkStepDone('vault-workspace');
  };

  const handleLoadSamples = async () => {
    await onLoadStarterData();
    onNavigate('command');
    onClose(true);
  };

  const stepDone = completedSet.has(step.id);

  // Responsive card positioning around spotlight cutout
  const isMobile = viewport.w < 640;
  const isCentered = !isMobile && (step.centered || !rect);
  const cardWidth = step.id === 'welcome' ? Math.min(590, viewport.w - 32) : Math.min(448, viewport.w - 32);
  const estimatedHeight = Math.max(300, Math.min(cardH, viewport.h - 32));
  const gap = 16;

  let cardStyle: React.CSSProperties = {};
  if (isMobile) {
    cardStyle = { left: 12, right: 12, bottom: 12 };
  } else if (isCentered) {
    cardStyle = {
      left: Math.round(Math.max(16, (viewport.w - cardWidth) / 2)),
      top: Math.round(Math.max(16, (viewport.h - estimatedHeight) / 2)),
      width: cardWidth,
    };
  } else if (rect) {
    const spaceRight = viewport.w - (rect.x + rect.width);
    const spaceLeft = rect.x;
    const spaceBelow = viewport.h - (rect.y + rect.height);
    const spaceAbove = rect.y;

    let left = Math.max(16, Math.min(viewport.w - cardWidth - 16, rect.x + rect.width / 2 - cardWidth / 2));
    let top = rect.y + rect.height + gap;

    if (spaceBelow >= estimatedHeight + gap) {
      top = rect.y + rect.height + gap;
    } else if (spaceAbove >= estimatedHeight + gap) {
      top = rect.y - estimatedHeight - gap;
    } else if (spaceRight >= cardWidth + gap + 16) {
      left = rect.x + rect.width + gap;
      top = Math.max(16, Math.min(viewport.h - estimatedHeight - 16, rect.y + rect.height / 2 - estimatedHeight / 2));
    } else if (spaceLeft >= cardWidth + gap + 16) {
      left = rect.x - cardWidth - gap;
      top = Math.max(16, Math.min(viewport.h - estimatedHeight - 16, rect.y + rect.height / 2 - estimatedHeight / 2));
    } else if (spaceBelow >= spaceAbove && spaceBelow >= 220) {
      top = rect.y + rect.height + gap;
    } else if (spaceAbove >= 220) {
      top = Math.max(16, rect.y - estimatedHeight - gap);
    } else {
      top = viewport.h - estimatedHeight - 16;
      left = viewport.w - cardWidth - 16;
    }

    cardStyle = {
      left: Math.round(Math.max(16, Math.min(viewport.w - cardWidth - 16, left))),
      top: Math.round(Math.max(16, Math.min(viewport.h - estimatedHeight - 16, top))),
      width: cardWidth,
    };
  }

  const spotlightVisible = open && !step.centered && rect !== null;
  const doneInteractiveCount = completedStepIds.length;

  return (
    <AnimatePresence>
      {open && (
        <div
          ref={dialogRootRef}
          className="fixed inset-0 z-50 pointer-events-none"
          role="dialog"
          aria-modal="false"
          aria-label="FORMA interactive guided walkthrough"
        >
          {/* 4-panel pass-through scrim around target rect so clicks inside highlighted UI reach real controls */}
          {spotlightVisible && rect ? (
            <>
              <div
                onClick={() => onClose(false)}
                aria-hidden="true"
                style={{ top: 0, left: 0, right: 0, height: Math.max(0, rect.y) }}
                className="fixed bg-[rgba(8,8,10,0.56)] pointer-events-auto"
              />
              <div
                onClick={() => onClose(false)}
                aria-hidden="true"
                style={{ top: rect.y + rect.height, left: 0, right: 0, bottom: 0 }}
                className="fixed bg-[rgba(8,8,10,0.56)] pointer-events-auto"
              />
              <div
                onClick={() => onClose(false)}
                aria-hidden="true"
                style={{ top: rect.y, left: 0, width: Math.max(0, rect.x), height: rect.height }}
                className="fixed bg-[rgba(8,8,10,0.56)] pointer-events-auto"
              />
              <div
                onClick={() => onClose(false)}
                aria-hidden="true"
                style={{ top: rect.y, left: rect.x + rect.width, right: 0, height: rect.height }}
                className="fixed bg-[rgba(8,8,10,0.56)] pointer-events-auto"
              />
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: rect.x,
                  y: rect.y,
                  width: rect.width,
                  height: rect.height,
                }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 30, mass: 0.68 }}
                style={{
                  boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35)',
                }}
                className="fixed top-0 left-0 rounded-[22px] border-2 border-white/95 pointer-events-none"
              >
                <div className="absolute -inset-1.5 rounded-[26px] border border-white/55 forma-tour-pulse" />
              </motion.div>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24 }}
              onClick={() => onClose(false)}
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px] pointer-events-auto"
              aria-hidden="true"
            />
          )}

          {/* Floating Walkthrough Popover */}
          <motion.aside
            ref={cardRef}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={TACTILE_SPRING}
            style={cardStyle}
            className="fixed pointer-events-auto rounded-[28px] bg-surface/98 backdrop-blur-xl border border-rule-strong forma-float-shadow overflow-y-auto forma-scroll max-h-[calc(100vh-24px)] transition-[left,top] duration-300 ease-out max-sm:max-h-[78vh]"
          >
            <div className="relative p-5 sm:p-6 space-y-3.5">
              {/* Top Progress Bar + Step Counter + Pause/Close */}
              <div className="flex items-center gap-2.5">
                <SpringProgressBar
                  percent={progressPct}
                  heightClass="h-1"
                  className="bg-surface-muted flex-1"
                  barClassName="bg-accent"
                />
                <span className="font-mono text-[10px] text-ink-muted tabular-nums shrink-0">
                  {safeIndex + 1}/{steps.length}
                </span>
                <button
                  type="button"
                  onClick={() => onClose(false)}
                  aria-label="Pause walkthrough and resume later"
                  title="Pause & resume later"
                  className="w-7 h-7 -mr-1 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Clean Single-Row Section Strip (jump to any section) */}
              <div
                ref={sectionStripRef}
                className="flex items-center gap-1 overflow-x-auto forma-scroll pb-0.5"
                aria-label="Walkthrough sections"
              >
                {sections.map((sec) => {
                  const active = sec.key === step.sectionKey;
                  const passed = sec.firstIdx < safeIndex && !active;
                  return (
                    <button
                      key={sec.key}
                      type="button"
                      data-active-section={active ? 'true' : undefined}
                      onClick={() => goToStep(sec.firstIdx)}
                      className={cn(
                        'relative px-2 py-0.5 rounded-full font-mono text-[10px] tracking-tight whitespace-nowrap transition-colors cursor-pointer shrink-0',
                        active
                          ? 'text-accent-ink'
                          : passed
                          ? 'text-ink-secondary hover:text-ink'
                          : 'text-ink-muted hover:text-ink-secondary'
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="forma-tour-section-pill"
                          transition={TACTILE_SPRING}
                          className="absolute inset-0 rounded-full bg-accent"
                        />
                      )}
                      <span className="relative z-10">{sec.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Animated Step Content */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, x: direction * 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -12 }}
                  transition={{ duration: 0.13, ease: MOTION_EASE }}
                  className="space-y-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <motion.div
                        initial={{ scale: 0.82, rotate: -8 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={TACTILE_SPRING}
                        className="w-10 h-10 rounded-2xl bg-accent text-accent-ink flex items-center justify-center shrink-0"
                      >
                        <Icon className="w-4 h-4" />
                      </motion.div>
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          {step.eyebrow}
                        </p>
                        <h2 className="font-display text-lg sm:text-xl font-semibold tracking-[-0.025em] text-ink leading-snug">
                          {step.title}
                        </h2>
                      </div>
                    </div>

                    {step.interactiveHint && (
                      <motion.span
                        key={stepDone ? 'done' : 'prompt'}
                        initial={{ scale: 0.86, opacity: 0.6 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={TACTILE_SPRING}
                        className={cn(
                          'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-mono text-[9px] uppercase tracking-wider shrink-0 mt-0.5',
                          stepDone
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink-secondary border-rule'
                        )}
                      >
                        {stepDone ? (
                          <AnimatedCheck checked className="w-2.5 h-2.5" />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                        )}
                        {stepDone ? 'Done' : step.interactiveHint}
                      </motion.span>
                    )}
                  </div>

                  <p className="text-[13px] text-ink-secondary leading-relaxed">{step.description}</p>

                  {/* ── WELCOME STEP: ~30 SEC ORIENTATION + PRESETS ─── */}
                  {step.id === 'welcome' && (
                    <div className="space-y-3 pt-0.5">
                      {/* 5 Pillars concise strip */}
                      <div className="flex flex-wrap items-center gap-1.5" aria-label="Five pillars of FORMA">
                        {FORMA_PILLARS.map((p) => (
                          <span
                            key={p.id}
                            title={p.summary}
                            className="px-2.5 py-1 rounded-full bg-canvas border border-rule font-mono text-[10px] text-ink-secondary"
                          >
                            {p.label}
                          </span>
                        ))}
                      </div>

                      {/* 1-Click Starter Presets */}
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted mb-1.5">
                          1 · Pick a quick preset (or customize below)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                          {STARTER_PRESETS.map((preset) => {
                            const selected =
                              activePreset === preset.id ||
                              (preset.focusMode === 'simple' && simpleMode) ||
                              (preset.focusMode === 'full' &&
                                !simpleMode &&
                                preset.enabledModules.length === enabledModules.length &&
                                preset.enabledModules.every((m) => enabledModules.includes(m)));
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setActivePreset(preset.id);
                                  onApplyStarterPreset(preset.id);
                                }}
                                className={cn(
                                  'rounded-2xl border p-2.5 text-left transition-colors cursor-pointer',
                                  selected
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                                )}
                              >
                                <p className="text-[11px] font-semibold">{preset.label}</p>
                                <p className={cn('text-[9px] mt-0.5 leading-snug', selected ? 'opacity-80' : 'text-ink-muted')}>
                                  {preset.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Depth + Optional Modules fine control */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActivePreset(null);
                            onSetSimpleMode(true);
                          }}
                          className={cn(
                            'rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer',
                            simpleMode
                              ? 'bg-surface-elevated border-rule-strong text-ink'
                              : 'bg-canvas border-rule text-ink-secondary hover:text-ink'
                          )}
                        >
                          <p className="text-[11px] font-semibold flex items-center gap-1.5">
                            <Compass className="w-3 h-3" />
                            Simple Focus
                          </p>
                          <p className="text-[9px] text-ink-muted mt-0.5">Overview · Work · Habits · Review</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActivePreset(null);
                            onSetSimpleMode(false);
                          }}
                          className={cn(
                            'rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer',
                            !simpleMode
                              ? 'bg-surface-elevated border-rule-strong text-ink'
                              : 'bg-canvas border-rule text-ink-secondary hover:text-ink'
                          )}
                        >
                          <p className="text-[11px] font-semibold flex items-center gap-1.5">
                            <Layers className="w-3 h-3" />
                            Full OS
                          </p>
                          <p className="text-[9px] text-ink-muted mt-0.5">Includes Inbox, Vault &amp; Modules</p>
                        </button>
                      </div>

                      {!simpleMode && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] text-ink-muted mr-1">Optional:</span>
                          {MODULE_CHOICES.map((m) => {
                            const ModIcon = m.icon;
                            const active = enabledModules.includes(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setActivePreset(null);
                                  onToggleModule(m.id);
                                }}
                                aria-pressed={active}
                                className={cn(
                                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer',
                                  active
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas text-ink-secondary border-rule hover:border-rule-strong'
                                )}
                              >
                                <ModIcon className="w-3 h-3" />
                                {m.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── OVERVIEW: QUICK TASK FOLLOW-ALONG ──────────────── */}
                  {step.id === 'overview-next' && (
                    <div className="space-y-2">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleQuickOverviewTask();
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <Input
                          value={overviewTaskDraft}
                          onChange={(e) => setOverviewTaskDraft(e.target.value)}
                          placeholder="Try typing one action for today…"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Quick add task for Overview"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!overviewTaskDraft.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </Button>
                      </form>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_OVERVIEW_TASKS.map((sample) => (
                          <button
                            key={sample}
                            type="button"
                            onClick={() => void handleQuickOverviewTask(sample)}
                            className="px-2.5 py-1 rounded-full bg-canvas border border-rule text-[10px] text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
                          >
                            + {sample}
                          </button>
                        ))}
                      </div>
                      {stepDone && (
                        <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          Saved directly into your Next Actions list.
                        </p>
                      )}
                    </div>
                  )}

                  {/* ── OVERVIEW: FOCUS TIMER LIVE PREVIEW ─────────────── */}
                  {step.id === 'overview-focus' && (
                    <Button
                      size="sm"
                      variant={stepDone ? 'outline' : 'default'}
                      onClick={() => {
                        onStartFocusPreview();
                        onMarkStepDone('overview-focus');
                      }}
                      className="w-full"
                    >
                      {stepDone ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Focus Studio active in the spotlight
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          Start Focus Timer (or click Start inside card)
                        </>
                      )}
                    </Button>
                  )}

                  {/* ── OVERVIEW: HABIT TAP CONFIRMATION ──────────────── */}
                  {step.id === 'overview-habits' && stepDone && (
                    <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      Daily habit check-in updated live.
                    </p>
                  )}

                  {/* ── INBOX FOLLOW-ALONG ─────────────────────────────── */}
                  {step.id === 'inbox-capture' && (
                    <div className="space-y-2.5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleDumpInbox();
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <Input
                          value={inboxDraft}
                          onChange={(e) => setInboxDraft(e.target.value)}
                          placeholder="Jot down any open loop…"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Brain dump thought"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!inboxDraft.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Save
                        </Button>
                      </form>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_DUMP_CHIPS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => void handleDumpInbox(chip)}
                            className="px-2.5 py-1 rounded-full bg-canvas border border-rule text-[10px] text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                      {stepDone && (
                        <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          Captured straight into your Inbox.
                        </p>
                      )}
                    </div>
                  )}

                  {/* ── WORK: PROJECT FOLLOW-ALONG ─────────────────────── */}
                  {step.id === 'work-projects' && (
                    <form onSubmit={(e) => void handleAddProject(e)} className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={projectDraft}
                          onChange={(e) => setProjectDraft(e.target.value)}
                          placeholder="e.g., Redesign portfolio or finish CS201"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Name a project or goal"
                        />
                        <select
                          value={projectQuarter}
                          onChange={(e) => setProjectQuarter(e.target.value as ProjectQuarter)}
                          aria-label="Project quarter"
                          className="h-9 rounded-full border border-input bg-canvas px-2.5 text-[11px] font-mono text-ink"
                        >
                          <option value="Q1">Q1</option>
                          <option value="Q2">Q2</option>
                          <option value="Q3">Q3</option>
                          <option value="Q4">Q4</option>
                        </select>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!projectDraft.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </Button>
                      </div>
                      {stepDone && (
                        <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          Project added to your Work workspace.
                        </p>
                      )}
                    </form>
                  )}

                  {/* ── WORK: TASK FOLLOW-ALONG ────────────────────────── */}
                  {step.id === 'work-tasks' && (
                    <form onSubmit={(e) => void handleAddTask(e)} className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={taskDraft}
                          onChange={(e) => setTaskDraft(e.target.value)}
                          placeholder="e.g., Outline section 1"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Add concrete task"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!taskDraft.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </Button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {(['now', 'high', 'normal'] as TaskPriority[]).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setTaskPriority(p)}
                              className={cn(
                                'px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase border transition-colors cursor-pointer',
                                taskPriority === p
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-canvas text-ink-muted border-rule hover:text-ink'
                              )}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                        {stepDone && (
                          <span className="text-[11px] font-mono text-ink flex items-center gap-1">
                            <Check className="w-3 h-3" />
                            Synced
                          </span>
                        )}
                      </div>
                    </form>
                  )}

                  {/* ── WORK: CALENDAR FOLLOW-ALONG ────────────────────── */}
                  {step.id === 'work-calendar' && (
                    <form onSubmit={(e) => void handleAddEvent(e)} className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={eventDraft}
                          onChange={(e) => setEventDraft(e.target.value)}
                          placeholder="Event or time block…"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Today time block title"
                        />
                        <Input
                          type="time"
                          value={eventTime}
                          onChange={(e) => setEventTime(e.target.value)}
                          className="min-h-0 h-9 py-1.5 text-xs w-[104px]"
                          aria-label="Start time today"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!eventDraft.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Block
                        </Button>
                      </div>
                      {stepDone && (
                        <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          Time block placed on today’s calendar.
                        </p>
                      )}
                    </form>
                  )}

                  {/* ── HABITS MATRIX FOLLOW-ALONG ─────────────────────── */}
                  {step.id === 'habits-matrix' && (
                    <form onSubmit={(e) => void handleAddHabit(e)} className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={habitDraft}
                          onChange={(e) => setHabitDraft(e.target.value)}
                          placeholder="Small daily habit (e.g., 15m reading)"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Add daily habit"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!habitDraft.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </Button>
                      </div>
                      <Input
                        value={habitCue}
                        onChange={(e) => setHabitCue(e.target.value)}
                        placeholder="Trigger cue (e.g., After morning coffee)"
                        className="min-h-0 h-8 py-1 text-[11px]"
                        aria-label="Habit trigger cue"
                      />
                      {stepDone && (
                        <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          Habit logged and matrix updated.
                        </p>
                      )}
                    </form>
                  )}

                  {/* ── KNOWLEDGE VAULT FOLLOW-ALONG ───────────────────── */}
                  {step.id === 'vault-workspace' && (
                    <form onSubmit={(e) => void handleAddNote(e)} className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          placeholder="Note title…"
                          className="min-h-0 h-9 py-1.5 text-xs flex-1"
                          aria-label="Vault note title"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!noteTitle.trim()}
                          className="h-9 px-3 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Save
                        </Button>
                      </div>
                      <Input
                        value={noteBody}
                        onChange={(e) => setNoteBody(e.target.value)}
                        placeholder="Markdown text or [[wikilinks]]…"
                        className="min-h-0 h-8 py-1 text-[11px]"
                        aria-label="Vault note body"
                      />
                      {stepDone && (
                        <p className="text-[11px] font-mono text-ink flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          Saved folio into Knowledge Vault.
                        </p>
                      )}
                    </form>
                  )}

                  {/* ── OPTIONAL MODULE KEEP / REMOVE ─────────────────── */}
                  {step.moduleId && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-canvas border border-rule px-3.5 py-2.5">
                      <span className="text-[11px] text-ink-secondary">
                        Don’t need{' '}
                        <strong className="text-ink">
                          {step.moduleId === 'academics'
                            ? 'Academics'
                            : step.moduleId === 'agency'
                            ? 'Agency'
                            : 'Finance'}
                        </strong>
                        ?
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-3 text-[11px]"
                        onClick={() => onToggleModule(step.moduleId!)}
                      >
                        Remove module
                      </Button>
                    </div>
                  )}

                  {/* ── GLOBAL CONTROLS LIVE TEST ──────────────────────── */}
                  {step.id === 'global-controls' && (
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          onMarkStepDone('global-controls');
                          onClose(false);
                          onOpenSearch();
                        }}
                      >
                        <Search className="w-3.5 h-3.5" />
                        Open ⌘K Search
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          onToggleTheme();
                          onMarkStepDone('global-controls');
                        }}
                      >
                        {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                        {isDark ? 'Try Light Mode' : 'Try Dark Mode'}
                      </Button>
                    </div>
                  )}

                  {/* ── SETTINGS SUMMARY ───────────────────────────────── */}
                  {step.id === 'settings-ready' && (
                    <div className="space-y-2.5">
                      <div className="rounded-2xl bg-canvas border border-rule p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase text-ink-muted pb-1 border-b border-rule">
                          <span>Workspace Setup</span>
                          <span>{simpleMode ? 'Simple Focus' : 'Full OS'}</span>
                        </div>
                        <p className="flex items-center gap-2 text-ink pt-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {simpleMode
                              ? 'Overview · Work · Habits · Review'
                              : enabledModules.length > 0
                              ? `Core + ${enabledModules
                                  .map((m) =>
                                    m === 'academics'
                                      ? 'Academics'
                                      : m === 'agency'
                                      ? 'Agency'
                                      : 'Finance'
                                  )
                                  .join(', ')}`
                              : 'All core areas active'}
                          </span>
                        </p>
                        <p className="flex items-center gap-2 text-ink-secondary">
                          <CheckCircle2
                            className={cn(
                              'w-3.5 h-3.5 shrink-0',
                              doneInteractiveCount > 0 || !isWorkspaceEmpty ? 'text-ink' : 'opacity-35'
                            )}
                          />
                          {doneInteractiveCount > 0
                            ? `${doneInteractiveCount} interactive milestone${doneInteractiveCount === 1 ? '' : 's'} tried live`
                            : isWorkspaceEmpty
                            ? 'Clean canvas ready when you are'
                            : 'Sample workspace ready'}
                        </p>
                      </div>

                      {isWorkspaceEmpty && doneInteractiveCount === 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleLoadSamples()}
                          className="w-full"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Load sample workspace
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Tip Pill */}
                  <div className="rounded-2xl bg-canvas border border-rule px-3.5 py-2.5">
                    <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted mb-0.5">
                      Good to know
                    </p>
                    <p className="text-[11px] text-ink-secondary leading-relaxed">{step.tip}</p>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Footer Controls */}
              <div className="pt-2 border-t border-rule flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {!isFirst ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => goToStep(safeIndex - 1)}
                      className="px-2.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onClose(true)}
                      className="px-2.5 text-ink-muted"
                    >
                      Skip setup
                    </Button>
                  )}
                  {!isFirst && !isLast && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onClose(false)}
                      className="px-2 text-ink-muted"
                      title="Pause and save progress"
                    >
                      <Pause className="w-3 h-3" />
                      <span className="hidden sm:inline">Pause</span>
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isFirst && !isLast && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onClose(true)}
                      className="px-2 text-[11px] text-ink-muted"
                    >
                      Skip all
                    </Button>
                  )}
                  {!isLast ? (
                    <Button size="sm" onClick={() => goToStep(safeIndex + 1)} className="px-4">
                      {isFirst ? `Start tour (${steps.length})` : stepDone ? 'Next' : 'Next'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  ) : (
                    <motion.div whileTap={{ scale: 0.95 }}>
                      <Button
                        size="sm"
                        onClick={() => {
                          onNavigate('command');
                          onClose(true);
                        }}
                        className="px-4"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Finish &amp; open FORMA
                      </Button>
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
