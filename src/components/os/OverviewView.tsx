import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { LifeBalanceRadar } from './LifeBalanceRadar';
import {
  AgencyClient,
  CurrencyCode,
  EnvironmentConfig,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  OsCalendarEvent,
  OverviewSectionId,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  TaskStatus,
  UserLifeProfile,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled, isOverviewSectionVisible } from '../../core/environment';
import {
  buildRhythmCardKey,
  getDailyPriorityCap,
  isRhythmCardDismissed,
  resolveBottleneckTip,
  resolveGreetingForRhythm,
  resolveRhythmCheckInCard,
} from '../../core/lifeProfile';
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
  SlidingPillTabs,
  SpotlightCard,
  SpringProgressBar,
} from '../MotionPrimitives';
import { getFocusSessionsStorageKey } from '../../core/onboarding';
import {
  PersonalSetupBanner,
  PendingSyncBanner,
  TourInviteBanner,
} from './LoadingAndEmptyStates';
import { LightDaySwitch, MiniRing, RoomCard, RoomMetaLine } from './OsPrimitives';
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
  onToggleHabitToday: (habitId: string, iso: string) => Promise<boolean> | boolean | void;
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
  onDismissSetupInvite?: () => void;
  onOpenAi?: () => void;
  environmentConfig?: EnvironmentConfig;
  userLifeProfile?: UserLifeProfile;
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
  lightDayActive?: boolean;
  onToggleLightDay?: () => void;
  dismissedRhythmKey?: string;
  onDismissRhythmCard?: (key: string) => void;
  missedDismissedIso?: string;
  onDismissMissedCard?: (iso: string) => void;
  handledMissedHabitIds?: string[];
  onSkipMissedHabit?: (habitId: string) => void;
  onDropTask?: (taskId: string) => Promise<boolean>;
  onMoveAllMissedToToday?: (tasksToMove: TaskItem[], habitIdsToClear: string[]) => Promise<boolean | void>;
  freshStartDays?: number;
  onPickFreshStartTask?: (taskId: string) => void | Promise<void>;
  onDismissFreshStart?: () => void;
  currentHour?: number;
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
    window.setTimeout(() => {
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }, 1200);
  } catch {
    // Audio playback unavailable — ignore silently
  }
}

interface FocusStudioCardProps {
  ownerId: string;
  todayIso: string;
  activeLinkedTask: TaskItem | null;
  externalStartSignal: number;
  onCompleteTask: (taskId: string) => void;
  onFocusStateChange?: (taskId: string | null, running: boolean) => void;
}

const FOCUS_RING_SIZE = 152;
const FOCUS_RING_STROKE = 7;
const FOCUS_RING_R = (FOCUS_RING_SIZE - FOCUS_RING_STROKE) / 2;
const FOCUS_RING_CIRC = 2 * Math.PI * FOCUS_RING_R;

