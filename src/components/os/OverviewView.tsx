import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  UserLifeProfile,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled } from '../../core/environment';
import { resolveGreetingForRhythm } from '../../core/lifeProfile';
import { addDaysIso, toLocalIsoDate } from '../../core/osEngine';
import { getFocusSessionsStorageKey } from '../../core/onboarding';
import { AnimatedCheck } from '../MotionPrimitives';
import { PendingSyncBanner } from './LoadingAndEmptyStates';
import { LightDaySwitch, MiniRing, RoomCard } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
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
  onQuickCaptureInbox?: (title: string) => Promise<boolean>;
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

const PRIORITY_RANK: Record<TaskItem['priority'], number> = {
  now: 0,
  high: 1,
  normal: 2,
  quick: 3,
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
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.04);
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

function countLast7Days(completedDates: string[], todayIso: string): number {
  const set = new Set(completedDates);
  let count = 0;
  for (let i = 0; i < 7; i += 1) {
    if (set.has(addDaysIso(todayIso, -i))) count += 1;
  }
  return count;
}

function formatReadableToday(todayIso: string): string {
  const parts = todayIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return todayIso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

interface InlineFocusDrawerProps {
  ownerId: string;
  todayIso: string;
  externalStartSignal: number;
  onFocusStarted?: () => void;
}

const RING_SIZE = 104;
const RING_STROKE = 6;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRC = 2 * Math.PI * RING_R;

const InlineFocusDrawer = memo(function InlineFocusDrawer({
  ownerId,
  todayIso,
  externalStartSignal,
  onFocusStarted,
}: InlineFocusDrawerProps) {
  const [durationSecs, setDurationSecs] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [logState, setLogState] = useState<{ key: string; record: FocusLogRecord }>(() => ({
    key: `${ownerId}:${todayIso}`,
    record: readFocusLog(ownerId, todayIso),
  }));

  const focusLogKey = `${ownerId}:${todayIso}`;
  const focusLog = logState.key === focusLogKey ? logState.record : readFocusLog(ownerId, todayIso);

  const chimeRef = useRef(chimeEnabled);
  const secondsRef = useRef(secondsLeft);
  const logRef = useRef(logState);

  useEffect(() => {
    chimeRef.current = chimeEnabled;
  }, [chimeEnabled]);

  useEffect(() => {
    secondsRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    logRef.current = logState;
  }, [logState]);

  useEffect(() => {
    if (externalStartSignal <= 0) return;
    const t = window.setTimeout(() => {
      if (secondsRef.current <= 0) {
        secondsRef.current = durationSecs;
        setSecondsLeft(durationSecs);
      }
      setRunning(true);
      onFocusStarted?.();
    }, 40);
    return () => window.clearTimeout(t);
  }, [externalStartSignal, durationSecs, onFocusStarted]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const next = secondsRef.current - 1;
      if (next <= 0) {
        window.clearInterval(id);
        secondsRef.current = 0;
        setSecondsLeft(0);
        setRunning(false);
        if (chimeRef.current) playGentleChime();
        const curr = logRef.current;
        const base = curr.key === focusLogKey ? curr.record : readFocusLog(ownerId, todayIso);
        const nextRecord: FocusLogRecord = {
          date: todayIso,
          sessions: (base.date === todayIso ? base.sessions : 0) + 1,
          minutes:
            (base.date === todayIso ? base.minutes : 0) + Math.max(1, Math.round(durationSecs / 60)),
        };
        try {
          window.localStorage.setItem(getFocusSessionsStorageKey(ownerId), JSON.stringify(nextRecord));
        } catch {
          // ignore storage quota errors
        }
        setLogState({ key: focusLogKey, record: nextRecord });
        return;
      }
      secondsRef.current = next;
      setSecondsLeft(next);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, durationSecs, ownerId, todayIso, focusLogKey]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const pct = durationSecs > 0 ? ((durationSecs - secondsLeft) / durationSecs) * 100 : 0;
  const dashOffset = RING_CIRC - (Math.min(100, Math.max(0, pct)) / 100) * RING_CIRC;

  return (
    <div className="pt-4 mt-4 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div
          className="relative flex items-center justify-center shrink-0"
          style={{ width: RING_SIZE, height: RING_SIZE }}
        >
          <svg
            width={RING_SIZE}
            height={RING_SIZE}
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_R}
              fill="none"
              stroke="var(--forma-surface-muted)"
              strokeWidth={RING_STROKE}
            />
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_R}
              fill="none"
              stroke="var(--forma-accent)"
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out"
            />
          </svg>
          <span className="absolute font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
            {mm}:{ss}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[15, 25, 45, 60].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  setRunning(false);
                  setDurationSecs(mins * 60);
                  setSecondsLeft(mins * 60);
                }}
                className={cn(
                  'min-h-[34px] px-2.5 rounded-lg font-mono text-[11px] tabular-nums transition-colors cursor-pointer',
                  durationSecs === mins * 60
                    ? 'bg-accent text-accent-ink'
                    : 'bg-canvas border border-rule text-ink-secondary hover:text-ink'
                )}
              >
                {mins}m
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-muted font-mono tabular-nums">
            {focusLog.sessions} done · {focusLog.minutes}m today
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          size="sm"
          onClick={() => {
            if (running) {
              setRunning(false);
              return;
            }
            if (secondsLeft <= 0) setSecondsLeft(durationSecs);
            setRunning(true);
            onFocusStarted?.();
          }}
          className="min-h-[44px] px-4"
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {running ? 'Pause' : 'Start'}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Reset focus timer"
          onClick={() => {
            setRunning(false);
            setSecondsLeft(durationSecs);
          }}
          className="h-11 w-11"
        >
          <RotateCcw className="w-4 h-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={chimeEnabled ? 'Mute chime' : 'Enable chime'}
          onClick={() => setChimeEnabled((v) => !v)}
          className="h-11 w-11"
        >
          {chimeEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
});

