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
