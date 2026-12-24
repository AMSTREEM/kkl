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

export interface WorkoutExercise {
  id: string;
  name: string;
  target?: string; // e.g. "3 × 10", "4 × 12"
}

export interface DaySchedule {
  isRest: boolean;
  label: string;
  exercises?: WorkoutExercise[];
}

export interface WorkoutDayLog {
  status?: WorkoutDayStatus;
  notes?: string;
  energy?: WorkoutEnergyLevel;
  completedExerciseIds?: string[];
  exerciseWeights?: Record<string, string>;
  updatedAt: string;
}

export interface GymTrainingState {
  presetId: WorkoutSplitPresetId;
  splitName?: string;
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

export interface ExerciseProgress {
  done: number;
  total: number;
  pct: number;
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
  'Chest & Shoulders',
  'Back & Biceps',
  'Legs & Abs',
  'Push',
  'Pull',
  'Legs',
  'Upper',
  'Lower',
  'Full Body',
  'Conditioning',
  'Cardio / Core',
  'Arms',
];

function ex(id: string, name: string, target?: string): WorkoutExercise {
  return target ? { id, name, target } : { id, name };
}

export const WORKOUT_SPLIT_PRESETS: WorkoutSplitPreset[] = [
  {
    id: 'ppl',
    label: 'Push / Pull / Legs',
    shortLabel: 'PPL',
    daysPerWeek: 5,
    split: {
      0: {
        isRest: false,
        label: 'Push',
        exercises: [
          ex('ppl-mon-1', 'Incline Dumbbell Press', '3 × 10'),
          ex('ppl-mon-2', 'Overhead Press', '3 × 8'),
          ex('ppl-mon-3', 'Lateral Raises', '3 × 15'),
          ex('ppl-mon-4', 'Triceps Rope Pushdown', '3 × 12'),
        ],
      },
      1: {
        isRest: false,
        label: 'Pull',
        exercises: [
          ex('ppl-tue-1', 'Lat Pulldown', '4 × 10'),
          ex('ppl-tue-2', 'Seated Cable Row', '3 × 12'),
          ex('ppl-tue-3', 'Face Pulls', '3 × 15'),
          ex('ppl-tue-4', 'Hammer Curls', '3 × 12'),
        ],
      },
      2: {
        isRest: false,
        label: 'Legs',
        exercises: [
          ex('ppl-wed-1', 'Back Squat', '4 × 8'),
          ex('ppl-wed-2', 'Romanian Deadlift', '3 × 10'),
          ex('ppl-wed-3', 'Leg Press', '3 × 12'),
          ex('ppl-wed-4', 'Standing Calf Raises', '4 × 15'),
        ],
      },
      3: { isRest: true, label: 'Rest Day', exercises: [] },
      4: {
        isRest: false,
        label: 'Push',
        exercises: [
          ex('ppl-fri-1', 'Bench Press', '4 × 8'),
          ex('ppl-fri-2', 'Cable Chest Fly', '3 × 12'),
          ex('ppl-fri-3', 'Arnold Press', '3 × 10'),
          ex('ppl-fri-4', 'Overhead Triceps Extension', '3 × 12'),
        ],
      },
      5: {
        isRest: false,
        label: 'Pull',
        exercises: [
          ex('ppl-sat-1', 'Pull-Ups', '3 × AMRAP'),
          ex('ppl-sat-2', 'Single-Arm DB Row', '3 × 10'),
          ex('ppl-sat-3', 'Rear Delt Fly', '3 × 15'),
          ex('ppl-sat-4', 'EZ-Bar Curls', '3 × 10'),
        ],
      },
      6: { isRest: true, label: 'Rest Day', exercises: [] },
    },
  },
  {
    id: 'upper_lower',
    label: 'Upper / Lower',
    shortLabel: 'Upper / Lower',
    daysPerWeek: 4,
    split: {
      0: {
        isRest: false,
        label: 'Upper',
        exercises: [
          ex('ul-mon-1', 'Bench Press', '4 × 8'),
          ex('ul-mon-2', 'Barbell Row', '4 × 8'),
          ex('ul-mon-3', 'DB Shoulder Press', '3 × 10'),
          ex('ul-mon-4', 'Lat Pulldown', '3 × 12'),
        ],
      },
      1: {
        isRest: false,
        label: 'Lower',
        exercises: [
          ex('ul-tue-1', 'Back Squat', '4 × 8'),
          ex('ul-tue-2', 'Romanian Deadlift', '3 × 10'),
          ex('ul-tue-3', 'Walking Lunges', '3 × 12'),
          ex('ul-tue-4', 'Plank', '3 × 60s'),
        ],
      },
      2: { isRest: true, label: 'Rest Day', exercises: [] },
      3: {
        isRest: false,
        label: 'Upper',
        exercises: [
          ex('ul-thu-1', 'Incline DB Press', '3 × 10'),
          ex('ul-thu-2', 'Cable Row', '3 × 12'),
          ex('ul-thu-3', 'Lateral Raises', '3 × 15'),
          ex('ul-thu-4', 'Superset Curls & Pushdowns', '3 × 12'),
        ],
      },
      4: {
        isRest: false,
        label: 'Lower',
        exercises: [
          ex('ul-fri-1', 'Deadlift', '3 × 5'),
          ex('ul-fri-2', 'Bulgarian Split Squat', '3 × 10'),
          ex('ul-fri-3', 'Hamstring Curl', '3 × 12'),
          ex('ul-fri-4', 'Calf Raises', '4 × 15'),
        ],
      },
      5: { isRest: true, label: 'Rest Day', exercises: [] },
      6: { isRest: true, label: 'Rest Day', exercises: [] },
    },
  },
  {
    id: 'full_body_3x',
    label: 'Full Body 3x',
    shortLabel: 'Full Body',
    daysPerWeek: 3,
    split: {
      0: {
        isRest: false,
        label: 'Full Body A',
        exercises: [
          ex('fb-mon-1', 'Goblet Squat', '3 × 10'),
          ex('fb-mon-2', 'Bench Press', '3 × 8'),
          ex('fb-mon-3', 'Seated Row', '3 × 12'),
          ex('fb-mon-4', 'Dead Bug', '3 × 10'),
        ],
      },
      1: { isRest: true, label: 'Rest Day', exercises: [] },
      2: {
        isRest: false,
        label: 'Full Body B',
        exercises: [
          ex('fb-wed-1', 'Romanian Deadlift', '3 × 10'),
          ex('fb-wed-2', 'Overhead Press', '3 × 8'),
          ex('fb-wed-3', 'Lat Pulldown', '3 × 10'),
          ex('fb-wed-4', 'Farmer Carry', '3 × 40m'),
        ],
      },
      3: { isRest: true, label: 'Rest Day', exercises: [] },
      4: {
        isRest: false,
        label: 'Full Body C',
        exercises: [
          ex('fb-fri-1', 'Leg Press', '3 × 12'),
          ex('fb-fri-2', 'Incline DB Press', '3 × 10'),
          ex('fb-fri-3', 'Single-Arm Row', '3 × 10'),
          ex('fb-fri-4', 'Hammer Curls', '3 × 12'),
        ],
      },
      5: { isRest: true, label: 'Rest Day', exercises: [] },
      6: { isRest: true, label: 'Rest Day', exercises: [] },
    },
  },
  {
    id: 'bro_split',
    label: 'Bro Split',
    shortLabel: 'Bro Split',
    daysPerWeek: 5,
    split: {
      0: {
        isRest: false,
        label: 'Chest',
        exercises: [
          ex('bro-mon-1', 'Flat Bench Press', '4 × 8'),
          ex('bro-mon-2', 'Incline DB Press', '3 × 10'),
          ex('bro-mon-3', 'Cable Fly', '3 × 15'),
        ],
      },
      1: {
        isRest: false,
        label: 'Back',
        exercises: [
          ex('bro-tue-1', 'Pull-Ups', '3 × AMRAP'),
          ex('bro-tue-2', 'Barbell Row', '4 × 8'),
          ex('bro-tue-3', 'Lat Pulldown', '3 × 12'),
        ],
      },
      2: {
        isRest: false,
        label: 'Shoulders',
        exercises: [
          ex('bro-wed-1', 'Overhead Press', '4 × 8'),
          ex('bro-wed-2', 'Lateral Raises', '4 × 15'),
          ex('bro-wed-3', 'Face Pulls', '3 × 15'),
        ],
      },
      3: {
        isRest: false,
        label: 'Arms',
        exercises: [
          ex('bro-thu-1', 'EZ-Bar Curls', '3 × 10'),
          ex('bro-thu-2', 'Hammer Curls', '3 × 12'),
          ex('bro-thu-3', 'Rope Pushdowns', '3 × 12'),
          ex('bro-thu-4', 'Skull Crushers', '3 × 10'),
        ],
      },
      4: {
        isRest: false,
        label: 'Legs',
        exercises: [
          ex('bro-fri-1', 'Back Squat', '4 × 8'),
          ex('bro-fri-2', 'Romanian Deadlift', '3 × 10'),
          ex('bro-fri-3', 'Leg Extension', '3 × 15'),
          ex('bro-fri-4', 'Calf Raises', '4 × 15'),
        ],
      },
      5: { isRest: true, label: 'Rest Day', exercises: [] },
      6: { isRest: true, label: 'Rest Day', exercises: [] },
    },
  },
];

function cloneExercises(exercises?: WorkoutExercise[]): WorkoutExercise[] {
  if (!Array.isArray(exercises)) return [];
  return exercises.map((item) => ({
    id: item.id,
    name: item.name,
    ...(item.target ? { target: item.target } : {}),
  }));
}

function cloneDaySchedule(day: DaySchedule): DaySchedule {
  return {
    isRest: day.isRest,
    label: day.label,
    exercises: cloneExercises(day.exercises),
  };
}

function cloneSplit(split: Record<WeekdayKey, DaySchedule>): Record<WeekdayKey, DaySchedule> {
  return {
    0: cloneDaySchedule(split[0]),
    1: cloneDaySchedule(split[1]),
    2: cloneDaySchedule(split[2]),
    3: cloneDaySchedule(split[3]),
    4: cloneDaySchedule(split[4]),
    5: cloneDaySchedule(split[5]),
    6: cloneDaySchedule(split[6]),
  };
}

function makeExerciseId(): string {
  return `ex_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getGymStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${GYM_STORAGE_PREFIX}${safe}`;
}

export function defaultGymState(): GymTrainingState {
  const basePreset = WORKOUT_SPLIT_PRESETS[0];
  return {
    presetId: basePreset.id,
    splitName: basePreset.label,
    split: cloneSplit(basePreset.split),
    logs: {},
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeExercises(raw: unknown): WorkoutExercise[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WorkoutExercise[] = [];
  for (const item of raw.slice(0, 24)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
    if (!name) continue;
    const rawId = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 64) : makeExerciseId();
    const id = seen.has(rawId) ? makeExerciseId() : rawId;
    seen.add(id);
    const target = typeof rec.target === 'string' ? rec.target.trim().slice(0, 40) : '';
    out.push({
      id,
      name,
      ...(target ? { target } : {}),
    });
  }
  return out;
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

  const splitNameRaw = typeof obj.splitName === 'string' ? obj.splitName.trim().slice(0, 60) : '';
  const presetLabel = WORKOUT_SPLIT_PRESETS.find((p) => p.id === presetId)?.label;
  const splitName = splitNameRaw || presetLabel || 'My Custom Split';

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
      const rawLabel = typeof rec.label === 'string' ? rec.label.trim().slice(0, 50) : '';
      const hasExercisesField = 'exercises' in rec;
      const exercises = hasExercisesField
        ? sanitizeExercises(rec.exercises)
        : isRest
        ? []
        : cloneExercises(fallback.split[key].exercises);
      split[key] = {
        isRest,
        label: isRest ? rawLabel || 'Rest Day' : rawLabel || fallback.split[key].label,
        exercises,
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
      const hasValidStatus =
        typeof entry.status === 'string' && allowedStatuses.has(entry.status as WorkoutDayStatus);
      const completedExerciseIds = Array.isArray(entry.completedExerciseIds)
        ? Array.from(
            new Set(
              entry.completedExerciseIds
                .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                .map((id) => id.trim().slice(0, 64))
            )
          ).slice(0, 40)
        : undefined;
      let exerciseWeights: Record<string, string> | undefined;
      if (entry.exerciseWeights && typeof entry.exerciseWeights === 'object' && !Array.isArray(entry.exerciseWeights)) {
        const cleanedWeights: Record<string, string> = {};
        for (const [exId, w] of Object.entries(entry.exerciseWeights as Record<string, unknown>)) {
          if (typeof w === 'string' && w.trim()) {
            cleanedWeights[exId.slice(0, 64)] = w.trim().slice(0, 48);
          }
        }
        if (Object.keys(cleanedWeights).length > 0) exerciseWeights = cleanedWeights;
      }

      const notes = typeof entry.notes === 'string' ? entry.notes.slice(0, 1200) : undefined;
      const energy =
        typeof entry.energy === 'string' && allowedEnergies.has(entry.energy as WorkoutEnergyLevel)
          ? (entry.energy as WorkoutEnergyLevel)
          : undefined;

      // Skip entries that have neither a valid status nor any checklist/note data
      if (
        !hasValidStatus &&
        (!completedExerciseIds || completedExerciseIds.length === 0) &&
        !exerciseWeights &&
        !notes
      ) {
        continue;
      }

      logs[iso] = {
        ...(hasValidStatus ? { status: entry.status as WorkoutDayStatus } : {}),
        ...(notes ? { notes } : {}),
        ...(energy ? { energy } : {}),
        ...(completedExerciseIds && completedExerciseIds.length > 0 ? { completedExerciseIds } : {}),
        ...(exerciseWeights ? { exerciseWeights } : {}),
        updatedAt:
          typeof entry.updatedAt === 'string' && entry.updatedAt
            ? entry.updatedAt
            : fallback.updatedAt,
      };
    }
  }

  return {
    presetId,
    splitName,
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
  return state.split[key] ?? { isRest: true, label: 'Rest Day', exercises: [] };
}

export function applyPresetSplit(
  state: GymTrainingState,
  presetId: WorkoutSplitPresetId
): GymTrainingState {
  if (presetId === 'custom') {
    return startCustomSplit(state);
  }
  const preset = WORKOUT_SPLIT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return state;
  return {
    ...state,
    presetId: preset.id,
    splitName: preset.label,
    split: cloneSplit(preset.split),
    updatedAt: new Date().toISOString(),
  };
}

export function startCustomSplit(
  state: GymTrainingState,
  splitName?: string
): GymTrainingState {
  const cleanName = (splitName ?? '').trim().slice(0, 60);
  const existingName =
    state.presetId === 'custom' && state.splitName?.trim()
      ? state.splitName.trim()
      : 'My Custom Split';
  return {
    ...state,
    presetId: 'custom',
    splitName: cleanName || existingName,
    updatedAt: new Date().toISOString(),
  };
}

export function updateSplitName(
  state: GymTrainingState,
  splitName: string
): GymTrainingState {
  return {
    ...state,
    presetId: 'custom',
    splitName: splitName.slice(0, 60),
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
  const rawLabel = patch.label !== undefined ? patch.label.slice(0, 50) : current.label;
  const trimmedLabel = rawLabel.trim();
  const nextLabel = nextIsRest
    ? 'Rest Day'
    : patch.label !== undefined
    ? rawLabel
    : trimmedLabel && trimmedLabel !== 'Rest Day'
    ? trimmedLabel
    : 'Training Day';

  const nextExercises =
    patch.exercises !== undefined
      ? cloneExercises(patch.exercises)
      : nextIsRest
      ? cloneExercises(current.exercises)
      : cloneExercises(current.exercises);

  return {
    ...state,
    presetId: 'custom',
    split: {
      ...state.split,
      [weekday]: {
        isRest: nextIsRest,
        label: nextLabel,
        exercises: nextExercises,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function addExerciseToDay(
  state: GymTrainingState,
  weekday: WeekdayKey,
  name: string,
  target?: string
): GymTrainingState {
  const cleanName = name.trim().slice(0, 80);
  if (!cleanName) return state;
  const cleanTarget = (target ?? '').trim().slice(0, 40);
  const current = state.split[weekday];
  const existing = cloneExercises(current.exercises);
  const nextExercise: WorkoutExercise = {
    id: makeExerciseId(),
    name: cleanName,
    ...(cleanTarget ? { target: cleanTarget } : {}),
  };

  return {
    ...state,
    presetId: 'custom',
    split: {
      ...state.split,
      [weekday]: {
        isRest: false,
        label: current.isRest ? 'Training Day' : current.label,
        exercises: [...existing, nextExercise],
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function updateExerciseInDay(
  state: GymTrainingState,
  weekday: WeekdayKey,
  exerciseId: string,
  patch: Partial<Pick<WorkoutExercise, 'name' | 'target'>>
): GymTrainingState {
  const current = state.split[weekday];
  const existing = cloneExercises(current.exercises);
  const next = existing.map((item) => {
    if (item.id !== exerciseId) return item;
    const nextName = patch.name !== undefined ? patch.name.slice(0, 80) : item.name;
    const nextTarget = patch.target !== undefined ? patch.target.slice(0, 40) : item.target;
    return {
      ...item,
      name: nextName,
      ...(nextTarget ? { target: nextTarget } : { target: undefined }),
    };
  });

  return {
    ...state,
    presetId: 'custom',
    split: {
      ...state.split,
      [weekday]: {
        ...current,
        exercises: next,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function removeExerciseFromDay(
  state: GymTrainingState,
  weekday: WeekdayKey,
  exerciseId: string
): GymTrainingState {
  const current = state.split[weekday];
  const next = cloneExercises(current.exercises).filter((item) => item.id !== exerciseId);
  return {
    ...state,
    presetId: 'custom',
    split: {
      ...state.split,
      [weekday]: {
        ...current,
        exercises: next,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function reorderExerciseInDay(
  state: GymTrainingState,
  weekday: WeekdayKey,
  exerciseId: string,
  direction: 'up' | 'down'
): GymTrainingState {
  const current = state.split[weekday];
  const list = cloneExercises(current.exercises);
  const idx = list.findIndex((item) => item.id === exerciseId);
  if (idx === -1) return state;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= list.length) return state;
  const tmp = list[idx];
  list[idx] = list[swapIdx];
  list[swapIdx] = tmp;

  return {
    ...state,
    presetId: 'custom',
    split: {
      ...state.split,
      [weekday]: {
        ...current,
        exercises: list,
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
      ...(log.status ? { status: log.status } : {}),
      ...(log.notes !== undefined ? { notes: log.notes.slice(0, 1200) } : {}),
      ...(log.energy ? { energy: log.energy } : {}),
      ...(log.completedExerciseIds && log.completedExerciseIds.length > 0
        ? { completedExerciseIds: Array.from(new Set(log.completedExerciseIds)) }
        : {}),
      ...(log.exerciseWeights && Object.keys(log.exerciseWeights).length > 0
        ? { exerciseWeights: { ...log.exerciseWeights } }
        : {}),
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    ...state,
    logs: nextLogs,
    updatedAt: new Date().toISOString(),
  };
}

export function toggleExerciseCompletion(
  state: GymTrainingState,
  isoDate: string,
  exerciseId: string
): GymTrainingState {
  const existing = state.logs[isoDate];
  const currentSet = new Set(existing?.completedExerciseIds ?? []);
  if (currentSet.has(exerciseId)) {
    currentSet.delete(exerciseId);
  } else {
    currentSet.add(exerciseId);
  }
  const nextIds = Array.from(currentSet);
  const hasAnyData =
    Boolean(existing?.status) ||
    nextIds.length > 0 ||
    Boolean(existing?.notes?.trim()) ||
    Boolean(existing?.exerciseWeights && Object.keys(existing.exerciseWeights).length > 0);

  if (!hasAnyData) {
    return setWorkoutLogForDate(state, isoDate, null);
  }

  return setWorkoutLogForDate(state, isoDate, {
    status: existing?.status,
    notes: existing?.notes,
    energy: existing?.energy,
    completedExerciseIds: nextIds,
    exerciseWeights: existing?.exerciseWeights,
  });
}

export function updateExerciseWeightForDate(
  state: GymTrainingState,
  isoDate: string,
  exerciseId: string,
  weight: string
): GymTrainingState {
  const existing = state.logs[isoDate];
  const nextWeights: Record<string, string> = { ...(existing?.exerciseWeights ?? {}) };
  const clean = weight.slice(0, 48);
  if (clean.trim()) {
    nextWeights[exerciseId] = clean;
  } else {
    delete nextWeights[exerciseId];
  }
  const hasAnyData =
    Boolean(existing?.status) ||
    Boolean(existing?.completedExerciseIds?.length) ||
    Boolean(existing?.notes?.trim()) ||
    Object.keys(nextWeights).length > 0;

  if (!hasAnyData) {
    return setWorkoutLogForDate(state, isoDate, null);
  }

  return setWorkoutLogForDate(state, isoDate, {
    status: existing?.status,
    notes: existing?.notes,
    energy: existing?.energy,
    completedExerciseIds: existing?.completedExerciseIds,
    exerciseWeights: nextWeights,
  });
}

export function getExerciseProgressForDate(
  state: GymTrainingState,
  isoDate: string
): ExerciseProgress {
  const schedule = getScheduledSessionForDate(state, isoDate);
  if (schedule.isRest) return { done: 0, total: 0, pct: 0 };
  const exercises = schedule.exercises ?? [];
  const total = exercises.length;
  if (total === 0) return { done: 0, total: 0, pct: 0 };
  const doneSet = new Set(state.logs[isoDate]?.completedExerciseIds ?? []);
  const done = exercises.filter((item) => doneSet.has(item.id)).length;
  return {
    done,
    total,
    pct: Math.round((done / total) * 100),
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
    shifted[i as WeekdayKey] = cloneDaySchedule(state.split[srcKey]);
  }

  const nextLogs = { ...state.logs };
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromIso) && !nextLogs[fromIso]?.status) {
    nextLogs[fromIso] = {
      ...(nextLogs[fromIso] ?? {}),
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

const SINGLE_WORD_DAY_SUFFIX = new Set([
  'push',
  'pull',
  'legs',
  'upper',
  'lower',
  'chest',
  'back',
  'shoulders',
  'arms',
  'rest',
]);

export function formatSessionLabel(schedule: DaySchedule): string {
  if (schedule.isRest) return 'Scheduled Rest';
  const clean = schedule.label.trim();
  if (!clean) return 'Training Day';
  const lower = clean.toLowerCase();
  if (lower.endsWith('day')) return clean;
  // Preserve multi-word custom titles like "Chest & Shoulders" or "Full Body A" verbatim
  if (SINGLE_WORD_DAY_SUFFIX.has(lower)) return `${clean} Day`;
  return clean;
}
