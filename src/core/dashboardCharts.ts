import type {
  AgencyClient,
  ClientStage,
  FinanceEntry,
  OsCalendarEvent,
  ProjectOrGoal,
  TaskItem,
} from '../types/os';
import { addDaysIso, calculateProjectProgress } from './osEngine';

export interface TaskVelocityPoint {
  isoDate: string;
  shortLabel: string;
  completedCount: number;
  isToday: boolean;
}

export interface TaskVelocitySummary {
  points: TaskVelocityPoint[];
  totalCompleted14d: number;
  doneToday: number;
  openCount: number;
  peakCount: number;
  avgPerDay: number;
}

export interface ActiveProjectPulseItem {
  id: string;
  title: string;
  status: ProjectOrGoal['status'];
  progress: number;
  openTasks: number;
  dueDate: string;
}

export interface PipelineStageBar {
  stage: ClientStage;
  label: string;
  count: number;
  totalValue: number;
  sharePct: number;
}

export interface ClientPipelinePulse {
  stages: PipelineStageBar[];
  totalPipelineClients: number;
  activeRetainers: number;
  monthlyRecurringRevenue: number;
  weightedValue: number;
}

export interface MonthlyCashflowPoint {
  monthKey: string; // YYYY-MM
  shortLabel: string;
  income: number;
  expense: number;
  net: number;
  isCurrentMonth: boolean;
}

export interface MonthlyCashflowSummary {
  points: MonthlyCashflowPoint[];
  currentMonthIncome: number;
  currentMonthExpense: number;
  currentMonthNet: number;
  hasAnyTransactions: boolean;
  maxMagnitude: number;
}

export interface FocusScheduleDayPoint {
  isoDate: string;
  shortDay: string;
  focusMinutes: number;
  eventCount: number;
  isToday: boolean;
}

export interface FocusScheduleSummary {
  points: FocusScheduleDayPoint[];
  totalFocusMinutes7d: number;
  totalEvents7d: number;
  eventsToday: number;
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

function shortMonthLabel(monthKey: string): string {
  const parts = monthKey.split('-').map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return monthKey;
  const d = new Date(parts[0], parts[1] - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'short' });
}

