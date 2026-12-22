import {
  CalendarEntry,
  CalendarEvent,
  Goal,
  Habit,
  Project,
  TaskItem,
} from '../types/forma';
import { addDaysIso, toIsoDate } from './osEngine';

/**
 * Pure local-timezone-safe calendar utilities supporting
 * Day, Week, Month, and Agenda views plus all-day & timed event scheduling.
 */

export function parseIsoDateLocal(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function getStartOfWeekIso(isoDate: string, weekStartsOnMonday = true): string {
  const dt = parseIsoDateLocal(isoDate);
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const offset = weekStartsOnMonday ? (dow === 0 ? -6 : 1 - dow) : -dow;
  return addDaysIso(isoDate, offset);
}

export function getWeekDaysIso(anchorIso: string, weekStartsOnMonday = true): string[] {
  const start = getStartOfWeekIso(anchorIso, weekStartsOnMonday);
  return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
}

export function getMonthGridCells(year: number, monthIndex: number): { isoDate: string; day: number; inMonth: boolean }[] {
  const first = new Date(year, monthIndex, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: { isoDate: string; day: number; inMonth: boolean }[] = [];

  for (let i = 0; i < startOffset; i++) {
    const dt = new Date(year, monthIndex, 1 - (startOffset - i));
    cells.push({ isoDate: toIsoDate(dt), day: dt.getDate(), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthIndex, d);
    cells.push({ isoDate: toIsoDate(dt), day: d, inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const trailing = cells.length - (startOffset + daysInMonth) + 1;
    const dt = new Date(year, monthIndex + 1, trailing);
    cells.push({ isoDate: toIsoDate(dt), day: dt.getDate(), inMonth: false });
  }
  return cells;
}

export function formatTimeRange(startTime?: string, endTime?: string, allDay?: boolean): string {
  if (allDay || (!startTime && !endTime)) return 'All day';
  if (startTime && endTime) return `${startTime} – ${endTime}`;
  return startTime || endTime || 'All day';
}

export function formatWeekdayHeading(isoDate: string): { short: string; dayNum: string; full: string } {
  const dt = parseIsoDateLocal(isoDate);
  return {
    short: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    dayNum: String(dt.getDate()),
    full: dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
  };
}

export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; month: number } {
  const dt = new Date(year, monthIndex + delta, 1);
  return { year: dt.getFullYear(), month: dt.getMonth() };
}

export function buildFullCalendarEntries(params: {
  events: CalendarEvent[];
  tasks: TaskItem[];
  projects: Project[];
  goals: Goal[];
  habits?: Habit[];
  habitRangeDates?: string[];
}): CalendarEntry[] {
  const entries: CalendarEntry[] = [];

  for (const e of params.events) {
    if (!e.date) continue;
    const isAllDay = e.allDay ?? !e.startTime;
    entries.push({
      id: `evt:${e.id}`,
      date: e.date,
      time: isAllDay ? '' : e.startTime || '',
      endTime: isAllDay ? '' : e.endTime || '',
      allDay: isAllDay,
      title: e.title,
      sourceType: 'event',
      sourceId: e.id,
      domain: e.domain,
      meta: e.kind,
    });
  }

  for (const t of params.tasks) {
    if (!t.dueDate) continue;
    entries.push({
      id: `tsk:${t.id}`,
      date: t.dueDate,
      time: t.dueTime || '',
      allDay: !t.dueTime,
      title: t.title,
      sourceType: 'task',
      sourceId: t.id,
      domain: t.domain,
      meta: t.status === 'done' ? 'done' : `${t.priority} priority`,
      completed: t.status === 'done',
    });
  }

  for (const p of params.projects) {
    if (!p.targetDate || p.status === 'completed') continue;
    entries.push({
      id: `prj:${p.id}`,
      date: p.targetDate,
      time: '',
      allDay: true,
      title: p.title,
      sourceType: 'project',
      sourceId: p.id,
      domain: p.domain,
      meta: p.kind === 'course' ? 'course target' : 'project milestone',
    });
  }

  for (const g of params.goals) {
    if (!g.targetDate || g.status === 'achieved') continue;
    entries.push({
      id: `gol:${g.id}`,
      date: g.targetDate,
      time: '',
      allDay: true,
      title: g.title,
      sourceType: 'goal',
      sourceId: g.id,
      domain: g.domain,
      meta: `${g.horizon} goal`,
    });
  }

  if (params.habits && params.habitRangeDates) {
    for (const dateIso of params.habitRangeDates) {
      for (const h of params.habits) {
        if (h.frequency !== 'daily') continue;
        const done = h.completedDates.includes(dateIso);
        entries.push({
          id: `hab:${h.id}:${dateIso}`,
          date: dateIso,
          time: '',
          allDay: true,
          title: h.title,
          sourceType: 'habit',
          sourceId: h.id,
          domain: h.domain,
          meta: done ? 'completed routine' : 'daily routine',
          completed: done,
        });
      }
    }
  }

  return sortCalendarEntries(entries);
}

export function sortCalendarEntries(entries: CalendarEntry[]): CalendarEntry[] {
  const rank = (e: CalendarEntry): number => {
    if (e.sourceType === 'habit') return 3;
    if (e.allDay || !e.time) return 0;
    return 1;
  };
  return [...entries].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    if (a.time !== b.time) return (a.time || '99:99').localeCompare(b.time || '99:99');
    return a.title.localeCompare(b.title);
  });
}

export function getAgendaEntries(
  entries: CalendarEntry[],
  fromIso: string,
  daysAhead = 30
): { date: string; items: CalendarEntry[] }[] {
  const toIso = addDaysIso(fromIso, daysAhead);
  const grouped = new Map<string, CalendarEntry[]>();
  for (const e of entries) {
    if (e.sourceType === 'habit') continue;
    if (e.date < fromIso || e.date > toIso) continue;
    const list = grouped.get(e.date) ?? [];
    list.push(e);
    grouped.set(e.date, list);
  }
  return Array.from(grouped.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => ({ date, items: sortCalendarEntries(items) }));
}
