import {
  AgencyClient,
  CurrencyCode,
  FinanceEntry,
  GpaScale,
  HabitItem,
  LifeArea,
  OptionalModuleId,
  OsCalendarEvent,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  TaskRecurrence,
} from '../types/os';

export const OPTIONAL_MODULE_IDS: OptionalModuleId[] = ['academics', 'agency', 'finance'];
export const DEFAULT_ENABLED_MODULES: OptionalModuleId[] = ['academics', 'agency', 'finance'];

export function normalizeEnabledModules(raw?: unknown): OptionalModuleId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_ENABLED_MODULES];
  const valid = new Set<OptionalModuleId>();
  for (const item of raw) {
    if (item === 'academics' || item === 'agency' || item === 'finance') valid.add(item);
  }
  return OPTIONAL_MODULE_IDS.filter((id) => valid.has(id));
}

export function isModuleEnabled(
  enabledModules: OptionalModuleId[] | undefined,
  moduleId: OptionalModuleId
): boolean {
  if (!enabledModules) return true;
  return enabledModules.includes(moduleId);
}

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  rateFromUsd: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', rateFromUsd: 1 },
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', rateFromUsd: 1550 },
  { code: 'GBP', symbol: '£', name: 'British Pound', rateFromUsd: 0.79 },
  { code: 'EUR', symbol: '€', name: 'Euro', rateFromUsd: 0.92 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', rateFromUsd: 1.38 },
  { code: 'GHS', symbol: '₵', name: 'Ghanaian Cedi', rateFromUsd: 15.5 },
  { code: 'KES', symbol: 'KSh ', name: 'Kenyan Shilling', rateFromUsd: 129 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', rateFromUsd: 18.1 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', rateFromUsd: 84.5 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rateFromUsd: 151 },
];

export function getCurrencyMeta(code?: CurrencyCode): CurrencyMeta {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

export function formatCurrency(
  amount: number,
  code: CurrencyCode = 'USD',
  options?: { compact?: boolean; signed?: boolean }
): string {
  const meta = getCurrencyMeta(code);
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safeVal);
  const prefix = safeVal < 0 ? '-' : options?.signed && safeVal > 0 ? '+' : '';
  if (options?.compact) {
    if (abs >= 1_000_000) return `${prefix}${meta.symbol}${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${prefix}${meta.symbol}${(abs / 1_000).toFixed(1)}k`;
  }
  return `${prefix}${meta.symbol}${Math.round(abs).toLocaleString('en-US')}`;
}

export function convertCurrencyAmount(
  amount: number,
  from: CurrencyCode = 'USD',
  to: CurrencyCode = 'USD'
): number {
  if (from === to || !Number.isFinite(amount)) return amount;
  const fromRate = getCurrencyMeta(from).rateFromUsd;
  const toRate = getCurrencyMeta(to).rateFromUsd;
  return Math.round((amount / fromRate) * toRate);
}

/**
 * Always converts from the stored original amount & currency to prevent repeated-switch rounding drift.
 */
export function resolveDisplayedAmount(
  currentAmount: number,
  originalAmount: number | undefined,
  originalCurrencyCode: CurrencyCode | undefined,
  targetCurrency: CurrencyCode
): number {
  if (originalAmount !== undefined && originalCurrencyCode) {
    return convertCurrencyAmount(originalAmount, originalCurrencyCode, targetCurrency);
  }
  return currentAmount;
}

