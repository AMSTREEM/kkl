import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { IntelligenceEngineId } from '../../core/billingPlans';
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
  VaultEntry,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled } from '../../core/environment';
import {
  calculateWeeklyTrainingAdherence,
  getScheduledSessionForDate,
  GYM_STATE_UPDATED_EVENT,
  GymTrainingState,
  readGymState,
} from '../../core/gymTraining';
import { resolveGreetingForRhythm } from '../../core/lifeProfile';
import {
  formatCurrency,
  formatTaskRecurrenceLabel,
  toLocalIsoDate,
} from '../../core/osEngine';
import { getTrackDisplayLabel, resolveWorkspaceTrack } from '../../core/workspaceTrack';
import { getFocusSessionsStorageKey } from '../../core/onboarding';
import {
  build30DayHabitHeatmap,
  calculateIdentityLedger,
  readFocusHistoryMap,
  recordFocusMinutesForDate,
} from '../../core/reviewAnalytics';
import {
  buildActiveProjectsPulse,
  buildCashflowForecast90d,
  buildClientPipelineStages,
  buildFocusSchedulePulse7d,
  buildMonthlyCashflowSeries,
  buildTaskVelocity14d,
  evaluateFocusShield,
} from '../../core/dashboardCharts';
import {
  buildDailyCloseSummary,
  clearDailyCloseRecord,
  DailyCloseRecord,
  readDailyCloseRecord,
  writeDailyCloseRecord,
} from '../../core/dailyLoop';
import {
  buildHabit7DayRhythm,
  buildRecalibratedPlan,
  calculate14DayMomentum,
  collectDailyRolloverTasks,
  computeRemainingSeconds,
  detectWholeLifeCollisions,
  evaluateGoalGradient,
  FORMA_ANCHORS_UPDATED_EVENT,
  formatRhythmAnchorLabel,
  readSavedThirtyDayGoal,
  readTaskAnchorMap,
  RecoveryEnergyLevel,
  resolveIdentityStatement,
  resolveTaskRhythmAnchor,
  RHYTHM_ANCHOR_OPTIONS,
  RhythmAnchor,
  WholeLifeCollision,
  writeTaskAnchor,
} from '../../core/todayMomentum';
import {
  BuildVelocityChart,
  FocusSchedulePulseChart,
  GlowingMomentumWave,
  GlowingProgressRing,
  HabitConsistencyHeatmap,
  HabitMiniSparkline,
  PipelineCashflowChart,
} from './GlowingCharts';
import { AnimatedCheck, AnimatedCounter } from '../MotionPrimitives';
import { PendingSyncBanner } from './LoadingAndEmptyStates';
import { LightDaySwitch } from './OsPrimitives';
import { Button } from '../ui/button';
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
  vault?: VaultEntry[];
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
  onOpenAiEngine?: (engine: IntelligenceEngineId, prompt: string) => void;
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
  onBatchUpdateTaskDates?: (
    updates: Array<{ task: TaskItem; nextDueDate: string }>,
    toastMessage?: string
  ) => Promise<boolean>;
  onUpdateEvent?: (next: OsCalendarEvent) => Promise<boolean>;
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

const DRAWER_TRANSITION = { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };

const RING_SIZE = 100;
const RING_STROKE = 5.5;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRC = 2 * Math.PI * RING_R;

interface FocusLogRecord {
  date: string;
  sessions: number;
  minutes: number;
}

