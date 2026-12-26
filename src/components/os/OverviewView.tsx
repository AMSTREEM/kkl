import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Dumbbell,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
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
  formatSessionLabel,
  getExerciseProgressForDate,
  getScheduledSessionForDate,
  getWeekDatesMonToSun,
  GYM_STATE_UPDATED_EVENT,
  GymTrainingState,
  readGymState,
  setWorkoutLogForDate,
  toggleExerciseCompletion,
  WorkoutDayStatus,
  writeGymState,
} from '../../core/gymTraining';
import { resolveGreetingForRhythm } from '../../core/lifeProfile';
import { addDaysIso, formatTaskRecurrenceLabel, toLocalIsoDate } from '../../core/osEngine';
import { getFocusSessionsStorageKey } from '../../core/onboarding';
import { recordFocusMinutesForDate } from '../../core/reviewAnalytics';
import {
  buildHabit7DayRhythm,
  calculate14DayMomentum,
  collectDailyRolloverTasks,
  computeRemainingSeconds,
  DailyMomentumPoint,
  evaluateGoalGradient,
  FORMA_ANCHORS_UPDATED_EVENT,
  formatRhythmAnchorLabel,
  readHabitAnchorMap,
  readSavedThirtyDayGoal,
  readTaskAnchorMap,
  resolveHabitRhythmAnchor,
  resolveIdentityStatement,
  resolveTaskRhythmAnchor,
  RHYTHM_ANCHOR_OPTIONS,
  RHYTHM_GROUP_ORDER,
  RhythmAnchor,
  stripRhythmAnchor,
  writeHabitAnchor,
  writeTaskAnchor,
} from '../../core/todayMomentum';
import { AnimatedCheck, AnimatedCounter } from '../MotionPrimitives';
import { ANIME_EASE, useAnimePulse, useAnimeStagger, useAnimeSvgDraw } from '../../lib/animeMotion';
import { PendingSyncBanner } from './LoadingAndEmptyStates';
import { LightDaySwitch, MiniRing } from './OsPrimitives';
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

function formatReadableToday(todayIso: string): string {
  const parts = todayIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return todayIso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

function buildSmoothCurvePath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

const SPARK_W = 420;
const SPARK_H = 68;
const SPARK_PAD_X = 10;
const SPARK_PAD_TOP = 10;
const SPARK_PAD_BOT = 8;

const MomentumWave14 = memo(function MomentumWave14({
  points,
  average14d,
  todayScore,
}: {
  points: DailyMomentumPoint[];
  average14d: number;
  todayScore: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const waveLineRef = useRef<SVGPathElement>(null);

  useAnimeSvgDraw(waveLineRef, [points.length], {
    duration: 720,
    delay: 80,
    ease: ANIME_EASE.outExpo,
  });

  const { ref: liveDotRef, pulse: pulseDot } = useAnimePulse<HTMLSpanElement>({ scale: 1.5, duration: 360 });
  const prevScoreRef = useRef(todayScore);
  useEffect(() => {
    const prev = prevScoreRef.current;
    prevScoreRef.current = todayScore;
    if (todayScore > prev) {
      pulseDot();
    }
  }, [todayScore, pulseDot]);

  const coords = useMemo(() => {
    const innerW = SPARK_W - SPARK_PAD_X * 2;
    const innerH = SPARK_H - SPARK_PAD_TOP - SPARK_PAD_BOT;
    return points.map((pt, idx) => {
      const x =
        points.length > 1
          ? SPARK_PAD_X + (idx / (points.length - 1)) * innerW
          : SPARK_W / 2;
      const clamped = Math.max(0, Math.min(100, pt.score));
      const y = SPARK_PAD_TOP + innerH - (clamped / 100) * innerH;
      return { x, y, pt };
    });
  }, [points]);

  const linePath = useMemo(() => buildSmoothCurvePath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baseline = SPARK_H - SPARK_PAD_BOT;
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${baseline.toFixed(1)} L ${first.x.toFixed(1)} ${baseline.toFixed(1)} Z`;
  }, [coords, linePath]);

  const lastCoord = coords[coords.length - 1];
  const inspected = hoverIdx !== null ? coords[hoverIdx] : null;
  const isHighMomentum = todayScore >= 75 && todayScore < 100;
  const strokeColor =
    todayScore >= 100
      ? 'var(--forma-emerald)'
      : isHighMomentum
      ? 'oklch(0.62 0.16 210)'
      : 'var(--forma-cobalt)';

  return (
    <div className="min-w-0 flex-1 space-y-2">
      <div className="flex items-baseline justify-between gap-3 text-xs tabular-nums min-h-[18px]">
        <span className="text-ink-muted truncate">
          {inspected ? (
            <>
              <span className="font-medium text-ink">{inspected.pt.shortLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>{inspected.pt.score}%</span>
              {inspected.pt.habitsTotal > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {inspected.pt.habitsDone}/{inspected.pt.habitsTotal} habits
                  </span>
                </>
              )}
              {inspected.pt.gymStatus === 'done' && ' · workout done'}
              {inspected.pt.gymStatus === 'rest' && ' · rest day'}
            </>
          ) : (
            <>
              <span>14-day momentum</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono text-[11px]">{average14d}% avg</span>
            </>
          )}
        </span>
        <span className="font-mono text-[11px] text-ink-muted shrink-0 whitespace-nowrap">
          {todayScore >= 100 ? 'Complete' : 'Live today'}
        </span>
      </div>

      <div
        className="relative w-full h-[68px]"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
          role="img"
          aria-label={`14-day consistency wave averaging ${average14d} percent`}
        >
          <defs>
            <linearGradient id="formaMomentumFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={isHighMomentum || todayScore >= 100 ? '0.18' : '0.12'} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle solid guide hairlines */}
          <line
            x1={SPARK_PAD_X}
            x2={SPARK_W - SPARK_PAD_X}
            y1={SPARK_PAD_TOP}
            y2={SPARK_PAD_TOP}
            stroke="var(--forma-rule)"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={SPARK_PAD_X}
            x2={SPARK_W - SPARK_PAD_X}
            y1={SPARK_H - SPARK_PAD_BOT}
            y2={SPARK_H - SPARK_PAD_BOT}
            stroke="var(--forma-rule)"
            vectorEffect="non-scaling-stroke"
          />

          {/* Translucent area gradient */}
          {areaPath && <path d={areaPath} fill="url(#formaMomentumFill)" />}

          {/* Smooth consistency line */}
          {linePath && (
            <path
              ref={waveLineRef}
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isHighMomentum || todayScore >= 100 ? '2.1' : '1.75'}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="transition-[stroke,stroke-width] duration-200"
            />
          )}

          {/* Hover vertical guide */}
          {inspected && (
            <line
              x1={inspected.x}
              x2={inspected.x}
              y1={SPARK_PAD_TOP - 2}
              y2={SPARK_H - SPARK_PAD_BOT}
              stroke="var(--forma-rule-strong)"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Live endpoint dot & hover dot rendered as HTML circles so they stay perfectly round at any aspect ratio */}
        {lastCoord && (
          <span
            ref={liveDotRef}
            aria-hidden="true"
            className="pointer-events-none absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 ring-2 ring-surface transition-[transform,background-color] duration-200"
            style={{
              left: `${(lastCoord.x / SPARK_W) * 100}%`,
              top: `${(lastCoord.y / SPARK_H) * 100}%`,
              backgroundColor: strokeColor,
            }}
          />
        )}

        {inspected && !inspected.pt.isToday && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute w-2.5 h-2.5 rounded-full bg-surface border-2 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${(inspected.x / SPARK_W) * 100}%`,
              top: `${(inspected.y / SPARK_H) * 100}%`,
              borderColor: strokeColor,
            }}
          />
        )}

        {/* Accessible hover / focus hit targets */}
        <div className="absolute inset-0 flex">
          {coords.map((c, idx) => (
            <button
              key={c.pt.isoDate}
              type="button"
              onMouseEnter={() => setHoverIdx(idx)}
              onFocus={() => setHoverIdx(idx)}
              onBlur={() => setHoverIdx((curr) => (curr === idx ? null : curr))}
              aria-label={`${c.pt.shortLabel}: ${c.pt.score}% consistency`}
              className="flex-1 h-full cursor-pointer bg-transparent focus:outline-none focus-visible:bg-accent/5 rounded-sm"
            />
          ))}
        </div>
      </div>
    </div>
  );
});

