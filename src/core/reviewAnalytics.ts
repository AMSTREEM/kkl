import { HabitItem, OsCalendarEvent } from '../types/os';
import { addDaysIso } from './osEngine';

export interface HabitHeatmapCell {
  isoDate: string;
  label: string;
  doneCount: number;
  totalHabits: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface WeeklyFocusPoint {
  isoDate: string;
  label: string;
  focusMinutes: number;
  scheduledMinutes: number;
  focusHours: number;
  scheduledHours: number;
  totalHours: number;
}

export interface GuidedReflectionPrompts {
  biggestWin: string;
  whatSlipped: string;
  nextOneThing: string;
}

export const FOCUS_HISTORY_STORAGE_PREFIX = 'forma_focus_history_v1:';

export function getFocusHistoryStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${FOCUS_HISTORY_STORAGE_PREFIX}${safe}`;
}

export function readFocusHistoryMap(uid: string): Record<string, number> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(getFocusHistoryStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
        out[key] = Math.round(val);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordFocusMinutesForDate(uid: string, dateIso: string, minutesToAdd: number): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !Number.isFinite(minutesToAdd) || minutesToAdd <= 0) return;
  try {
    const current = readFocusHistoryMap(uid);
    current[dateIso] = (current[dateIso] || 0) + Math.max(1, Math.round(minutesToAdd));
    // Prune to most recent 45 dates
    const cutoff = addDaysIso(dateIso, -45);
    for (const key of Object.keys(current)) {
      if (key < cutoff) delete current[key];
    }
    window.localStorage.setItem(getFocusHistoryStorageKey(uid), JSON.stringify(current));
  } catch {
    // ignore quota errors
  }
}

function shortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function shortWeekdayLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate.slice(5);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { weekday: 'short' });
}

export function build30DayHabitHeatmap(habits: HabitItem[], todayIso: string): HabitHeatmapCell[] {
  const goodHabits = habits.filter((h) => h.polarity !== 'bad');
  const totalHabits = goodHabits.length;
  const completedSets = goodHabits.map((h) => new Set(h.completedDates ?? []));
  const cells: HabitHeatmapCell[] = [];

  for (let offset = 29; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    let doneCount = 0;
    for (const set of completedSets) {
      if (set.has(isoDate)) doneCount += 1;
    }
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (doneCount > 0 && totalHabits > 0) {
      const ratio = doneCount / totalHabits;
      if (ratio >= 1) level = 4;
      else if (ratio >= 0.67) level = 3;
      else if (ratio >= 0.34) level = 2;
      else level = 1;
    }
    cells.push({
      isoDate,
      label: shortDateLabel(isoDate),
      doneCount,
      totalHabits,
      level,
    });
  }
  return cells;
}

function parseMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function buildWeeklyFocusSeries(
  focusHistory: Record<string, number>,
  events: OsCalendarEvent[],
  todayIso: string
): WeeklyFocusPoint[] {
  const scheduledByDay = new Map<string, number>();

  for (const evt of events) {
    if (evt.allDay || evt.kind === 'deadline') continue;
    const start = parseMinutes(evt.startTime);
    const end = parseMinutes(evt.endTime);
    if (start === null || end === null || end <= start) continue;
    scheduledByDay.set(evt.date, (scheduledByDay.get(evt.date) || 0) + (end - start));
  }

  const out: WeeklyFocusPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    const focusMinutes = Math.max(0, Math.round(focusHistory[isoDate] || 0));
    const scheduledMinutes = Math.max(0, Math.round(scheduledByDay.get(isoDate) || 0));
    const focusHours = Number((focusMinutes / 60).toFixed(2));
    const scheduledHours = Number((scheduledMinutes / 60).toFixed(2));
    out.push({
      isoDate,
      label: shortWeekdayLabel(isoDate),
      focusMinutes,
      scheduledMinutes,
      focusHours,
      scheduledHours,
      totalHours: Number(((focusMinutes + scheduledMinutes) / 60).toFixed(2)),
    });
  }
  return out;
}

const WIN_HEADING = "## Biggest Win";
const SLIPPED_HEADING = "## What Slipped";
const NEXT_HEADING = "## Next Week's One Thing";

export function parseWeeklyReflectionPrompts(raw: string): GuidedReflectionPrompts {
  const text = typeof raw === 'string' ? raw : '';
  if (!text.trim()) {
    return { biggestWin: '', whatSlipped: '', nextOneThing: '' };
  }

  const hasMarkers =
    text.includes(WIN_HEADING) || text.includes(SLIPPED_HEADING) || text.includes(NEXT_HEADING);

  if (!hasMarkers) {
    return { biggestWin: text.trim(), whatSlipped: '', nextOneThing: '' };
  }

  const sectionMap: GuidedReflectionPrompts = {
    biggestWin: '',
    whatSlipped: '',
    nextOneThing: '',
  };

  const parts = text.split(/^(## [^\n]+)$/m);
  let activeKey: keyof GuidedReflectionPrompts | null = null;

  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed === WIN_HEADING) activeKey = 'biggestWin';
    else if (trimmed === SLIPPED_HEADING) activeKey = 'whatSlipped';
    else if (trimmed === NEXT_HEADING) activeKey = 'nextOneThing';
    else if (activeKey) {
      sectionMap[activeKey] = trimmed;
      activeKey = null;
    }
  }

  return sectionMap;
}

export function formatWeeklyReflectionPrompts(prompts: GuidedReflectionPrompts): string {
  const win = prompts.biggestWin.trim();
  const slipped = prompts.whatSlipped.trim();
  const next = prompts.nextOneThing.trim();

  if (!win && !slipped && !next) return '';

  return [
    `${WIN_HEADING}\n${win}`,
    `${SLIPPED_HEADING}\n${slipped}`,
    `${NEXT_HEADING}\n${next}`,
  ].join('\n\n');
}

export function isWeekendDate(date: Date = new Date()): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}