export const LIFE_AREAS: LifeArea[] = [
  {
    id: 'personal_dev',
    name: 'Personal Development',
    domain: 'life',
    description: 'Habits, routines, character arc, reading & journaling',
    subfolders: ['Habits & Rituals', 'Goals', 'Daily Journal', 'Books & Courses'],
  },
  {
    id: 'business_agency',
    name: 'Business & Agency',
    domain: 'agency',
    description: 'Client pipeline, retainers, deliverables & outreach',
    subfolders: ['Client CRM', 'Deliverables', 'Marketing & Content', 'Admin & SOPs'],
  },
  {
    id: 'studies',
    name: 'Academics',
    domain: 'student',
    description: 'Semester courses, exams, assignments, GPA & study blocks',
    subfolders: ['Courses', 'Assignments', 'Exams', 'Study Notes'],
  },
  {
    id: 'health_fitness',
    name: 'Gym & Training',
    domain: 'life',
    description: 'Workout splits, strength training, cardio & recovery',
    subfolders: ['Workouts', 'Splits', 'PRs & Lifts', 'Recovery'],
  },
  {
    id: 'finances',
    name: 'Finances',
    domain: 'life',
    description: 'Accounts, income, expenses & recurring subscriptions',
    subfolders: ['Income', 'Expenses', 'Accounts', 'Subscriptions'],
  },
  {
    id: 'relationships',
    name: 'Relationships',
    domain: 'life',
    description: 'Mentors, peers, family check-ins & follow-ups',
    subfolders: ['Meetings', 'Contacts', 'Follow-ups'],
  },
  {
    id: 'environment',
    name: 'Environment & Craft',
    domain: 'life',
    description: 'Workspace, creative side projects & personal systems',
    subfolders: ['Workspace', 'Personal Projects', 'Wishlists', 'Media Log'],
  },
  {
    id: 'knowledge',
    name: 'Knowledge & Vault',
    domain: 'life',
    description: 'Notes, links, research, quotes & reusable references',
    subfolders: ['Notes', 'Links', 'Resonance', 'Archive'],
  },
];

export const WEEKLY_RESET_STEPS = [
  {
    id: 'reset_inbox',
    title: 'Clear & triage Capture Inbox',
    detail: 'Route incoming notes, ideas, and links into Tasks, Projects, or Knowledge Vault.',
  },
  {
    id: 'reset_tasks',
    title: 'Balance tasks & deadlines',
    detail: 'Reschedule overdue items and mark non-negotiable “Now” priorities for the week.',
  },
  {
    id: 'reset_student',
    title: 'Audit courses & exams',
    detail: 'Review upcoming exams, assignments, and update course grade trackers.',
  },
  {
    id: 'reset_agency',
    title: 'Review client pipeline & outreach',
    detail: 'Follow up with warm leads, update proposals, and advance deliverables.',
  },
  {
    id: 'reset_finance',
    title: 'Reconcile ledger & subscriptions',
    detail: 'Log recent transactions, verify balances, and review recurring costs.',
  },
  {
    id: 'reset_habits',
    title: 'Reflect on routines & consistency',
    detail: 'Inspect habit friction across the matrix and record a short weekly reflection.',
  },
];

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const toIsoDate = toLocalIsoDate;

export function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  return toLocalIsoDate(new Date(y, (m || 1) - 1, (d || 1) + offsetDays));
}

export function getMonthDaysIso(year: number, monthIndexZeroBased: number): string[] {
  const days = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  const mm = String(monthIndexZeroBased + 1).padStart(2, '0');
  return Array.from({ length: days }, (_, i) => `${year}-${mm}-${String(i + 1).padStart(2, '0')}`);
}

export function computeHabitStreak(completedDates: string[] | undefined, anchorIso: string): number {
  const set = new Set(Array.isArray(completedDates) ? completedDates : []);
  let streak = 0;
  let cursor = set.has(anchorIso) ? anchorIso : addDaysIso(anchorIso, -1);
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }
  return streak;
}

export interface DailyProgressSummary {
  tasksTotalToday: number;
  tasksCompletedToday: number;
  habitsTotal: number;
  habitsCompletedToday: number;
  overallPercent: number;
}

