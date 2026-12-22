import { CalendarEvent, Folio, Goal, Habit, LifeDomain, Project, TaskItem } from '../types/forma';
import { addDaysIso, computeHabitStreak, toLocalIsoDate } from './osEngine';

export { computeHabitStreak };
export const toIsoDate = toLocalIsoDate;

export function formatShortDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const dt = new Date(`${isoDate}T12:00:00`);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function computeProjectProgress(projectId: string, tasks: TaskItem[]) {
  const linked = tasks.filter((t) => t.projectId === projectId);
  const total = linked.length;
  const done = linked.filter((t) => t.status === 'done').length;
  return { total, done, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

const DOMAIN_META: { domain: LifeDomain; label: string }[] = [
  { domain: 'thinking', label: 'Thinking' },
  { domain: 'learning', label: 'Learning' },
  { domain: 'creating', label: 'Creating' },
  { domain: 'organising', label: 'Organising' },
  { domain: 'developing', label: 'Developing' },
];

export function computeDomainBalance(input: {
  folios: Folio[];
  projects: Project[];
  goals: Goal[];
  tasks: TaskItem[];
  habits: Habit[];
  events: CalendarEvent[];
}) {
  const raw = DOMAIN_META.map((d) => {
    const items =
      input.folios.filter((f) => !f.isTrashed && f.domain === d.domain).length +
      input.projects.filter((p) => p.domain === d.domain).length +
      input.goals.filter((g) => g.domain === d.domain).length +
      input.tasks.filter((t) => t.domain === d.domain).length +
      input.habits.filter((h) => h.domain === d.domain).length +
      input.events.filter((e) => e.domain === d.domain).length;
    return { ...d, items };
  });
  const max = Math.max(1, ...raw.map((r) => r.items));
  return raw.map((r) => ({ ...r, weight: Math.round((r.items / max) * 100) }));
}

export function computeUnifiedRhythm(
  folios: Folio[],
  habits: Habit[],
  tasks: TaskItem[],
  days = 130,
  todayIso: string = toLocalIsoDate()
) {
  const counts = new Map<string, number>();
  for (const f of folios) {
    if (f.isTrashed) continue;
    const d = (f.updatedAt || '').slice(0, 10);
    if (d) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  for (const h of habits) {
    for (const d of h.completedDates) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  for (const t of tasks) {
    if (t.status === 'done' && t.dueDate) counts.set(t.dueDate, (counts.get(t.dueDate) ?? 0) + 1);
  }

  return Array.from({ length: days }, (_, idx) => {
    const isoDate = addDaysIso(todayIso, -(days - 1 - idx));
    const count = counts.get(isoDate) ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
    return { isoDate, label: formatShortDate(isoDate), count, level };
  });
}