const DRAWER_TRANSITION = { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };

export const OverviewView = memo(function OverviewView({
  ownerId = 'preview',
  displayName,
  tasks,
  habits,
  onSetTaskStatus,
  onToggleHabitToday,
  onNavigate,
  onQuickCreateTask,
  onQuickCaptureInbox,
  environmentConfig,
  userLifeProfile,
  onFocusStarted,
  focusStartSignal = 0,
  preferredFocusTaskId = null,
  syncPending = false,
  retryingSync = false,
  onRetrySync,
  lightDayActive = false,
  onToggleLightDay,
  currentHour,
}: OverviewViewProps) {
  const todayIso = toLocalIsoDate();
  const yesterdayIso = useMemo(() => addDaysIso(todayIso, -1), [todayIso]);
  const readableDate = useMemo(() => formatReadableToday(todayIso), [todayIso]);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(preferredFocusTaskId);
  const [lastCompletedTitle, setLastCompletedTitle] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [focusState, setFocusState] = useState<{ open: boolean; signal: number }>({
    open: false,
    signal: 0,
  });
  const focusOpen = focusStartSignal > focusState.signal ? true : focusState.open;
  const [oneThingDraft, setOneThingDraft] = useState('');
  const [oneThingSaving, setOneThingSaving] = useState(false);

  const [captureDraft, setCaptureDraft] = useState('');
  const [captureSaving, setCaptureSaving] = useState(false);
  const [captureSavedMsg, setCaptureSavedMsg] = useState<string | null>(null);

  const [hourNow, setHourNow] = useState(() => new Date().getHours());

  useEffect(() => {
    if (typeof currentHour === 'number') return;
    const id = window.setInterval(() => setHourNow(new Date().getHours()), 60_000);
    return () => window.clearInterval(id);
  }, [currentHour]);

  const effectiveHour = typeof currentHour === 'number' ? currentHour : hourNow;

  const greeting = useMemo(
    () => resolveGreetingForRhythm(effectiveHour, userLifeProfile),
    [effectiveHour, userLifeProfile]
  );

  const habitsEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'habits')
    : true;

  const sortedOpenTasks = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'done')
      .slice()
      .sort((a, b) => {
        const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (pDiff !== 0) return pDiff;
        const aDue = a.dueDate || '9999-12-31';
        const bDue = b.dueDate || '9999-12-31';
        return aDue.localeCompare(bDue);
      });
  }, [tasks]);

  const oneThingTask = useMemo(() => {
    if (selectedTaskId) {
      const match = sortedOpenTasks.find((t) => t.id === selectedTaskId);
      if (match) return match;
    }
    if (preferredFocusTaskId) {
      const match = sortedOpenTasks.find((t) => t.id === preferredFocusTaskId);
      if (match) return match;
    }
    return sortedOpenTasks[0] ?? null;
  }, [sortedOpenTasks, selectedTaskId, preferredFocusTaskId]);

  const goodHabits = useMemo(
    () => habits.filter((h) => h.polarity !== 'bad'),
    [habits]
  );
  const visibleHabits = useMemo(
    () => (lightDayActive ? goodHabits.slice(0, 1) : goodHabits),
    [goodHabits, lightDayActive]
  );
  const habitsCompletedToday = useMemo(
    () =>
      visibleHabits.filter((h) => (h.completedDates ?? []).includes(todayIso)).length,
    [visibleHabits, todayIso]
  );
  const habitsPct =
    visibleHabits.length > 0
      ? Math.round((habitsCompletedToday / visibleHabits.length) * 100)
      : 0;
  const allHabitsDone =
    visibleHabits.length > 0 && habitsCompletedToday === visibleHabits.length;

  const handleCompleteOneThing = useCallback(
    (task: TaskItem) => {
      setLastCompletedTitle(task.title);
      setSelectedTaskId(null);
      setPickerOpen(false);
      onSetTaskStatus(task.id, 'done');
    },
    [onSetTaskStatus]
  );

  const handleAddOneThing = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = oneThingDraft.trim();
    if (!title || !onQuickCreateTask || oneThingSaving) return;
    setOneThingSaving(true);
    try {
      const ok = await onQuickCreateTask(title);
      if (ok) {
        setOneThingDraft('');
        setLastCompletedTitle(null);
      }
    } finally {
      setOneThingSaving(false);
    }
  };

  const handleQuickCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = captureDraft.trim();
    if (!title || captureSaving) return;
    const handler = onQuickCaptureInbox ?? onQuickCreateTask;
    if (!handler) return;
    setCaptureSaving(true);
    try {
      const ok = await handler(title);
      if (ok) {
        setCaptureDraft('');
        setCaptureSavedMsg(onQuickCaptureInbox ? 'Saved to Inbox.' : 'Saved to Tasks.');
        window.setTimeout(() => {
          setCaptureSavedMsg((curr) => (curr ? null : curr));
        }, 2600);
      }
    } finally {
      setCaptureSaving(false);
    }
  };

  const handleFocusStartedCallback = useCallback(() => {
    onFocusStarted?.(oneThingTask?.id ?? null);
  }, [onFocusStarted, oneThingTask?.id]);

  const safeDisplayName = displayName?.trim() || 'there';

  return (
    <div className="mx-auto max-w-[760px] space-y-6 pb-8">
      {/* Calm Header Line */}
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-xs font-mono text-ink-muted">
            {readableDate} · {greeting}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-ink leading-tight text-balance">
            Today, {safeDisplayName}.
          </h1>
        </div>
        {onToggleLightDay && (
          <LightDaySwitch active={lightDayActive} onToggle={onToggleLightDay} />
        )}
      </div>

      {syncPending && onRetrySync && (
        <PendingSyncBanner syncing={retryingSync} onRetry={() => void onRetrySync()} />
      )}

      {/* BLOCK 1: Today's One Thing (with collapsed Focus Timer drawer) */}
      <div data-tour="hero-today">
        <div data-tour="next-actions">
          <RoomCard className="p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3 mb-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                Today&apos;s One Thing
              </p>
              <div className="flex items-center gap-2">
                {sortedOpenTasks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPickerOpen((v) => !v)}
                    className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    {pickerOpen ? 'Close' : 'Change'}
                  </button>
                )}
                <button
                  type="button"
                  data-tour="focus-studio"
                  onClick={() => setFocusState({ open: !focusOpen, signal: focusStartSignal })}
                  aria-expanded={focusOpen}
                  className={cn(
                    'min-h-[34px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                    focusOpen
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                  )}
                >
                  <Timer className="w-3.5 h-3.5" />
                  Focus
                  {focusOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {lastCompletedTitle && !selectedTaskId ? (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={DRAWER_TRANSITION}
                className="space-y-3"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 w-7 h-7 rounded-full bg-accent text-accent-ink flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-xl font-semibold text-ink">
                      One thing done.
                    </p>
                    <p className="text-sm text-ink-secondary mt-0.5">
                      “{lastCompletedTitle}” is complete. Anything else today is a bonus.
                    </p>
                  </div>
                </div>
                {oneThingTask && (
                  <button
                    type="button"
                    onClick={() => {
                      setLastCompletedTitle(null);
                      setSelectedTaskId(oneThingTask.id);
                    }}
                    className="text-xs font-medium text-ink-secondary hover:text-ink underline underline-offset-4 cursor-pointer"
                  >
                    Pick next task: {oneThingTask.title}
                  </button>
                )}
              </motion.div>
            ) : oneThingTask ? (
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => handleCompleteOneThing(oneThingTask)}
                  aria-label={`Complete ${oneThingTask.title}`}
                  className="w-8 h-8 rounded-full border-2 border-rule-strong flex items-center justify-center shrink-0 hover:bg-accent hover:text-accent-ink hover:border-accent transition-[transform,colors] active:scale-[0.88] cursor-pointer"
                >
                  <AnimatedCheck checked={oneThingTask.status === 'done'} className="w-4 h-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-ink leading-snug">
                    {oneThingTask.title}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted font-mono">
                    {oneThingTask.priority}
                    {oneThingTask.dueDate ? ` · Due ${oneThingTask.dueDate}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleAddOneThing(e)} className="flex items-center gap-2">
                <Input
                  value={oneThingDraft}
                  onChange={(e) => setOneThingDraft(e.target.value)}
                  placeholder="What is the one thing that matters today?"
                  aria-label="Today's one thing"
                  className="h-12 text-sm sm:text-base rounded-xl bg-canvas flex-1"
                />
                <Button
                  type="submit"
                  disabled={!oneThingDraft.trim() || oneThingSaving}
                  className="min-h-[48px] px-4 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Set
                </Button>
              </form>
            )}

            {/* Inline Task Switcher */}
            <AnimatePresence initial={false}>
              {pickerOpen && sortedOpenTasks.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={DRAWER_TRANSITION}
                  className="overflow-hidden"
                >
                  <ul className="mt-4 pt-4 border-t border-rule space-y-1.5 max-h-[240px] overflow-y-auto forma-scroll">
                    {sortedOpenTasks.slice(0, 8).map((task) => {
                      const active = oneThingTask?.id === task.id;
                      return (
                        <li key={task.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setLastCompletedTitle(null);
                              setSelectedTaskId(task.id);
                              setPickerOpen(false);
                            }}
                            className={cn(
                              'w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <span className="truncate font-medium">{task.title}</span>
                            <span
                              className={cn(
                                'font-mono text-[10px] shrink-0 uppercase',
                                active ? 'opacity-80' : 'text-ink-muted'
                              )}
                            >
                              {task.priority}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Collapsed Focus Timer Drawer */}
            <AnimatePresence initial={false}>
              {focusOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={DRAWER_TRANSITION}
                  className="overflow-hidden"
                >
                  <InlineFocusDrawer
                    ownerId={ownerId}
                    todayIso={todayIso}
                    externalStartSignal={focusStartSignal}
                    onFocusStarted={handleFocusStartedCallback}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </RoomCard>
        </div>
      </div>

      {/* BLOCK 2: Daily Tiny Habits */}
      {habitsEnabled && (
        <div data-tour="overview-habits">
          <RoomCard className="p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                  Daily Tiny Habits
                </p>
                <p className="text-sm text-ink-secondary tabular-nums">
                  {visibleHabits.length === 0
                    ? 'Small steps build calm momentum.'
                    : `${habitsCompletedToday} of ${visibleHabits.length} done today`}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {visibleHabits.length > 0 && (
                  <MiniRing percent={habitsPct} size={46} stroke={4.5} />
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="min-h-[34px] inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                >
                  Habits <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {visibleHabits.length === 0 ? (
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-canvas border border-rule px-4">
                <p className="text-sm text-ink-secondary">
                  Add one tiny habit small enough for a tired day.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('habits')}
                  className="min-h-[44px] px-4 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add habit
                </Button>
              </div>
            ) : (
              <ul className="space-y-2">
                {visibleHabits.map((h) => {
                  const doneDates = h.completedDates ?? [];
                  const done = doneDates.includes(todayIso);
                  const weekCount = countLast7Days(doneDates, todayIso);
                  const missedYesterday =
                    !done &&
                    !doneDates.includes(yesterdayIso) &&
                    doneDates.some((d) => d < yesterdayIso);

                  return (
                    <li key={h.id}>
                      <button
                        type="button"
                        onClick={() => void onToggleHabitToday(h.id, todayIso)}
                        className={cn(
                          'w-full min-h-[56px] rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-left transition-[transform,colors] duration-150 active:scale-[0.985] cursor-pointer',
                          done
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                        )}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span
                            className={cn(
                              'w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                              done ? 'border-accent-ink/60 bg-accent-ink/15' : 'border-rule-strong'
                            )}
                          >
                            <AnimatedCheck checked={done} className="w-3.5 h-3.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium truncate">{h.title}</span>
                            {h.cue && (
                              <span
                                className={cn(
                                  'block text-xs truncate mt-0.5',
                                  done ? 'opacity-75' : 'text-ink-muted'
                                )}
                              >
                                {h.cue}
                              </span>
                            )}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'shrink-0 font-mono text-[11px] tabular-nums',
                            done ? 'opacity-85' : 'text-ink-muted'
                          )}
                        >
                          {missedYesterday ? 'Never miss twice' : `${weekCount}/7 days`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <AnimatePresence initial={false}>
              {allHabitsDone && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={DRAWER_TRANSITION}
                  className="rounded-xl bg-surface-muted/75 border border-rule px-4 py-3 text-sm text-ink-secondary"
                >
                  <span className="font-semibold text-ink">Day Complete.</span>{' '}
                  Every habit logged today — rest well and see you tomorrow.
                </motion.div>
              )}
            </AnimatePresence>

            {lightDayActive && goodHabits.length > 1 && (
              <p className="text-xs text-ink-muted">
                {goodHabits.length - 1} other habit{goodHabits.length - 1 === 1 ? '' : 's'} resting quietly today.
              </p>
            )}
          </RoomCard>
        </div>
      )}

      {/* BLOCK 3: Zero-Friction Quick Capture */}
      <RoomCard className="p-5 sm:p-6">
        <form onSubmit={(e) => void handleQuickCapture(e)} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="today-quick-capture"
              className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted"
            >
              Quick Capture
            </label>
            <AnimatePresence>
              {captureSavedMsg && (
                <motion.span
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs font-medium text-ink"
                >
                  {captureSavedMsg}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="flex items-center gap-2">
            <Input
              id="today-quick-capture"
              value={captureDraft}
              onChange={(e) => setCaptureDraft(e.target.value)}
              placeholder="Dump a thought, task, or note…"
              className="h-12 text-sm rounded-xl bg-canvas flex-1"
            />
            <Button
              type="submit"
              disabled={!captureDraft.trim() || captureSaving}
              aria-label="Save to Inbox"
              className="min-h-[48px] px-4 shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
              Save
            </Button>
          </div>
        </form>
      </RoomCard>
    </div>
  );
});