export function calculateDailyProgress(
  tasks: TaskItem[],
  habits: HabitItem[],
  todayIso: string
): DailyProgressSummary {
  const todayTasks = tasks.filter(
    (t) => t.dueDate === todayIso || (t.status !== 'done' && t.priority === 'now')
  );
  const tasksTotalToday = todayTasks.length;
  const tasksCompletedToday = todayTasks.filter((t) => t.status === 'done').length;
  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const habitsTotal = goodHabits.length;
  const habitsCompletedToday = goodHabits.filter((h) => (h.completedDates ?? []).includes(todayIso)).length;
  const total = tasksTotalToday + habitsTotal;
  const done = tasksCompletedToday + habitsCompletedToday;
  return {
    tasksTotalToday,
    tasksCompletedToday,
    habitsTotal,
    habitsCompletedToday,
    overallPercent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

export interface HabitBehaviorRecord {
  habitId: string;
  title: string;
  category: string;
  completed: number;
  missed: number;
  unknown: number;
  classified: number;
  completionRate: number | null;
  recentRate: number | null;
  previousRate: number | null;
  trendDelta: number | null;
}

export interface HabitBehaviorInsights {
  records: HabitBehaviorRecord[];
  mostConsistent: HabitBehaviorRecord | null;
  needsAttention: HabitBehaviorRecord | null;
  improving: HabitBehaviorRecord | null;
  declining: HabitBehaviorRecord | null;
  sampleDays: number;
}

/**
 * Rolling habit consistency tracker: unknown dates are never silently counted as misses.
 */
export function calculateHabitBehaviorInsights(
  habits: HabitItem[],
  anchorIso: string,
  sampleDays = 28
): HabitBehaviorInsights {
  const safeDays = Math.max(2, Math.min(180, Math.floor(sampleDays)));
  const midpoint = Math.floor(safeDays / 2);
  const records: HabitBehaviorRecord[] = [];

  for (const habit of habits) {
    if (habit.polarity !== 'good' || !habit.scheduleDays?.length || !habit.trackingStartDate) {
      continue;
    }
    const done = new Set(habit.completedDates);
    const missedSet = new Set(habit.missedDates ?? []);
    let completed = 0;
    let missed = 0;
    let unknown = 0;
    let rDone = 0;
    let rMiss = 0;
    let pDone = 0;
    let pMiss = 0;

    for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
      const iso = addDaysIso(anchorIso, -offset);
      if (iso < habit.trackingStartDate) continue;
      const weekday = new Date(iso + 'T12:00:00').getDay();
      if (!habit.scheduleDays.includes(weekday)) continue;
      const isRecent = offset < midpoint;
      if (done.has(iso)) {
        completed += 1;
        if (isRecent) rDone += 1;
        else pDone += 1;
      } else if (missedSet.has(iso)) {
        missed += 1;
        if (isRecent) rMiss += 1;
        else pMiss += 1;
      } else {
        unknown += 1;
      }
    }

    const classified = completed + missed;
    const recentRate = rDone + rMiss >= 2 ? Math.round((rDone / (rDone + rMiss)) * 100) : null;
    const previousRate = pDone + pMiss >= 2 ? Math.round((pDone / (pDone + pMiss)) * 100) : null;
    records.push({
      habitId: habit.id,
      title: habit.title,
      category: habit.category,
      completed,
      missed,
      unknown,
      classified,
      completionRate: classified === 0 ? null : Math.round((completed / classified) * 100),
      recentRate,
      previousRate,
      trendDelta: recentRate === null || previousRate === null ? null : recentRate - previousRate,
    });
  }

  const ranked = records.filter((r) => r.classified >= 3 && r.completionRate !== null);
  const byRate = [...ranked].sort((a, b) => (b.completionRate ?? 0) - (a.completionRate ?? 0));
  const trends = ranked.filter((r) => r.trendDelta !== null);
  const improving =
    [...trends].filter((r) => (r.trendDelta ?? 0) > 0).sort((a, b) => (b.trendDelta ?? 0) - (a.trendDelta ?? 0))[0] ??
    null;
  const declining =
    [...trends].filter((r) => (r.trendDelta ?? 0) < 0).sort((a, b) => (a.trendDelta ?? 0) - (b.trendDelta ?? 0))[0] ??
    null;

  const mostConsistent = byRate[0] ?? null;
  const needsAttention =
    byRate.length > 1
      ? [...byRate]
          .reverse()
          .find((r) => r.habitId !== mostConsistent?.habitId && (r.completionRate ?? 100) < 100) ?? null
      : mostConsistent && (mostConsistent.completionRate ?? 100) < 80
      ? mostConsistent
      : null;

  return {
    records: records.sort((a, b) => b.classified - a.classified || a.title.localeCompare(b.title)),
    mostConsistent,
    needsAttention,
    improving,
    declining,
    sampleDays: safeDays,
  };
}

export interface GpaSummary {
  gpa: number;
  totalCredits: number;
  standingLabel: string;
}

export function calculateGPA(courses: StudentCourse[], scale: GpaScale): GpaSummary {
  if (courses.length === 0) return { gpa: 0, totalCredits: 0, standingLabel: 'No courses' };
  let weighted = 0;
  let totalCredits = 0;
  for (const c of courses) {
    const cr = Math.max(0, c.credits);
    weighted += c.gradePoints * cr;
    totalCredits += cr;
  }
  if (totalCredits === 0) return { gpa: 0, totalCredits: 0, standingLabel: 'No credits' };
  const gpa = Number((weighted / totalCredits).toFixed(2));
  let standingLabel = 'Good Standing';
  if (scale === '4.0') {
    if (gpa >= 3.7) standingLabel = "Dean's List";
    else if (gpa >= 3.3) standingLabel = 'High Merit';
    else if (gpa < 2.0) standingLabel = 'Focus Needed';
  } else {
    if (gpa <= 1.45) standingLabel = 'University Scholar';
    else if (gpa <= 1.75) standingLabel = "Dean's List";
    else if (gpa > 3.0) standingLabel = 'Focus Needed';
  }
  return { gpa, totalCredits, standingLabel };
}

export interface FinanceSummary {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyNet: number;
  monthlySubscriptions: number;
  expenseByCategory: { category: string; amount: number; percent: number }[];
  incomeByCategory: { category: string; amount: number; percent: number }[];
}

export function calculateFinanceSummary(
  entries: FinanceEntry[],
  monthPrefix: string
): FinanceSummary {
  const accounts = entries.filter((e) => e.entryType === 'account');
  const transactions = entries.filter((e) => e.entryType === 'transaction');
  const subscriptions = entries.filter((e) => e.entryType === 'subscription');

  const startingBalance = accounts.reduce((acc, item) => acc + item.amount, 0);
  let monthlyIncome = 0;
  let monthlyExpense = 0;
  let delta = 0;
  const expCat = new Map<string, number>();
  const incCat = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.txType === 'income') {
      delta += tx.amount;
      if (tx.date.startsWith(monthPrefix)) {
        monthlyIncome += tx.amount;
        incCat.set(tx.category, (incCat.get(tx.category) ?? 0) + tx.amount);
      }
    } else if (tx.txType === 'expense') {
      delta -= tx.amount;
      if (tx.date.startsWith(monthPrefix)) {
        monthlyExpense += tx.amount;
        expCat.set(tx.category, (expCat.get(tx.category) ?? 0) + tx.amount);
      }
    }
  }

  const monthlySubscriptions = subscriptions.reduce(
    (sum, sub) => sum + (sub.cadence === 'yearly' ? sub.amount / 12 : sub.amount),
    0
  );

  const build = (map: Map<string, number>, total: number) =>
    Array.from(map.entries())
      .map(([category, amount]) => ({
        category,
        amount: Math.round(amount * 100) / 100,
        percent: total <= 0 ? 0 : Math.round((amount / total) * 100),
      }))
      .sort((a, b) => b.amount - a.amount);

  return {
    totalBalance: Math.round((startingBalance + delta) * 100) / 100,
    monthlyIncome: Math.round(monthlyIncome * 100) / 100,
    monthlyExpense: Math.round(monthlyExpense * 100) / 100,
    monthlyNet: Math.round((monthlyIncome - monthlyExpense) * 100) / 100,
    monthlySubscriptions: Math.round(monthlySubscriptions * 100) / 100,
    expenseByCategory: build(expCat, monthlyExpense),
    incomeByCategory: build(incCat, monthlyIncome),
  };
}

