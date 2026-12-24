import { HabitHeatmapCell } from './reviewAnalytics';
import { addDaysIso } from './osEngine';

export type WeekdayKey = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Mon ... 6 = Sun

export type WorkoutSplitPresetId =
  | 'ppl'
  | 'upper_lower'
  | 'full_body_3x'
  | 'bro_split'
  | 'custom';

export type WorkoutDayStatus = 'done' | 'rest' | 'missed';
export type WorkoutEnergyLevel = 'low' | 'good' | 'high';

export interface DaySchedule {
  isRest: boolean;
  label: string;
}

export interface WorkoutDayLog {
  status: WorkoutDayStatus;
  notes?: string;
  energy?: WorkoutEnergyLevel;
  updatedAt: string;
}

export interface GymTrainingState {
  presetId: WorkoutSplitPresetId;
  split: Record<WeekdayKey, DaySchedule>;
  logs: Record<string, WorkoutDayLog>;
  updatedAt: string;
}

export interface WorkoutSplitPreset {
  id: Exclude<WorkoutSplitPresetId, 'custom'>;
  label: string;
  shortLabel: string;
  daysPerWeek: number;
  split: Record<WeekdayKey, DaySchedule>;
}

export interface WeekDaySlot {
  isoDate: string;
  weekday: WeekdayKey;
  shortDay: string;
  dayNum: string;
}

export interface WeeklyTrainingAdherence {
  completed: number;
  scheduled: number;
  restLogged: number;
  missed: number;
  pct: number;
  consistencyStreak: number;
}

export const GYM_STORAGE_PREFIX = 'forma_gym_training_v1:';
export const GYM_STATE_UPDATED_EVENT = 'forma:gym-updated';

export const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  0: 'Mon',
  1: 'Tue',
  2: 'Wed',
  3: 'Thu',
  4: 'Fri',
  5: 'Sat',
  6: 'Sun',
};

export const WORKOUT_QUICK_LABELS: string[] = [
  'Push',
  'Pull',
  'Legs',
  'Upper',
  'Lower',
  'Full Body',
  'Cardio / Core',
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
];

export const WORKOUT_SPLIT_PRESETS: WorkoutSplitPreset[] = [
  {
    id: 'ppl',
    label: 'Push / Pull / Legs',
    shortLabel: 'PPL',
    daysPerWeek: 5,
    split: {
      0: { isRest: false, label: 'Push' },
      1: { isRest: false, label: 'Pull' },
      2: { isRest: false, label: 'Legs' },
      3: { isRest: true, label: 'Rest Day' },
      4: { isRest: false, label: 'Push' },
      5: { isRest: false, label: 'Pull' },
      6: { isRest: true, label: 'Rest Day' },
    },
  },
  {
    id: 'upper_lower',
    label: 'Upper / Lower',
    shortLabel: 'Upper / Lower',
    daysPerWeek: 4,
    split: {
      0: { isRest: false, label: 'Upper' },
      1: { isRest: false, label: 'Lower' },
      2: { isRest: true, label: 'Rest Day' },
      3: { isRest: false, label: 'Upper' },
      4: { isRest: false, label: 'Lower' },
      5: { isRest: true, label: 'Rest Day' },
      6: { isRest: true, label: 'Rest Day' },
    },
  },
  {
    id: 'full_body_3x',
    label: 'Full Body 3x',
    shortLabel: 'Full Body',
    daysPerWeek: 3,
    split: {
      0: { isRest: false, label: 'Full Body A' },
      1: { isRest: true, label: 'Rest Day' },
      2: { isRest: false, label: 'Full Body B' },
      3: { isRest: true, label: 'Rest Day' },
      4: { isRest: false, label: 'Full Body C' },
      5: { isRest: true, label: 'Rest Day' },
      6: { isRest: true, label: 'Rest Day' },
    },
  },
  {
    id: 'bro_split',
    label: 'Bro Split',
    shortLabel: 'Bro Split',
    daysPerWeek: 5,
    split: {
      0: { isRest: false, label: 'Chest' },
      1: { isRest: false, label: 'Back' },
      2: { isRest: false, label: 'Shoulders' },
      3: { isRest: false, label: 'Arms' },
      4: { isRest: false, label: 'Legs' },
      5: { isRest: true, label: 'Rest Day' },
      6: { isRest: true, label: 'Rest Day' },
    },
  },
];

function cloneSplit(split: Record<WeekdayKey, DaySchedule>): Record<WeekdayKey, DaySchedule> {
  return {
    0: { ...split[0] },
    1: { ...split[1] },
    2: { ...split[2] },
    3: { ...split[3] },
    4: { ...split[4] },
    5: { ...split[5] },
    6: { ...split[6] },
  };
}