function shiftMonthKey(todayIso: string, deltaMonths: number): string {
  const parts = todayIso.split('-').map(Number);
  const y = Number.isFinite(parts[0]) ? parts[0] : new Date().getFullYear();
  const m = Number.isFinite(parts[1]) ? parts[1] - 1 : new Date().getMonth();
  const d = new Date(y, m + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function extractTaskCompletionIso(task: TaskItem): string | null {
  if (task.status !== 'done') return null;
  if (task.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(task.updatedAt)) {
    return task.updatedAt.slice(0, 10);
  }
  if (task.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) {
    return task.dueDate;
  }
  return null;
}

/**
 * Calculates a 14-day completed-task velocity series strictly from real task records.
 */
export function buildTaskVelocity14d(tasks: TaskItem[], todayIso: string): TaskVelocitySummary {
  const counts = new Map<string, number>();
  let openCount = 0;

  for (const t of tasks) {
    if (t.status !== 'done') {
      openCount += 1;
      continue;
    }
    const iso = extractTaskCompletionIso(t);
    if (iso) counts.set(iso, (counts.get(iso) ?? 0) + 1);
  }

  const points: TaskVelocityPoint[] = [];
  let totalCompleted14d = 0;
  let peakCount = 0;

  for (let offset = 13; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    const completedCount = counts.get(isoDate) ?? 0;
    totalCompleted14d += completedCount;
    if (completedCount > peakCount) peakCount = completedCount;
    points.push({
      isoDate,
      shortLabel: shortDateLabel(isoDate),
      completedCount,
      isToday: offset === 0,
    });
  }

  return {
    points,
    totalCompleted14d,
    doneToday: counts.get(todayIso) ?? 0,
    openCount,
    peakCount,
    avgPerDay: Math.round((totalCompleted14d / 14) * 10) / 10,
  };
}

/**
 * Returns top active projects ordered by in-progress status and soonest due date.
 */
export function buildActiveProjectsPulse(
  projects: ProjectOrGoal[],
  tasks: TaskItem[],
  limit = 3
): ActiveProjectPulseItem[] {
  return projects
    .filter((p) => p.status !== 'completed' && p.status !== 'on_hold')
    .slice()
    .sort((a, b) => {
      if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
      if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    })
    .slice(0, Math.max(1, limit))
    .map((p) => {
      const progress = calculateProjectProgress(p, tasks) ?? 0;
      const openTasks = tasks.filter((t) => t.projectId === p.id && t.status !== 'done').length;
      return {
        id: p.id,
        title: p.title,
        status: p.status,
        progress: Math.min(100, Math.max(0, Math.round(progress))),
        openTasks,
        dueDate: p.dueDate,
      };
    });
}

const PIPELINE_STAGE_ORDER: Array<{ stage: ClientStage; label: string }> = [
  { stage: 'lead', label: 'Lead' },
  { stage: 'discovery', label: 'Discovery' },
  { stage: 'proposal', label: 'Proposal' },
  { stage: 'active', label: 'Active' },
];

/**
 * Summarizes live client pipeline stages and recurring monthly value.
 */
export function buildClientPipelineStages(clients: AgencyClient[]): ClientPipelinePulse {
  const byStage = new Map<ClientStage, { count: number; value: number }>();
  for (const s of PIPELINE_STAGE_ORDER) {
    byStage.set(s.stage, { count: 0, value: 0 });
  }

  let activeRetainers = 0;
  let monthlyRecurringRevenue = 0;
  let weightedValue = 0;

  for (const c of clients) {
    const val = Number.isFinite(c.monthlyValue) ? Math.max(0, c.monthlyValue) : 0;
    const bucket = byStage.get(c.stage);
    if (bucket) {
      bucket.count += 1;
      bucket.value += val;
    }
    if (c.stage === 'active') {
      activeRetainers += 1;
      monthlyRecurringRevenue += val;
      weightedValue += val;
    } else if (c.stage === 'proposal') {
      weightedValue += val * 0.55;
    } else if (c.stage === 'discovery') {
      weightedValue += val * 0.25;
    } else if (c.stage === 'lead') {
      weightedValue += val * 0.1;
    }
  }

  const totalPipelineClients = PIPELINE_STAGE_ORDER.reduce(
    (sum, s) => sum + (byStage.get(s.stage)?.count ?? 0),
    0
  );
  const maxStageCount = Math.max(
    1,
    ...PIPELINE_STAGE_ORDER.map((s) => byStage.get(s.stage)?.count ?? 0)
  );

  const stages: PipelineStageBar[] = PIPELINE_STAGE_ORDER.map(({ stage, label }) => {
    const b = byStage.get(stage) ?? { count: 0, value: 0 };
    return {
      stage,
      label,
      count: b.count,
      totalValue: Math.round(b.value),
      sharePct: b.count > 0 ? Math.round((b.count / maxStageCount) * 100) : 0,
    };
  });

  return {
    stages,
    totalPipelineClients,
    activeRetainers,
    monthlyRecurringRevenue: Math.round(monthlyRecurringRevenue),
    weightedValue: Math.round(weightedValue),
  };
}

/**
 * Computes a trailing N-month income, expense, and net cashflow series from real transactions.
 */
export function buildMonthlyCashflowSeries(
  finance: FinanceEntry[],
  todayIso: string,
  monthsBack = 6
): MonthlyCashflowSummary {
  const safeMonths = Math.max(2, Math.min(12, Math.round(monthsBack)));
  const buckets = new Map<string, { income: number; expense: number }>();
  const currentMonthKey = shiftMonthKey(todayIso, 0);

  for (let i = safeMonths - 1; i >= 0; i -= 1) {
    buckets.set(shiftMonthKey(todayIso, -i), { income: 0, expense: 0 });
  }

  let hasAnyTransactions = false;
  for (const entry of finance) {
    if (entry.entryType !== 'transaction') continue;
    const monthKey = (entry.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    const bucket = buckets.get(monthKey);
    if (!bucket) continue;
    const amt = Number.isFinite(entry.amount) ? Math.max(0, entry.amount) : 0;
    if (entry.txType === 'income') {
      bucket.income += amt;
      hasAnyTransactions = true;
    } else if (entry.txType === 'expense') {
      bucket.expense += amt;
      hasAnyTransactions = true;
    }
  }

  const points: MonthlyCashflowPoint[] = [];
  let maxMagnitude = 0;

  for (let i = safeMonths - 1; i >= 0; i -= 1) {
    const monthKey = shiftMonthKey(todayIso, -i);
    const b = buckets.get(monthKey) ?? { income: 0, expense: 0 };
    const net = b.income - b.expense;
    maxMagnitude = Math.max(maxMagnitude, b.income, b.expense, Math.abs(net));
    points.push({
      monthKey,
      shortLabel: shortMonthLabel(monthKey),
      income: Math.round(b.income),
      expense: Math.round(b.expense),
      net: Math.round(net),
      isCurrentMonth: monthKey === currentMonthKey,
    });
  }

  const curr = points[points.length - 1] ?? { income: 0, expense: 0, net: 0 };
  return {
    points,
    currentMonthIncome: curr.income,
    currentMonthExpense: curr.expense,
    currentMonthNet: curr.net,
    hasAnyTransactions,
    maxMagnitude: Math.max(1, maxMagnitude),
  };
}

/**
 * Combines 7-day real focus session minutes and scheduled calendar event counts.
 */
export function buildFocusSchedulePulse7d(
  focusHistory: Record<string, number>,
  events: OsCalendarEvent[],
  todayIso: string
): FocusScheduleSummary {
  const eventCounts = new Map<string, number>();
  for (const ev of events) {
    if (!ev.date || !/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) continue;
    eventCounts.set(ev.date, (eventCounts.get(ev.date) ?? 0) + 1);
  }

  const points: FocusScheduleDayPoint[] = [];
  let totalFocusMinutes7d = 0;
  let totalEvents7d = 0;

  for (let offset = 6; offset >= 0; offset -= 1) {
    const isoDate = addDaysIso(todayIso, -offset);
    const rawMins = focusHistory[isoDate];
    const focusMinutes = Number.isFinite(rawMins) && rawMins > 0 ? Math.round(rawMins) : 0;
    const eventCount = eventCounts.get(isoDate) ?? 0;
    totalFocusMinutes7d += focusMinutes;
    totalEvents7d += eventCount;
    points.push({
      isoDate,
      shortDay: shortWeekdayLabel(isoDate),
      focusMinutes,
      eventCount,
      isToday: offset === 0,
    });
  }

  return {
    points,
    totalFocusMinutes7d,
    totalEvents7d,
    eventsToday: eventCounts.get(todayIso) ?? 0,
  };
}

export interface FocusShieldEvaluation {
  active: boolean;
  level: 'clear' | 'caution' | 'overload';
  headline: string;
  detail: string;
  scheduledHours: number;
  overdueCount: number;
}

function parseMinutesFromClock(clock?: string): number | null {
  if (!clock || !/^\d{1,2}:\d{2}$/.test(clock.trim())) return null;
  const [h, m] = clock.trim().split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Evaluates live schedule load, overdue carryover debt, and training collisions
 * to warn users before burnout or overbooking sets in.
 */
export function evaluateFocusShield(input: {
  events: OsCalendarEvent[];
  tasks: TaskItem[];
  heavyGymLabelToday?: string | null;
  todayIso: string;
}): FocusShieldEvaluation {
  const { events, tasks, heavyGymLabelToday, todayIso } = input;
  let scheduledMinutes = 0;

  for (const ev of events) {
    if (ev.date !== todayIso || ev.allDay) continue;
    const start = parseMinutesFromClock(ev.startTime);
    const end = parseMinutesFromClock(ev.endTime);
    if (start !== null && end !== null && end > start) {
      scheduledMinutes += Math.min(720, end - start);
    } else {
      scheduledMinutes += 45;
    }
  }

  const scheduledHours = Math.round((scheduledMinutes / 60) * 10) / 10;
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'done' && t.dueDate && t.dueDate < todayIso
  );
  const overdueHighCount = overdueTasks.filter(
    (t) => t.priority === 'now' || t.priority === 'high'
  ).length;
  const overdueCount = overdueTasks.length;

  const heavyDayCollision = Boolean(heavyGymLabelToday) && scheduledHours >= 4.5;
  const isOverload = scheduledHours >= 6 || overdueHighCount >= 3 || (heavyDayCollision && overdueCount >= 2);
  const isCaution = !isOverload && (scheduledHours >= 4.5 || overdueCount >= 4 || heavyDayCollision);

  if (isOverload) {
    const reasons: string[] = [];
    if (scheduledHours >= 6) reasons.push(`${scheduledHours}h timed load`);
    if (overdueHighCount >= 3) reasons.push(`${overdueHighCount} overdue priorities`);
    if (heavyDayCollision && heavyGymLabelToday) reasons.push(`${heavyGymLabelToday} recovery collision`);
    return {
      active: true,
      level: 'overload',
      headline: `Focus Shield · Overbooking risk (${reasons.join(' · ')})`,
      detail: 'Protect 1 deep block and defer the rest cleanly before energy crashes.',
      scheduledHours,
      overdueCount,
    };
  }

  if (isCaution) {
    const reasons: string[] = [];
    if (scheduledHours >= 4.5) reasons.push(`${scheduledHours}h scheduled`);
    if (overdueCount >= 4) reasons.push(`${overdueCount} carried over`);
    if (heavyDayCollision && heavyGymLabelToday) reasons.push(`${heavyGymLabelToday} day`);
    return {
      active: true,
      level: 'caution',
      headline: `Focus Shield · Tight capacity (${reasons.join(' · ')})`,
      detail: 'Leave a 30m buffer between blocks to keep execution steady.',
      scheduledHours,
      overdueCount,
    };
  }

  return {
    active: false,
    level: 'clear',
    headline: 'Focus Shield · Protected',
    detail: scheduledHours > 0 ? `${scheduledHours}h scheduled with breathing room.` : 'Open deep-work capacity today.',
    scheduledHours,
    overdueCount,
  };
}

export interface CashflowForecast90d {
  projected90dNet: number;
  monthlyAvgExpense: number;
  monthlyRecurringIncome: number;
  runwayHint: string;
}

/**
 * Projects 90-day net cashflow from active client retainers plus trailing 3-month expense averages.
 */
export function buildCashflowForecast90d(
  finance: FinanceEntry[],
  clients: AgencyClient[],
  todayIso: string
): CashflowForecast90d {
  const trailing = buildMonthlyCashflowSeries(finance, todayIso, 3);
  const activeMonths = trailing.points.filter((p) => p.income > 0 || p.expense > 0);
  const divisor = Math.max(1, activeMonths.length);

  const avgTxIncome = activeMonths.reduce((sum, p) => sum + p.income, 0) / divisor;
  const monthlyAvgExpense = Math.round(
    activeMonths.reduce((sum, p) => sum + p.expense, 0) / divisor
  );

  const activeRetainerMrr = clients
    .filter((c) => c.stage === 'active' && Number.isFinite(c.monthlyValue))
    .reduce((sum, c) => sum + Math.max(0, c.monthlyValue), 0);

  const monthlyRecurringIncome = Math.round(
    activeRetainerMrr > 0 ? Math.max(activeRetainerMrr, avgTxIncome) : avgTxIncome
  );
  const monthlyNet = monthlyRecurringIncome - monthlyAvgExpense;
  const projected90dNet = Math.round(monthlyNet * 3);

  const runwayHint =
    monthlyRecurringIncome === 0 && monthlyAvgExpense === 0
      ? 'Log entries or retainers to unlock forecast'
      : projected90dNet >= 0
      ? `+$${Math.round(monthlyNet).toLocaleString('en-US')}/mo pace`
      : `-$${Math.round(Math.abs(monthlyNet)).toLocaleString('en-US')}/mo burn`;

  return {
    projected90dNet,
    monthlyAvgExpense,
    monthlyRecurringIncome,
    runwayHint,
  };
}