const DualProgressHalo = memo(function DualProgressHalo({
  percent,
  subLabel,
}: {
  percent: number;
  subLabel: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const { ref: haloRef, pulse: pulseHalo } = useAnimePulse<HTMLDivElement>({ scale: 1.07, duration: 360 });
  const prevHaloRef = useRef(safe);

  useEffect(() => {
    const prev = prevHaloRef.current;
    prevHaloRef.current = safe;
    if ((safe >= 100 && prev < 100) || (safe >= 75 && prev < 75)) {
      pulseHalo();
    }
  }, [safe, pulseHalo]);

  const size = 82;
  const outerR = 37;
  const innerR = 30.5;
  const innerCirc = 2 * Math.PI * innerR;
  const offset = innerCirc - (safe / 100) * innerCirc;
  const isHighLuminance = safe >= 75 && safe < 100;
  const activeStroke =
    safe >= 100
      ? 'var(--forma-emerald)'
      : isHighLuminance
      ? 'oklch(0.62 0.16 210)'
      : 'var(--forma-cobalt)';

  return (
    <div className="flex items-center gap-3.5 shrink-0">
      <div
        ref={haloRef}
        className="relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          {/* Outer delicate ambient halo */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={outerR}
            fill="none"
            stroke={isHighLuminance ? activeStroke : 'var(--forma-rule)'}
            strokeOpacity={isHighLuminance ? 0.45 : 1}
            strokeWidth={isHighLuminance ? 1.5 : 1.25}
          />
          {/* Inner base track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={innerR}
            fill="none"
            stroke="var(--forma-surface-muted)"
            strokeWidth={4}
          />
          {/* Active arc */}
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={innerR}
            fill="none"
            stroke={activeStroke}
            strokeWidth={isHighLuminance || safe >= 100 ? 4.5 : 4}
            strokeLinecap="round"
            strokeDasharray={innerCirc}
            initial={false}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
        <span className="absolute font-display text-lg font-semibold tracking-[-0.03em] text-ink tabular-nums">
          <AnimatedCounter value={Math.round(safe)} suffix="%" />
        </span>
      </div>
      <div className="hidden sm:block min-w-0 max-w-[140px]">
        <p className="text-xs font-medium text-ink">Today</p>
        <p className="text-[11px] text-ink-muted leading-snug mt-0.5">{subLabel}</p>
      </div>
    </div>
  );
});

interface InlineFocusDrawerProps {
  ownerId: string;
  todayIso: string;
  externalStartSignal: number;
  activeTaskTitle?: string;
  onCompleteActiveTask?: () => void;
  onFocusStarted?: () => void;
}

const RING_SIZE = 100;
const RING_STROKE = 5.5;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRC = 2 * Math.PI * RING_R;

const InlineFocusDrawer = memo(function InlineFocusDrawer({
  ownerId,
  todayIso,
  externalStartSignal,
  activeTaskTitle,
  onCompleteActiveTask,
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
  const targetEndMsRef = useRef<number | null>(null);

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
      targetEndMsRef.current = Date.now() + secondsRef.current * 1000;
      setRunning(true);
      onFocusStarted?.();
    }, 40);
    return () => window.clearTimeout(t);
  }, [externalStartSignal, durationSecs, onFocusStarted]);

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
              stroke="var(--forma-cobalt)"
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-200 ease-out"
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
                  targetEndMsRef.current = null;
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
            className="min-h-[44px] px-3.5 text-xs"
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
  tasks,
  habits,
  projects,
  clients,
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
  freshStartDays = 0,
  onPickFreshStartTask,
  onDismissFreshStart,
  currentHour,
}: OverviewViewProps) {
  const [hourNow, setHourNow] = useState(() => new Date().getHours());
  const [todayIso, setTodayIso] = useState(() => toLocalIsoDate());
  const gymWeekGridRef = useRef<HTMLDivElement>(null);
  const captureTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
    };
  }, []);

  useAnimeStagger(gymWeekGridRef, '[data-gym-slot]', [todayIso], {
    y: 6,
    duration: 320,
    step: 28,
    startDelay: 60,
  });

  useEffect(() => {
    if (typeof currentHour === 'number') return;
    const id = window.setInterval(() => {
      setHourNow(new Date().getHours());
      setTodayIso(toLocalIsoDate());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [currentHour]);

  const effectiveHour = typeof currentHour === 'number' ? currentHour : hourNow;
  const yesterdayIso = useMemo(() => addDaysIso(todayIso, -1), [todayIso]);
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

  const greeting = useMemo(
    () => resolveGreetingForRhythm(effectiveHour, userLifeProfile),
    [effectiveHour, userLifeProfile]
  );

  const habitsEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'habits')
    : true;

  const healthEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'health')
    : true;

  const safeOwnerId = ownerId || 'preview';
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
    habits: Record<string, RhythmAnchor>;
  }>(() => ({
    owner: safeOwnerId,
    tasks: readTaskAnchorMap(safeOwnerId),
    habits: readHabitAnchorMap(safeOwnerId),
  }));

  useEffect(() => {
    const syncAnchors = () => {
      setAnchorBundle({
        owner: safeOwnerId,
        tasks: readTaskAnchorMap(safeOwnerId),
        habits: readHabitAnchorMap(safeOwnerId),
      });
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
  const habitAnchors = useMemo(
    () => (anchorBundle.owner === safeOwnerId ? anchorBundle.habits : readHabitAnchorMap(safeOwnerId)),
    [anchorBundle, safeOwnerId]
  );

  const handleSetTaskAnchor = useCallback(
    (taskId: string, anchor: RhythmAnchor) => {
      const next = writeTaskAnchor(safeOwnerId, taskId, anchor);
      setAnchorBundle((prev) => ({
        owner: safeOwnerId,
        tasks: next,
        habits: prev.owner === safeOwnerId ? prev.habits : readHabitAnchorMap(safeOwnerId),
      }));
    },
    [safeOwnerId]
  );

  const handleCycleHabitAnchor = useCallback(
    (habitId: string, currentAnchor: RhythmAnchor) => {
      const idx = RHYTHM_GROUP_ORDER.indexOf(currentAnchor);
      const nextAnchor = RHYTHM_GROUP_ORDER[(idx + 1) % RHYTHM_GROUP_ORDER.length];
      const next = writeHabitAnchor(safeOwnerId, habitId, nextAnchor);
      setAnchorBundle((prev) => ({
        owner: safeOwnerId,
        tasks: prev.owner === safeOwnerId ? prev.tasks : readTaskAnchorMap(safeOwnerId),
        habits: next,
      }));
    },
    [safeOwnerId]
  );

  const weekSlots = useMemo(() => getWeekDatesMonToSun(todayIso), [todayIso]);
  const todayWorkoutSchedule = useMemo(
    () => getScheduledSessionForDate(gymState, todayIso),
    [gymState, todayIso]
  );
  const todayWorkoutStatus = gymState.logs[todayIso]?.status;
  const todayExercises = todayWorkoutSchedule.isRest ? [] : todayWorkoutSchedule.exercises ?? [];
  const todayDoneExerciseIds = gymState.logs[todayIso]?.completedExerciseIds ?? [];
  const todayExerciseProgress = useMemo(
    () => getExerciseProgressForDate(gymState, todayIso),
    [gymState, todayIso]
  );
  const activeSplitName = gymState.splitName?.trim() || '';

  const handleToggleTodayWorkout = useCallback(
    (nextStatus: WorkoutDayStatus) => {
      const existing = gymState.logs[todayIso];
      const clearing = todayWorkoutStatus === nextStatus;
      const hasExtras =
        Boolean(existing?.completedExerciseIds?.length) ||
        Boolean(existing?.exerciseWeights && Object.keys(existing.exerciseWeights).length > 0) ||
        Boolean(existing?.notes?.trim());
      const target =
        clearing && !hasExtras
          ? null
          : {
              status: clearing ? undefined : nextStatus,
              notes: existing?.notes,
              energy: existing?.energy,
              completedExerciseIds: existing?.completedExerciseIds,
              exerciseWeights: existing?.exerciseWeights,
            };
      const updated = setWorkoutLogForDate(gymState, todayIso, target);
      setGymBundle({ owner: safeOwnerId, state: updated });
      writeGymState(safeOwnerId, updated);
    },
    [gymState, safeOwnerId, todayIso, todayWorkoutStatus]
  );

  const handleToggleTodayExercise = useCallback(
    (exerciseId: string) => {
      const updated = toggleExerciseCompletion(gymState, todayIso, exerciseId);
      setGymBundle({ owner: safeOwnerId, state: updated });
      writeGymState(safeOwnerId, updated);
    },
    [gymState, safeOwnerId, todayIso]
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
      (t) =>
        t.id !== oneThingTask?.id &&
        Boolean(t.dueDate) &&
        t.dueDate <= todayIso
    );
    if (urgentTasks.length > 0) {
      const top = urgentTasks[0];
      const linkedProj = top.projectId ? projectById.get(top.projectId)?.title : undefined;
      const overdue = top.dueDate < todayIso;
      items.push({
        id: `task-${top.id}`,
        domain: overdue ? 'Work · Overdue' : 'Work · Due today',
        title: top.title,
        detail: linkedProj
          ? `${linkedProj}${urgentTasks.length > 1 ? ` · +${urgentTasks.length - 1} more due` : ''}`
          : urgentTasks.length > 1
          ? `+${urgentTasks.length - 1} other due tasks`
          : `Due ${top.dueDate}`,
        view: 'tasks',
        urgent: overdue,
      });
    }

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
          ? `All day${todayEvents.length > 1 ? ` · +${todayEvents.length - 1} more today` : ''}`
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
  }, [projects, sortedOpenTasks, oneThingTask?.id, todayIso, clients, vault, events]);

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

  // Live 14-day active-pillar momentum & identity statement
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

  const savedThirtyDayGoal = useMemo(
    () => readSavedThirtyDayGoal(safeOwnerId),
    [safeOwnerId]
  );

  const identity = useMemo(
    () => resolveIdentityStatement(savedThirtyDayGoal, projects, momentum.displayDayCount),
    [savedThirtyDayGoal, projects, momentum.displayDayCount]
  );

  const gymAdherence = useMemo(
    () => calculateWeeklyTrainingAdherence(gymState, todayIso),
    [gymState, todayIso]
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

  const groupedVisibleHabits = useMemo(() => {
    const groups: Array<{ anchor: RhythmAnchor; label: string; items: HabitItem[] }> = [];
    const bucket = new Map<RhythmAnchor, HabitItem[]>();
    for (const anchor of RHYTHM_GROUP_ORDER) bucket.set(anchor, []);
    for (const h of visibleHabits) {
      const anchor = resolveHabitRhythmAnchor(h, habitAnchors);
      bucket.get(anchor)?.push(h);
    }
    for (const anchor of RHYTHM_GROUP_ORDER) {
      const items = bucket.get(anchor) ?? [];
      if (items.length > 0) {
        groups.push({ anchor, label: formatRhythmAnchorLabel(anchor), items });
      }
    }
    return groups;
  }, [visibleHabits, habitAnchors]);

  const showHabitRhythmHeaders = useMemo(
    () =>
      groupedVisibleHabits.length > 1 ||
      (groupedVisibleHabits.length === 1 && groupedVisibleHabits[0].anchor !== 'anytime'),
    [groupedVisibleHabits]
  );

  const oneThingAnchor: RhythmAnchor = oneThingTask
    ? resolveTaskRhythmAnchor(oneThingTask, taskAnchors)
    : 'anytime';

  const weeklyRhythmPct = useMemo(() => {
    const last7 = momentum.points.slice(-7).filter((p) => p.hasActivePillar);
    if (last7.length === 0) return 0;
    return Math.round(last7.reduce((sum, p) => sum + p.score, 0) / last7.length);
  }, [momentum.points]);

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

  const handleFocusStartedCallback = useCallback(() => {
    onFocusStarted?.(oneThingTask?.id ?? null);
  }, [onFocusStarted, oneThingTask?.id]);

  const safeDisplayName = displayName?.trim() || 'there';

  return (
    <div className="space-y-6 pb-8">
      {/* 1. Architectural Identity & Momentum Hero */}
      <section
        aria-label="Daily identity and momentum"
        className="col-span-full rounded-2xl border border-rule bg-surface p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted tabular-nums">
              {readableDate}
              <span aria-hidden="true"> · </span>
              {greeting}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-[2.3rem] font-semibold tracking-[-0.035em] text-ink leading-[1.08] text-balance">
              Today, {safeDisplayName}.
            </h1>
            <p className="mt-2 text-sm text-ink-secondary max-w-[56ch] leading-relaxed">
              {identity.headline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAiEngine && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onOpenAiEngine(
                    'orchestration',
                    'Orchestrate my day across top priorities, calendar blocks, habits, and gym.'
                  )
                }
              >
                <Sparkles className="w-3.5 h-3.5" />
                Orchestrate day
              </Button>
            )}
            {onToggleLightDay && (
              <LightDaySwitch active={lightDayActive} onToggle={onToggleLightDay} />
            )}
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-rule flex flex-col sm:flex-row sm:items-center gap-6">
          <MomentumWave14
            points={momentum.points}
            average14d={momentum.average14d}
            todayScore={momentum.todayScore}
          />
          <div className="hidden sm:block w-px h-14 bg-rule shrink-0" aria-hidden="true" />
          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
            <span className="sm:hidden text-xs text-ink-muted leading-snug">
              {momentum.todayPillarNote}
            </span>
            <DualProgressHalo
              percent={momentum.todayScore}
              subLabel={momentum.todayPillarNote}
            />
          </div>
        </div>

        {/* Goal-Gradient Acceleration Cue when nearing daily completion */}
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
                    ? 'var(--forma-ink)'
                    : 'var(--forma-cobalt)',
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
      </section>

      {syncPending && onRetrySync && (
        <PendingSyncBanner syncing={retryingSync} onRetry={() => void onRetrySync()} />
      )}

      {/* Calm Zero-Guilt Fresh Start OR Earlier Carryover Triage */}
      {freshStartDays >= 2 && sortedOpenTasks.length > 0 && onPickFreshStartTask ? (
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
                  className="min-h-[34px] px-3 rounded-xl border border-rule bg-canvas text-xs font-medium text-ink hover:border-rule-strong transition-colors truncate max-w-[240px] cursor-pointer"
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
              className="min-h-[38px] px-3.5 shrink-0 self-start sm:self-center"
            >
              Start blank
            </Button>
          )}
        </section>
      ) : (
        rolloverTasks.length > 0 &&
        missedDismissedIso !== todayIso &&
        onMoveAllMissedToToday && (
          <section
            aria-label="Earlier carryover tasks"
            className="rounded-2xl border border-rule bg-surface px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-ink">
                {rolloverTasks.length} {rolloverTasks.length === 1 ? 'task' : 'tasks'} carried over from earlier
              </p>
              <p className="text-xs text-ink-muted truncate mt-0.5">
                {rolloverTasks
                  .slice(0, 2)
                  .map((t) => t.title)
                  .join(' · ')}
                {rolloverTasks.length > 2 ? ` · +${rolloverTasks.length - 2} more` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => void handleMoveRolloverToToday()}
                disabled={movingRollover}
                className="min-h-[36px] px-3.5 text-xs"
              >
                {movingRollover ? 'Moving…' : 'Move to Today'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('tasks')}
                className="min-h-[36px] px-3 text-xs"
              >
                Review
              </Button>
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
          </section>
        )
      )}

      {/* 2. Asymmetric 2-Column Executive Grid (7 / 5 on desktop, clean stack on mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Primary Column (lg:col-span-7): Today's One Thing + Daily Tiny Habits */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Centerpiece Today's One Thing (with clean emerald border on completion & collapsible Focus Timer) */}
          <div data-tour="hero-today">
            <div data-tour="next-actions">
              <section
                aria-label="Today's One Thing"
                className={cn(
                  'rounded-2xl border p-5 sm:p-6 bg-surface transition-colors duration-200',
                  oneThingDoneState
                    ? 'border-[var(--forma-emerald-border)]'
                    : 'border-rule'
                )}
              >
            <div className="flex items-center justify-between gap-3 mb-4">
              <p className="text-xs font-medium text-ink-muted">
                Today&apos;s One Thing
              </p>
              <div className="flex items-center gap-1.5">
                {sortedOpenTasks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPickerOpen((v) => !v)}
                    className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink hover:bg-canvas transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                    'min-h-[34px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer',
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

            {oneThingDoneState && lastCompletedTask ? (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={DRAWER_TRANSITION}
                className="space-y-3"
              >
                <div className="flex items-start gap-3.5">
                  <span className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-accent text-accent-ink">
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
                    className="w-9 h-9 rounded-full border-2 border-rule-strong flex items-center justify-center shrink-0 text-ink hover:border-[var(--forma-emerald)] hover:bg-[var(--forma-emerald-soft)] hover:text-[var(--forma-emerald)] transition-[transform,colors,border-color,background-color] duration-150 active:scale-[0.88] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forma-cobalt)]"
                  >
                    <Check className="w-4 h-4 opacity-30 hover:opacity-100 transition-opacity" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xl sm:text-[1.6rem] font-semibold tracking-[-0.025em] text-ink leading-snug text-balance">
                      {oneThingTask.title}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted tabular-nums">
                      <span>{oneThingTask.priority.charAt(0).toUpperCase() + oneThingTask.priority.slice(1)} priority</span>
                      {oneThingAnchor !== 'anytime' && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[var(--forma-cobalt)] font-medium">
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
                          <span className="font-medium text-ink-secondary">
                            Repeats {formatTaskRecurrenceLabel(oneThingTask.recurrence)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Implementation Intention: 1-tap Time-of-Day Rhythm Anchor */}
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
                          'min-h-[34px] sm:min-h-[28px] px-1.5 sm:px-2.5 rounded-md border text-[11px] font-medium transition-colors duration-150 cursor-pointer text-center',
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
                  placeholder="What matters most today?"
                  aria-label="Today's one thing"
                  className="h-12 px-3.5 sm:px-4 text-sm sm:text-base rounded-xl bg-canvas border border-rule text-ink placeholder:text-ink-muted flex-1 min-w-0 focus:outline-none focus:border-[var(--forma-cobalt-border)] focus:ring-2 focus:ring-[var(--forma-cobalt-halo)] transition-all"
                />
                <Button
                  type="submit"
                  disabled={!oneThingDraft.trim() || oneThingSaving}
                  className="min-h-[48px] px-3.5 sm:px-4 shrink-0 whitespace-nowrap"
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
                                setLastCompletedTask(null);
                                setSelectedTaskId(task.id);
                                setPickerOpen(false);
                              }}
                            className={cn(
                              'w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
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
                    ownerId={safeOwnerId}
                    todayIso={todayIso}
                    externalStartSignal={focusStartSignal}
                    activeTaskTitle={!oneThingDoneState ? oneThingTask?.title : undefined}
                    onCompleteActiveTask={
                      !oneThingDoneState && oneThingTask
                        ? () => handleCompleteOneThing(oneThingTask)
                        : undefined
                    }
                    onFocusStarted={handleFocusStartedCallback}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>

      {/* Unified Cross-Module Attention Strip */}
      {attentionItems.length > 0 && (
        <section
          aria-label="Cross-module attention"
          className="rounded-2xl border border-rule bg-surface p-4 sm:p-5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-muted">
              Needs attention · Deadlines, CRM &amp; schedule
            </p>
            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
              {attentionItems.length} {attentionItems.length === 1 ? 'signal' : 'signals'}
            </span>
          </div>
          <ul className="divide-y divide-rule">
            {attentionItems.map((item) => (
              <li key={item.id} className="first:pt-0 last:pb-0 py-2">
                <button
                  type="button"
                  onClick={() => onNavigate(item.view)}
                  className="w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 -mx-2.5 hover:bg-canvas transition-colors text-left cursor-pointer group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span
                        className={cn(
                          'font-mono text-[10px] uppercase tracking-wider',
                          item.urgent ? 'text-[var(--forma-cobalt)] font-semibold' : 'text-ink-muted'
                        )}
                      >
                        {item.domain}
                      </span>
                      <span className="text-xs text-ink-muted truncate">{item.detail}</span>
                    </div>
                    <p className="text-sm font-medium text-ink truncate mt-0.5">
                      {item.title}
                    </p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-ink-muted group-hover:text-ink shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Daily Tiny Habits with 7-Day Rhythm Dot Trails */}
      {habitsEnabled && (
        <div data-tour="overview-habits">
          <section
            aria-label="Daily Tiny Habits"
            className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-medium text-ink-muted">
                  Daily Tiny Habits
                </p>
                <p className="text-sm text-ink-secondary tabular-nums">
                  {visibleHabits.length === 0
                    ? 'Small steps build calm momentum.'
                    : goalGradient.habitsCue
                    ? (
                      <span style={{ color: 'var(--forma-cobalt)' }} className="font-medium">
                        {goalGradient.habitsCue}
                      </span>
                    )
                    : `${habitsCompletedToday} of ${visibleHabits.length} done today`}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {visibleHabits.length > 0 && (
                  <MiniRing percent={habitsPct} size={44} stroke={4} brighten />
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="min-h-[34px] inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Habits <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {visibleHabits.length === 0 ? (
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-canvas/70 border border-rule px-4">
                <p className="text-sm text-ink-secondary">
                  Add one tiny habit small enough for a tired day.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('habits')}
                  className="min-h-[44px] px-4 shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add habit
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {groupedVisibleHabits.map((group) => (
                  <div key={group.anchor} className="space-y-1.5">
                    {showHabitRhythmHeaders && (
                      <div className="flex items-center justify-between px-1">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                          {group.label}
                        </span>
                        <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                          {group.items.filter((h) => (h.completedDates ?? []).includes(todayIso)).length}/
                          {group.items.length}
                        </span>
                      </div>
                    )}
                    <ul className="divide-y divide-rule">
                      {group.items.map((h) => {
                        const doneDates = h.completedDates ?? [];
                        const done = doneDates.includes(todayIso);
                        const rhythmDots = buildHabit7DayRhythm(h, todayIso);
                        const done7 = rhythmDots.filter((d) => d.state === 'done').length;
                        const missedYesterday =
                          !done &&
                          !doneDates.includes(yesterdayIso) &&
                          doneDates.some((d) => d < yesterdayIso);
                        const anchor = resolveHabitRhythmAnchor(h, habitAnchors);
                        const cleanCue = stripRhythmAnchor(h.cue);

                        return (
                          <li key={h.id} className="first:pt-0 last:pb-0 py-1.5">
                            <div
                              className={cn(
                                'w-full min-h-[58px] rounded-xl px-3 py-2 flex items-center justify-between gap-2.5 transition-colors duration-150',
                                done
                                  ? 'bg-[var(--forma-emerald-soft)]/80'
                                  : 'hover:bg-canvas/70'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => void onToggleHabitToday(h.id, todayIso)}
                                aria-label={`${h.title}, ${done ? 'completed today' : 'not completed today'}, ${done7} of 7 days`}
                                className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer active:scale-[0.99] transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forma-cobalt)] rounded-xl py-0.5"
                              >
                                <span
                                  className={cn(
                                    'w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-[colors,background-color,border-color] duration-150',
                                    done
                                      ? 'bg-accent text-accent-ink border-accent'
                                      : 'border-rule-strong bg-surface'
                                  )}
                                >
                                  <AnimatedCheck checked={done} className="w-3.5 h-3.5" />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-sm font-medium text-ink truncate">
                                    {h.title}
                                  </span>
                                  <span className="block text-xs text-ink-muted truncate mt-0.5">
                                    {missedYesterday
                                      ? 'Never miss twice'
                                      : cleanCue || `${done7} of 7 days`}
                                  </span>
                                </span>
                              </button>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCycleHabitAnchor(h.id, anchor)}
                                  title="Tap to change time-of-day rhythm"
                                  className="hidden sm:inline-flex items-center min-h-[26px] px-2 rounded-md border border-rule bg-surface text-[10px] font-medium text-ink-muted hover:text-ink hover:border-rule-strong transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {formatRhythmAnchorLabel(anchor)}
                                </button>

                                {/* 7-Day Mini-Rhythm Dot Trail */}
                                <span className="flex flex-col items-end gap-1 shrink-0">
                                  <span
                                    className="inline-flex items-center gap-1.5"
                                    aria-hidden="true"
                                  >
                                    {rhythmDots.map((dot) => (
                                      <span
                                        key={dot.isoDate}
                                        title={`${dot.shortDay}: ${dot.state === 'done' ? 'Done' : 'Open'}`}
                                        className={cn(
                                          'w-2 h-2 rounded-full transition-[transform,background-color,border-color] duration-150',
                                          dot.state === 'done'
                                            ? 'scale-100'
                                            : dot.isToday
                                            ? 'bg-transparent border border-[var(--forma-cobalt)]'
                                            : 'bg-surface-muted'
                                        )}
                                        style={
                                          dot.state === 'done'
                                            ? { backgroundColor: 'var(--forma-emerald)' }
                                            : undefined
                                        }
                                      />
                                    ))}
                                  </span>
                                  <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                                    {done7}/7
                                  </span>
                                </span>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            <AnimatePresence initial={false}>
              {allHabitsDone && (
                <motion.p
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={DRAWER_TRANSITION}
                  className="pt-3 border-t border-rule text-xs sm:text-sm text-ink-secondary"
                >
                  <span className="font-semibold text-ink">Day complete.</span> Every habit logged today — rest well and see you tomorrow.
                </motion.p>
              )}
            </AnimatePresence>

            {lightDayActive && goodHabits.length > 1 && (
              <p className="text-xs text-ink-muted">
                {goodHabits.length - 1} other habit{goodHabits.length - 1 === 1 ? '' : 's'} resting quietly today.
              </p>
            )}
          </section>
        </div>
      )}

        </div>

        {/* Right Companion Column (lg:col-span-5): Gym Split + Quick Capture + Consistency Summary */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* 4. 7-Day Gym Split Visual Strip (when Gym is enabled) */}
          {healthEnabled && (
            <section
              aria-label="Weekly Gym split timeline"
              className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 space-y-4"
            >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={cn(
                    'w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors duration-150',
                    todayWorkoutStatus === 'done'
                      ? 'bg-accent text-accent-ink border-accent'
                      : todayWorkoutStatus === 'rest' || todayWorkoutSchedule.isRest
                      ? 'bg-canvas text-ink-secondary border-rule'
                      : 'bg-accent-soft text-ink border-rule-strong'
                  )}
                >
                  {todayWorkoutStatus === 'done' ? (
                    <AnimatedCheck checked className="w-4 h-4" />
                  ) : todayWorkoutStatus === 'rest' || todayWorkoutSchedule.isRest ? (
                    <Shield className="w-4 h-4" />
                  ) : (
                    <Dumbbell className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">
                    Today: {formatSessionLabel(todayWorkoutSchedule)}
                  </p>
                    <p className="text-xs text-ink-muted leading-tight mt-0.5 truncate">
                      {todayWorkoutStatus === 'done'
                        ? goalGradient.gymWeeklyCue || 'Session locked in.'
                        : todayWorkoutStatus === 'rest'
                        ? 'Rest protected.'
                        : todayWorkoutStatus === 'missed'
                        ? 'Missed — shift split in Gym.'
                        : goalGradient.isGymNearTarget && goalGradient.gymWeeklyCue
                        ? (
                          <span style={{ color: 'var(--forma-cobalt)' }} className="font-medium">
                            {goalGradient.gymWeeklyCue}
                          </span>
                        )
                        : todayWorkoutSchedule.isRest
                        ? 'Recovery keeps your streak intact.'
                        : todayExerciseProgress.total > 0
                        ? `${todayExerciseProgress.done}/${todayExerciseProgress.total} exercises checked`
                        : 'One tap to log today.'}
                      {activeSplitName && gymState.presetId === 'custom' && !goalGradient.isGymNearTarget
                        ? ` · ${activeSplitName}`
                        : ''}
                    </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('health')}
                aria-label="Open Gym & Training"
                className="min-h-[34px] px-2 rounded-xl text-xs font-medium text-ink-muted hover:text-ink hover:bg-canvas inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Gym
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleTodayWorkout('done')}
                className={cn(
                  'min-h-[42px] flex-1 sm:flex-initial justify-center px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-[transform,colors,background-color,border-color] duration-150 active:scale-[0.97] cursor-pointer',
                  todayWorkoutStatus === 'done'
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                )}
              >
                <Check className="w-3.5 h-3.5" />
                {todayWorkoutStatus === 'done' ? 'Workout Done' : 'Mark Workout Done'}
              </button>
              <button
                type="button"
                onClick={() => handleToggleTodayWorkout('rest')}
                className={cn(
                  'min-h-[42px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-[transform,colors] duration-150 active:scale-[0.97] cursor-pointer',
                  todayWorkoutStatus === 'rest'
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                )}
              >
                <Shield className="w-3.5 h-3.5" />
                Rest
              </button>
            </div>
          </div>

          {/* Pre-loaded Daily Exercise Checklist */}
          {!todayWorkoutSchedule.isRest && todayExercises.length > 0 && (
            <div className="pt-3 border-t border-rule space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-muted">
                  Today&apos;s exercises
                </span>
                <span className="font-mono text-[11px] tabular-nums text-ink-secondary">
                  {todayExerciseProgress.done}/{todayExerciseProgress.total} · {todayExerciseProgress.pct}%
                </span>
              </div>

              <div className="h-1 rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-200 ease-out"
                  style={{
                    width: `${todayExerciseProgress.pct}%`,
                    backgroundColor:
                      todayExerciseProgress.pct === 100 || todayWorkoutStatus === 'done'
                        ? 'var(--forma-emerald)'
                        : 'var(--forma-cobalt)',
                  }}
                />
              </div>

              <ul className="space-y-1">
                {todayExercises.map((exercise) => {
                  const checked = todayDoneExerciseIds.includes(exercise.id);
                  return (
                    <li key={exercise.id}>
                      <button
                        type="button"
                        onClick={() => handleToggleTodayExercise(exercise.id)}
                        className={cn(
                          'w-full min-h-[38px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forma-cobalt)]',
                          checked ? 'bg-[var(--forma-emerald-soft)]/60' : 'hover:bg-canvas'
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150',
                              checked
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'border-rule-strong bg-surface'
                            )}
                          >
                            <AnimatedCheck checked={checked} className="w-3 h-3" />
                          </span>
                          <span
                            className={cn(
                              'text-xs sm:text-[13px] truncate transition-colors',
                              checked ? 'line-through text-ink-muted' : 'text-ink'
                            )}
                          >
                            {exercise.name}
                          </span>
                        </span>
                        {exercise.target && (
                          <span className="font-mono text-[10px] tabular-nums text-ink-muted shrink-0">
                            {exercise.target}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Mon–Sun Split Pill Timeline */}
          <div ref={gymWeekGridRef} className="grid grid-cols-7 gap-1 sm:gap-2">
            {weekSlots.map((slot) => {
              const plan = gymState.split[slot.weekday];
              const log = gymState.logs[slot.isoDate];
              const isToday = slot.isoDate === todayIso;
              const isDone = log?.status === 'done';
              const isRestState = log?.status === 'rest' || (!log && plan.isRest);
              const isMissed = log?.status === 'missed';
              const shortLabel = plan.isRest ? 'Rest' : plan.label.trim().split(/\s+/)[0] || 'Gym';

              const handlePillClick = () => {
                if (isToday) {
                  handleToggleTodayWorkout(plan.isRest ? 'rest' : 'done');
                } else {
                  onNavigate('health');
                }
              };

              return (
                <button
                  key={slot.isoDate}
                  data-gym-slot=""
                  type="button"
                  onClick={handlePillClick}
                  title={
                    isToday
                      ? `Log ${formatSessionLabel(plan)} for today`
                      : `${slot.shortDay}: ${formatSessionLabel(plan)} — open Gym`
                  }
                  aria-label={`${slot.shortDay}: ${isDone ? 'completed' : isRestState ? 'rest day' : isMissed ? 'missed' : formatSessionLabel(plan)}${isToday ? ' (today)' : ''}`}
                  className={cn(
                    'min-h-[54px] sm:min-h-[56px] min-w-0 rounded-xl border px-0.5 sm:px-1 py-2 flex flex-col items-center justify-center gap-1 text-center transition-[transform,border-color,background-color] duration-150 active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forma-cobalt)]',
                    isDone
                      ? 'border-[var(--forma-emerald-border)] bg-[var(--forma-emerald-soft)] text-ink'
                      : isToday
                      ? 'bg-[var(--forma-cobalt-soft)] border-[var(--forma-cobalt-border)] text-ink'
                      : isRestState
                      ? 'bg-canvas/60 border-rule text-ink-muted hover:border-rule-strong'
                      : isMissed
                      ? 'bg-surface-muted/70 border-rule text-ink-muted hover:border-rule-strong'
                      : 'bg-surface border-rule text-ink-secondary hover:border-rule-strong'
                  )}
                >
                  <span className="text-[11px] font-medium text-ink-muted">
                    {slot.shortDay.slice(0, 1)}
                  </span>
                  <span className="flex items-center justify-center h-4 w-full px-0.5">
                    {isDone ? (
                      <Check
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--forma-emerald)' }}
                      />
                    ) : isRestState ? (
                      <Shield className="w-3 h-3 opacity-70" />
                    ) : (
                      <span
                        className={cn(
                          'text-[9.5px] sm:text-[10px] font-medium truncate w-full',
                          isToday ? 'text-[var(--forma-cobalt)]' : 'text-ink-secondary'
                        )}
                      >
                        {shortLabel}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

          {/* 5. Quiet Hairline Quick Capture Command Bar */}
          <form
            onSubmit={(e) => void handleQuickCapture(e)}
            aria-label="Quick capture"
            className="rounded-2xl border border-rule bg-surface px-3.5 sm:px-4 py-2 transition-colors duration-150 focus-within:border-rule-strong"
          >
            <div className="flex items-center gap-2.5">
              <input
                id="today-quick-capture"
                value={captureDraft}
                onChange={(e) => setCaptureDraft(e.target.value)}
                placeholder="Capture a thought, task, or note…"
                aria-label="Quick capture"
                className="h-11 bg-transparent text-sm text-ink placeholder:text-ink-muted flex-1 min-w-0 focus:outline-none"
              />

              <AnimatePresence>
                {captureSavedMsg ? (
                  <motion.span
                    key="saved"
                    initial={{ opacity: 0, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-xs font-medium whitespace-nowrap shrink-0"
                    style={{ color: 'var(--forma-emerald)' }}
                  >
                    {captureSavedMsg}
                  </motion.span>
                ) : (
                  <span
                    key="hint"
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted whitespace-nowrap shrink-0 px-1"
                  >
                    <CornerDownLeft className="w-3 h-3" />
                    Enter
                  </span>
                )}
              </AnimatePresence>

              <Button
                type="submit"
                disabled={!captureDraft.trim() || captureSaving}
                aria-label="Save to Inbox"
                className="min-h-[42px] px-4 rounded-xl shrink-0 whitespace-nowrap"
              >
                <ArrowRight className="w-4 h-4" />
                Save
              </Button>
            </div>
          </form>

          {/* 6. Daily Momentum & Consistency Summary */}
          <section
            aria-label="Daily momentum and consistency summary"
            className="rounded-2xl border border-rule bg-surface p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-ink-muted">Consistency Summary</p>
                <p className="text-sm font-medium text-ink mt-0.5">
                  {momentum.streakDays > 0
                    ? `Day ${momentum.displayDayCount} of showing up`
                    : 'Ready to start your rhythm'}
                </p>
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

            <div className="grid grid-cols-3 divide-x divide-rule border-y border-rule py-3.5">
              <div className="pr-3">
                <p className="text-[11px] text-ink-muted">Streak</p>
                <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
                  <AnimatedCounter value={momentum.streakDays} suffix="d" />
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
                    <p className="text-[11px] text-ink-muted">14-day</p>
                    <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
                      <AnimatedCounter value={momentum.average14d} suffix="%" />
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-ink-muted tabular-nums">
                {momentum.average14d}% 14-day avg
                <span aria-hidden="true"> · </span>
                {momentum.todayPillarNote}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('reset')}
                className="min-h-[34px] inline-flex items-center gap-1.5 font-medium text-ink hover:text-[var(--forma-cobalt)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Open Weekly Review
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
});