const FocusStudioCard = memo(function FocusStudioCard({
  ownerId,
  todayIso,
  activeLinkedTask,
  externalStartSignal,
  onCompleteTask,
  onFocusStateChange,
}: FocusStudioCardProps) {
  const [focusMode, setFocusMode] = useState<FocusMode>('focus');
  const [focusDuration, setFocusDuration] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [focusLogState, setFocusLogState] = useState<{ key: string; record: FocusLogRecord }>(() => ({
    key: `${ownerId}:${todayIso}`,
    record: readFocusLog(ownerId, todayIso),
  }));
  const focusLogKey = `${ownerId}:${todayIso}`;
  const focusLog =
    focusLogState.key === focusLogKey ? focusLogState.record : readFocusLog(ownerId, todayIso);

  const chimeRef = useRef(chimeEnabled);
  const onFocusStateChangeRef = useRef(onFocusStateChange);
  const activeTaskIdRef = useRef(activeLinkedTask?.id ?? null);
  const secondsLeftRef = useRef(secondsLeft);
  const focusLogStateRef = useRef(focusLogState);

  useEffect(() => {
    chimeRef.current = chimeEnabled;
  }, [chimeEnabled]);

  useEffect(() => {
    onFocusStateChangeRef.current = onFocusStateChange;
  }, [onFocusStateChange]);

  useEffect(() => {
    activeTaskIdRef.current = activeLinkedTask?.id ?? null;
  }, [activeLinkedTask?.id]);

  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    focusLogStateRef.current = focusLogState;
  }, [focusLogState]);

  useEffect(() => {
    if (externalStartSignal <= 0) return;
    const t = window.setTimeout(() => {
      if (secondsLeftRef.current <= 0) {
        secondsLeftRef.current = focusDuration;
        setSecondsLeft(focusDuration);
      }
      setTimerRunning(true);
      onFocusStateChangeRef.current?.(activeTaskIdRef.current, true);
    }, 40);
    return () => window.clearTimeout(t);
  }, [externalStartSignal, focusDuration]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      const nextSeconds = secondsLeftRef.current - 1;
      if (nextSeconds <= 0) {
        window.clearInterval(id);
        secondsLeftRef.current = 0;
        setSecondsLeft(0);
        setTimerRunning(false);
        onFocusStateChangeRef.current?.(activeTaskIdRef.current, false);
        if (chimeRef.current) playGentleChime();
        if (focusMode === 'focus') {
          const currentLog = focusLogStateRef.current;
          const base =
            currentLog.key === focusLogKey ? currentLog.record : readFocusLog(ownerId, todayIso);
          const nextLog: FocusLogRecord = {
            date: todayIso,
            sessions: (base.date === todayIso ? base.sessions : 0) + 1,
            minutes:
              (base.date === todayIso ? base.minutes : 0) +
              Math.max(1, Math.round(focusDuration / 60)),
          };
          try {
            window.localStorage.setItem(getFocusSessionsStorageKey(ownerId), JSON.stringify(nextLog));
          } catch {
            // Ignore storage quota errors
          }
          setFocusLogState({ key: focusLogKey, record: nextLog });
        }
        return;
      }
      secondsLeftRef.current = nextSeconds;
      setSecondsLeft(nextSeconds);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, focusMode, focusDuration, ownerId, todayIso, focusLogKey]);

  const handleSelectMode = (nextMode: FocusMode) => {
    setTimerRunning(false);
    onFocusStateChangeRef.current?.(activeTaskIdRef.current, false);
    setFocusMode(nextMode);
    const secs = FOCUS_MODES[nextMode].seconds;
    setFocusDuration(secs);
    setSecondsLeft(secs);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const ringProgress = focusDuration > 0 ? ((focusDuration - secondsLeft) / focusDuration) * 100 : 0;
  const ringOffset =
    FOCUS_RING_CIRC - (Math.min(100, Math.max(0, ringProgress)) / 100) * FOCUS_RING_CIRC;

  return (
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
      <div
        className="relative mx-auto flex items-center justify-center"
        style={{ width: FOCUS_RING_SIZE, height: FOCUS_RING_SIZE }}
      >
        {timerRunning && (
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-accent/25 forma-breathe-ring"
          />
        )}
        <svg
          width={FOCUS_RING_SIZE}
          height={FOCUS_RING_SIZE}
          viewBox={`0 0 ${FOCUS_RING_SIZE} ${FOCUS_RING_SIZE}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={FOCUS_RING_SIZE / 2}
            cy={FOCUS_RING_SIZE / 2}
            r={FOCUS_RING_R}
            fill="none"
            stroke="var(--forma-surface-muted)"
            strokeWidth={FOCUS_RING_STROKE}
          />
          <circle
            cx={FOCUS_RING_SIZE / 2}
            cy={FOCUS_RING_SIZE / 2}
            r={FOCUS_RING_R}
            fill="none"
            stroke="var(--forma-accent)"
            strokeWidth={FOCUS_RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={FOCUS_RING_CIRC}
            strokeDashoffset={ringOffset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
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
              onClick={() => onCompleteTask(activeLinkedTask.id)}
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
                  onFocusStateChangeRef.current?.(activeTaskIdRef.current, false);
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
            <Button
              onClick={() => {
                if (timerRunning) {
                  setTimerRunning(false);
                  onFocusStateChangeRef.current?.(activeTaskIdRef.current, false);
                  return;
                }
                if (secondsLeft <= 0) setSecondsLeft(focusDuration);
                setTimerRunning(true);
                onFocusStateChangeRef.current?.(activeTaskIdRef.current, true);
              }}
              size="sm"
              className="px-4 active:scale-[0.95] transition-transform"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {timerRunning ? 'Pause' : 'Start'}
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Reset focus timer"
              onClick={() => {
                setTimerRunning(false);
                onFocusStateChangeRef.current?.(activeTaskIdRef.current, false);
                setSecondsLeft(focusDuration);
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </SpotlightCard>
  );
});

export const OverviewView = memo(function OverviewView({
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
  onToggleSimpleMode: _onToggleSimpleMode,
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
  onDismissSetupInvite,
  onOpenAi: _onOpenAi,
  environmentConfig,
  userLifeProfile,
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
  onLowerTaskPriority: _onLowerTaskPriority,
  lightDayActive = false,
  onToggleLightDay,
  dismissedRhythmKey,
  onDismissRhythmCard,
  missedDismissedIso,
  onDismissMissedCard,
  handledMissedHabitIds = [],
  onSkipMissedHabit,
  onDropTask,
  onMoveAllMissedToToday,
  currentHour,
}: OverviewViewProps) {
  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);

  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [localFocusSignal, setLocalFocusSignal] = useState(0);
  const [focusRunning, setFocusRunning] = useState(false);
  const [quickTaskDraft, setQuickTaskDraft] = useState('');
  const [quickTaskSaving, setQuickTaskSaving] = useState(false);
  const [localChecklistDismissed, setLocalChecklistDismissed] = useState(false);
  const [showAllPriorities, setShowAllPriorities] = useState(false);
  const [fallbackHour] = useState(() => new Date().getHours());
  const greetingHour = currentHour ?? fallbackHour;
  const effectiveLifeProfile = userLifeProfile ?? environmentConfig?.userLifeProfile;
  const basePriorityCap = getDailyPriorityCap(effectiveLifeProfile);
  const dailyPriorityCap = lightDayActive ? 1 : basePriorityCap;
  const rhythmCard = useMemo(
    () => resolveRhythmCheckInCard(effectiveLifeProfile, greetingHour),
    [effectiveLifeProfile, greetingHour]
  );
  const bottleneckTip = useMemo(
    () => (lightDayActive ? 'Light Day is on — showing 1 priority and 1 core habit. Nothing is deleted.' : resolveBottleneckTip(effectiveLifeProfile)),
    [effectiveLifeProfile, lightDayActive]
  );
  const onFocusStartedRef = useRef(onFocusStarted);

  useEffect(() => {
    onFocusStartedRef.current = onFocusStarted;
  }, [onFocusStarted]);

  const combinedFocusSignal = focusStartSignal + localFocusSignal;

  const handleCompleteFocusedTask = useCallback(
    (taskId: string) => {
      onSetTaskStatus(taskId, 'done');
      setLinkedTaskId('');
    },
    [onSetTaskStatus]
  );

  const handleFocusStateChange = useCallback((taskId: string | null, running: boolean) => {
    setFocusRunning(running);
    if (running) {
      onFocusStartedRef.current?.(taskId);
    }
  }, []);

  const daily = useMemo(() => calculateDailyProgress(tasks, habits, todayIso), [tasks, habits, todayIso]);
  const areaBalance = useMemo(() => calculateAreaBalance(projects, tasks, events), [projects, tasks, events]);
  const gpaSummary = useMemo(() => calculateGPA(courses, gpaScale), [courses, gpaScale]);
  const agencyMetrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const finSummary = useMemo(() => calculateFinanceSummary(finance, monthPrefix), [finance, monthPrefix]);

  const yesterdayIso = useMemo(() => {
    const d = new Date(`${todayIso}T12:00:00`);
    d.setDate(d.getDate() - 1);
    return toLocalIsoDate(d);
  }, [todayIso]);

  const [localDismissedRhythmKey, setLocalDismissedRhythmKey] = useState<string | undefined>(undefined);
  const [localMissedDismissedIso, setLocalMissedDismissedIso] = useState<string | undefined>(undefined);
  const [localHandledHabitIds, setLocalHandledHabitIds] = useState<string[]>([]);
  const [busyMissedId, setBusyMissedId] = useState<string | null>(null);
  const [movingAllMissed, setMovingAllMissed] = useState(false);

  const effectiveDismissedRhythmKey = localDismissedRhythmKey ?? dismissedRhythmKey;
  const effectiveMissedDismissedIso = localMissedDismissedIso ?? missedDismissedIso;

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);
  const overdueTasks = useMemo(
    () =>
      openTasks
        .filter((t) => Boolean(t.dueDate) && t.dueDate < todayIso)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [openTasks, todayIso]
  );

  const sortedOpenTasks = useMemo(
    () =>
      [...openTasks].sort((a, b) => {
        const rank: Record<string, number> = { now: 0, high: 1, normal: 2, quick: 3 };
        return (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
      }),
    [openTasks]
  );

  const nextActions = useMemo(
    () => sortedOpenTasks.slice(0, showAllPriorities ? 8 : dailyPriorityCap),
    [sortedOpenTasks, showAllPriorities, dailyPriorityCap]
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
  const handledHabitSet = useMemo(
    () => new Set([...handledMissedHabitIds, ...localHandledHabitIds]),
    [handledMissedHabitIds, localHandledHabitIds]
  );
  const missedHabits = useMemo(() => {
    if (!habitsEnabled) return [];
    return goodHabits.filter((h) => {
      const startIso = h.trackingStartDate || (h.createdAt ? h.createdAt.slice(0, 10) : '');
      if (!startIso || startIso > yesterdayIso) return false;
      const doneDates = h.completedDates ?? [];
      if (doneDates.includes(yesterdayIso)) return false;
      if ((h.missedDates ?? []).includes(yesterdayIso)) return false;
      if (doneDates.includes(todayIso)) return false;
      if (handledHabitSet.has(h.id)) return false;
      return true;
    });
  }, [habitsEnabled, goodHabits, yesterdayIso, todayIso, handledHabitSet]);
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

  const hasAnyBalanceScore = useMemo(() => areaBalance.some((d) => d.score > 0), [areaBalance]);

  const configuredOverviewSections = environmentConfig?.overviewSections;

  const orderedSecondarySections = useMemo(() => {
    const baseOrder: OverviewSectionId[] =
      configuredOverviewSections ??
      ['today', 'focus', 'priorities', 'upcoming', 'habits', 'projects', 'lifeBalance', 'scratchpad'];
    const hasConfiguredProjects = Boolean(configuredOverviewSections?.includes('projects'));
    const hasConfiguredBalance = Boolean(configuredOverviewSections?.includes('lifeBalance'));
    const visibility: Record<Exclude<OverviewSectionId, 'today' | 'focus'>, boolean> = {
      priorities: showPriorities,
      upcoming: showUpcoming,
      habits: showHabits,
      projects: showProjects && (activeProjects.length > 0 || hasConfiguredProjects),
      lifeBalance: showLifeBalance && (hasAnyBalanceScore || hasConfiguredBalance),
      scratchpad: showScratchpad,
    };
    const seen = new Set<string>();
    const out: Array<Exclude<OverviewSectionId, 'today' | 'focus'>> = [];
    for (const id of baseOrder) {
      if (id === 'today' || id === 'focus' || seen.has(id)) continue;
      if (visibility[id]) {
        seen.add(id);
        out.push(id);
      }
    }
    for (const id of ['priorities', 'habits', 'upcoming', 'lifeBalance', 'projects', 'scratchpad'] as const) {
      if (!seen.has(id) && visibility[id]) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }, [
    configuredOverviewSections,
    showPriorities,
    showUpcoming,
    showHabits,
    showProjects,
    showLifeBalance,
    showScratchpad,
    activeProjects.length,
    hasAnyBalanceScore,
  ]);

  const getSecondarySpan = (index: number, total: number): string => {
    if (total === 1) return 'lg:col-span-12';
    if (total === 2) return 'lg:col-span-6';
    if (total === 3 || total === 6) return 'lg:col-span-4';
    if (total === 4) return 'lg:col-span-6';
    if (total === 5) return index < 3 ? 'lg:col-span-4' : 'lg:col-span-6';
    return 'lg:col-span-6';
  };

  const greeting = useMemo(
    () => resolveGreetingForRhythm(greetingHour, effectiveLifeProfile),
    [greetingHour, effectiveLifeProfile]
  );

  const todayFormatted = useMemo(
    () =>
      new Date(`${todayIso}T12:00:00`).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    [todayIso]
  );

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
    {
      id: 'tour',
      label: 'Personalise your environment',
      done: Boolean(environmentConfig?.architectCompleted || tourCompleted),
      action: () => (onOpenArchitect ? onOpenArchitect() : onOpenTour?.()),
    },
  ];
  const checklistDoneCount = checklistSteps.filter((s) => s.done).length;
  const showSetupBanner =
    Boolean(onOpenArchitect && onDismissSetupInvite) &&
    environmentConfig !== undefined &&
    !environmentConfig.architectCompleted &&
    !environmentConfig.architectSkipped &&
    !showTourInvite &&
    !hideChecklist;

  const showChecklist =
    !showTourInvite &&
    !showSetupBanner &&
    !hideChecklist &&
    !checklistDismissed &&
    checklistDoneCount < checklistSteps.length &&
    tasks.length <= 1 &&
    habits.length === 0;

  // Dynamic balanced KPI tiles (capped at 3 calm indicators)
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
          : [{ id: 'active-goals', label: 'Active Projects', value: projects.filter((p) => p.status !== 'completed').length, numeric: true, view: 'projects' as WorkspaceView }]),
      ]
    : [
        { id: 'open-tasks', label: 'Open Tasks', value: openTasks.length, numeric: true, view: 'tasks' as WorkspaceView },
        { id: 'active-goals', label: 'Active Projects', value: projects.filter((p) => p.status !== 'completed').length, numeric: true, view: 'projects' as WorkspaceView },
        ...(showAgency
          ? [{ id: 'mrr', label: 'Monthly MRR', value: formatCurrency(agencyMetrics.monthlyRecurringRevenue, currencyCode, { compact: true }), view: 'agency' as WorkspaceView }]
          : []),
        ...(showFinance
          ? [{ id: 'cashflow', label: 'Net Cashflow', value: formatCurrency(finSummary.monthlyNet, currencyCode, { compact: true, signed: true }), view: 'finance' as WorkspaceView }]
          : []),
        ...(showAcademics
          ? [{ id: 'gpa', label: `GPA (${gpaScale})`, value: gpaSummary.gpa.toFixed(2), view: 'student' as WorkspaceView }]
          : []),
      ].slice(0, 3);

  const totalMissedCount = overdueTasks.length + missedHabits.length;
  const showMissedCard =
    !hideChecklist &&
    !showTourInvite &&
    effectiveMissedDismissedIso !== todayIso &&
    totalMissedCount > 0;
  const rhythmCardKey = rhythmCard ? buildRhythmCardKey(todayIso, rhythmCard.moment) : '';
  const showRhythmCard =
    Boolean(rhythmCard) &&
    !hideChecklist &&
    !showTourInvite &&
    !showMissedCard &&
    !isRhythmCardDismissed(effectiveDismissedRhythmKey, todayIso, rhythmCard!.moment);

  // Strict single-banner priority at the top of OverviewView:
  // (1) active Onboarding Tour / Tour invite
  // (2) "From yesterday & earlier" when unhandled missed items exist
  // (3) dismissible rhythm card if not yet dismissed for `${todayIso}:${slot}`
  // (4) otherwise setup banner, checklist, or quiet sync retry if needed
  const topSlot:
    | 'none'
    | 'tour_invite'
    | 'missed'
    | 'rhythm'
    | 'setup'
    | 'checklist'
    | 'sync' = hideChecklist
    ? 'none'
    : showTourInvite && onStartTailoredTour && onDismissTourInvite
    ? 'tour_invite'
    : showMissedCard
    ? 'missed'
    : showRhythmCard
    ? 'rhythm'
    : showSetupBanner && onOpenArchitect && onDismissSetupInvite
    ? 'setup'
    : showChecklist
    ? 'checklist'
    : syncPending && onRetrySync
    ? 'sync'
    : 'none';

  const handleDismissRhythm = () => {
    if (!rhythmCardKey) return;
    setLocalDismissedRhythmKey(rhythmCardKey);
    onDismissRhythmCard?.(rhythmCardKey);
  };

  const handleDismissMissed = () => {
    setLocalMissedDismissedIso(todayIso);
    onDismissMissedCard?.(todayIso);
  };

  const handleSkipHabit = (habitId: string) => {
    setLocalHandledHabitIds((prev) => (prev.includes(habitId) ? prev : [...prev, habitId]));
    onSkipMissedHabit?.(habitId);
  };

  const handleMoveAllMissed = async () => {
    if (movingAllMissed) return;
    setMovingAllMissed(true);
    try {
      const habitIds = missedHabits.map((h) => h.id);
      let moved = true;
      if (onMoveAllMissedToToday) {
        const res = await onMoveAllMissedToToday(overdueTasks, habitIds);
        moved = res !== false;
      } else if (onRescheduleTask) {
        const results = await Promise.all(overdueTasks.map((t) => onRescheduleTask(t, todayIso)));
        moved = results.every(Boolean);
      }
      if (moved && habitIds.length > 0) {
        setLocalHandledHabitIds((prev) => Array.from(new Set([...prev, ...habitIds])));
      }
    } finally {
      setMovingAllMissed(false);
    }
  };

  const quietAnchorCue = rhythmCard?.anchors[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Strict single-banner slot above Today hero */}
      {topSlot === 'tour_invite' && onStartTailoredTour && onDismissTourInvite && (
        <TourInviteBanner
          onStartTour={onStartTailoredTour}
          onDismiss={onDismissTourInvite}
        />
      )}

      {topSlot === 'missed' && (
        <RoomCard className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <RoomMetaLine
                items={[
                  'From yesterday & earlier',
                  `${totalMissedCount} item${totalMissedCount === 1 ? '' : 's'}`,
                ]}
              />
              <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">
                Unfinished items ready to sort
              </h2>
              <p className="text-sm text-ink-secondary max-w-[60ch]">
                Decide what moves forward today, waits for later, or drops off cleanly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(overdueTasks.length > 0 || missedHabits.length > 0) && (
                <Button
                  size="sm"
                  disabled={movingAllMissed}
                  onClick={() => void handleMoveAllMissed()}
                  className="rounded-full min-h-[44px] px-4"
                >
                  Move all to today
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleDismissMissed}
                className="rounded-full min-h-[44px] px-4"
              >
                Dismiss for today
              </Button>
            </div>
          </div>

          <div className="divide-y divide-rule/70">
            {overdueTasks.map((t) => {
              const isBusy = busyMissedId === t.id;
              return (
                <div
                  key={`task-${t.id}`}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{t.title}</p>
                    <RoomMetaLine items={['Task', `Scheduled ${t.dueDate}`]} className="mt-0.5 text-[11px]" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {onRescheduleTask && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyMissedId(t.id);
                            try {
                              await onRescheduleTask(t, todayIso);
                            } finally {
                              setBusyMissedId(null);
                            }
                          }}
                          className="min-h-[44px] px-3.5 rounded-full border border-rule-strong bg-canvas text-xs font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyMissedId(t.id);
                            try {
                              await onRescheduleTask(t, '');
                            } finally {
                              setBusyMissedId(null);
                            }
                          }}
                          className="min-h-[44px] px-3.5 rounded-full border border-rule bg-surface text-xs text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Later
                        </button>
                      </>
                    )}
                    {onDropTask && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyMissedId(t.id);
                          try {
                            await onDropTask(t.id);
                          } finally {
                            setBusyMissedId(null);
                          }
                        }}
                        className="min-h-[44px] px-3.5 rounded-full border border-rule text-xs text-ink-muted hover:text-ink hover:border-rule-strong transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Drop
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {missedHabits.map((h) => {
              const isBusy = busyMissedId === h.id;
              return (
              <div
                key={`habit-${h.id}`}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{h.title}</p>
                  <RoomMetaLine items={['Habit', 'From yesterday']} className="mt-0.5 text-[11px]" />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setBusyMissedId(h.id);
                      try {
                        const res = await onToggleHabitToday(h.id, yesterdayIso);
                        if (res !== false) handleSkipHabit(h.id);
                      } finally {
                        setBusyMissedId(null);
                      }
                    }}
                    className="min-h-[44px] px-3.5 rounded-full border border-rule-strong bg-canvas text-xs font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Did it
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setBusyMissedId(h.id);
                      try {
                        const res = await onToggleHabitToday(h.id, todayIso);
                        if (res !== false) handleSkipHabit(h.id);
                      } finally {
                        setBusyMissedId(null);
                      }
                    }}
                    className="min-h-[44px] px-3.5 rounded-full border border-rule bg-surface text-xs text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSkipHabit(h.id)}
                    className="min-h-[44px] px-3.5 rounded-full border border-rule text-xs text-ink-muted hover:text-ink hover:border-rule-strong transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Skip
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </RoomCard>
      )}

      {topSlot === 'rhythm' && rhythmCard && (
        <RoomCard className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <RoomMetaLine items={[rhythmCard.eyebrow, rhythmCard.energyNote]} />
              <p className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">
                {rhythmCard.headline}
              </p>
              <p className="text-sm text-ink-secondary max-w-[62ch]">
                {rhythmCard.body}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => onNavigate(rhythmCard.actionView)}
                className="rounded-full min-h-[44px] px-5"
              >
                {rhythmCard.actionLabel}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDismissRhythm}
                className="rounded-full min-h-[44px] px-4"
              >
                Got it
              </Button>
              <button
                type="button"
                onClick={handleDismissRhythm}
                aria-label={`Dismiss ${rhythmCard.eyebrow}`}
                className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {quietAnchorCue && (
            <button
              type="button"
              onClick={() => onNavigate(quietAnchorCue.view)}
              className="pt-2.5 border-t border-rule w-full flex items-center justify-between gap-2 text-left text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer min-h-[44px]"
            >
              <span className="truncate">
                <span className="font-medium text-ink">{quietAnchorCue.label}</span>
                <span className="text-ink-muted"> · {quietAnchorCue.detail}</span>
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
            </button>
          )}
        </RoomCard>
      )}

      {topSlot === 'setup' && onOpenArchitect && onDismissSetupInvite && (
        <PersonalSetupBanner
          onStartSetup={onOpenArchitect}
          onDismiss={onDismissSetupInvite}
        />
      )}

      {topSlot === 'checklist' && (
          <SpotlightCard className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  First steps · {checklistDoneCount}/{checklistSteps.length} complete
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                  Start with one small thing
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenGuide && (
                  <Button variant="outline" size="sm" onClick={onOpenGuide}>
                    Guide
                  </Button>
                )}
                {onLoadStarterData && (
                  <Button variant="ghost" size="sm" onClick={() => void onLoadStarterData()}>
                    <Sparkles className="w-3.5 h-3.5" />
                    Examples
                  </Button>
                )}
                <button
                  type="button"
                  onClick={dismissChecklist}
                  aria-label="Dismiss getting started checklist"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {checklistSteps.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={s.action}
                  className={cn(
                    'rounded-2xl border px-3.5 py-3 min-h-[44px] flex items-center gap-2.5 text-left text-xs font-medium transition-colors cursor-pointer',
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
      )}

      {topSlot === 'sync' && onRetrySync && (
        <PendingSyncBanner syncing={retryingSync} onRetry={() => void onRetrySync()} />
      )}

      {/* Row 1: Calm Hero Today Anchor + Focus Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className={showFocus ? 'lg:col-span-8' : 'lg:col-span-12'}>
          <div data-tour="hero-today" className="h-full">
            <SpotlightCard inverted className="h-full p-6 sm:p-7 md:p-8 flex flex-col justify-between gap-6">
            <div
              data-spotlight="true"
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-[0.09] forma-ambient-sheen bg-[radial-gradient(circle,var(--forma-invert-ink),transparent_68%)]"
            />

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <RoomMetaLine inverted items={[todayFormatted, greeting]} />
                <h1 className="mt-1.5 font-display text-4xl md:text-5xl font-semibold tracking-[-0.04em] text-invert-ink leading-none text-balance">
                  Today.
                </h1>
                <p className="mt-2.5 text-sm text-invert-muted leading-relaxed">
                  {lightDayActive
                    ? `${displayName} — Light Day is active. One priority and one core habit is plenty today.`
                    : `${displayName} — ${daily.tasksCompletedToday}/${daily.tasksTotalToday} priority actions${habitsEnabled ? ` and ${daily.habitsCompletedToday}/${daily.habitsTotal} daily habits` : ''} complete.`}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {onToggleLightDay && (
                  <LightDaySwitch
                    active={lightDayActive}
                    onToggle={onToggleLightDay}
                    inverted
                  />
                )}
                <MiniRing percent={daily.overallPercent} size={74} stroke={6} inverted />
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
                    : 'grid-cols-2 sm:grid-cols-3'
                )}
              >
                {heroKpis.map((kpi) => (
                  <button
                    key={kpi.id}
                    type="button"
                    onClick={() => onNavigate(kpi.view)}
                    className="rounded-2xl bg-invert-chip px-4 py-3 text-left cursor-pointer transition-[transform,colors] duration-150 hover:bg-invert-rule hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    <p className="font-mono text-[10px] uppercase text-invert-muted">{kpi.label}</p>
                    <p className="mt-1 font-display text-2xl font-semibold text-invert-ink tabular-nums truncate">
                      {kpi.numeric && typeof kpi.value === 'number' ? (
                        <AnimatedCounter value={kpi.value} />
                      ) : (
                        kpi.value
                      )}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </SpotlightCard>
          </div>
        </div>

        {/* Upgraded Focus Studio Card */}
        {showFocus && (
        <div className="lg:col-span-4">
          <div data-tour="focus-studio" className="h-full">
            <FocusStudioCard
              ownerId={ownerId}
              todayIso={todayIso}
              activeLinkedTask={activeLinkedTask}
              externalStartSignal={combinedFocusSignal}
              onCompleteTask={handleCompleteFocusedTask}
              onFocusStateChange={handleFocusStateChange}
            />
          </div>
        </div>
        )}
      </div>

      {/* Ordered Overview Sections (strictly follows Personalise / Architect section order) */}
      {orderedSecondarySections.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {orderedSecondarySections.map((secId, idx) => {
            const spanClass = getSecondarySpan(idx, orderedSecondarySections.length);

            if (secId === 'priorities') {
              return (
                <div key={secId} className={spanClass}>
                  <div data-tour="next-actions" className="h-full">
                    <SpotlightCard hoverLift className="h-full p-6">
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="font-display text-lg font-semibold text-ink">Next Actions</h2>
                        <button
                          type="button"
                          onClick={() => onNavigate('tasks')}
                          className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                        >
                          All tasks <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {bottleneckTip && (
                        <p className="text-[11px] text-ink-muted mb-3 leading-snug">
                          {bottleneckTip}
                        </p>
                      )}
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
                          {nextActions.map((t) => {
                            const isFocused = activeLinkedTask?.id === t.id;
                            return (
                              <li
                                key={t.id}
                                className={cn(
                                  'flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 min-h-[48px] transition-colors',
                                  isFocused ? 'bg-surface-elevated border-rule-strong' : 'bg-canvas border-rule'
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => onSetTaskStatus(t.id, t.status === 'done' ? 'todo' : 'done')}
                                  aria-label={`Mark ${t.title} complete`}
                                  className="w-5 h-5 rounded-full border border-rule-strong flex items-center justify-center shrink-0 hover:bg-accent hover:text-accent-ink hover:border-accent transition-[transform,colors] active:scale-[0.86] cursor-pointer"
                                >
                                  <AnimatedCheck checked={t.status === 'done'} />
                                </button>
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
                                {showFocus && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLinkedTaskId(t.id);
                                      setLocalFocusSignal((n) => n + 1);
                                    }}
                                    aria-label={`Focus on ${t.title}`}
                                    className={cn(
                                      'shrink-0 px-2.5 py-1 rounded-full font-mono text-[10px] transition-colors cursor-pointer inline-flex items-center gap-1',
                                      isFocused && focusRunning
                                        ? 'bg-accent text-accent-ink'
                                        : 'bg-surface border border-rule text-ink-secondary hover:text-ink hover:border-rule-strong'
                                    )}
                                  >
                                    <Play className="w-2.5 h-2.5" />
                                    {isFocused ? 'Focused' : 'Focus'}
                                  </button>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {sortedOpenTasks.length > dailyPriorityCap && (
                        <button
                          type="button"
                          onClick={() => setShowAllPriorities((v) => !v)}
                          className="mt-3 text-xs font-medium text-ink-secondary hover:text-ink underline underline-offset-4 cursor-pointer"
                        >
                          {showAllPriorities
                            ? `Show top ${dailyPriorityCap}`
                            : `Show all (${sortedOpenTasks.length})`}
                        </button>
                      )}
                    </SpotlightCard>
                  </div>
                </div>
              );
            }

            if (secId === 'habits') {
              return (
                <div key={secId} className={spanClass}>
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
                          <Button variant="outline" size="sm" onClick={() => onNavigate('habits')} className="min-h-[44px] px-4">
                            <Plus className="w-3.5 h-3.5" />
                            Track a habit
                          </Button>
                        </div>
                      ) : (
                        <ul className="space-y-2">
                          {goodHabits.slice(0, lightDayActive ? 1 : 5).map((h) => {
                            const doneDates = h.completedDates ?? [];
                            const done = doneDates.includes(todayIso);
                            const streak = computeHabitStreak(doneDates, todayIso);
                            return (
                              <li key={h.id}>
                                <button
                                  type="button"
                                  onClick={() => onToggleHabitToday(h.id, todayIso)}
                                  className={cn(
                                    'w-full flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 min-h-[48px] text-left transition-[transform,colors] duration-150 active:scale-[0.98] cursor-pointer',
                                    done
                                      ? 'bg-accent text-accent-ink border-accent'
                                      : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                                  )}
                                >
                                  <span className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={cn(
                                        'w-5 h-5 rounded-md border flex items-center justify-center shrink-0',
                                        done ? 'border-accent-ink/60 bg-accent-ink/15' : 'border-rule-strong'
                                      )}
                                    >
                                      <AnimatedCheck checked={done} className="w-3 h-3" />
                                    </span>
                                    <span className="text-xs font-medium truncate">{h.title}</span>
                                  </span>
                                  <span className={cn('font-mono text-[10px] shrink-0 tabular-nums', done ? 'opacity-80' : 'text-ink-muted')}>
                                    {streak}d
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {lightDayActive && goodHabits.length > 1 && (
                        <p className="mt-3 text-xs text-ink-muted">
                          {goodHabits.length - 1} other habit{goodHabits.length - 1 === 1 ? '' : 's'} resting quietly today.
                        </p>
                      )}
                    </SpotlightCard>
                  </div>
                </div>
              );
            }

            if (secId === 'upcoming') {
              return (
                <div key={secId} className={spanClass}>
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
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-rule bg-canvas px-3.5 py-2.5 transition-transform duration-150 hover:translate-x-0.5"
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
                          </li>
                        ))}
                      </ul>
                    )}
                  </SpotlightCard>
                </div>
              );
            }

            if (secId === 'lifeBalance') {
              return (
                <div key={secId} className={spanClass}>
                  <div data-tour="life-radar" className="h-full">
                    <SpotlightCard hoverLift className="h-full p-6">
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="font-display text-lg font-semibold text-ink">Life Balance</h2>
                        <span className="font-mono text-[10px] uppercase text-ink-muted">8 Domains</span>
                      </div>
                      {hasAnyBalanceScore ? (
                        <LifeBalanceRadar data={areaBalance} />
                      ) : (
                        <div className="py-8 text-center space-y-2">
                          <p className="text-xs text-ink-muted leading-relaxed max-w-[30ch] mx-auto">
                            Add tasks, projects, or events across your areas to map how your time and energy are distributed.
                          </p>
                        </div>
                      )}
                    </SpotlightCard>
                  </div>
                </div>
              );
            }

            if (secId === 'projects') {
              return (
                <div key={secId} className={spanClass}>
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
                      <div className="py-6 text-center space-y-2.5">
                        <p className="text-xs text-ink-muted leading-relaxed max-w-[30ch] mx-auto">
                          No active projects yet. Start a project or milestone in Organise to track progress here.
                        </p>
                        <Button variant="outline" size="sm" onClick={() => onNavigate('projects')}>
                          Open Projects
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeProjects.map((p) => {
                          const prog = calculateProjectProgress(p, tasks) ?? 0;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => onNavigate('projects')}
                              className="w-full text-left rounded-2xl border border-rule bg-canvas p-3.5 cursor-pointer hover:border-rule-strong hover:-translate-y-0.5 transition-[transform,colors] duration-150"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-ink truncate">{p.title}</p>
                                <span className="font-mono text-[10px] text-ink-muted shrink-0 tabular-nums">{prog}%</span>
                              </div>
                              <SpringProgressBar percent={prog} className="mt-2" />
                              <p className="mt-1.5 font-mono text-[10px] uppercase text-ink-muted">
                                {p.kind} · {p.quarter} {p.dueDate ? `· Due ${p.dueDate}` : ''}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </SpotlightCard>
                </div>
              );
            }

            return (
              <div key={secId} className={spanClass}>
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
                      className="flex-1 min-h-[170px] rounded-2xl bg-canvas resize-none font-mono text-xs leading-relaxed"
                      aria-label="Workspace scratchpad"
                    />
                  </SpotlightCard>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
