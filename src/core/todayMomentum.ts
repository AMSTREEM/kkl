import { addDaysIso } from './osEngine';
import { getScheduledSessionForDate, GymTrainingState } from './gymTraining';
import { HabitItem, ProjectOrGoal, TaskItem } from '../types/os';

export const THIRTY_DAY_GOAL_STORAGE_PREFIX = 'forma_thirty_day_goal_v1:';

export type PillarKey = 'habits' | 'gym' | 'task';

export interface DailyMomentumPoint {
  isoDate: string;
  shortLabel: string;
  /** Combined consistency percentage across active pillars (0–100). */
  score: number;
  /** Whether at least one active pillar existed on this day. */
  hasActivePillar: boolean;
  /** Number of active pillars evaluated on this day. */
  activePillars: number;
  /** Completed habit count / positive habit count on this day. */
  habitsDone: number;
  habitsTotal: number;
  /** Gym pillar state if active on this day. */
  gymStatus?: 'done' | 'rest' | 'missed' | 'unlogged';
  /** Whether a priority/One Thing task was completed on this day. */
  taskCompleted: boolean;
  /** True for the current date endpoint. */
  isToday: boolean;
}

export interface TodayMomentumSummary {
  points: DailyMomentumPoint[];
  todayScore: number;
  todayHasActivePillar: boolean;
  average14d: number;
  /** Consecutive active days (including today if active, else ending yesterday). */
  streakDays: number;
  /** Endowed progress label day number (always >= 1). */
  displayDayCount: number;
  /** Short human summary of today's completed pillars. */
  todayPillarNote: string;
}

export type RhythmDotState = 'done' | 'missed' | 'empty';

export interface HabitRhythmDot {
  isoDate: string;
  shortDay: string;
  state: RhythmDotState;
  isToday: boolean;
}

export interface IdentityStatement {
  headline: string;
  source: 'goal' | 'project' | 'streak';
  goalTitle?: string;
}

