import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Calendar,
  Check,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  AgencyClient,
  CurrencyCode,
  EnvironmentConfig,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  OsCalendarEvent,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  TaskStatus,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled, isOverviewSectionVisible } from '../../core/environment';
import {
  calculateAgencyMetrics,
  calculateAreaBalance,
  calculateDailyProgress,
  calculateFinanceSummary,
  calculateGPA,
  calculateProjectProgress,
  computeHabitStreak,
  formatCurrency,
  isModuleEnabled,
  toLocalIsoDate,
} from '../../core/osEngine';
import {
  AnimatedCheck,
  AnimatedCounter,
  MOTION_EASE,
  SlidingPillTabs,
  SpotlightCard,
  SpringProgressBar,
  StaggerGrid,
  StaggerItem,
  TACTILE_SPRING,
} from '../MotionPrimitives';
import { getFocusSessionsStorageKey } from '../../core/onboarding';
import { PendingSyncBanner, TourInviteBanner } from './LoadingAndEmptyStates';
import { MiniRing } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

interface OverviewViewProps {
  ownerId?: string;
  displayName: string;
  currencyCode: CurrencyCode;
  gpaScale: GpaScale;
  enabledModules: OptionalModuleId[];
  scratchpad: string;
  onChangeScratchpad: (value: string) => void;
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  events: OsCalendarEvent[];
  onSetTaskStatus: (id: string, status: TaskStatus) => void;
  onToggleHabitToday: (habitId: string, iso: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  simpleMode?: boolean;
  onToggleSimpleMode?: () => void;
  onOpenTour?: () => void;
  onOpenCapture?: () => void;
  onQuickCreateTask?: (title: string) => Promise<boolean>;
  onLoadStarterData?: () => Promise<void>;
  tourCompleted?: boolean;
  hideChecklist?: boolean;
  checklistDismissed?: boolean;
  onDismissChecklist?: () => void;
  onOpenGuide?: () => void;
  onOpenArchitect?: () => void;
  onOpenAi?: () => void;
  environmentConfig?: EnvironmentConfig;
  onFocusStarted?: (taskId?: string | null) => void;
  focusStartSignal?: number;
  preferredFocusTaskId?: string | null;
  showTourInvite?: boolean;
  onStartTailoredTour?: () => void;
  onDismissTourInvite?: () => void;
  syncPending?: boolean;
  retryingSync?: boolean;
  onRetrySync?: () => Promise<void>;
  onRescheduleTask?: (task: TaskItem, nextDueDate: string) => Promise<boolean>;
  onLowerTaskPriority?: (task: TaskItem) => Promise<boolean>;
}

type FocusMode = 'focus' | 'short' | 'long';

const FOCUS_MODES: Record<FocusMode, { label: string; seconds: number }> = {
  focus: { label: 'Focus', seconds: 25 * 60 },
  short: { label: 'Short', seconds: 5 * 60 },
  long: { label: 'Long', seconds: 15 * 60 },
};

interface FocusLogRecord {
  date: string;
  sessions: number;
  minutes: number;
}

function readFocusLog(ownerId: string, todayIso: string): FocusLogRecord {
  try {
    const raw = window.localStorage.getItem(getFocusSessionsStorageKey(ownerId));
    if (!raw) return { date: todayIso, sessions: 0, minutes: 0 };
    const parsed = JSON.parse(raw) as Partial<FocusLogRecord>;
    if (parsed.date !== todayIso) return { date: todayIso, sessions: 0, minutes: 0 };
    return {
      date: todayIso,
      sessions: Number(parsed.sessions) || 0,
      minutes: Number(parsed.minutes) || 0,
    };
  } catch {
    return { date: todayIso, sessions: 0, minutes: 0 };
  }
}

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    // Audio playback unavailable — ignore silently
  }
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--forma-invert-bg)',
  borderColor: 'var(--forma-invert-rule)',
  borderRadius: '14px',
  fontSize: '12px',
  color: 'var(--forma-invert-ink)',
  padding: '6px 12px',
};