export function getProjectActionStepIds(project: ProjectOrGoal): string[] {
  const steps = Array.isArray(project.actionSteps) ? project.actionSteps : [];
  return steps.map(
    (_, idx) => project.actionStepIds?.[idx] ?? `${project.id}-step-${idx + 1}`
  );
}

export function calculateProjectProgress(
  project: ProjectOrGoal,
  tasks: TaskItem[]
): number | null {
  if (project.status === 'completed') return 100;
  const linked = tasks.filter((t) => t.projectId === project.id);
  const stepIds = getProjectActionStepIds(project);
  const units = linked.length + stepIds.length;
  if (units === 0) return null;
  const doneTasks = linked.filter((t) => t.status === 'done').length;
  const doneSteps = stepIds.filter((id) => project.completedActionStepIds?.includes(id)).length;
  return Math.round(((doneTasks + doneSteps) / units) * 100);
}

export interface AgencyMetricsSummary {
  activeRetainers: number;
  monthlyRecurringRevenue: number;
  pipelineValue: number;
  leadsCount: number;
}

export function calculateAgencyMetrics(clients: AgencyClient[]): AgencyMetricsSummary {
  const active = clients.filter((c) => c.stage === 'active');
  const pipeline = clients.filter(
    (c) => c.stage === 'lead' || c.stage === 'discovery' || c.stage === 'proposal'
  );
  return {
    activeRetainers: active.length,
    monthlyRecurringRevenue: active.reduce((sum, c) => sum + c.monthlyValue, 0),
    pipelineValue: pipeline.reduce((sum, c) => sum + c.monthlyValue, 0),
    leadsCount: pipeline.length,
  };
}