export function getGymStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${GYM_STORAGE_PREFIX}${safe}`;
}

export function defaultGymState(): GymTrainingState {
  const basePreset = WORKOUT_SPLIT_PRESETS[0];
  return {
    presetId: basePreset.id,
    split: cloneSplit(basePreset.split),
    logs: {},
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeGymState(raw: unknown): GymTrainingState {
  const fallback = defaultGymState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const obj = raw as Record<string, unknown>;

  const allowedPresets = new Set<WorkoutSplitPresetId>([
    'ppl',
    'upper_lower',
    'full_body_3x',
    'bro_split',
    'custom',
  ]);
  const presetId: WorkoutSplitPresetId =
    typeof obj.presetId === 'string' && allowedPresets.has(obj.presetId as WorkoutSplitPresetId)
      ? (obj.presetId as WorkoutSplitPresetId)
      : fallback.presetId;

  const rawSplit =
    obj.split && typeof obj.split === 'object' && !Array.isArray(obj.split)
      ? (obj.split as Record<string, unknown>)
      : {};
  const split = cloneSplit(fallback.split);
  for (let i = 0; i < 7; i += 1) {
    const key = i as WeekdayKey;
    const entry = rawSplit[String(i)];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const rec = entry as Record<string, unknown>;
      const isRest = Boolean(rec.isRest);
      const rawLabel = typeof rec.label === 'string' ? rec.label.trim().slice(0, 40) : '';
      split[key] = {
        isRest,
        label: isRest ? rawLabel || 'Rest Day' : rawLabel || fallback.split[key].label,
      };
    }
  }

  const logs: Record<string, WorkoutDayLog> = {};
  if (obj.logs && typeof obj.logs === 'object' && !Array.isArray(obj.logs)) {
    const rawLogs = obj.logs as Record<string, unknown>;
    const allowedStatuses = new Set<WorkoutDayStatus>(['done', 'rest', 'missed']);
    const allowedEnergies = new Set<WorkoutEnergyLevel>(['low', 'good', 'high']);
    for (const [iso, val] of Object.entries(rawLogs)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !val || typeof val !== 'object') continue;
      const entry = val as Record<string, unknown>;
      if (typeof entry.status !== 'string' || !allowedStatuses.has(entry.status as WorkoutDayStatus)) {
        continue;
      }
      const notes = typeof entry.notes === 'string' ? entry.notes.slice(0, 1200) : undefined;
      const energy =
        typeof entry.energy === 'string' && allowedEnergies.has(entry.energy as WorkoutEnergyLevel)
          ? (entry.energy as WorkoutEnergyLevel)
          : undefined;
      logs[iso] = {
        status: entry.status as WorkoutDayStatus,
        ...(notes ? { notes } : {}),
        ...(energy ? { energy } : {}),
        updatedAt:
          typeof entry.updatedAt === 'string' && entry.updatedAt
            ? entry.updatedAt
            : fallback.updatedAt,
      };
    }
  }

  return {
    presetId,
    split,
    logs,
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : fallback.updatedAt,
  };
}

export function readGymState(uid: string): GymTrainingState {
  if (typeof window === 'undefined' || !window.localStorage) return defaultGymState();
  try {
    const raw = window.localStorage.getItem(getGymStorageKey(uid));
    if (!raw) return defaultGymState();
    return sanitizeGymState(JSON.parse(raw));
  } catch {
    return defaultGymState();
  }
}

export function writeGymState(uid: string, state: GymTrainingState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getGymStorageKey(uid), JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(GYM_STATE_UPDATED_EVENT, { detail: { uid } }));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function getWeekdayKeyFromIso(isoDate: string): WeekdayKey {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 0;
  const d = new Date(`${isoDate}T12:00:00`);
  const jsDay = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  return ((jsDay + 6) % 7) as WeekdayKey;
}

export function getWeekDatesMonToSun(anchorIso: string): WeekDaySlot[] {
  const todayKey = getWeekdayKeyFromIso(anchorIso);
  const mondayIso = addDaysIso(anchorIso, -todayKey);
  return ([0, 1, 2, 3, 4, 5, 6] as WeekdayKey[]).map((weekday) => {
    const isoDate = addDaysIso(mondayIso, weekday);
    return {
      isoDate,
      weekday,
      shortDay: WEEKDAY_LABELS[weekday],
      dayNum: String(Number(isoDate.slice(8, 10))),
    };
  });
}

export function getScheduledSessionForDate(
  state: GymTrainingState,
  isoDate: string
): DaySchedule {
  const key = getWeekdayKeyFromIso(isoDate);
  return state.split[key] ?? { isRest: true, label: 'Rest Day' };
}

export function applyPresetSplit(
  state: GymTrainingState,
  presetId: WorkoutSplitPresetId
): GymTrainingState {
  if (presetId === 'custom') {
    return {
      ...state,
      presetId: 'custom',
      updatedAt: new Date().toISOString(),
    };
  }
  const preset = WORKOUT_SPLIT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return state;
  return {
    ...state,
    presetId: preset.id,
    split: cloneSplit(preset.split),
    updatedAt: new Date().toISOString(),
  };
}

export function updateSplitDay(
  state: GymTrainingState,
  weekday: WeekdayKey,
  patch: Partial<DaySchedule>
): GymTrainingState {
  const current = state.split[weekday];
  const nextIsRest = patch.isRest ?? current.isRest;
  const rawLabel = patch.label !== undefined ? patch.label.trim().slice(0, 40) : current.label;
  const nextLabel = nextIsRest
    ? 'Rest Day'
    : rawLabel && rawLabel !== 'Rest Day'
    ? rawLabel
    : 'Workout';

  return {
    ...state,
    presetId: 'custom',
    split: {
      ...state.split,
      [weekday]: {
        isRest: nextIsRest,
        label: nextLabel,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function setWorkoutLogForDate(
  state: GymTrainingState,
  isoDate: string,
  log: Omit<WorkoutDayLog, 'updatedAt'> | null
): GymTrainingState {
  const nextLogs = { ...state.logs };
  if (!log) {
    delete nextLogs[isoDate];
  } else {
    nextLogs[isoDate] = {
      status: log.status,
      ...(log.notes !== undefined ? { notes: log.notes.slice(0, 1200) } : {}),
      ...(log.energy ? { energy: log.energy } : {}),
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    ...state,
    logs: nextLogs,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Rotates the 7-day weekly split forward by 1 day so a busy/missed day shifts
 * today's scheduled workout onto tomorrow without losing any session in the cycle.
 */
export function shiftSplitForwardOneDay(
  state: GymTrainingState,
  fromIso: string
): GymTrainingState {
  const shifted = {} as Record<WeekdayKey, DaySchedule>;
  for (let i = 0; i < 7; i += 1) {
    const srcKey = ((i + 6) % 7) as WeekdayKey;
    shifted[i as WeekdayKey] = { ...state.split[srcKey] };
  }

  const nextLogs = { ...state.logs };
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromIso) && !nextLogs[fromIso]) {
    nextLogs[fromIso] = {
      status: 'missed',
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    ...state,
    presetId: 'custom',
    split: shifted,
    logs: nextLogs,
    updatedAt: new Date().toISOString(),
  };
}

export function calculateWeeklyTrainingAdherence(
  state: GymTrainingState,
  todayIso: string
): WeeklyTrainingAdherence {
  const weekSlots = getWeekDatesMonToSun(todayIso);
  let scheduled = 0;
  let completed = 0;
  let restLogged = 0;
  let missed = 0;

  for (const slot of weekSlots) {
    const dayPlan = state.split[slot.weekday];
    if (!dayPlan.isRest) scheduled += 1;
    const log = state.logs[slot.isoDate];
    if (log?.status === 'done') completed += 1;
    else if (log?.status === 'rest') restLogged += 1;
    else if (log?.status === 'missed') missed += 1;
  }

  const pct = scheduled > 0 ? Math.min(100, Math.round((completed / scheduled) * 100)) : 100;

  // Forgiving consistency streak: both 'done' and 'rest' count as honoring the plan.
  let consistencyStreak = 0;
  const startOffset =
    state.logs[todayIso]?.status === 'done' || state.logs[todayIso]?.status === 'rest' ? 0 : 1;
  for (let i = startOffset; i < 60; i += 1) {
    const iso = addDaysIso(todayIso, -i);
    const status = state.logs[iso]?.status;
    if (status === 'done' || status === 'rest') {
      consistencyStreak += 1;
    } else {
      break;
    }
  }

  return {
    completed,
    scheduled,
    restLogged,
    missed,
    pct,
    consistencyStreak,
  };
}

function shortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function build30DayGymHeatmap(
  state: GymTrainingState,
  todayIso: string
): HabitHeatmapCell[] {
  const cells: HabitHeatmapCell[] = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    const status = state.logs[isoDate]?.status;
    const level: 0 | 1 | 2 | 3 | 4 =
      status === 'done' ? 4 : status === 'rest' ? 2 : status === 'missed' ? 1 : 0;
    cells.push({
      isoDate,
      label: shortDateLabel(isoDate),
      doneCount: status === 'done' ? 1 : 0,
      totalHabits: 1,
      level,
    });
  }
  return cells;
}

export function formatSessionLabel(schedule: DaySchedule): string {
  if (schedule.isRest) return 'Scheduled Rest';
  const clean = schedule.label.trim();
  if (!clean) return 'Training Day';
  return clean.toLowerCase().endsWith('day') ? clean : `${clean} Day`;
}