interface InlineFocusDrawerProps {
  ownerId: string;
  todayIso: string;
  externalStartSignal: number;
  quickStartSignal?: { seq: number; minutes: number };
  activeTaskTitle?: string;
  onCompleteActiveTask?: () => void;
  onFocusStarted?: () => void;
  onSessionLogged?: () => void;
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

function formatReadableToday(todayIso: string): string {
  const parts = todayIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return todayIso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

const InlineFocusDrawer = memo(function InlineFocusDrawer({
  ownerId,
  todayIso,
  externalStartSignal,
  quickStartSignal,
  activeTaskTitle,
  onCompleteActiveTask,
  onFocusStarted,
  onSessionLogged,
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
  const targetEndMsRef = useRef<number | null>(null);
  const onSessionLoggedRef = useRef(onSessionLogged);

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
    onSessionLoggedRef.current = onSessionLogged;
  }, [onSessionLogged]);

  useEffect(() => {
    if (externalStartSignal <= 0) return;
    const t = window.setTimeout(() => {
      if (secondsRef.current <= 0) {
        secondsRef.current = durationSecs;
        setSecondsLeft(durationSecs);
      }
      targetEndMsRef.current = Date.now() + secondsRef.current * 1000;
      setRunning(true);
      onFocusStarted?.();
    }, 40);
    return () => window.clearTimeout(t);
  }, [externalStartSignal, durationSecs, onFocusStarted]);

  useEffect(() => {
    if (!quickStartSignal || quickStartSignal.seq <= 0) return;
    const secs = Math.max(60, Math.round(quickStartSignal.minutes * 60));
    const t = window.setTimeout(() => {
      setDurationSecs(secs);
      secondsRef.current = secs;
      setSecondsLeft(secs);
      targetEndMsRef.current = Date.now() + secs * 1000;
      setRunning(true);
      onFocusStarted?.();
    }, 40);
    return () => window.clearTimeout(t);
  }, [quickStartSignal, onFocusStarted]);

  useEffect(() => {
    if (!running) {
      targetEndMsRef.current = null;
      return;
    }
    if (targetEndMsRef.current === null) {
      targetEndMsRef.current = Date.now() + secondsRef.current * 1000;
    }
    const syncRemaining = () => {
      if (targetEndMsRef.current === null) return;
      const next = computeRemainingSeconds(targetEndMsRef.current);
      if (next <= 0) {
        targetEndMsRef.current = null;
        secondsRef.current = 0;
        setSecondsLeft(0);
        setRunning(false);
        if (chimeRef.current) playGentleChime();
        const curr = logRef.current;
        const base = curr.key === focusLogKey ? curr.record : readFocusLog(ownerId, todayIso);
        const addedMinutes = Math.max(1, Math.round(durationSecs / 60));
        const nextRecord: FocusLogRecord = {
          date: todayIso,
          sessions: (base.date === todayIso ? base.sessions : 0) + 1,
          minutes: (base.date === todayIso ? base.minutes : 0) + addedMinutes,
        };
        try {
          window.localStorage.setItem(getFocusSessionsStorageKey(ownerId), JSON.stringify(nextRecord));
        } catch {
          // ignore storage quota errors
        }
        recordFocusMinutesForDate(ownerId, todayIso, addedMinutes);
        setLogState({ key: focusLogKey, record: nextRecord });
        onSessionLoggedRef.current?.();
        return;
      }
      if (next !== secondsRef.current) {
        secondsRef.current = next;
        setSecondsLeft(next);
      }
    };
    const id = window.setInterval(syncRemaining, 250);
    return () => window.clearInterval(id);
  }, [running, durationSecs, ownerId, todayIso, focusLogKey]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const pct = durationSecs > 0 ? ((durationSecs - secondsLeft) / durationSecs) * 100 : 0;
  const dashOffset = RING_CIRC - (Math.min(100, Math.max(0, pct)) / 100) * RING_CIRC;

  return (
    <div className="pt-5 mt-5 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div
          className="relative flex items-center justify-center shrink-0"
          style={{ width: RING_SIZE, height: RING_SIZE }}
        >
          {running && (
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full forma-ring-halo blur-md pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, var(--forma-chart-cobalt-halo) 0%, transparent 72%)',
              }}
            />
          )}
          <svg
            width={RING_SIZE}
            height={RING_SIZE}
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            className="relative -rotate-90 overflow-visible"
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
              stroke="var(--forma-chart-cobalt)"
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 200ms ease-out',
                filter: 'drop-shadow(0 0 6px var(--forma-chart-cobalt-halo))',
              }}
            />
          </svg>
          <span className="absolute font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
            {mm}:{ss}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[10, 15, 25, 45, 60].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  targetEndMsRef.current = null;
                  setRunning(false);
                  setDurationSecs(mins * 60);
                  setSecondsLeft(mins * 60);
                }}
                className={cn(
                  'min-h-[34px] px-2.5 rounded-lg font-mono text-[11px] tabular-nums transition-colors cursor-pointer whitespace-nowrap',
                  durationSecs === mins * 60
                    ? 'bg-accent text-accent-ink'
                    : 'bg-canvas border border-rule text-ink-secondary hover:text-ink'
                )}
              >
                {mins}m
              </button>
            ))}
          </div>
          {activeTaskTitle && (
            <p className="text-xs text-ink-secondary truncate max-w-[260px]">
              Focusing on <span className="font-medium text-ink">{activeTaskTitle}</span>
            </p>
          )}
          <p className="text-xs text-ink-muted font-mono tabular-nums">
            {focusLog.sessions} done · {focusLog.minutes}m today
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {activeTaskTitle && onCompleteActiveTask && (
          <Button
            variant="outline"
            size="sm"
            onClick={onCompleteActiveTask}
            className="min-h-[44px] px-3.5 text-xs whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Complete task
          </Button>
        )}
        <Button
          size="sm"
          onClick={() => {
            if (running) {
              targetEndMsRef.current = null;
              setRunning(false);
              return;
            }
            const baseSecs = secondsLeft <= 0 ? durationSecs : secondsLeft;
            if (secondsLeft <= 0) setSecondsLeft(durationSecs);
            targetEndMsRef.current = Date.now() + baseSecs * 1000;
            setRunning(true);
            onFocusStarted?.();
          }}
          className="min-h-[44px] px-4 whitespace-nowrap forma-cta-glow"
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {running ? 'Pause' : 'Start'}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Reset focus timer"
          onClick={() => {
            targetEndMsRef.current = null;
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

export const OverviewView = memo(function OverviewView({
  ownerId = 'preview',
  displayName,
  currencyCode,
  tasks,
  habits,
  projects,
  clients,
  finance,
  events,
  vault = [],
  onSetTaskStatus,
  onToggleHabitToday,
  onNavigate,
  onQuickCreateTask,
  onQuickCaptureInbox,
  onOpenAiEngine,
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
  missedDismissedIso,
  onDismissMissedCard,
  onMoveAllMissedToToday,
  onRescheduleTask,
  onBatchUpdateTaskDates,
  onUpdateEvent,
  freshStartDays = 0,
  onPickFreshStartTask,
  onDismissFreshStart,
  currentHour,
}: OverviewViewProps) {
  const [hourNow, setHourNow] = useState(() => new Date().getHours());
  const [todayIso, setTodayIso] = useState(() => toLocalIsoDate());
  const captureTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof currentHour === 'number') return;
    const id = window.setInterval(() => {
      setHourNow(new Date().getHours());
      setTodayIso(toLocalIsoDate());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [currentHour]);

  const effectiveHour = typeof currentHour === 'number' ? currentHour : hourNow;
  const readableDate = useMemo(() => formatReadableToday(todayIso), [todayIso]);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [lastCompletedTask, setLastCompletedTask] = useState<{
    id: string;
    title: string;
    prevStatus: TaskStatus;
  } | null>(null);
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

  const [movingRollover, setMovingRollover] = useState(false);
  const [recalibrateOpen, setRecalibrateOpen] = useState(false);
  const [recalibratingBusy, setRecalibratingBusy] = useState(false);
  const [quickStartSignal, setQuickStartSignal] = useState<{ seq: number; minutes: number }>({
    seq: 0,
    minutes: 10,
  });
  const [recalibratedNote, setRecalibratedNote] = useState<{
    summary: string;
    energy: RecoveryEnergyLevel;
    previous: Array<{ task: TaskItem; prevDueDate: string }>;
  } | null>(null);
  const [movingCollisionId, setMovingCollisionId] = useState<string | null>(null);

  const safeOwnerId = ownerId || 'preview';

  const [focusHistoryBundle, setFocusHistoryBundle] = useState<{
    owner: string;
    map: Record<string, number>;
  }>(() => ({
    owner: safeOwnerId,
    map: readFocusHistoryMap(safeOwnerId),
  }));

  const [closeBundle, setCloseBundle] = useState<{
    owner: string;
    date: string;
    record: DailyCloseRecord | null;
  }>(() => ({
    owner: safeOwnerId,
    date: todayIso,
    record: readDailyCloseRecord(safeOwnerId, todayIso),
  }));
  const [tomorrowDraft, setTomorrowDraft] = useState<string | null>(null);
  const [closingBusy, setClosingBusy] = useState(false);

  const closedRecord = useMemo(
    () =>
      closeBundle.owner === safeOwnerId && closeBundle.date === todayIso
        ? closeBundle.record
        : readDailyCloseRecord(safeOwnerId, todayIso),
    [closeBundle, safeOwnerId, todayIso]
  );

  const effectiveLifeProfile = userLifeProfile ?? environmentConfig?.userLifeProfile;
  const workspaceTrack = useMemo(
    () => resolveWorkspaceTrack(effectiveLifeProfile),
    [effectiveLifeProfile]
  );
  const isSolopreneur = workspaceTrack === 'solopreneur';

  const greeting = useMemo(
    () => resolveGreetingForRhythm(effectiveHour, effectiveLifeProfile),
    [effectiveHour, effectiveLifeProfile]
  );

  const habitsEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'habits')
    : true;
  const healthEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'health')
    : false;
  const agencyEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'agency')
    : isSolopreneur;
  const financeEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'finance')
    : isSolopreneur;

  const [gymBundle, setGymBundle] = useState<{ owner: string; state: GymTrainingState }>(() => ({
    owner: safeOwnerId,
    state: readGymState(safeOwnerId),
  }));

  const gymState = useMemo(
    () => (gymBundle.owner === safeOwnerId ? gymBundle.state : readGymState(safeOwnerId)),
    [gymBundle, safeOwnerId]
  );

  useEffect(() => {
    const sync = () => {
      setGymBundle({ owner: safeOwnerId, state: readGymState(safeOwnerId) });
    };
    window.addEventListener(GYM_STATE_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(GYM_STATE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [safeOwnerId]);

  const [anchorBundle, setAnchorBundle] = useState<{
    owner: string;
    tasks: Record<string, RhythmAnchor>;
  }>(() => ({
    owner: safeOwnerId,
    tasks: readTaskAnchorMap(safeOwnerId),
  }));

  useEffect(() => {
    const syncAnchors = () => {
      setAnchorBundle({ owner: safeOwnerId, tasks: readTaskAnchorMap(safeOwnerId) });
    };
    window.addEventListener(FORMA_ANCHORS_UPDATED_EVENT, syncAnchors);
    window.addEventListener('storage', syncAnchors);
    return () => {
      window.removeEventListener(FORMA_ANCHORS_UPDATED_EVENT, syncAnchors);
      window.removeEventListener('storage', syncAnchors);
    };
  }, [safeOwnerId]);

  const taskAnchors = useMemo(
    () => (anchorBundle.owner === safeOwnerId ? anchorBundle.tasks : readTaskAnchorMap(safeOwnerId)),
    [anchorBundle, safeOwnerId]
  );

  const handleSetTaskAnchor = useCallback(
    (taskId: string, anchor: RhythmAnchor) => {
      const next = writeTaskAnchor(safeOwnerId, taskId, anchor);
      setAnchorBundle({ owner: safeOwnerId, tasks: next });
    },
    [safeOwnerId]
  );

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

  const rolloverTasks = useMemo(
    () => collectDailyRolloverTasks(tasks, todayIso),
    [tasks, todayIso]
  );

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

  const oneThingDoneState = Boolean(lastCompletedTask && !selectedTaskId);
  const oneThingAnchor: RhythmAnchor = oneThingTask
    ? resolveTaskRhythmAnchor(oneThingTask, taskAnchors)
    : 'anytime';

  const goodHabits = useMemo(() => habits.filter((h) => h.polarity !== 'bad'), [habits]);
  const visibleHabits = useMemo(
    () => (lightDayActive ? goodHabits.slice(0, 1) : goodHabits),
    [goodHabits, lightDayActive]
  );
  const habitsCompletedToday = useMemo(
    () => visibleHabits.filter((h) => (h.completedDates ?? []).includes(todayIso)).length,
    [visibleHabits, todayIso]
  );

  const todayWorkoutSchedule = useMemo(
    () => getScheduledSessionForDate(gymState, todayIso),
    [gymState, todayIso]
  );
  const todayWorkoutStatus = gymState.logs[todayIso]?.status;
  const gymAdherence = useMemo(
    () => calculateWeeklyTrainingAdherence(gymState, todayIso),
    [gymState, todayIso]
  );

  const momentum = useMemo(
    () =>
      calculate14DayMomentum({
        todayIso,
        habits: visibleHabits,
        habitsEnabled,
        gymState,
        gymEnabled: healthEnabled,
        tasks,
        todayOneThingCompleted: oneThingDoneState,
        todayHasOneThing: Boolean(oneThingTask) || oneThingDoneState,
      }),
    [
      todayIso,
      visibleHabits,
      habitsEnabled,
      gymState,
      healthEnabled,
      tasks,
      oneThingDoneState,
      oneThingTask,
    ]
  );

  const savedThirtyDayGoal = useMemo(() => readSavedThirtyDayGoal(safeOwnerId), [safeOwnerId]);
  const identity = useMemo(
    () => resolveIdentityStatement(savedThirtyDayGoal, projects, momentum.displayDayCount),
    [savedThirtyDayGoal, projects, momentum.displayDayCount]
  );

  const goalGradient = useMemo(
    () =>
      evaluateGoalGradient({
        momentumPct: momentum.todayScore,
        todayHasActivePillar: momentum.todayHasActivePillar,
        habitsDone: habitsCompletedToday,
        habitsTotal: visibleHabits.length,
        oneThingDone: oneThingDoneState,
        hasOneThing: Boolean(oneThingTask) || oneThingDoneState,
        gymDoneToday: todayWorkoutStatus === 'done',
        gymScheduledToday: healthEnabled && !todayWorkoutSchedule.isRest,
        gymIsRestDayToday: todayWorkoutSchedule.isRest || todayWorkoutStatus === 'rest',
        gymCompletedWeek: gymAdherence.completed,
        gymScheduledWeek: gymAdherence.scheduled,
      }),
    [
      momentum.todayScore,
      momentum.todayHasActivePillar,
      habitsCompletedToday,
      visibleHabits.length,
      oneThingDoneState,
      oneThingTask,
      todayWorkoutStatus,
      healthEnabled,
      todayWorkoutSchedule.isRest,
      gymAdherence.completed,
      gymAdherence.scheduled,
    ]
  );

  const weeklyRhythmPct = useMemo(() => {
    const last7 = momentum.points.slice(-7).filter((p) => p.hasActivePillar);
    if (last7.length === 0) return 0;
    return Math.round(last7.reduce((sum, p) => sum + p.score, 0) / last7.length);
  }, [momentum.points]);

  const identityLedger = useMemo(
    () =>
      calculateIdentityLedger({
        tasks,
        habits: goodHabits,
        gymLogs: healthEnabled ? gymState.logs : undefined,
        todayIso,
      }),
    [tasks, goodHabits, healthEnabled, gymState.logs, todayIso]
  );

  // Live Cross-Area Glowing Chart Data
  const taskVelocity = useMemo(() => buildTaskVelocity14d(tasks, todayIso), [tasks, todayIso]);
  const activeProjectsPulse = useMemo(
    () => buildActiveProjectsPulse(projects, tasks, 3),
    [projects, tasks]
  );
  const clientPipeline = useMemo(() => buildClientPipelineStages(clients), [clients]);
  const monthlyCashflow = useMemo(
    () => buildMonthlyCashflowSeries(finance, todayIso, 6),
    [finance, todayIso]
  );
  const habitHeatmapCells = useMemo(
    () => build30DayHabitHeatmap(goodHabits, todayIso),
    [goodHabits, todayIso]
  );
  const focusHistoryMap = useMemo(
    () =>
      focusHistoryBundle.owner === safeOwnerId
        ? focusHistoryBundle.map
        : readFocusHistoryMap(safeOwnerId),
    [focusHistoryBundle, safeOwnerId]
  );
  const focusSchedulePulse = useMemo(
    () => buildFocusSchedulePulse7d(focusHistoryMap, events, todayIso),
    [focusHistoryMap, events, todayIso]
  );

  const cashflowForecast = useMemo(
    () => buildCashflowForecast90d(finance, clients, todayIso),
    [finance, clients, todayIso]
  );
  const focusShield = useMemo(
    () =>
      evaluateFocusShield({
        events,
        tasks,
        heavyGymLabelToday:
          healthEnabled && !todayWorkoutSchedule.isRest ? todayWorkoutSchedule.label : null,
        todayIso,
      }),
    [events, tasks, healthEnabled, todayWorkoutSchedule, todayIso]
  );

  const focusTodayMinutes = focusHistoryMap[todayIso] ?? 0;
  const dueTodayCount = useMemo(
    () => sortedOpenTasks.filter((t) => t.dueDate === todayIso).length,
    [sortedOpenTasks, todayIso]
  );

  const wholeLifeCollisions = useMemo(
    () =>
      detectWholeLifeCollisions({
        events,
        gymState,
        gymEnabled: healthEnabled,
        clients,
        contacts: vault.filter((v) => v.kind === 'contact'),
        todayIso,
      }),
    [events, gymState, healthEnabled, clients, vault, todayIso]
  );

  const attentionItems = useMemo(() => {
    const items: Array<{
      id: string;
      domain: string;
      title: string;
      detail: string;
      view: WorkspaceView;
      urgent?: boolean;
    }> = [];

    const projectById = new Map(projects.map((p) => [p.id, p]));
    const urgentTasks = sortedOpenTasks.filter(
      (t) => t.id !== oneThingTask?.id && Boolean(t.dueDate) && t.dueDate <= todayIso
    );
    if (urgentTasks.length > 0) {
      const top = urgentTasks[0];
      const linkedProj = top.projectId ? projectById.get(top.projectId)?.title : undefined;
      const earlier = top.dueDate < todayIso;
      items.push({
        id: `task-${top.id}`,
        domain: earlier ? 'Work · Earlier' : 'Work · Due today',
        title: top.title,
        detail: linkedProj
          ? `${linkedProj}${urgentTasks.length > 1 ? ` · +${urgentTasks.length - 1} more` : ''}`
          : urgentTasks.length > 1
          ? `+${urgentTasks.length - 1} other due tasks`
          : `Scheduled ${top.dueDate}`,
        view: 'tasks',
      });
    }

    if (agencyEnabled || clients.length > 0) {
      const dueAgency = clients
        .filter((c) => c.stage !== 'completed' && Boolean(c.nextActionDate) && c.nextActionDate <= todayIso)
        .sort((a, b) => a.nextActionDate.localeCompare(b.nextActionDate));
      const dueContacts = vault
        .filter((v) => v.kind === 'contact' && Boolean(v.contactFollowUpDate) && v.contactFollowUpDate! <= todayIso)
        .sort((a, b) => (a.contactFollowUpDate || '').localeCompare(b.contactFollowUpDate || ''));

      if (dueAgency.length > 0) {
        const topClient = dueAgency[0];
        const totalCrm = dueAgency.length + dueContacts.length;
        items.push({
          id: `client-${topClient.id}`,
          domain: 'Clients · Follow-up',
          title: topClient.company ? `${topClient.name} (${topClient.company})` : topClient.name,
          detail: topClient.nextAction
            ? `${topClient.nextAction}${totalCrm > 1 ? ` · +${totalCrm - 1} more` : ''}`
            : `Due ${topClient.nextActionDate}`,
          view: 'agency',
          urgent: topClient.nextActionDate < todayIso,
        });
      } else if (dueContacts.length > 0) {
        const topPerson = dueContacts[0];
        items.push({
          id: `contact-${topPerson.id}`,
          domain: 'People · Follow-up',
          title: topPerson.title,
          detail: [
            topPerson.contactOrganization || topPerson.contactRole || 'Check-in due',
            dueContacts.length > 1 ? `+${dueContacts.length - 1} more` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          view: 'contacts',
          urgent: (topPerson.contactFollowUpDate || '') < todayIso,
        });
      }
    }

    const todayEvents = events
      .filter((e) => e.date === todayIso)
      .slice()
      .sort((a, b) => (a.startTime || '23:59').localeCompare(b.startTime || '23:59'));
    if (todayEvents.length > 0) {
      const nextEv = todayEvents[0];
      items.push({
        id: `event-${nextEv.id}`,
        domain: nextEv.kind === 'deadline' ? 'Schedule · Deadline' : 'Schedule · Today',
        title: nextEv.title,
        detail: nextEv.allDay
          ? `All day${todayEvents.length > 1 ? ` · +${todayEvents.length - 1} more` : ''}`
          : `${nextEv.startTime}${nextEv.endTime ? `–${nextEv.endTime}` : ''}${todayEvents.length > 1 ? ` · +${todayEvents.length - 1} more` : ''}`,
        view: 'calendar',
      });
    } else if (items.length < 3) {
      const inboxToReview = vault.filter((v) => v.kind === 'inbox' && v.status === 'to_review');
      if (inboxToReview.length > 0) {
        items.push({
          id: 'inbox-triage',
          domain: 'Inbox · Waiting',
          title: inboxToReview[0].title,
          detail:
            inboxToReview.length > 1
              ? `${inboxToReview.length} captured thoughts ready to organize`
              : 'Ready to promote into a task or note',
          view: 'inbox',
        });
      }
    }

    return items.slice(0, 3);
  }, [projects, sortedOpenTasks, oneThingTask?.id, todayIso, agencyEnabled, clients, vault, events]);

  const topHabits = useMemo(() => visibleHabits.slice(0, 5), [visibleHabits]);
  const closeSummary = useMemo(
    () =>
      buildDailyCloseSummary({
        hasBigMove: Boolean(oneThingTask) || oneThingDoneState,
        bigMoveDone: oneThingDoneState,
        habitsDone: habitsEnabled ? visibleHabits.slice(0, 3).filter((h) => (h.completedDates ?? []).includes(todayIso)).length : 0,
        habitsTotal: habitsEnabled ? Math.min(3, visibleHabits.length) : 0,
        consistencyPct: identityLedger.consistencyPct,
      }),
    [oneThingTask, oneThingDoneState, habitsEnabled, visibleHabits, todayIso, identityLedger.consistencyPct]
  );

  const tomorrowSuggestedTask = useMemo(() => {
    if (oneThingDoneState) return sortedOpenTasks[0] ?? null;
    if (oneThingTask) {
      return sortedOpenTasks.find((t) => t.id !== oneThingTask.id) ?? null;
    }
    return sortedOpenTasks[0] ?? null;
  }, [oneThingDoneState, oneThingTask, sortedOpenTasks]);

  const effectiveTomorrowInput = tomorrowDraft ?? tomorrowSuggestedTask?.title ?? '';

  const handleCompleteOneThing = useCallback(
    (task: TaskItem) => {
      setLastCompletedTask({ id: task.id, title: task.title, prevStatus: task.status });
      setSelectedTaskId(null);
      setPickerOpen(false);
      onSetTaskStatus(task.id, 'done');
    },
    [onSetTaskStatus]
  );

  const handleUndoCompletedOneThing = useCallback(() => {
    if (!lastCompletedTask) return;
    onSetTaskStatus(lastCompletedTask.id, lastCompletedTask.prevStatus);
    setSelectedTaskId(lastCompletedTask.id);
    setLastCompletedTask(null);
  }, [lastCompletedTask, onSetTaskStatus]);

  const handleAddOneThing = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = oneThingDraft.trim();
    if (!title || !onQuickCreateTask || oneThingSaving) return;
    setOneThingSaving(true);
    try {
      const ok = await onQuickCreateTask(title);
      if (ok) {
        setOneThingDraft('');
        setLastCompletedTask(null);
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
        if (captureTimerRef.current !== null) {
          window.clearTimeout(captureTimerRef.current);
        }
        captureTimerRef.current = window.setTimeout(() => {
          setCaptureSavedMsg(null);
          captureTimerRef.current = null;
        }, 2600);
      }
    } finally {
      setCaptureSaving(false);
    }
  };

  const handleStartTenMinBuild = useCallback(() => {
    const firstProj = activeProjectsPulse[0];
    const linkedTask = firstProj ? sortedOpenTasks.find((t) => t.projectId === firstProj.id) : null;
    if (linkedTask) {
      setLastCompletedTask(null);
      setSelectedTaskId(linkedTask.id);
    }
    setFocusState({ open: true, signal: focusStartSignal });
    setQuickStartSignal((prev) => ({ seq: prev.seq + 1, minutes: 10 }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeProjectsPulse, sortedOpenTasks, focusStartSignal]);

  const handleMoveRolloverToToday = async () => {
    if (movingRollover || rolloverTasks.length === 0 || !onMoveAllMissedToToday) return;
    setMovingRollover(true);
    try {
      await onMoveAllMissedToToday(rolloverTasks, []);
      onDismissMissedCard?.(todayIso);
    } finally {
      setMovingRollover(false);
    }
  };

  const handleRecalibrateEnergy = async (energyLevel: RecoveryEnergyLevel) => {
    if (recalibratingBusy) return;
    const plan = buildRecalibratedPlan({ tasks, energyLevel, todayIso });
    if (plan.taskUpdates.length === 0) {
      setRecalibrateOpen(false);
      return;
    }
    const previous = plan.taskUpdates.map(({ task }) => ({
      task,
      prevDueDate: task.dueDate,
    }));
    setRecalibratingBusy(true);
    try {
      let ok = false;
      if (onBatchUpdateTaskDates) {
        ok = await onBatchUpdateTaskDates(plan.taskUpdates, plan.summary);
      } else if (onRescheduleTask) {
        const res = await Promise.all(
          plan.taskUpdates.map(({ task, nextDueDate }) => onRescheduleTask(task, nextDueDate))
        );
        ok = res.every(Boolean);
      }
      if (ok) {
        setRecalibratedNote({ summary: plan.summary, energy: energyLevel, previous });
        setRecalibrateOpen(false);
        onDismissMissedCard?.(todayIso);
      }
    } finally {
      setRecalibratingBusy(false);
    }
  };

  const handleUndoRecalibrate = async () => {
    if (!recalibratedNote || recalibratingBusy) return;
    setRecalibratingBusy(true);
    try {
      const restoreUpdates = recalibratedNote.previous.map(({ task, prevDueDate }) => ({
        task,
        nextDueDate: prevDueDate,
      }));
      if (onBatchUpdateTaskDates) {
        await onBatchUpdateTaskDates(restoreUpdates, 'Restored previous task dates.');
      } else if (onRescheduleTask) {
        await Promise.all(
          restoreUpdates.map(({ task, nextDueDate }) => onRescheduleTask(task, nextDueDate))
        );
      }
      setRecalibratedNote(null);
    } finally {
      setRecalibratingBusy(false);
    }
  };

  const handleShiftCollisionEvent = async (collision: WholeLifeCollision) => {
    if (!collision.eventId || !onUpdateEvent || movingCollisionId) return;
    const evt = events.find((e) => e.id === collision.eventId);
    if (!evt) return;
    setMovingCollisionId(collision.id);
    try {
      await onUpdateEvent({
        ...evt,
        date: collision.suggestedDate,
      });
    } finally {
      setMovingCollisionId(null);
    }
  };

  const handleCloseDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (closingBusy) return;
    setClosingBusy(true);
    try {
      const trimmedTitle = effectiveTomorrowInput.trim();
      const matchedTask = trimmedTitle
        ? sortedOpenTasks.find((t) => t.title.toLowerCase() === trimmedTitle.toLowerCase())
        : undefined;
      if (trimmedTitle && !matchedTask && onQuickCreateTask) {
        await onQuickCreateTask(trimmedTitle);
      }
      const record: DailyCloseRecord = {
        closedDateIso: todayIso,
        closedAt: new Date().toISOString(),
        ...(matchedTask ? { tomorrowTaskId: matchedTask.id } : {}),
        ...(trimmedTitle ? { tomorrowTitle: trimmedTitle.slice(0, 180) } : {}),
        consistencyAtClose: identityLedger.consistencyPct,
        bigMoveDone: oneThingDoneState,
        habitsDone: habitsEnabled
          ? visibleHabits.slice(0, 3).filter((h) => (h.completedDates ?? []).includes(todayIso)).length
          : 0,
        habitsTotal: habitsEnabled ? Math.min(3, visibleHabits.length) : 0,
      };
      writeDailyCloseRecord(safeOwnerId, record);
      setCloseBundle({ owner: safeOwnerId, date: todayIso, record });
    } finally {
      setClosingBusy(false);
    }
  };

  const handleReopenDay = () => {
    clearDailyCloseRecord(safeOwnerId);
    setCloseBundle({ owner: safeOwnerId, date: todayIso, record: null });
  };

  const handleFocusStartedCallback = useCallback(() => {
    onFocusStarted?.(oneThingTask?.id ?? null);
  }, [onFocusStarted, oneThingTask?.id]);

  const handleFocusSessionLogged = useCallback(() => {
    setFocusHistoryBundle({ owner: safeOwnerId, map: readFocusHistoryMap(safeOwnerId) });
  }, [safeOwnerId]);

  const safeDisplayName = displayName?.trim() || 'there';
  const showCommercialChart = agencyEnabled || financeEnabled || clients.length > 0 || finance.length > 0;

  return (
    <div className="space-y-5 pb-10">
      {/* 1. Architectural Hero Momentum Deck with Glowing 14d Wave & Today Ring */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Daily identity and momentum"
        className="rounded-2xl border border-rule bg-surface p-5 sm:p-7"
        style={{ backgroundImage: 'var(--forma-hero-ambient)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted tabular-nums">
              {readableDate}
              <span aria-hidden="true"> · </span>
              {greeting}
              <span aria-hidden="true"> · </span>
              {getTrackDisplayLabel(workspaceTrack)}
            </p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-[2.25rem] font-semibold tracking-[-0.035em] text-ink leading-[1.08] text-balance">
              Today, {safeDisplayName}.
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary max-w-[56ch] leading-relaxed">
              {identity.headline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAiEngine && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onOpenAiEngine(
                      'reflection',
                      'Run my AI Chief of Staff weekly brief and execution audit: summarize shipped output, flag bottlenecks, and name next week’s single highest-leverage priority.'
                    )
                  }
                  className="whitespace-nowrap shrink-0"
                >
                  Chief of Staff
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onOpenAiEngine(
                      'orchestration',
                      'Orchestrate my day across top priorities, calendar blocks, habits, and projects.'
                    )
                  }
                  className="whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Orchestrate day
                </Button>
              </>
            )}
            {onToggleLightDay && (
              <LightDaySwitch active={lightDayActive} onToggle={onToggleLightDay} />
            )}
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-rule flex flex-col sm:flex-row sm:items-center gap-6">
          <GlowingMomentumWave
            points={momentum.points}
            average14d={momentum.average14d}
            todayScore={momentum.todayScore}
          />
          <div className="hidden sm:block w-px h-16 bg-rule shrink-0" aria-hidden="true" />
          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
            <span className="sm:hidden text-xs text-ink-muted leading-snug">
              {momentum.todayPillarNote}
            </span>
            <GlowingProgressRing
              percent={momentum.todayScore}
              subLabel={momentum.todayPillarNote}
            />
          </div>
        </div>

        {/* Executive Posture KPI Strip */}
        <div className="mt-5 pt-4 border-t border-rule grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 sm:gap-y-0 sm:divide-x divide-rule">
          <div className="sm:pr-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              Deep Focus
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {focusTodayMinutes}m
            </p>
            <p className="text-[11px] text-ink-muted tabular-nums">
              7d: {focusSchedulePulse.totalFocusMinutes7d}m
            </p>
          </div>

          <div className="sm:px-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              Priority Queue
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {dueTodayCount} due · {rolloverTasks.length} overdue
            </p>
            {rolloverTasks.length > 0 ? (
              <button
                type="button"
                onClick={() => setRecalibrateOpen(true)}
                className="text-[11px] font-medium hover:underline whitespace-nowrap cursor-pointer"
                style={{ color: 'var(--forma-chart-cobalt)' }}
              >
                Auto-Recalibrate
              </button>
            ) : (
              <p className="text-[11px] text-ink-muted">Queue clear</p>
            )}
          </div>

          <div className="sm:px-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              {showCommercialChart ? 'Pipeline' : 'Build Output'}
            </p>
            {showCommercialChart ? (
              <>
                <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums truncate">
                  {formatCurrency(clientPipeline.monthlyRecurringRevenue, currencyCode)}/mo
                </p>
                <p className="text-[11px] text-ink-muted tabular-nums truncate">
                  90d net: {formatCurrency(cashflowForecast.projected90dNet, currencyCode)}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
                  {taskVelocity.totalCompleted14d} shipped
                </p>
                <p className="text-[11px] text-ink-muted tabular-nums">14-day task velocity</p>
              </>
            )}
          </div>

          <div className="sm:pl-4 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              30d Ratio
            </p>
            <p
              className="mt-1 font-display text-lg font-semibold tabular-nums"
              style={{
                color:
                  identityLedger.consistencyPct >= 75
                    ? 'var(--forma-chart-emerald)'
                    : 'var(--forma-chart-cobalt)',
              }}
            >
              {identityLedger.consistencyPct}%
            </p>
            <p className="text-[11px] text-ink-muted tabular-nums">
              Active {identityLedger.activeDays30d}d
            </p>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {goalGradient.todayCue && !goalGradient.isDayComplete && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -2 }}
              transition={DRAWER_TRANSITION}
              className="mt-4 pt-3.5 border-t border-rule flex items-center justify-between gap-3 text-xs"
            >
              <span
                className="font-medium"
                style={{
                  color: goalGradient.isHighMomentum
                    ? 'var(--forma-chart-emerald)'
                    : 'var(--forma-chart-cobalt)',
                }}
              >
                {goalGradient.todayCue}
              </span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums shrink-0">
                {momentum.todayScore}% today
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      {syncPending && onRetrySync && (
        <PendingSyncBanner syncing={retryingSync} onRetry={() => void onRetrySync()} />
      )}

      {/* 2. Conditional Focus Shield / Whole-Life Collision / Recalibrate / Fresh Start Strips */}
      {focusShield.active && !recalibratedNote && (
        <section
          aria-label="Focus Shield alert"
          className="rounded-2xl border bg-surface px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            borderColor:
              focusShield.level === 'overload'
                ? 'var(--forma-chart-rose)'
                : 'var(--forma-chart-cobalt)',
          }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <ShieldCheck
              className="w-4 h-4 mt-0.5 shrink-0"
              style={{
                color:
                  focusShield.level === 'overload'
                    ? 'var(--forma-chart-rose)'
                    : 'var(--forma-chart-cobalt)',
              }}
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-ink">{focusShield.headline}</p>
              <p className="text-xs text-ink-muted mt-0.5">{focusShield.detail}</p>
            </div>
          </div>
          {rolloverTasks.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRecalibrateOpen(true)}
              className="min-h-[34px] px-3 text-xs shrink-0 whitespace-nowrap"
            >
              Auto-Recalibrate
            </Button>
          )}
        </section>
      )}

      {wholeLifeCollisions.length > 0 && (
        <section
          aria-label="Whole-life schedule collisions"
          className="rounded-2xl border border-rule bg-surface px-5 py-3.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Whole-Life Collision Guard
            </span>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap"
            >
              Open Calendar
            </button>
          </div>
          {wholeLifeCollisions.slice(0, 2).map((col) => (
            <div
              key={col.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-rule first:border-t-0 first:pt-0"
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-ink">{col.headline}</p>
                <p className="text-xs text-ink-muted mt-0.5">{col.detail}</p>
              </div>
              {col.eventId && onUpdateEvent && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={movingCollisionId === col.id}
                  onClick={() => void handleShiftCollisionEvent(col)}
                  className="min-h-[34px] px-3 text-xs shrink-0 whitespace-nowrap"
                >
                  {movingCollisionId === col.id ? 'Moving…' : 'Move block'}
                </Button>
              )}
            </div>
          ))}
        </section>
      )}

      {recalibratedNote ? (
        <section
          aria-label="Plan recalibrated"
          className="rounded-2xl border bg-surface px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--forma-chart-emerald)' }}
        >
          <p className="text-xs sm:text-sm text-ink font-medium">{recalibratedNote.summary}</p>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              disabled={recalibratingBusy}
              onClick={() => void handleUndoRecalibrate()}
              className="min-h-[32px] px-3 text-xs whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Undo
            </Button>
            <button
              type="button"
              onClick={() => setRecalibratedNote(null)}
              aria-label="Dismiss recalibration notice"
              className="h-8 w-8 rounded-lg text-ink-muted hover:text-ink inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      ) : freshStartDays >= 2 && sortedOpenTasks.length > 0 && onPickFreshStartTask ? (
        <section
          aria-label="Fresh start"
          className="rounded-2xl border border-rule bg-surface px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Welcome back · {freshStartDays} days away
            </p>
            <p className="text-sm font-medium text-ink">
              Older items can wait. Pick one grounded task for today, or ease in cleanly.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {sortedOpenTasks.slice(0, 3).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void onPickFreshStartTask(t.id)}
                  className="min-h-[34px] px-3 rounded-lg border border-rule bg-canvas text-xs font-medium text-ink hover:border-rule-strong transition-colors truncate max-w-[240px] cursor-pointer"
                >
                  {t.title}
                </button>
              ))}
            </div>
          </div>
          {onDismissFreshStart && (
            <Button
              variant="outline"
              size="sm"
              onClick={onDismissFreshStart}
              className="min-h-[38px] px-3.5 shrink-0 self-start sm:self-center whitespace-nowrap"
            >
              Start blank
            </Button>
          )}
        </section>
      ) : (
        rolloverTasks.length > 0 &&
        missedDismissedIso !== todayIso && (
          <section
            aria-label="Earlier carryover tasks"
            className="rounded-2xl border border-rule bg-surface px-5 py-3.5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-medium text-ink">
                  {rolloverTasks.length} earlier {rolloverTasks.length === 1 ? 'task' : 'tasks'} ready to clear cleanly
                </p>
                <p className="text-xs text-ink-muted truncate mt-0.5">
                  {rolloverTasks.slice(0, 2).map((t) => t.title).join(' · ')}
                  {rolloverTasks.length > 2 ? ` · +${rolloverTasks.length - 2} more` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  onClick={() => setRecalibrateOpen((v) => !v)}
                  className="min-h-[36px] px-3.5 text-xs whitespace-nowrap"
                >
                  Auto-Recalibrate
                </Button>
                {onMoveAllMissedToToday && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleMoveRolloverToToday()}
                    disabled={movingRollover}
                    className="min-h-[36px] px-3 text-xs whitespace-nowrap"
                  >
                    {movingRollover ? 'Moving…' : 'Move to Today'}
                  </Button>
                )}
                {onDismissMissedCard && (
                  <button
                    type="button"
                    onClick={() => onDismissMissedCard(todayIso)}
                    aria-label="Dismiss carryover reminder for today"
                    className="h-9 w-9 rounded-lg text-ink-muted hover:text-ink hover:bg-canvas inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {recalibrateOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={DRAWER_TRANSITION}
                  className="overflow-hidden"
                >
                  <div className="pt-3 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-xs text-ink-muted">
                      Rebuild around your energy: Low keeps 1 · Medium keeps 2 · High keeps 3.
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(['low', 'medium', 'high'] as const).map((lvl) => (
                        <Button
                          key={lvl}
                          variant="outline"
                          size="sm"
                          disabled={recalibratingBusy}
                          onClick={() => void handleRecalibrateEnergy(lvl)}
                          className="min-h-[34px] px-3 text-xs capitalize whitespace-nowrap"
                        >
                          {lvl}
                        </Button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )
      )}

      {/* 3. Asymmetric 12-Column Executive Grid (7 / 5) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        {/* Left Primary Column: Today's One Thing + Daily Habits w/ Glowing Sparklines */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          <div data-tour="hero-today">
            <div data-tour="next-actions">
              <section
                aria-label="Today's One Thing"
                className={cn(
                  'rounded-2xl border p-5 sm:p-6 bg-surface transition-colors duration-200',
                  oneThingDoneState ? '' : 'border-rule'
                )}
                style={
                  oneThingDoneState
                    ? {
                        borderColor: 'var(--forma-chart-emerald)',
                        boxShadow: '0 0 24px -12px var(--forma-chart-emerald-halo)',
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-3 mb-4">
                  <p className="text-xs font-medium text-ink-muted">Today&apos;s One Thing</p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {sortedOpenTasks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPickerOpen((v) => !v)}
                        className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink hover:bg-canvas transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {pickerOpen ? 'Close' : 'Change'}
                      </button>
                    )}
                    {!oneThingDoneState && oneThingTask && (
                      <button
                        type="button"
                        onClick={() => {
                          setFocusState({ open: true, signal: focusStartSignal });
                          setQuickStartSignal((p) => ({ seq: p.seq + 1, minutes: 25 }));
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-accent text-accent-ink text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 forma-cta-glow hover:bg-accent-hover transition-colors cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        Start 25m
                      </button>
                    )}
                    <button
                      type="button"
                      data-tour="focus-studio"
                      onClick={() => setFocusState({ open: !focusOpen, signal: focusStartSignal })}
                      aria-expanded={focusOpen}
                      className={cn(
                        'min-h-[34px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                        focusOpen
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                      )}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      Focus
                      {focusOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {oneThingDoneState && lastCompletedTask ? (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={DRAWER_TRANSITION}
                    className="space-y-3"
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white"
                        style={{
                          background: 'var(--forma-chart-emerald)',
                          boxShadow: '0 0 12px var(--forma-chart-emerald-halo)',
                        }}
                      >
                        <AnimatedCheck checked className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                          One thing done.
                        </p>
                        <p className="text-sm text-ink-secondary mt-0.5 leading-relaxed">
                          “{lastCompletedTask.title}” is complete. Anything else today is a bonus.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={handleUndoCompletedOneThing}
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Undo
                      </button>
                      {oneThingTask && (
                        <button
                          type="button"
                          onClick={() => {
                            setLastCompletedTask(null);
                            setSelectedTaskId(oneThingTask.id);
                          }}
                          className="text-xs font-medium text-ink-secondary hover:text-ink underline underline-offset-4 cursor-pointer"
                        >
                          Pick next task: {oneThingTask.title}
                        </button>
                      )}
                    </div>
                  </motion.div>
                ) : oneThingTask ? (
                  <div className="space-y-3.5">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => handleCompleteOneThing(oneThingTask)}
                        aria-label={`Complete ${oneThingTask.title}`}
                        className="w-9 h-9 rounded-full border-2 border-rule-strong flex items-center justify-center shrink-0 text-ink hover:border-[var(--forma-chart-emerald)] hover:text-[var(--forma-chart-emerald)] transition-[transform,colors,border-color] duration-150 active:scale-[0.88] cursor-pointer"
                      >
                        <Check className="w-4 h-4 opacity-35 hover:opacity-100 transition-opacity" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-xl sm:text-[1.55rem] font-semibold tracking-[-0.025em] text-ink leading-snug text-balance">
                          {oneThingTask.title}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                          <span>
                            {oneThingTask.priority.charAt(0).toUpperCase() + oneThingTask.priority.slice(1)} priority
                          </span>
                          {oneThingAnchor !== 'anytime' && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span style={{ color: 'var(--forma-chart-cobalt)' }} className="font-medium">
                                {formatRhythmAnchorLabel(oneThingAnchor)} anchor
                              </span>
                            </>
                          )}
                          {oneThingTask.dueDate && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>Due {oneThingTask.dueDate}</span>
                            </>
                          )}
                          {oneThingTask.recurrence && oneThingTask.recurrence !== 'none' && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>Repeats {formatTaskRecurrenceLabel(oneThingTask.recurrence)}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1.5 sm:pl-13">
                      <span className="col-span-4 sm:col-span-1 text-[11px] text-ink-muted sm:mr-1">When:</span>
                      {RHYTHM_ANCHOR_OPTIONS.map((opt) => {
                        const active = oneThingAnchor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetTaskAnchor(oneThingTask.id, opt.id)}
                            className={cn(
                              'min-h-[32px] sm:min-h-[28px] px-2 rounded-md border text-[11px] font-medium transition-colors duration-150 cursor-pointer text-center whitespace-nowrap',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas/60 text-ink-muted border-rule hover:text-ink hover:border-rule-strong'
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleAddOneThing(e)} className="flex items-center gap-2">
                    <input
                      value={oneThingDraft}
                      onChange={(e) => setOneThingDraft(e.target.value)}
                      placeholder="What is the one move you want finished today?"
                      aria-label="Today's one thing"
                      className="h-12 px-3.5 sm:px-4 text-sm sm:text-base rounded-xl bg-canvas border border-rule text-ink placeholder:text-ink-muted flex-1 min-w-0 focus:outline-none focus:border-rule-strong transition-colors"
                    />
                    <Button
                      type="submit"
                      disabled={!oneThingDraft.trim() || oneThingSaving}
                      className="min-h-[48px] px-4 shrink-0 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Set
                    </Button>
                  </form>
                )}

                <AnimatePresence initial={false}>
                  {pickerOpen && sortedOpenTasks.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={DRAWER_TRANSITION}
                      className="overflow-hidden"
                    >
                      <ul className="mt-4 pt-4 border-t border-rule space-y-1 max-h-[220px] overflow-y-auto forma-scroll">
                        {sortedOpenTasks.slice(0, 8).map((task) => {
                          const active = oneThingTask?.id === task.id;
                          return (
                            <li key={task.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setLastCompletedTask(null);
                                  setSelectedTaskId(task.id);
                                  setPickerOpen(false);
                                }}
                                className={cn(
                                  'w-full min-h-[42px] px-3.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer',
                                  active ? 'bg-accent text-accent-ink' : 'text-ink hover:bg-canvas'
                                )}
                              >
                                <span className="truncate font-medium">{task.title}</span>
                                <span
                                  className={cn(
                                    'text-xs capitalize shrink-0',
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
                        ownerId={safeOwnerId}
                        todayIso={todayIso}
                        externalStartSignal={focusStartSignal}
                        quickStartSignal={quickStartSignal}
                        activeTaskTitle={!oneThingDoneState ? oneThingTask?.title : undefined}
                        onCompleteActiveTask={
                          !oneThingDoneState && oneThingTask
                            ? () => handleCompleteOneThing(oneThingTask)
                            : undefined
                        }
                        onFocusStarted={handleFocusStartedCallback}
                        onSessionLogged={handleFocusSessionLogged}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            </div>
          </div>

          {/* Daily Habits with Glowing 7-Day Sparklines */}
          {habitsEnabled && (
            <section
              aria-label="Daily habits"
              className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-ink-muted tabular-nums">
                  Daily Habits
                  {visibleHabits.length > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span style={{ color: 'var(--forma-chart-emerald)' }} className="font-semibold">
                        {habitsCompletedToday}/{visibleHabits.length}
                      </span>
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="text-xs font-medium text-ink-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Habits
                </button>
              </div>

              {topHabits.length === 0 ? (
                <p className="text-xs text-ink-muted py-1">
                  No daily habits yet.{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('habits')}
                    className="underline underline-offset-4 text-ink-secondary hover:text-ink cursor-pointer"
                  >
                    Create your first anchor
                  </button>
                  .
                </p>
              ) : (
                <ul className="divide-y divide-rule">
                  {topHabits.map((habit) => {
                    const done = (habit.completedDates ?? []).includes(todayIso);
                    const dots = buildHabit7DayRhythm(habit, todayIso);
                    return (
                      <li key={habit.id}>
                        <button
                          type="button"
                          onClick={() => void onToggleHabitToday(habit.id, todayIso)}
                          aria-pressed={done}
                          className="w-full min-h-[46px] py-2 flex items-center justify-between gap-3 text-left group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all duration-150"
                              style={
                                done
                                  ? {
                                      background: 'var(--forma-chart-emerald)',
                                      borderColor: 'var(--forma-chart-emerald)',
                                      color: '#FFFFFF',
                                      boxShadow: '0 0 10px var(--forma-chart-emerald-halo)',
                                    }
                                  : {
                                      borderColor: 'var(--forma-rule-strong)',
                                      background: 'var(--forma-canvas)',
                                    }
                              }
                            >
                              {done && <Check className="w-3.5 h-3.5" />}
                            </span>
                            <span
                              className={cn(
                                'text-sm font-medium truncate transition-colors',
                                done ? 'text-ink-muted line-through' : 'text-ink'
                              )}
                            >
                              {habit.title}
                            </span>
                          </div>
                          <HabitMiniSparkline dots={dots} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Right Signal Column: Attention, Identity Ledger & Quick Capture */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {attentionItems.length > 0 && (
            <section
              aria-label="Needs attention"
              className="rounded-2xl border border-rule bg-surface p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink-muted">Needs attention</p>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted tabular-nums">
                  {attentionItems.length} active
                </span>
              </div>
              <ul className="divide-y divide-rule">
                {attentionItems.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.view)}
                      className="w-full py-2.5 flex items-start justify-between gap-3 text-left group cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                          {item.domain}
                        </p>
                        <p className="text-sm font-medium text-ink group-hover:underline truncate mt-0.5">
                          {item.title}
                        </p>
                        <p className="text-xs text-ink-muted truncate">{item.detail}</p>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-ink-muted group-hover:text-ink shrink-0 mt-1 transition-colors" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Identity Ledger */}
          <section
            aria-label="Identity ledger and consistency summary"
            className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-ink-muted">Identity Ledger</p>
                <p className="text-sm font-medium text-ink mt-0.5">{identityLedger.headline}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reset')}
                className="min-h-[34px] inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Review
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-rule border-y border-rule py-3">
              <div className="pr-3">
                <p className="text-[11px] text-ink-muted">30d Ratio</p>
                <p
                  className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] tabular-nums"
                  style={{
                    color:
                      identityLedger.consistencyPct >= 75
                        ? 'var(--forma-chart-emerald)'
                        : 'var(--forma-chart-cobalt)',
                  }}
                >
                  <AnimatedCounter value={identityLedger.consistencyPct} suffix="%" />
                </p>
              </div>
              <div className="px-3">
                <p className="text-[11px] text-ink-muted">Weekly</p>
                <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
                  <AnimatedCounter value={weeklyRhythmPct} suffix="%" />
                </p>
              </div>
              <div className="pl-3">
                {healthEnabled ? (
                  <>
                    <p className="text-[11px] text-ink-muted">Training</p>
                    <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
                      {gymAdherence.completed}
                      <span className="text-sm font-sans font-normal text-ink-muted">
                        /{gymAdherence.scheduled}
                      </span>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] text-ink-muted">Active days</p>
                    <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
                      <AnimatedCounter value={identityLedger.activeDays30d} suffix="d" />
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-ink-muted tabular-nums">
                {identityLedger.executedCount}/{identityLedger.scheduledCount} non-negotiables
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {onOpenAiEngine && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAiEngine(
                        'reflection',
                        'Run my AI Chief of Staff weekly brief and execution audit: summarize shipped output, flag bottlenecks, and name next week’s single highest-leverage priority.'
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ color: 'var(--forma-chart-cobalt)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Chief of Staff
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('reset')}
                  className="inline-flex items-center gap-1.5 font-medium text-ink hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  Weekly Review
                </button>
              </div>
            </div>
          </section>

          {/* Quiet Hairline Quick Capture Bar */}
          <form
            onSubmit={(e) => void handleQuickCapture(e)}
            aria-label="Quick capture"
            className="rounded-2xl border border-rule bg-surface px-3.5 sm:px-4 py-2 transition-colors duration-150 focus-within:border-rule-strong"
          >
            <div className="flex items-center gap-2">
              <input
                id="today-quick-capture"
                value={captureDraft}
                onChange={(e) => setCaptureDraft(e.target.value)}
                placeholder="Capture a thought, task, or idea…"
                aria-label="Quick capture"
                className="h-10 bg-transparent text-sm text-ink placeholder:text-ink-muted flex-1 min-w-0 focus:outline-none"
              />
              <AnimatePresence>
                {captureSavedMsg ? (
                  <motion.span
                    key="saved"
                    initial={{ opacity: 0, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-xs font-medium whitespace-nowrap shrink-0"
                    style={{ color: 'var(--forma-chart-emerald)' }}
                  >
                    {captureSavedMsg}
                  </motion.span>
                ) : (
                  <span
                    key="hint"
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted whitespace-nowrap shrink-0"
                  >
                    <CornerDownLeft className="w-3 h-3" />
                    Enter
                  </span>
                )}
              </AnimatePresence>
              <Button
                type="submit"
                disabled={!captureDraft.trim() || captureSaving}
                size="sm"
                className="min-h-[38px] px-3.5 rounded-xl shrink-0 whitespace-nowrap"
              >
                Save
              </Button>
            </div>
          </form>
        </div>
      </motion.div>

      {/* 4. Glowing Cross-Area Signal Deck */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Cross-area live charts"
        className="space-y-3 pt-1"
      >
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            Cross-Area Pulse
          </p>
          <span className="text-xs text-ink-muted hidden sm:inline">
            Live workspace signals
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Chart A: Build Projects & 14-Day Task Velocity */}
          <article className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Build &amp; Tasks
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-ink">
                  Project Progress &amp; Task Velocity
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeProjectsPulse.length > 0 && (
                  <button
                    type="button"
                    onClick={handleStartTenMinBuild}
                    className="text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ color: 'var(--forma-chart-cobalt)' }}
                  >
                    10m start
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Build
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <BuildVelocityChart velocity={taskVelocity} projects={activeProjectsPulse} />

            {activeProjectsPulse.length === 0 && (
              <div className="pt-2 border-t border-rule flex items-center justify-between gap-2 text-xs">
                <span className="text-ink-muted">No active build target yet.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="font-medium text-ink hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Create target
                </button>
              </div>
            )}
          </article>

          {/* Chart B: Clients Pipeline & Monthly Cashflow */}
          <article className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Clients &amp; Money
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-ink">
                  Pipeline &amp; Cashflow Pulse
                </h2>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate(showCommercialChart ? 'agency' : 'settings')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {showCommercialChart ? 'Clients' : 'Enable'}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                {showCommercialChart && (
                  <button
                    type="button"
                    onClick={() => onNavigate('finance')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Money
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {showCommercialChart ? (
              <PipelineCashflowChart
                pipeline={clientPipeline}
                cashflow={monthlyCashflow}
                forecast={cashflowForecast}
                currencyCode={currencyCode}
              />
            ) : (
              <div className="py-6 flex flex-col items-start justify-center gap-3">
                <p className="text-sm text-ink-secondary max-w-sm leading-relaxed">
                  Switch to Solopreneur mode in Settings to unlock live pipeline, cashflow, and 90-day forecasts.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('settings')}
                  className="whitespace-nowrap"
                >
                  Open Settings
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </article>

          {/* Chart C: Habits 30-Day Glowing Emerald Heatmap */}
          <article className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Habits &amp; Consistency
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-ink">
                  30-Day Consistency Heatmap
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Habits
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <HabitConsistencyHeatmap
              cells={habitHeatmapCells}
              consistencyPct={identityLedger.consistencyPct}
            />
          </article>

          {/* Chart D: 7-Day Focus & Schedule Pulse */}
          <article className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Focus &amp; Calendar
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-ink">
                  7-Day Focus &amp; Schedule Load
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
              >
                Calendar
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <FocusSchedulePulseChart pulse={focusSchedulePulse} />
          </article>
        </div>
      </motion.section>

      {/* 5. Compact Bottom 1-Tap Close Loop Bar */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Compact end-of-day close loop"
        className="rounded-2xl border bg-surface px-4 sm:px-5 py-3.5 transition-colors duration-200"
        style={
          closedRecord
            ? {
                borderColor: 'var(--forma-chart-emerald)',
                boxShadow: '0 0 22px -14px var(--forma-chart-emerald-halo)',
              }
            : { borderColor: 'var(--forma-rule)' }
        }
      >
        {closedRecord ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0"
                style={{
                  background: 'var(--forma-chart-emerald)',
                  boxShadow: '0 0 8px var(--forma-chart-emerald-halo)',
                }}
              >
                <AnimatedCheck checked className="w-3.5 h-3.5" />
              </span>
              <p className="text-sm text-ink font-medium truncate tabular-nums">
                Today closed · {closedRecord.consistencyAtClose}% 30d locked
                {closedRecord.tomorrowTitle ? (
                  <span className="text-ink-secondary font-normal">
                    {' '}· Next: {closedRecord.tomorrowTitle}
                  </span>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleReopenDay}
                className="text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap cursor-pointer"
              >
                Reopen
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reset')}
                className="text-xs font-medium text-ink hover:underline whitespace-nowrap cursor-pointer"
              >
                Weekly Review
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleCloseDay(e)}
            className="flex flex-col md:flex-row md:items-center gap-3"
          >
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted tabular-nums whitespace-nowrap">
                Close Loop · {closeSummary.completionCount}/{closeSummary.totalCount}
              </span>
              <span className="text-xs text-ink-secondary hidden sm:inline">
                Prep tomorrow&apos;s #1 move:
              </span>
            </div>
            <input
              type="text"
              value={effectiveTomorrowInput}
              onChange={(e) => setTomorrowDraft(e.target.value)}
              placeholder="Tomorrow’s #1 move…"
              aria-label="Tomorrow's Big Move"
              className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-rule bg-canvas text-xs sm:text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-rule-strong transition-colors"
            />
            <Button
              type="submit"
              size="sm"
              disabled={closingBusy}
              className="h-9 px-4 whitespace-nowrap shrink-0"
            >
              {closingBusy ? 'Closing…' : 'Close today'}
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </form>
        )}
      </motion.section>
    </div>
  );
});