export interface AreaScorePoint {
  areaId: string;
  area: string;
  score: number;
  records: number;
}

export function calculateAreaBalance(
  projects: ProjectOrGoal[],
  tasks: TaskItem[],
  events: OsCalendarEvent[]
): AreaScorePoint[] {
  return LIFE_AREAS.map((area) => {
    const areaProjs = projects.filter((p) => p.areaId === area.id);
    const areaTasks = tasks.filter((t) => t.areaId === area.id);
    const areaEvents = events.filter(
      (e) =>
        (area.domain === 'agency' && e.domain === 'agency') ||
        (area.domain === 'student' && e.domain === 'student')
    );
    const doneTasks = areaTasks.filter((t) => t.status === 'done').length;
    const totalRecords = areaProjs.length + areaTasks.length + (area.id === 'business_agency' || area.id === 'studies' ? areaEvents.length : 0);
    const ratio = areaTasks.length > 0 ? doneTasks / areaTasks.length : 0;
    const score = totalRecords === 0 ? 12 : Math.min(100, Math.round(28 + ratio * 52 + Math.min(20, totalRecords * 5)));
    return {
      areaId: area.id,
      area: area.name.split(' ')[0],
      score,
      records: totalRecords,
    };
  });
}

/**
 * Deduplicate records by ID while keeping the latest version from incoming page.
 */
export function mergeRecordsById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

/**
 * Relationship cleanup helpers (pure, tested independently).
 */
export function clearRefField<T extends { projectId?: string; courseId?: string; clientId?: string }>(
  items: T[],
  field: 'projectId' | 'courseId' | 'clientId',
  targetId: string
): { updated: T[]; changedIds: string[] } {
  const changedIds: string[] = [];
  const updated = items.map((item) => {
    if (item[field] === targetId) {
      changedIds.push((item as { id?: string }).id ?? '');
      return { ...item, [field]: '' };
    }
    return item;
  });
  return { updated, changedIds: changedIds.filter(Boolean) };
}

export interface ActivityHeatmapCell {
  iso: string;
  completedCount: number;
  totalGoodHabits: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

/**
 * Builds a rolling N-day (default 70 days = 10 weeks) aggregated monochrome habit heatmap.
 */
export function calculateActivityHeatmap(
  habits: HabitItem[],
  anchorIso: string,
  days = 70
): ActivityHeatmapCell[] {
  const safeDays = Math.max(7, Math.min(182, Math.floor(days)));
  const goodHabits = habits.filter((h) => h.polarity === 'good');
  const totalGoodHabits = goodHabits.length;
  const doneSets = goodHabits.map((h) => new Set(h.completedDates ?? []));

  const cells: ActivityHeatmapCell[] = [];
  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const iso = addDaysIso(anchorIso, -offset);
    let completedCount = 0;
    for (const set of doneSets) {
      if (set.has(iso)) completedCount += 1;
    }
    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (completedCount > 0 && totalGoodHabits > 0) {
      const ratio = completedCount / totalGoodHabits;
      if (ratio >= 0.99) intensity = 4;
      else if (ratio >= 0.66) intensity = 3;
      else if (ratio >= 0.33) intensity = 2;
      else intensity = 1;
    }
    cells.push({ iso, completedCount, totalGoodHabits, intensity });
  }
  return cells;
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Aggregates income, expense, and net cashflow across the trailing N months ending at anchorIso.
 */
export function calculateMonthlyCashflowSeries(
  entries: FinanceEntry[],
  anchorIso: string,
  months = 6
): MonthlyCashflowPoint[] {
  const [yStr, mStr] = anchorIso.split('-');
  const baseYear = Number(yStr) || new Date().getFullYear();
  const baseMonthIdx = (Number(mStr) || 1) - 1;
  const safeMonths = Math.max(2, Math.min(12, Math.floor(months)));

  const buckets: MonthlyCashflowPoint[] = [];
  const indexByKey = new Map<string, MonthlyCashflowPoint>();
  for (let i = safeMonths - 1; i >= 0; i -= 1) {
    const dt = new Date(baseYear, baseMonthIdx - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const point: MonthlyCashflowPoint = {
      monthKey: key,
      label: MONTH_SHORT[dt.getMonth()],
      income: 0,
      expense: 0,
      net: 0,
    };
    buckets.push(point);
    indexByKey.set(key, point);
  }

  for (const entry of entries) {
    if (entry.entryType !== 'transaction' || !entry.date) continue;
    const key = entry.date.slice(0, 7);
    const bucket = indexByKey.get(key);
    if (!bucket) continue;
    if (entry.txType === 'income') bucket.income += entry.amount;
    else if (entry.txType === 'expense') bucket.expense += entry.amount;
  }

  for (const b of buckets) {
    b.income = Math.round(b.income * 100) / 100;
    b.expense = Math.round(b.expense * 100) / 100;
    b.net = Math.round((b.income - b.expense) * 100) / 100;
  }
  return buckets;
}

export interface WeeklySnapshot {
  completedTasks: number;
  openTasks: number;
  overdueTasks: number;
  habitCompletionPercent: number;
  activeProjects: number;
  upcomingEvents7d: number;
}

export function calculateWeeklySnapshot(
  tasks: TaskItem[],
  habits: HabitItem[],
  projects: ProjectOrGoal[],
  events: OsCalendarEvent[],
  anchorIso: string
): WeeklySnapshot {
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const openTasks = tasks.filter((t) => t.status !== 'done').length;
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < anchorIso
  ).length;

  const goodHabits = habits.filter((h) => h.polarity === 'good');
  let possible = 0;
  let hits = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const iso = addDaysIso(anchorIso, -offset);
    for (const h of goodHabits) {
      if (h.trackingStartDate && iso < h.trackingStartDate) continue;
      possible += 1;
      if ((h.completedDates ?? []).includes(iso)) hits += 1;
    }
  }
  const habitCompletionPercent = possible === 0 ? 0 : Math.round((hits / possible) * 100);
  const activeProjects = projects.filter((p) => p.status !== 'completed').length;
  const end7d = addDaysIso(anchorIso, 7);
  const upcomingEvents7d = events.filter((e) => e.date >= anchorIso && e.date <= end7d).length;