export function OverviewView({
  ownerId = 'preview',
  displayName,
  currencyCode,
  gpaScale,
  enabledModules,
  scratchpad,
  onChangeScratchpad,
  tasks,
  habits,
  projects,
  courses,
  clients,
  finance,
  events,
  onSetTaskStatus,
  onToggleHabitToday,
  onNavigate,
  simpleMode = false,
  onToggleSimpleMode,
  onOpenTour,
  onOpenCapture,
  onQuickCreateTask,
  onLoadStarterData,
  tourCompleted = false,
  hideChecklist = false,
  checklistDismissed: controlledChecklistDismissed,
  onDismissChecklist,
  onOpenGuide,
  onOpenArchitect,
  onOpenAi,
  environmentConfig,
  onFocusStarted,
  focusStartSignal = 0,
  preferredFocusTaskId = null,
  showTourInvite = false,
  onStartTailoredTour,
  onDismissTourInvite,
  syncPending = false,
  retryingSync = false,
  onRetrySync,
  onRescheduleTask,
  onLowerTaskPriority,
}: OverviewViewProps) {
  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);

  // Per-user Focus Studio state (isolated by ownerId in localStorage)
  const [focusMode, setFocusMode] = useState<FocusMode>('focus');
  const [focusDuration, setFocusDuration] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [focusLogState, setFocusLogState] = useState<{ key: string; record: FocusLogRecord }>(() => ({
    key: `${ownerId}:${todayIso}`,
    record: readFocusLog(ownerId, todayIso),
  }));
  const focusLogKey = `${ownerId}:${todayIso}`;
  const focusLog =
    focusLogState.key === focusLogKey ? focusLogState.record : readFocusLog(ownerId, todayIso);
  const [quickTaskDraft, setQuickTaskDraft] = useState('');
  const [quickTaskSaving, setQuickTaskSaving] = useState(false);
  const [localChecklistDismissed, setLocalChecklistDismissed] = useState(false);
  const [greetingHour] = useState(() => new Date().getHours());
  const chimeRef = useRef(chimeEnabled);
  const onFocusStartedRef = useRef(onFocusStarted);

  useEffect(() => {
    chimeRef.current = chimeEnabled;
  }, [chimeEnabled]);

  useEffect(() => {
    onFocusStartedRef.current = onFocusStarted;
  }, [onFocusStarted]);

  useEffect(() => {
    if (focusStartSignal <= 0) return;
    const t = window.setTimeout(() => {
      setTimerRunning(true);
      onFocusStartedRef.current?.(preferredFocusTaskId || linkedTaskId || null);
    }, 40);
    return () => window.clearTimeout(t);
  }, [focusStartSignal, preferredFocusTaskId, linkedTaskId]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          if (chimeRef.current) playGentleChime();
          if (focusMode === 'focus') {
            setFocusLogState((prev) => {
              const base =
                prev.key === focusLogKey ? prev.record : readFocusLog(ownerId, todayIso);
              const next: FocusLogRecord = {
                date: todayIso,
                sessions: (base.date === todayIso ? base.sessions : 0) + 1,
                minutes:
                  (base.date === todayIso ? base.minutes : 0) +
                  Math.max(1, Math.round(focusDuration / 60)),
              };
              try {
                window.localStorage.setItem(getFocusSessionsStorageKey(ownerId), JSON.stringify(next));
              } catch {
                // Ignore storage quota errors
              }
              return { key: focusLogKey, record: next };
            });
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, focusMode, focusDuration, ownerId, todayIso, focusLogKey]);

  const handleSelectMode = (nextMode: FocusMode) => {
    setTimerRunning(false);
    setFocusMode(nextMode);
    const secs = FOCUS_MODES[nextMode].seconds;
    setFocusDuration(secs);
    setSecondsLeft(secs);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const ringProgress = focusDuration > 0 ? ((focusDuration - secondsLeft) / focusDuration) * 100 : 0;

  const daily = useMemo(() => calculateDailyProgress(tasks, habits, todayIso), [tasks, habits, todayIso]);
  const areaBalance = useMemo(() => calculateAreaBalance(projects, tasks, events), [projects, tasks, events]);
  const gpaSummary = useMemo(() => calculateGPA(courses, gpaScale), [courses, gpaScale]);
  const agencyMetrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const finSummary = useMemo(() => calculateFinanceSummary(finance, monthPrefix), [finance, monthPrefix]);

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);
  const overdueTasks = useMemo(
    () => openTasks.filter((t) => Boolean(t.dueDate) && t.dueDate < todayIso),
    [openTasks, todayIso]
  );
  const overdueCount = overdueTasks.length;
  const tomorrowIso = useMemo(() => {
    const d = new Date(`${todayIso}T12:00:00`);
    d.setDate(d.getDate() + 1);
    return toLocalIsoDate(d);
  }, [todayIso]);

  const nextActions = useMemo(
    () =>
      [...openTasks]
        .sort((a, b) => {
          const rank = { now: 0, high: 1, normal: 2, quick: 3 };
          return rank[a.priority] - rank[b.priority] || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        })
        .slice(0, 5),
    [openTasks]
  );

  const activeLinkedTask = useMemo(() => {
    const targetId = linkedTaskId || preferredFocusTaskId || '';
    return openTasks.find((t) => t.id === targetId) ?? nextActions[0] ?? null;
  }, [openTasks, linkedTaskId, preferredFocusTaskId, nextActions]);

  const upcomingSchedule = useMemo(() => {
    const evtRows = events
      .filter((e) => e.date >= todayIso)
      .map((e) => ({ id: e.id, title: e.title, date: e.date, time: e.allDay ? 'All day' : e.startTime || 'Timed', kind: e.kind }));
    const examRows = tasks
      .filter((t) => t.isExam && t.status !== 'done' && t.dueDate >= todayIso)
      .map((t) => ({ id: t.id, title: t.title, date: t.dueDate, time: t.dueTime || 'Exam', kind: 'exam' }));
    return [...evtRows, ...examRows]
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
      .slice(0, 5);
  }, [events, tasks, todayIso]);

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== 'completed').slice(0, 3),
    [projects]
  );

  const goodHabits = useMemo(() => habits.filter((h) => h.polarity === 'good'), [habits]);
  const habitsEnabled = environmentConfig ? isCapabilityEnabled(environmentConfig, 'habits') : true;
  const showAcademics = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'academics')
    : isModuleEnabled(enabledModules, 'academics');
  const showAgency = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'agency')
    : isModuleEnabled(enabledModules, 'agency');
  const showFinance = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'finance')
    : isModuleEnabled(enabledModules, 'finance');

  const showFocus = environmentConfig ? isOverviewSectionVisible(environmentConfig, 'focus') : true;
  const showPriorities = environmentConfig ? isOverviewSectionVisible(environmentConfig, 'priorities') : true;
  const showHabits = environmentConfig
    ? isOverviewSectionVisible(environmentConfig, 'habits')
    : habitsEnabled;
  const showUpcoming = environmentConfig ? isOverviewSectionVisible(environmentConfig, 'upcoming') : !simpleMode;
  const showLifeBalance = environmentConfig ? isOverviewSectionVisible(environmentConfig, 'lifeBalance') : !simpleMode;
  const showProjects = environmentConfig ? isOverviewSectionVisible(environmentConfig, 'projects') : !simpleMode;
  const showScratchpad = environmentConfig ? isOverviewSectionVisible(environmentConfig, 'scratchpad') : !simpleMode;

  const row2Count = [showPriorities, showHabits, showUpcoming].filter(Boolean).length;
  const row2Span = (kind: 'priorities' | 'habits' | 'upcoming') => {
    if (row2Count === 1) return 'lg:col-span-12';
    if (row2Count === 2) {
      if (kind === 'priorities') return 'lg:col-span-7';
      return showPriorities ? 'lg:col-span-5' : 'lg:col-span-6';
    }
    return kind === 'priorities' ? 'lg:col-span-5' : kind === 'habits' ? 'lg:col-span-3' : 'lg:col-span-4';
  };
  const row3Count = [showLifeBalance, showProjects, showScratchpad].filter(Boolean).length;
  const row3Span = row3Count === 1 ? 'lg:col-span-12' : row3Count === 2 ? 'lg:col-span-6' : 'lg:col-span-4';

  const greeting =
    greetingHour < 12 ? 'Good morning' : greetingHour < 18 ? 'Good afternoon' : 'Good evening';

  // Ring geometry for Focus Studio SVG
  const ringSize = 152;
  const ringStroke = 7;
  const ringR = (ringSize - ringStroke) / 2;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc - (Math.min(100, Math.max(0, ringProgress)) / 100) * ringCirc;

  const handleInlineQuickTask = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = quickTaskDraft.trim();
    if (!clean || !onQuickCreateTask || quickTaskSaving) return;
    setQuickTaskSaving(true);
    try {
      const ok = await onQuickCreateTask(clean);
      if (!ok) return;
      setQuickTaskDraft('');
    } finally {
      setQuickTaskSaving(false);
    }
  };

  const checklistDismissed = controlledChecklistDismissed ?? localChecklistDismissed;
  const dismissChecklist = () => {
    setLocalChecklistDismissed(true);
    onDismissChecklist?.();
  };

  const checklistSteps = [
    { id: 'task', label: 'Add your first task', done: tasks.length > 0, action: () => (onOpenCapture ? onOpenCapture() : onNavigate('tasks')) },
    habitsEnabled
      ? { id: 'habit', label: 'Track one daily habit', done: habits.length > 0, action: () => onNavigate('habits') }
      : { id: 'create', label: 'Open Create Studio', done: false, action: () => onNavigate('create') },
    { id: 'tour', label: 'Personalise your environment', done: tourCompleted, action: () => (onOpenArchitect ? onOpenArchitect() : onOpenTour?.()) },
  ];
  const checklistDoneCount = checklistSteps.filter((s) => s.done).length;
  const showChecklist =
    !hideChecklist &&
    !checklistDismissed &&
    checklistDoneCount < checklistSteps.length &&
    tasks.length <= 1 &&
    habits.length === 0;

  // Dynamic balanced KPI tiles for the hero card (never drops Academics silently)
  const heroKpis: Array<{
    id: string;
    label: string;
    value: string | number;
    numeric?: boolean;
    view: WorkspaceView;
  }> = simpleMode
    ? [
        { id: 'open-tasks', label: 'Open Tasks', value: openTasks.length, numeric: true, view: 'tasks' as WorkspaceView },
        ...(habitsEnabled
          ? [{ id: 'habits-today', label: 'Habits Today', value: `${daily.habitsCompletedToday}/${daily.habitsTotal}`, view: 'habits' as WorkspaceView }]
          : [{ id: 'active-goals', label: 'Active Goals', value: projects.filter((p) => p.status !== 'completed').length, numeric: true, view: 'projects' as WorkspaceView }]),
      ]
    : [
        { id: 'open-tasks', label: 'Open Tasks', value: openTasks.length, numeric: true, view: 'tasks' as WorkspaceView },
        { id: 'active-goals', label: 'Active Goals', value: projects.filter((p) => p.status !== 'completed').length, numeric: true, view: 'projects' as WorkspaceView },
        ...(showAgency
          ? [{ id: 'mrr', label: 'Monthly MRR', value: formatCurrency(agencyMetrics.monthlyRecurringRevenue, currencyCode, { compact: true }), view: 'agency' as WorkspaceView }]
          : []),
        ...(showFinance
          ? [{ id: 'cashflow', label: 'Net Cashflow', value: formatCurrency(finSummary.monthlyNet, currencyCode, { compact: true, signed: true }), view: 'finance' as WorkspaceView }]
          : []),
        ...(showAcademics
          ? [{ id: 'gpa', label: `GPA (${gpaScale})`, value: gpaSummary.gpa.toFixed(2), view: 'student' as WorkspaceView }]
          : []),
      ].slice(0, 4);

  const hasSecondaryActivity =
    areaBalance.some((d) => d.score > 0) || activeProjects.length > 0 || scratchpad.trim().length > 0;

  return (
    <StaggerGrid className="space-y-5" stagger={0.05}>
      {/* Honest pending cloud sync banner */}
      {syncPending && onRetrySync && (
        <StaggerItem>
          <PendingSyncBanner syncing={retryingSync} onRetry={() => void onRetrySync()} />
        </StaggerItem>
      )}

      {/* Optional one-tap tailored walkthrough invitation after personal setup */}
      {showTourInvite && onStartTailoredTour && onDismissTourInvite && (
        <StaggerItem>
          <TourInviteBanner
            onStartTour={onStartTailoredTour}
            onDismiss={onDismissTourInvite}
          />
        </StaggerItem>
      )}

      {/* Dismissible 3-step Getting Started checklist for new accounts */}
      {showChecklist && (
        <StaggerItem>
          <SpotlightCard className="p-6 md:p-7 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Getting Started · {checklistDoneCount}/{checklistSteps.length} Complete
                </p>
                <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                  Welcome to your quiet workspace
                </h2>
                <p className="mt-1 text-xs text-ink-secondary max-w-lg leading-relaxed">
                  Take three tiny steps to make FORMA yours — or open the Guide anytime for section spotlights.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenGuide && (
                  <Button variant="outline" size="sm" onClick={onOpenGuide}>
                    Open Guide
                  </Button>
                )}
                {onLoadStarterData && (
                  <Button variant="ghost" size="sm" onClick={() => void onLoadStarterData()}>
                    <Sparkles className="w-3.5 h-3.5" />
                    Load examples
                  </Button>
                )}
                <button
                  type="button"
                  onClick={dismissChecklist}
                  aria-label="Dismiss getting started checklist"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <SpringProgressBar
              percent={Math.round((checklistDoneCount / checklistSteps.length) * 100)}
              heightClass="h-1"
              className="bg-surface-muted"
              barClassName="bg-accent"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {checklistSteps.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={s.action}
                  className={cn(
                    'rounded-2xl border px-3.5 py-2.5 flex items-center gap-2.5 text-left text-xs font-medium transition-colors cursor-pointer',
                    s.done
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                  )}
                >
                  <span
                    className={cn(
                      'w-4 h-4 rounded-full border flex items-center justify-center shrink-0',
                      s.done ? 'border-invert-ink bg-invert-ink text-invert' : 'border-rule-strong'
                    )}
                  >
                    <AnimatedCheck checked={s.done} className="w-2.5 h-2.5" />
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
              ))}
            </div>
          </SpotlightCard>
        </StaggerItem>
      )}

      {/* Calm past-due check-in with constructive next actions (zero guilt) */}
      {overdueTasks.length > 0 && (onRescheduleTask || onLowerTaskPriority) && (
        <StaggerItem>
          <SpotlightCard className="p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Gentle check-in · {overdueTasks.length} slipped past due
                </p>
                <p className="text-xs text-ink-secondary mt-0.5">
                  {(environmentConfig?.feedbackTone || 'gentle') === 'direct'
                    ? 'Decide what happens next for overdue items.'
                    : (environmentConfig?.feedbackTone || 'gentle') === 'quiet'
                    ? 'Past-due items ready to sort.'
                    : 'Plans shift — reschedule or lighten anything that no longer fits today.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-ink hover:underline underline-offset-4 cursor-pointer min-h-[36px] inline-flex items-center"
              >
                Review all
              </button>
            </div>
            <div className="divide-y divide-rule/70">
              {overdueTasks.slice(0, 3).map((t) => (
                <div
                  key={t.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink truncate">{t.title}</p>
                    <p className="font-mono text-[10px] text-ink-muted mt-0.5">
                      Due {t.dueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onRescheduleTask && (
                      <button
                        type="button"
                        onClick={() => void onRescheduleTask(t, tomorrowIso)}
                        className="min-h-[36px] px-3 rounded-full border border-rule bg-canvas text-[11px] font-medium text-ink hover:border-rule-strong transition-colors cursor-pointer"
                      >
                        Tomorrow
                      </button>
                    )}
                    {onLowerTaskPriority && t.priority !== 'normal' && t.priority !== 'quick' && (
                      <button
                        type="button"
                        onClick={() => void onLowerTaskPriority(t)}
                        className="min-h-[36px] px-3 rounded-full border border-rule text-[11px] text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
                      >
                        Lower priority
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </StaggerItem>
      )}

      {/* Row 1: Inverted Hero Today Card + Focus Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <StaggerItem className={showFocus ? 'lg:col-span-8' : 'lg:col-span-12'}>
          <div data-tour="hero-today" className="h-full">
            <SpotlightCard inverted className="h-full p-6 sm:p-7 md:p-9 flex flex-col justify-between gap-6">
            {/* Subtle ambient drifting monochrome sheen */}
            <div
              data-spotlight="true"
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-[0.08] blur-3xl bg-invert-ink forma-ambient-sheen"
            />

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-invert-muted">
                  {new Date(`${todayIso}T12:00:00`).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                  {' · '}
                  {greeting}
                </p>
                <h1 className="mt-1.5 font-display text-4xl md:text-5xl font-semibold tracking-[-0.045em] text-invert-ink leading-none">
                  Today.
                </h1>
                <p className="mt-2.5 text-sm text-invert-muted">
                  {displayName} — {daily.tasksCompletedToday}/{daily.tasksTotalToday} priority actions
                  {habitsEnabled ? ` & ${daily.habitsCompletedToday}/${daily.habitsTotal} daily habits` : ''} complete.
                </p>
                {overdueCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('tasks')}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-invert-chip border border-invert-rule text-[11px] font-mono text-invert-ink hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    {overdueCount} overdue action{overdueCount === 1 ? '' : 's'} to clear
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="flex flex-col items-end gap-2.5 shrink-0">
                <MiniRing percent={daily.overallPercent} size={82} stroke={6} inverted />
                <div className="flex flex-wrap justify-end gap-1.5">
                  {onOpenArchitect && (
                    <button
                      type="button"
                      onClick={onOpenArchitect}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-invert-chip border border-invert-rule font-mono text-[10px] uppercase tracking-[0.08em] text-invert-ink hover:opacity-85 transition-opacity cursor-pointer"
                      title="Personalise my FORMA around your life"
                    >
                      <Sparkles className="w-3 h-3" />
                      Personalise
                    </button>
                  )}
                  {onOpenAi && (
                    <button
                      type="button"
                      onClick={onOpenAi}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-invert-chip border border-invert-rule font-mono text-[10px] uppercase tracking-[0.08em] text-invert-ink hover:opacity-85 transition-opacity cursor-pointer sm:hidden"
                      title="Ask FORMA AI"
                    >
                      Ask AI
                    </button>
                  )}
                  {onToggleSimpleMode && (
                    <button
                      type="button"
                      onClick={onToggleSimpleMode}
                      className="px-3 py-1 rounded-full bg-invert-chip border border-invert-rule font-mono text-[10px] uppercase tracking-[0.08em] text-invert-ink hover:opacity-85 transition-opacity cursor-pointer"
                      title="Switch between Simple Focus and Full OS layout"
                    >
                      {simpleMode ? 'Expand' : 'Simplify'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-invert-rule">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-invert-muted">
                <span>Daily Momentum</span>
                <span className="tabular-nums">{daily.overallPercent}%</span>
              </div>
              <SpringProgressBar
                percent={daily.overallPercent}
                heightClass="h-1.5"
                className="bg-invert-chip"
                barClassName="bg-invert-ink"
              />

              <div
                className={cn(
                  'grid gap-3 pt-1',
                  heroKpis.length <= 2
                    ? 'grid-cols-2'
                    : heroKpis.length === 3
                    ? 'grid-cols-2 sm:grid-cols-3'
                    : 'grid-cols-2 sm:grid-cols-4'
                )}
              >
                {heroKpis.map((kpi) => (
                  <motion.button
                    key={kpi.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onNavigate(kpi.view)}
                    className="rounded-2xl bg-invert-chip px-4 py-3 text-left cursor-pointer transition-colors hover:bg-invert-rule"
                  >
                    <p className="font-mono text-[10px] uppercase text-invert-muted">{kpi.label}</p>
                    <p className="mt-1 font-display text-2xl font-semibold text-invert-ink tabular-nums truncate">
                      {kpi.numeric && typeof kpi.value === 'number' ? (
                        <AnimatedCounter value={kpi.value} />
                      ) : (
                        kpi.value
                      )}
                    </p>
                  </motion.button>
                ))}
              </div>
            </div>
          </SpotlightCard>
          </div>
        </StaggerItem>

        {/* Upgraded Focus Studio Card */}
        {showFocus && (
        <StaggerItem className="lg:col-span-4">
          <div data-tour="focus-studio" className="h-full">
            <SpotlightCard className="h-full p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Focus Studio
                </p>
                <p className="font-mono text-[10px] text-ink-secondary tabular-nums mt-0.5 flex items-center gap-1">
                  <Flame className="w-3 h-3" />
                  {focusLog.sessions} done · {focusLog.minutes}m today
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChimeEnabled((v) => !v)}
                aria-label={chimeEnabled ? 'Mute completion chime' : 'Enable completion chime'}
                className="w-8 h-8 rounded-full bg-canvas border border-rule flex items-center justify-center text-ink-secondary hover:text-ink cursor-pointer transition-colors"
              >
                {chimeEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex justify-center">
              <SlidingPillTabs
                layoutId="forma-focus-mode-pill"
                size="sm"
                className="bg-canvas"
                value={focusMode}
                onChange={handleSelectMode}
                options={[
                  { id: 'focus', label: 'Focus' },
                  { id: 'short', label: 'Short' },
                  { id: 'long', label: 'Long' },
                ]}
              />
            </div>

            {/* Radial SVG Countdown Ring */}
            <div className="relative mx-auto flex items-center justify-center" style={{ width: ringSize, height: ringSize }}>
              {timerRunning && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-accent/25 forma-breathe-ring"
                />
              )}
              <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} className="-rotate-90" aria-hidden="true">
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={ringR}
                  fill="none"
                  stroke="var(--forma-surface-muted)"
                  strokeWidth={ringStroke}
                />
                <motion.circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={ringR}
                  fill="none"
                  stroke="var(--forma-accent)"
                  strokeWidth={ringStroke}
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  animate={{ strokeDashoffset: ringOffset }}
                  transition={{ duration: 0.45, ease: MOTION_EASE }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <p className="font-display text-4xl font-semibold tracking-[-0.04em] text-ink tabular-nums">
                  {mm}:{ss}
                </p>
                <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  {timerRunning ? 'In flow' : secondsLeft === 0 ? 'Complete' : FOCUS_MODES[focusMode].label}
                </p>
              </div>
            </div>

            {/* Linked task & quick duration presets */}
            <div className="space-y-2.5">
              {activeLinkedTask && (
                <div className="rounded-2xl bg-canvas border border-rule px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[9px] uppercase text-ink-muted">Working on</p>
                    <p className="text-[11px] font-medium text-ink truncate">{activeLinkedTask.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSetTaskStatus(activeLinkedTask.id, 'done');
                      setLinkedTaskId('');
                    }}
                    aria-label={`Complete focused task ${activeLinkedTask.title}`}
                    className="w-6 h-6 rounded-full border border-rule-strong flex items-center justify-center text-ink-muted hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors shrink-0 cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                <div className="flex items-center gap-1.5">
                  {[15, 25, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setTimerRunning(false);
                        setFocusMode('focus');
                        setFocusDuration(mins * 60);
                        setSecondsLeft(mins * 60);
                      }}
                      className={cn(
                        'px-2 py-1 rounded-full font-mono text-[10px] cursor-pointer transition-colors',
                        focusDuration === mins * 60 && focusMode === 'focus'
                          ? 'bg-accent text-accent-ink'
                          : 'bg-canvas text-ink-secondary hover:text-ink border border-rule'
                      )}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <motion.div whileTap={{ scale: 0.94 }}>
                    <Button
                      onClick={() => {
                        setTimerRunning((v) => {
                          const next = !v;
                          if (next) onFocusStarted?.(activeLinkedTask?.id ?? null);
                          return next;
                        });
                      }}
                      size="sm"
                      className="px-4"
                    >
                      {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {timerRunning ? 'Pause' : 'Start'}
                    </Button>
                  </motion.div>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Reset focus timer"
                    onClick={() => {
                      setTimerRunning(false);
                      setSecondsLeft(focusDuration);
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </SpotlightCard>
          </div>
        </StaggerItem>
        )}
      </div>

      {/* Row 2: Next Actions + Daily Habits + Upcoming Schedule */}
      {row2Count > 0 && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {showPriorities && (
        <StaggerItem className={row2Span('priorities')}>
          <div data-tour="next-actions" className="h-full">
            <SpotlightCard hoverLift className="h-full p-6">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="font-display text-lg font-semibold text-ink">Next Actions</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                >
                  All tasks <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {onQuickCreateTask && (
                <form onSubmit={(e) => void handleInlineQuickTask(e)} className="flex items-center gap-1.5 mb-3">
                  <Input
                    value={quickTaskDraft}
                    onChange={(e) => setQuickTaskDraft(e.target.value)}
                    placeholder="Quick add a task & press Enter…"
                    aria-label="Quick add task"
                    className="min-h-0 h-9 py-1.5 text-xs flex-1"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={!quickTaskDraft.trim() || quickTaskSaving}
                    aria-label="Save quick task"
                    className="h-9 w-9 shrink-0 rounded-full"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                </form>
              )}
            {nextActions.length === 0 ? (
              <div className="py-6 text-center space-y-2.5">
                <p className="text-xs text-ink-muted leading-relaxed max-w-[34ch] mx-auto">
                  {tasks.length === 0
                    ? 'No commitments here yet. Capture something you need to do and turn it into your first task.'
                    : 'All caught up. Add another next action whenever something new needs your attention.'}
                </p>
                <Button variant="outline" size="sm" onClick={() => (onOpenCapture ? onOpenCapture() : onNavigate('tasks'))}>
                  <Plus className="w-3.5 h-3.5" />
                  Add a task
                </Button>
              </div>
            ) : (
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {nextActions.map((t) => {
                    const isFocused = activeLinkedTask?.id === t.id;
                    return (
                      <motion.li
                        key={t.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -16, transition: { duration: 0.16 } }}
                        transition={TACTILE_SPRING}
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors',
                          isFocused ? 'bg-surface-elevated border-rule-strong' : 'bg-canvas border-rule'
                        )}
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.85 }}
                          onClick={() => onSetTaskStatus(t.id, t.status === 'done' ? 'todo' : 'done')}
                          aria-label={`Mark ${t.title} complete`}
                          className="w-5 h-5 rounded-full border border-rule-strong flex items-center justify-center shrink-0 hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                        >
                          <AnimatedCheck checked={t.status === 'done'} />
                        </motion.button>
                        <button
                          type="button"
                          onClick={() => setLinkedTaskId(t.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="text-xs font-medium text-ink truncate">{t.title}</p>
                          <p className="text-[10px] font-mono text-ink-muted uppercase">
                            {t.priority} {t.dueDate ? `· ${t.dueDate}` : ''} {t.isExam ? '· Exam' : ''}
                          </p>
                        </button>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </SpotlightCard>
          </div>
        </StaggerItem>
        )}

        {showHabits && (
        <StaggerItem className={row2Span('habits')}>
          <div data-tour="overview-habits" className="h-full">
            <SpotlightCard hoverLift className="h-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-ink">Habits</h2>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
              >
                Matrix <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {goodHabits.length === 0 ? (
              <div className="py-6 text-center space-y-2.5">
                <p className="text-xs text-ink-muted leading-relaxed max-w-[30ch] mx-auto">
                  Small daily actions build consistency over time. Start with one simple habit you want to keep.
                </p>
                <Button variant="outline" size="sm" onClick={() => onNavigate('habits')}>
                  <Plus className="w-3.5 h-3.5" />
                  Track a habit
                </Button>
              </div>
            ) : (
              <ul className="space-y-2">
                {goodHabits.slice(0, 5).map((h) => {
                  const done = h.completedDates.includes(todayIso);
                  const streak = computeHabitStreak(h.completedDates, todayIso);
                  return (
                    <li key={h.id}>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => onToggleHabitToday(h.id, todayIso)}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer',
                          done
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={cn(
                              'w-4 h-4 rounded-md border flex items-center justify-center shrink-0',
                              done ? 'border-accent-ink/60 bg-accent-ink/15' : 'border-rule-strong'
                            )}
                          >
                            <AnimatedCheck checked={done} className="w-2.5 h-2.5" />
                          </span>
                          <span className="text-xs font-medium truncate">{h.title}</span>
                        </span>
                        <span className={cn('font-mono text-[10px] shrink-0 tabular-nums', done ? 'opacity-80' : 'text-ink-muted')}>
                          {streak}d
                        </span>
                      </motion.button>
                    </li>
                  );
                })}
              </ul>
            )}
            </SpotlightCard>
          </div>
        </StaggerItem>
        )}

        {showUpcoming && (
          <StaggerItem className={row2Span('upcoming')}>
            <SpotlightCard hoverLift className="h-full p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-semibold text-ink">Upcoming</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                >
                  Calendar <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {upcomingSchedule.length === 0 ? (
                <div className="py-6 text-center space-y-2.5">
                  <p className="text-xs text-ink-muted leading-relaxed max-w-[32ch] mx-auto">
                    Your schedule is clear. Add a focus block or deadline on the Calendar to give important work a place in your time.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => onNavigate('calendar')}>
                    Open Calendar
                  </Button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {upcomingSchedule.map((item) => (
                    <motion.li
                      key={item.id}
                      whileHover={{ x: 2 }}
                      transition={{ duration: 0.14 }}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-rule bg-canvas px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Calendar className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink truncate">{item.title}</p>
                          <p className="text-[10px] font-mono text-ink-muted uppercase">
                            {item.kind} · {item.time}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-ink-secondary shrink-0 tabular-nums">
                        {item.date.slice(5)}
                      </span>
                    </motion.li>
                  ))}
                </ul>
              )}
            </SpotlightCard>
          </StaggerItem>
        )}
      </div>
      )}

      {/* Row 3: Secondary Insights (Calm compact layout until user has data) */}
      {row3Count > 0 && (
        hasSecondaryActivity ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {showLifeBalance && (
            <StaggerItem className={row3Span}>
              <div data-tour="life-radar" className="h-full">
                <SpotlightCard hoverLift className="h-full p-6">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="font-display text-lg font-semibold text-ink">Life Balance</h2>
                    <span className="font-mono text-[10px] uppercase text-ink-muted">8 Domains</span>
                  </div>
                  <div className="w-full h-[230px]" data-testid="overview-area-radar">
                    {areaBalance.every((d) => d.score === 0) ? (
                      <div className="h-full rounded-2xl border border-dashed border-rule-strong bg-canvas flex flex-col items-center justify-center p-5 text-center space-y-2">
                        <p className="text-xs font-medium text-ink">Waiting for activity</p>
                        <p className="text-[11px] text-ink-muted max-w-[26ch]">
                          Tasks, projects, and events populate your 8 life domains here.
                        </p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart data={areaBalance} outerRadius="68%">
                          <PolarGrid stroke="var(--forma-rule-strong)" strokeDasharray="3 3" />
                          <PolarAngleAxis
                            dataKey="area"
                            tick={{ fontSize: 10, fill: 'var(--forma-ink-secondary)', fontFamily: 'var(--font-sans)' }}
                          />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Radar
                            name="Score"
                            dataKey="score"
                            stroke="var(--forma-chart-1)"
                            strokeWidth={2}
                            fill="var(--forma-chart-1)"
                            fillOpacity={0.22}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </SpotlightCard>
              </div>
            </StaggerItem>
            )}

            {showProjects && (
            <StaggerItem className={row3Span}>
              <SpotlightCard hoverLift className="h-full p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-lg font-semibold text-ink">Active Projects</h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('projects')}
                    className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Manage <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                {activeProjects.length === 0 ? (
                  <div className="py-8 text-center space-y-2.5">
                    <p className="text-xs text-ink-muted leading-relaxed max-w-[32ch] mx-auto">
                      Projects hold multi-step work and quarterly goals so progress stays linked to real tasks.
                    </p>
                    <Button variant="outline" size="sm" onClick={() => onNavigate('projects')}>
                      <Plus className="w-3.5 h-3.5" />
                      New Project
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeProjects.map((p) => {
                      const prog = calculateProjectProgress(p, tasks) ?? 0;
                      return (
                        <motion.div
                          key={p.id}
                          whileHover={{ y: -1 }}
                          onClick={() => onNavigate('projects')}
                          className="rounded-2xl border border-rule bg-canvas p-3.5 cursor-pointer hover:border-rule-strong transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-ink truncate">{p.title}</p>
                            <span className="font-mono text-[10px] text-ink-muted shrink-0 tabular-nums">{prog}%</span>
                          </div>
                          <SpringProgressBar percent={prog} className="mt-2" />
                          <p className="mt-1.5 font-mono text-[10px] uppercase text-ink-muted">
                            {p.kind} · {p.quarter} {p.dueDate ? `· Due ${p.dueDate}` : ''}
                          </p>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </SpotlightCard>
            </StaggerItem>
            )}

            {showScratchpad && (
            <StaggerItem className={row3Span}>
              <div data-tour="scratchpad" className="h-full">
                <SpotlightCard className="h-full p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-lg font-semibold text-ink">Scratchpad</h2>
                    <span className="font-mono text-[10px] uppercase text-ink-muted">Autosaved</span>
                  </div>
                  <Textarea
                    value={scratchpad}
                    onChange={(e) => onChangeScratchpad(e.target.value)}
                    placeholder="Jot rapid thoughts, meeting cues, or daily intentions…"
                    className="flex-1 min-h-[190px] rounded-2xl bg-canvas resize-none font-mono text-xs leading-relaxed"
                    aria-label="Workspace scratchpad"
                  />
                </SpotlightCard>
              </div>
            </StaggerItem>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <StaggerItem className="lg:col-span-7">
              <div data-tour="life-radar" className="h-full">
                <SpotlightCard className="h-full p-6 flex flex-col justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      Discover at your own pace
                    </p>
                    <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                      Your workspace grows as you use it
                    </h2>
                    <p className="mt-1 text-xs text-ink-secondary leading-relaxed max-w-md">
                      As you add projects, events, and tasks, your Life Balance radar and active project trackers appear right here — never empty clutter.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => onNavigate('projects')}>
                      <Plus className="w-3.5 h-3.5" />
                      Create a Project
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onNavigate('vault')}>
                      Open Vault
                    </Button>
                    {onLoadStarterData && (
                      <Button variant="ghost" size="sm" onClick={() => void onLoadStarterData()}>
                        <Sparkles className="w-3.5 h-3.5" />
                        Load example data (optional)
                      </Button>
                    )}
                  </div>
                </SpotlightCard>
              </div>
            </StaggerItem>
            <StaggerItem className="lg:col-span-5">
              <div data-tour="scratchpad" className="h-full">
                <SpotlightCard className="h-full p-6 flex flex-col">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-display text-lg font-semibold text-ink">Scratchpad</h2>
                    <span className="font-mono text-[10px] uppercase text-ink-muted">Autosaved</span>
                  </div>
                  <Textarea
                    value={scratchpad}
                    onChange={(e) => onChangeScratchpad(e.target.value)}
                    placeholder="Jot rapid thoughts, meeting cues, or daily intentions…"
                    className="flex-1 min-h-[120px] rounded-2xl bg-canvas resize-none font-mono text-xs leading-relaxed"
                    aria-label="Workspace scratchpad"
                  />
                </SpotlightCard>
              </div>
            </StaggerItem>
          </div>
        )
      )}
    </StaggerGrid>
  );
}