export function getThirtyDayGoalStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${THIRTY_DAY_GOAL_STORAGE_PREFIX}${safe}`;
}

export function readSavedThirtyDayGoal(uid: string): string {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return (window.localStorage.getItem(getThirtyDayGoalStorageKey(uid)) ?? '').trim();
  } catch {
    return '';
  }
}

export function writeSavedThirtyDayGoal(uid: string, goal: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = goal.trim().slice(0, 120);
    if (!clean) {
      window.localStorage.removeItem(getThirtyDayGoalStorageKey(uid));
      return;
    }
    window.localStorage.setItem(getThirtyDayGoalStorageKey(uid), clean);
  } catch {
    // ignore storage quota errors gracefully
  }
}

function shortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function weekdayLetter(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { weekday: 'narrow' });
}

function extractTaskDoneIsoSet(tasks: TaskItem[]): Set<string> {
  const set = new Set<string>();
  for (const t of tasks) {
    if (t.status !== 'done') continue;
    const updatedIso = t.updatedAt && t.updatedAt.length >= 10 ? t.updatedAt.slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(updatedIso)) {
      set.add(updatedIso);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)) {
      set.add(t.dueDate);
    }
  }
  return set;
}

export interface Calculate14DayMomentumInput {
  todayIso: string;
  habits: HabitItem[];
  habitsEnabled: boolean;
  gymState: GymTrainingState | null;
  gymEnabled: boolean;
  tasks: TaskItem[];
  /** Explicit real-time completion signal for Today's One Thing. */
  todayOneThingCompleted: boolean;
  /** Whether Today currently has an active or just-completed One Thing. */
  todayHasOneThing: boolean;
}

/**
 * Calculates a 14-day active-pillar consistency series (0–100%).
 * Only pillars active on a given date contribute to that day's denominator,
 * so scheduled Gym rest days and minimal setups can cleanly reach 100%.
 */
export function calculate14DayMomentum({
  todayIso,
  habits,
  habitsEnabled,
  gymState,
  gymEnabled,
  tasks,
  todayOneThingCompleted,
  todayHasOneThing,
}: Calculate14DayMomentumInput): TodayMomentumSummary {
  const positiveHabits = habitsEnabled ? habits.filter((h) => h.polarity !== 'bad') : [];
  const taskDoneDates = extractTaskDoneIsoSet(tasks);

  const habitDateSets = positiveHabits.map((h) => new Set(h.completedDates ?? []));

  const points: DailyMomentumPoint[] = [];

  for (let offset = 13; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    const isToday = offset === 0;
    const pillarScores: number[] = [];

    // 1. Habits pillar (active whenever user has at least 1 positive habit)
    let habitsDone = 0;
    const habitsTotal = positiveHabits.length;
    if (habitsTotal > 0) {
      for (const s of habitDateSets) {
        if (s.has(isoDate)) habitsDone += 1;
      }
      pillarScores.push(habitsDone / habitsTotal);
    }

    // 2. Gym pillar (active when Gym is enabled and scheduled or logged)
    let gymStatus: DailyMomentumPoint['gymStatus'];
    if (gymEnabled && gymState) {
      const log = gymState.logs[isoDate];
      const scheduled = getScheduledSessionForDate(gymState, isoDate);
      if (log?.status === 'done') {
        gymStatus = 'done';
        pillarScores.push(1);
      } else if (log?.status === 'rest') {
        gymStatus = 'rest';
        // Rest days protect momentum at 100%
        pillarScores.push(1);
      } else if (log?.status === 'missed') {
        gymStatus = 'missed';
        pillarScores.push(0);
      } else if (scheduled.isRest && isToday) {
        // Planned rest day on today does not penalize momentum
        gymStatus = 'rest';
        pillarScores.push(1);
      } else if (!scheduled.isRest && (isToday || offset <= 6)) {
        // Unlogged scheduled workout counts toward active denominator only on today or recent week
        gymStatus = 'unlogged';
        pillarScores.push(0);
      }
    }

    // 3. Priority task pillar
    const taskCompleted = isToday
      ? todayOneThingCompleted || taskDoneDates.has(isoDate)
      : taskDoneDates.has(isoDate);
    if (isToday && todayHasOneThing) {
      pillarScores.push(taskCompleted ? 1 : 0);
    } else if (!isToday && taskCompleted) {
      pillarScores.push(1);
    }

    const hasActivePillar = pillarScores.length > 0;
    const score = hasActivePillar
      ? Math.round((pillarScores.reduce((sum, n) => sum + n, 0) / pillarScores.length) * 100)
      : 0;

    points.push({
      isoDate,
      shortLabel: shortDateLabel(isoDate),
      score,
      hasActivePillar,
      activePillars: pillarScores.length,
      habitsDone,
      habitsTotal,
      ...(gymStatus ? { gymStatus } : {}),
      taskCompleted,
      isToday,
    });
  }

  const todayPoint = points[points.length - 1];
  const scoredPoints = points.filter((p) => p.hasActivePillar);
  const average14d =
    scoredPoints.length > 0
      ? Math.round(scoredPoints.reduce((sum, p) => sum + p.score, 0) / scoredPoints.length)
      : 0;

  // Forgiving active-day streak: any day with meaningful progress (>0%) keeps the streak alive
  let streakDays = 0;
  const startIdx = todayPoint && todayPoint.score > 0 ? points.length - 1 : points.length - 2;
  for (let i = startIdx; i >= 0; i -= 1) {
    const pt = points[i];
    const hasProgress =
      pt.habitsDone > 0 || pt.gymStatus === 'done' || pt.gymStatus === 'rest' || pt.taskCompleted;
    if (hasProgress) {
      streakDays += 1;
    } else {
      break;
    }
  }

  // Endowed progress: always show at least Day 1 of showing up
  const displayDayCount = Math.max(1, streakDays > 0 ? streakDays : 1);

  const summaryBits: string[] = [];
  if (todayPoint.habitsTotal > 0) {
    summaryBits.push(`${todayPoint.habitsDone}/${todayPoint.habitsTotal} habits`);
  }
  if (gymEnabled && todayPoint.gymStatus) {
    summaryBits.push(
      todayPoint.gymStatus === 'done'
        ? 'workout done'
        : todayPoint.gymStatus === 'rest'
        ? 'rest day'
        : todayPoint.gymStatus === 'missed'
        ? 'workout missed'
        : 'workout open'
    );
  }
  if (todayHasOneThing) {
    summaryBits.push(todayPoint.taskCompleted ? 'one thing done' : 'one thing open');
  }

  return {
    points,
    todayScore: todayPoint.score,
    todayHasActivePillar: todayPoint.hasActivePillar,
    average14d,
    streakDays,
    displayDayCount,
    todayPillarNote: summaryBits.length > 0 ? summaryBits.join(' · ') : 'Ready when you are',
  };
}

/**
 * Generates a 7-day trailing rhythm dot trail (oldest -> today) for a single habit.
 */
export function buildHabit7DayRhythm(habit: HabitItem, todayIso: string): HabitRhythmDot[] {
  const doneSet = new Set(habit.completedDates ?? []);
  const missedSet = new Set(habit.missedDates ?? []);
  const dots: HabitRhythmDot[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    const state: RhythmDotState = doneSet.has(isoDate)
      ? 'done'
      : missedSet.has(isoDate)
      ? 'missed'
      : 'empty';
    dots.push({
      isoDate,
      shortDay: weekdayLetter(isoDate),
      state,
      isToday: offset === 0,
    });
  }
  return dots;
}

/**
 * Resolves the hero identity statement following the strict fallback chain:
 * 1. Saved 30-day goal (onboarding goal or active project of kind 'goal')
 * 2. First active project
 * 3. "Day X of showing up" consistency rhythm
 */
export function resolveIdentityStatement(
  savedThirtyDayGoal: string,
  projects: ProjectOrGoal[],
  displayDayCount: number
): IdentityStatement {
  const cleanSavedGoal = savedThirtyDayGoal.trim();
  const activeGoalProject = projects.find((p) => p.kind === 'goal' && p.status !== 'completed');

  const resolvedGoal = activeGoalProject?.title?.trim() || cleanSavedGoal;
  if (resolvedGoal) {
    return {
      headline: `Showing up for ${resolvedGoal} · Day ${displayDayCount} of building momentum`,
      source: 'goal',
      goalTitle: resolvedGoal,
    };
  }

  const activeProject = projects.find((p) => p.status !== 'completed' && p.title.trim().length > 0);
  if (activeProject) {
    return {
      headline: `Building momentum on ${activeProject.title.trim()} · Day ${displayDayCount}`,
      source: 'project',
      goalTitle: activeProject.title.trim(),
    };
  }

  return {
    headline:
      displayDayCount <= 1
        ? 'Day 1 of showing up · Small steps compound fast'
        : `Day ${displayDayCount} of showing up · Consistency is compounding`,
    source: 'streak',
  };
}

// ---------------------------------------------------------------------------
// Implementation Intentions — Time-of-Day Rhythm Anchors
// ---------------------------------------------------------------------------

export type RhythmAnchor = 'morning' | 'afternoon' | 'evening' | 'anytime';

export const RHYTHM_ANCHOR_OPTIONS: ReadonlyArray<{
  id: RhythmAnchor;
  label: string;
  windowHint: string;
}> = [
  { id: 'morning', label: 'Morning', windowHint: 'Before noon' },
  { id: 'afternoon', label: 'Afternoon', windowHint: 'Midday flow' },
  { id: 'evening', label: 'Evening', windowHint: 'Wind down' },
  { id: 'anytime', label: 'Anytime', windowHint: 'Flexible' },
];

export const RHYTHM_GROUP_ORDER: readonly RhythmAnchor[] = [
  'morning',
  'afternoon',
  'evening',
  'anytime',
];

export const FORMA_ANCHORS_UPDATED_EVENT = 'forma:anchors-updated';

const TASK_ANCHORS_STORAGE_PREFIX = 'forma_task_anchors_v1:';
const HABIT_ANCHORS_STORAGE_PREFIX = 'forma_habit_anchors_v1:';
const FRESH_WEEK_LOCKED_PREFIX = 'forma_fresh_week_locked_v1:';

function safeAnchorUid(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
}

export function formatRhythmAnchorLabel(anchor: RhythmAnchor): string {
  switch (anchor) {
    case 'morning':
      return 'Morning';
    case 'afternoon':
      return 'Afternoon';
    case 'evening':
      return 'Evening';
    default:
      return 'Anytime';
  }
}

export function parseRhythmAnchor(text?: string | null): RhythmAnchor {
  const clean = (text ?? '').trim().toLowerCase();
  if (!clean) return 'anytime';
  if (/^morning(\b|\s*·)/.test(clean)) return 'morning';
  if (/^afternoon(\b|\s*·)/.test(clean)) return 'afternoon';
  if (/^evening(\b|\s*·)/.test(clean)) return 'evening';
  if (/^anytime(\b|\s*·)/.test(clean)) return 'anytime';
  return 'anytime';
}

export function stripRhythmAnchor(text?: string | null): string {
  const raw = (text ?? '').trim();
  if (!raw) return '';
  return raw.replace(/^(morning|afternoon|evening|anytime)(\s*·\s*|\s+-\s+|$)/i, '').trim();
}

export function applyRhythmAnchorToCue(cue: string | undefined | null, anchor: RhythmAnchor): string {
  const stripped = stripRhythmAnchor(cue);
  if (anchor === 'anytime') {
    return stripped.slice(0, 120);
  }
  const label = formatRhythmAnchorLabel(anchor);
  return (stripped ? `${label} · ${stripped}` : label).slice(0, 120);
}

function readAnchorMap(storageKey: string): Record<string, RhythmAnchor> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, RhythmAnchor> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'morning' || v === 'afternoon' || v === 'evening' || v === 'anytime') {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeAnchorEntry(
  storageKey: string,
  uid: string,
  itemId: string,
  anchor: RhythmAnchor
): Record<string, RhythmAnchor> {
  const curr = readAnchorMap(storageKey);
  const next = { ...curr };
  if (anchor === 'anytime') {
    next[itemId] = 'anytime';
  } else {
    next[itemId] = anchor;
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(FORMA_ANCHORS_UPDATED_EVENT, { detail: { uid } }));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function readTaskAnchorMap(uid: string): Record<string, RhythmAnchor> {
  return readAnchorMap(`${TASK_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(uid)}`);
}

export function writeTaskAnchor(
  uid: string,
  taskId: string,
  anchor: RhythmAnchor
): Record<string, RhythmAnchor> {
  return writeAnchorEntry(
    `${TASK_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(uid)}`,
    uid,
    taskId,
    anchor
  );
}

export function readHabitAnchorMap(uid: string): Record<string, RhythmAnchor> {
  return readAnchorMap(`${HABIT_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(uid)}`);
}

export function writeHabitAnchor(
  uid: string,
  habitId: string,
  anchor: RhythmAnchor
): Record<string, RhythmAnchor> {
  return writeAnchorEntry(
    `${HABIT_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(uid)}`,
    uid,
    habitId,
    anchor
  );
}

export function resolveHabitRhythmAnchor(
  habit: Pick<HabitItem, 'id' | 'cue'>,
  overrides: Record<string, RhythmAnchor>
): RhythmAnchor {
  if (habit.id in overrides) return overrides[habit.id];
  return parseRhythmAnchor(habit.cue);
}

export function resolveTaskRhythmAnchor(
  task: Pick<TaskItem, 'id' | 'notes'>,
  overrides: Record<string, RhythmAnchor>
): RhythmAnchor {
  if (task.id in overrides) return overrides[task.id];
  return parseRhythmAnchor(task.notes);
}

export function migrateGuestAnchorsToUser(fromUid: string, toUid: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (safeAnchorUid(fromUid) === safeAnchorUid(toUid)) return;
  const pairs: Array<[string, string]> = [
    [
      `${TASK_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(fromUid)}`,
      `${TASK_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(toUid)}`,
    ],
    [
      `${HABIT_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(fromUid)}`,
      `${HABIT_ANCHORS_STORAGE_PREFIX}${safeAnchorUid(toUid)}`,
    ],
  ];
  for (const [srcKey, dstKey] of pairs) {
    const src = readAnchorMap(srcKey);
    if (Object.keys(src).length === 0) continue;
    const dst = readAnchorMap(dstKey);
    const merged = { ...src, ...dst };
    try {
      window.localStorage.setItem(dstKey, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
  }
}

// ---------------------------------------------------------------------------
// Goal-Gradient Acceleration Engine
// ---------------------------------------------------------------------------

export interface GoalGradientInput {
  momentumPct: number;
  todayHasActivePillar: boolean;
  habitsDone: number;
  habitsTotal: number;
  oneThingDone: boolean;
  hasOneThing: boolean;
  gymDoneToday: boolean;
  gymScheduledToday: boolean;
  gymIsRestDayToday: boolean;
  gymCompletedWeek: number;
  gymScheduledWeek: number;
}

export interface GoalGradientResult {
  isHighMomentum: boolean;
  isDayComplete: boolean;
  todayCue: string | null;
  habitsCue: string | null;
  gymWeeklyCue: string | null;
  isGymNearTarget: boolean;
}

export function evaluateGoalGradient({
  momentumPct,
  todayHasActivePillar,
  habitsDone,
  habitsTotal,
  oneThingDone,
  hasOneThing,
  gymDoneToday,
  gymScheduledToday,
  gymIsRestDayToday,
  gymCompletedWeek,
  gymScheduledWeek,
}: GoalGradientInput): GoalGradientResult {
  const safePct = Math.max(0, Math.min(100, Math.round(momentumPct)));
  const isDayComplete = todayHasActivePillar && safePct >= 100;
  const isHighMomentum = todayHasActivePillar && safePct >= 75 && safePct < 100;

  const habitsRemaining = Math.max(0, habitsTotal - habitsDone);
  const oneThingOpen = hasOneThing && !oneThingDone;
  const gymOpenToday = gymScheduledToday && !gymIsRestDayToday && !gymDoneToday;

  let todayCue: string | null = null;
  if (isDayComplete) {
    todayCue = 'All active pillars complete — rhythm locked in.';
  } else if (habitsRemaining === 1 && !oneThingOpen && !gymOpenToday) {
    todayCue = '1 habit left to close out today';
  } else if (oneThingOpen && habitsRemaining === 0 && !gymOpenToday) {
    todayCue = "Finish Today's One Thing to hit 100%";
  } else if (gymOpenToday && habitsRemaining === 0 && !oneThingOpen) {
    todayCue = '1 workout left to close out today';
  } else if (isHighMomentum && habitsRemaining === 1) {
    todayCue = '1 habit left to push past the finish line';
  } else if (isHighMomentum) {
    todayCue = 'Past 75% — one focused push closes out today';
  }

  let habitsCue: string | null = null;
  if (habitsTotal > 0) {
    if (habitsRemaining === 1) {
      habitsCue = '1 habit left to close out today';
    } else if (
      habitsRemaining > 1 &&
      habitsTotal >= 4 &&
      habitsDone / habitsTotal >= 0.75
    ) {
      habitsCue = `${habitsRemaining} habits left to close out today`;
    }
  }

  let gymWeeklyCue: string | null = null;
  const gymRemainingWeek = Math.max(0, gymScheduledWeek - gymCompletedWeek);
  const isGymNearTarget =
    gymScheduledWeek > 0 &&
    gymRemainingWeek > 0 &&
    (gymRemainingWeek === 1 || gymCompletedWeek / gymScheduledWeek >= 0.75);

  if (gymScheduledWeek > 0) {
    if (gymRemainingWeek === 0) {
      gymWeeklyCue = 'Weekly split target hit — recovery protected';
    } else if (gymRemainingWeek === 1) {
      gymWeeklyCue = '1 workout away from hitting your weekly split';
    } else if (gymCompletedWeek / gymScheduledWeek >= 0.75) {
      gymWeeklyCue = `${gymRemainingWeek} workouts away from hitting your weekly split`;
    }
  }

  return {
    isHighMomentum,
    isDayComplete,
    todayCue,
    habitsCue,
    gymWeeklyCue,
    isGymNearTarget,
  };
}

// ---------------------------------------------------------------------------
// Fresh-Start Weekly Lock Persistence
// ---------------------------------------------------------------------------

export interface FreshWeekLockRecord {
  weekKey: string;
  lockedAtIso: string;
  oneThingTitle: string;
}

export function getIsoWeekKey(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDaysIso(isoDate, diffToMon);
}

export function readFreshWeekLock(uid: string, todayIso: string): FreshWeekLockRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${FRESH_WEEK_LOCKED_PREFIX}${safeAnchorUid(uid)}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FreshWeekLockRecord>;
    const currentWeekKey = getIsoWeekKey(todayIso);
    const nextWeekKey = addDaysIso(currentWeekKey, 7);
    if (
      typeof parsed.weekKey === 'string' &&
      (parsed.weekKey === currentWeekKey || parsed.weekKey === nextWeekKey) &&
      typeof parsed.lockedAtIso === 'string'
    ) {
      return {
        weekKey: parsed.weekKey,
        lockedAtIso: parsed.lockedAtIso,
        oneThingTitle: typeof parsed.oneThingTitle === 'string' ? parsed.oneThingTitle : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeFreshWeekLock(uid: string, record: FreshWeekLockRecord): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      `${FRESH_WEEK_LOCKED_PREFIX}${safeAnchorUid(uid)}`,
      JSON.stringify(record)
    );
  } catch {
    // ignore storage quota errors
  }
}

// ---------------------------------------------------------------------------
// Rollover Carryover Triage & Drift-Free Focus Timer Math
// ---------------------------------------------------------------------------

const ROLLOVER_PRIORITY_RANK: Record<TaskItem['priority'], number> = {
  now: 0,
  high: 1,
  normal: 2,
  quick: 3,
};

/**
 * Selects open tasks whose scheduled dueDate precedes todayIso, ordered by
 * priority (now -> quick) then earliest dueDate, so Overview can present a
 * calm, zero-guilt carryover triage option.
 */
export function collectDailyRolloverTasks(tasks: TaskItem[], todayIso: string): TaskItem[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return [];
  return tasks
    .filter(
      (t) =>
        t.status !== 'done' &&
        Boolean(t.dueDate) &&
        /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate) &&
        t.dueDate < todayIso
    )
    .slice()
    .sort((a, b) => {
      const pDiff = (ROLLOVER_PRIORITY_RANK[a.priority] ?? 2) - (ROLLOVER_PRIORITY_RANK[b.priority] ?? 2);
      if (pDiff !== 0) return pDiff;
      return a.dueDate.localeCompare(b.dueDate);
    });
}

/**
 * Computes remaining whole seconds from a target completion epoch timestamp so
 * focus timers stay accurate across background tab throttling or device sleep.
 */
export function computeRemainingSeconds(targetEndMs: number, nowMs: number = Date.now()): number {
  if (!Number.isFinite(targetEndMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, Math.ceil((targetEndMs - nowMs) / 1000));
}