  return {
    completedTasks,
    openTasks,
    overdueTasks,
    habitCompletionPercent,
    activeProjects,
    upcomingEvents7d,
  };
}

export function daysUntilIso(targetIso: string, anchorIso: string): number | null {
  if (!targetIso || !/^\d{4}-\d{2}-\d{2}$/.test(targetIso)) return null;
  const t = new Date(`${targetIso}T12:00:00`).getTime();
  const a = new Date(`${anchorIso}T12:00:00`).getTime();
  if (!Number.isFinite(t) || !Number.isFinite(a)) return null;
  return Math.round((t - a) / 86_400_000);
}

export const TASK_RECURRENCE_OPTIONS: {
  id: TaskRecurrence;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'none', label: 'No repeat', shortLabel: 'Once' },
  { id: 'daily', label: 'Every day', shortLabel: 'Daily' },
  { id: 'weekdays', label: 'Weekdays (Mon–Fri)', shortLabel: 'Weekdays' },
  { id: 'weekly', label: 'Every week', shortLabel: 'Weekly' },
  { id: 'monthly', label: 'Every month', shortLabel: 'Monthly' },
];

export function formatTaskRecurrenceLabel(recurrence?: TaskRecurrence): string {
  const match = TASK_RECURRENCE_OPTIONS.find((opt) => opt.id === recurrence);
  return match ? match.shortLabel : 'Once';
}

export function computeNextRecurrenceDate(
  fromIso: string,
  recurrence: TaskRecurrence
): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(fromIso) ? fromIso : toLocalIsoDate();
  if (recurrence === 'daily') {
    return addDaysIso(base, 1);
  }
  if (recurrence === 'weekdays') {
    let cursor = addDaysIso(base, 1);
    for (let i = 0; i < 7; i += 1) {
      const day = new Date(`${cursor}T12:00:00`).getDay();
      if (day >= 1 && day <= 5) return cursor;
      cursor = addDaysIso(cursor, 1);
    }
    return cursor;
  }
  if (recurrence === 'weekly') {
    return addDaysIso(base, 7);
  }
  if (recurrence === 'monthly') {
    const [y, m, d] = base.split('-').map(Number);
    const targetMonthStart = new Date(y, (m || 1), 1);
    const daysInTargetMonth = new Date(
      targetMonthStart.getFullYear(),
      targetMonthStart.getMonth() + 1,
      0
    ).getDate();
    const clampedDay = Math.min(d || 1, daysInTargetMonth);
    return toLocalIsoDate(
      new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth(), clampedDay)
    );
  }
  return base;
}
