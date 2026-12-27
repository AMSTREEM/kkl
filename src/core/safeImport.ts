import { cleanWorkLog, clampHours } from './retainer';
import {
  AgencyClient,
  CurrencyCode,
  FinanceEntry,
  GpaScale,
  HabitItem,
  OptionalModuleId,
  OsCalendarEvent,
  OsCollectionName,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  ThemeMode,
  VaultEntry,
} from '../types/os';
import { clampNumber, normalizeEnabledModules, toLocalIsoDate } from './osEngine';
import {
  isOptionalIsoDate,
  isOptionalTimeHHMM,
  isValidId,
  OS_LIMITS,
  sanitizeMultiline,
  sanitizeStringArray,
  sanitizeText,
  sanitizeUrl,
  VALID_CLIENT_STAGE,
  VALID_CURRENCIES,
  VALID_DOMAINS,
  VALID_FINANCE_TX,
  VALID_FINANCE_TYPE,
  VALID_HABIT_POLARITY,
  VALID_PROJECT_KIND,
  VALID_PROJECT_QUARTER,
  VALID_PROJECT_STATUS,
  VALID_TASK_PRIORITY,
  VALID_TASK_STATUS,
  VALID_VAULT_KIND,
  VALID_VAULT_STATUS,
  validateEventTimeRange,
} from './osValidation';

export const OS_COLLECTIONS: OsCollectionName[] = [
  'tasks',
  'habits',
  'projects',
  'courses',
  'clients',
  'finance',
  'vault',
  'events',
];

export interface ValidatedOsImportBundle {
  version: number;
  profile?: {
    displayName?: string;
    theme?: ThemeMode;
    currencyCode?: CurrencyCode;
    gpaScale?: GpaScale;
    studyStreak?: number;
    weeklyResetDoneIds?: string[];
    enabledModules?: OptionalModuleId[];
    scratchpad?: string;
    weeklyReflection?: string;
    focusMode?: 'simple' | 'full';
    onboardingCompleted?: boolean;
    onboardingStepId?: string;
    onboardingCompletedSteps?: string[];
  };
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
}

export interface ImportValidationResult {
  ok: boolean;
  bundle: ValidatedOsImportBundle | null;
  errors: string[];
  warnings: string[];
  duplicateIds: string[];
  brokenReferences: string[];
  counts: Record<OsCollectionName, number>;
  totalRecords: number;
}

export interface RemoteConflictReport {
  conflicts: Record<OsCollectionName, string[]>;
  totalConflicts: number;
  totalNew: number;
}

const emptyCounts = (): Record<OsCollectionName, number> => ({
  tasks: 0,
  habits: 0,
  projects: 0,
  courses: 0,
  clients: 0,
  finance: 0,
  vault: 0,
  events: 0,
});

function checkUniqueIds(
  col: OsCollectionName,
  items: unknown[],
  errors: string[],
  duplicateIds: string[]
): Set<string> {
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${col}[${i}]: must be an object.`);
      continue;
    }
    const id = raw.id;
    if (!isValidId(id)) {
      errors.push(`${col}[${i}]: invalid or missing ID "${String(id ?? '')}".`);
      continue;
    }
    if (seen.has(id)) {
      duplicateIds.push(`${col}:${id}`);
      errors.push(`${col}[${i}]: duplicate ID "${id}" inside import.`);
    } else {
      seen.add(id);
    }
  }
  return seen;
}

export function validateImportPayload(rawJson: string): ImportValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const duplicateIds: string[] = [];
  const brokenReferences: string[] = [];
  const counts = emptyCounts();

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      bundle: null,
      errors: [`Invalid JSON: ${err instanceof Error ? err.message : 'parse failed'}`],
      warnings,
      duplicateIds,
      brokenReferences,
      counts,
      totalRecords: 0,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      bundle: null,
      errors: ['Import root must be a JSON object.'],
      warnings,
      duplicateIds,
      brokenReferences,
      counts,
      totalRecords: 0,
    };
  }

  const root = parsed as Record<string, unknown>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Record<string, unknown>;
  const todayIso = toLocalIsoDate();

  const getArr = (key: OsCollectionName): unknown[] => {
    const v = data[key];
    if (v === undefined) return [];
    if (!Array.isArray(v)) {
      errors.push(`"${key}" must be an array.`);
      return [];
    }
    return v;
  };

  const rawTasks = getArr('tasks');
  const rawHabits = getArr('habits');
  const rawProjects = getArr('projects');
  const rawCourses = getArr('courses');
  const rawClients = getArr('clients');
  const rawFinance = getArr('finance');
  const rawVault = getArr('vault');
  const rawEvents = getArr('events');

  checkUniqueIds('tasks', rawTasks, errors, duplicateIds);
  checkUniqueIds('habits', rawHabits, errors, duplicateIds);
  const projectIds = checkUniqueIds('projects', rawProjects, errors, duplicateIds);
  const courseIds = checkUniqueIds('courses', rawCourses, errors, duplicateIds);
  const clientIds = checkUniqueIds('clients', rawClients, errors, duplicateIds);
  checkUniqueIds('finance', rawFinance, errors, duplicateIds);
  checkUniqueIds('vault', rawVault, errors, duplicateIds);
  checkUniqueIds('events', rawEvents, errors, duplicateIds);

  if (errors.length > 0) {
    return {
      ok: false,
      bundle: null,
      errors,
      warnings,
      duplicateIds,
      brokenReferences,
      counts,
      totalRecords: 0,
    };
  }

  const tasks: TaskItem[] = [];
  for (const r of rawTasks as Record<string, unknown>[]) {
    const title = sanitizeText(r.title, OS_LIMITS.taskTitleMax);
    if (!title) {
      errors.push(`tasks[${String(r.id)}]: title is required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.dueDate)) {
      errors.push(`tasks[${String(r.id)}]: invalid dueDate "${String(r.dueDate)}".`);
      continue;
    }
    if (!isOptionalTimeHHMM(r.dueTime)) {
      errors.push(`tasks[${String(r.id)}]: invalid dueTime "${String(r.dueTime)}".`);
      continue;
    }
    let projectId = typeof r.projectId === 'string' ? r.projectId.slice(0, OS_LIMITS.idMax) : '';
    let courseId = typeof r.courseId === 'string' ? r.courseId.slice(0, OS_LIMITS.idMax) : '';
    let clientId = typeof r.clientId === 'string' ? r.clientId.slice(0, OS_LIMITS.idMax) : '';
    if (projectId && !projectIds.has(projectId)) {
      brokenReferences.push(`task ${String(r.id)} -> missing project ${projectId} (cleared)`);
      projectId = '';
    }
    if (courseId && !courseIds.has(courseId)) {
      brokenReferences.push(`task ${String(r.id)} -> missing course ${courseId} (cleared)`);
      courseId = '';
    }
    if (clientId && !clientIds.has(clientId)) {
      brokenReferences.push(`task ${String(r.id)} -> missing client ${clientId} (cleared)`);
      clientId = '';
    }
    tasks.push({
      id: String(r.id),
      ownerId: '',
      title,
      domain: VALID_DOMAINS.has(r.domain as TaskItem['domain']) ? (r.domain as TaskItem['domain']) : 'life',
      status: VALID_TASK_STATUS.has(r.status as TaskItem['status']) ? (r.status as TaskItem['status']) : 'todo',
      priority: VALID_TASK_PRIORITY.has(r.priority as TaskItem['priority']) ? (r.priority as TaskItem['priority']) : 'normal',
      dueDate: typeof r.dueDate === 'string' ? r.dueDate : '',
      dueTime: typeof r.dueTime === 'string' ? r.dueTime : '',
      recurrence:
        r.recurrence === 'daily' ||
        r.recurrence === 'weekdays' ||
        r.recurrence === 'weekly' ||
        r.recurrence === 'monthly' ||
        r.recurrence === 'none'
          ? r.recurrence
          : 'none',
      areaId: sanitizeText(r.areaId, 64) || 'personal_dev',
      projectId,
      courseId,
      clientId,
      isExam: Boolean(r.isExam),
      notes: sanitizeMultiline(r.notes, OS_LIMITS.taskNotesMax),
    });
  }

  const habits: HabitItem[] = [];
  for (const r of rawHabits as Record<string, unknown>[]) {
    const title = sanitizeText(r.title, OS_LIMITS.habitTitleMax);
    if (!title) {
      errors.push(`habits[${String(r.id)}]: title is required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.trackingStartDate)) {
      errors.push(`habits[${String(r.id)}]: invalid trackingStartDate "${String(r.trackingStartDate)}".`);
      continue;
    }
    habits.push({
      id: String(r.id),
      ownerId: '',
      title,
      category: sanitizeText(r.category, OS_LIMITS.habitCategoryMax) || 'Personal',
      polarity: VALID_HABIT_POLARITY.has(r.polarity as HabitItem['polarity']) ? (r.polarity as HabitItem['polarity']) : 'good',
      targetDaysPerMonth: clampNumber(Number(r.targetDaysPerMonth ?? 20), 1, 31),
      completedDates: sanitizeStringArray(r.completedDates, OS_LIMITS.habitDatesMax, 16).filter((d) => isOptionalIsoDate(d)),
      missedDates: sanitizeStringArray(r.missedDates, OS_LIMITS.habitDatesMax, 16).filter((d) => isOptionalIsoDate(d)),
      scheduleDays: Array.isArray(r.scheduleDays)
        ? Array.from(new Set(r.scheduleDays.map((x) => Math.trunc(Number(x))).filter((n) => n >= 0 && n <= 6))).slice(0, 7)
        : undefined,
      trackingStartDate: typeof r.trackingStartDate === 'string' ? r.trackingStartDate : '',
      cue: sanitizeText(r.cue, OS_LIMITS.habitCueMax),
    });
  }

  const projects: ProjectOrGoal[] = [];
  for (const r of rawProjects as Record<string, unknown>[]) {
    const title = sanitizeText(r.title, OS_LIMITS.projectTitleMax);
    if (!title) {
      errors.push(`projects[${String(r.id)}]: title is required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.dueDate)) {
      errors.push(`projects[${String(r.id)}]: invalid dueDate "${String(r.dueDate)}".`);
      continue;
    }
    const actionSteps = sanitizeStringArray(r.actionSteps, OS_LIMITS.actionStepsMax, OS_LIMITS.actionStepMax);
    const actionStepIds = Array.isArray(r.actionStepIds)
      ? r.actionStepIds.slice(0, OS_LIMITS.actionStepsMax).map((x, idx) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 128) : `${String(r.id)}-step-${idx + 1}`))
      : actionSteps.map((_, idx) => `${String(r.id)}-step-${idx + 1}`);
    projects.push({
      id: String(r.id),
      ownerId: '',
      kind: VALID_PROJECT_KIND.has(r.kind as ProjectOrGoal['kind']) ? (r.kind as ProjectOrGoal['kind']) : 'project',
      title,
      purpose: sanitizeMultiline(r.purpose, OS_LIMITS.projectPurposeMax),
      successCriteria: sanitizeMultiline(r.successCriteria, OS_LIMITS.projectCriteriaMax),
      domain: VALID_DOMAINS.has(r.domain as ProjectOrGoal['domain']) ? (r.domain as ProjectOrGoal['domain']) : 'life',
      areaId: sanitizeText(r.areaId, 64) || 'personal_dev',
      quarter: VALID_PROJECT_QUARTER.has(r.quarter as ProjectOrGoal['quarter']) ? (r.quarter as ProjectOrGoal['quarter']) : 'Q1',
      status: VALID_PROJECT_STATUS.has(r.status as ProjectOrGoal['status']) ? (r.status as ProjectOrGoal['status']) : 'not_started',
      actionSteps,
      actionStepIds,
      completedActionStepIds: sanitizeStringArray(r.completedActionStepIds, OS_LIMITS.actionStepsMax, 128),
      dueDate: typeof r.dueDate === 'string' ? r.dueDate : '',
    });
  }

  const courses: StudentCourse[] = [];
  for (const r of rawCourses as Record<string, unknown>[]) {
    const code = sanitizeText(r.code, OS_LIMITS.courseCodeMax);
    const name = sanitizeText(r.name, OS_LIMITS.courseNameMax);
    if (!code || !name) {
      errors.push(`courses[${String(r.id)}]: code and name are required.`);
      continue;
    }
    courses.push({
      id: String(r.id),
      ownerId: '',
      code,
      name,
      instructor: sanitizeText(r.instructor, OS_LIMITS.courseInstructorMax),
      schedule: sanitizeText(r.schedule, OS_LIMITS.courseScheduleMax),
      credits: clampNumber(Number(r.credits ?? 3), 0.5, 15),
      gradePoints: clampNumber(Number(r.gradePoints ?? 4), 0, 5),
      letterGrade: sanitizeText(r.letterGrade, OS_LIMITS.courseLetterMax) || 'A',
      semester: sanitizeText(r.semester, OS_LIMITS.courseSemesterMax) || 'Spring 2027',
    });
  }

  const clients: AgencyClient[] = [];
  for (const r of rawClients as Record<string, unknown>[]) {
    const name = sanitizeText(r.name, OS_LIMITS.clientNameMax);
    const company = sanitizeText(r.company, OS_LIMITS.clientCompanyMax);
    if (!name || !company) {
      errors.push(`clients[${String(r.id)}]: name and company are required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.nextActionDate)) {
      errors.push(`clients[${String(r.id)}]: invalid nextActionDate "${String(r.nextActionDate)}".`);
      continue;
    }
    const cur = VALID_CURRENCIES.has(r.originalCurrencyCode as CurrencyCode)
      ? (r.originalCurrencyCode as CurrencyCode)
      : undefined;
    clients.push({
      id: String(r.id),
      ownerId: '',
      name,
      company,
      serviceType: sanitizeText(r.serviceType, OS_LIMITS.clientServiceMax) || 'Retainer',
      stage: VALID_CLIENT_STAGE.has(r.stage as AgencyClient['stage']) ? (r.stage as AgencyClient['stage']) : 'lead',
      monthlyValue: clampNumber(Number(r.monthlyValue ?? 0), 0, OS_LIMITS.moneyMax),
      ...(r.originalMonthlyValue !== undefined ? { originalMonthlyValue: clampNumber(Number(r.originalMonthlyValue), 0, OS_LIMITS.moneyMax) } : {}),
      ...(cur ? { originalCurrencyCode: cur } : {}),
      ...(r.hoursIncluded !== undefined ? { hoursIncluded: clampHours(r.hoursIncluded) } : {}),
      ...(r.hoursUsed !== undefined ? { hoursUsed: clampHours(r.hoursUsed) } : {}),
      ...(typeof r.hoursMonth === 'string' && /^\d{4}-\d{2}$/.test(r.hoursMonth) ? { hoursMonth: r.hoursMonth } : {}),
      ...(r.workLog !== undefined ? { workLog: cleanWorkLog(r.workLog) } : {}),
      nextAction: sanitizeText(r.nextAction, OS_LIMITS.clientActionMax),
      nextActionDate: typeof r.nextActionDate === 'string' ? r.nextActionDate : '',
    });
  }

  const finance: FinanceEntry[] = [];
  for (const r of rawFinance as Record<string, unknown>[]) {
    const title = sanitizeText(r.title, OS_LIMITS.financeTitleMax);
    if (!title) {
      errors.push(`finance[${String(r.id)}]: title is required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.date)) {
      errors.push(`finance[${String(r.id)}]: invalid date "${String(r.date)}".`);
      continue;
    }
    const cur = VALID_CURRENCIES.has(r.originalCurrencyCode as CurrencyCode)
      ? (r.originalCurrencyCode as CurrencyCode)
      : undefined;
    const cadence = r.cadence === 'monthly' || r.cadence === 'yearly' ? r.cadence : '';
    finance.push({
      id: String(r.id),
      ownerId: '',
      entryType: VALID_FINANCE_TYPE.has(r.entryType as FinanceEntry['entryType']) ? (r.entryType as FinanceEntry['entryType']) : 'transaction',
      title,
      amount: clampNumber(Number(r.amount ?? 0), -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax),
      ...(r.originalAmount !== undefined ? { originalAmount: clampNumber(Number(r.originalAmount), -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax) } : {}),
      ...(cur ? { originalCurrencyCode: cur } : {}),
      txType: VALID_FINANCE_TX.has(r.txType as FinanceEntry['txType']) ? (r.txType as FinanceEntry['txType']) : 'expense',
      category: sanitizeText(r.category, OS_LIMITS.financeCategoryMax) || 'General',
      accountName: sanitizeText(r.accountName, OS_LIMITS.financeAccountMax) || 'Main',
      date: typeof r.date === 'string' ? r.date : todayIso,
      cadence,
    });
  }

  const vault: VaultEntry[] = [];
  for (const r of rawVault as Record<string, unknown>[]) {
    const title = sanitizeText(r.title, OS_LIMITS.vaultTitleMax);
    if (!title) {
      errors.push(`vault[${String(r.id)}]: title is required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.createdDate)) {
      errors.push(`vault[${String(r.id)}]: invalid createdDate "${String(r.createdDate)}".`);
      continue;
    }
    vault.push({
      id: String(r.id),
      ownerId: '',
      kind: VALID_VAULT_KIND.has(r.kind as VaultEntry['kind']) ? (r.kind as VaultEntry['kind']) : 'note',
      title,
      body: sanitizeMultiline(r.body, OS_LIMITS.vaultBodyMax),
      topic: sanitizeText(r.topic, OS_LIMITS.vaultTopicMax),
      url: sanitizeUrl(r.url),
      areaId: sanitizeText(r.areaId, 64) || 'knowledge',
      favorite: Boolean(r.favorite),
      status: VALID_VAULT_STATUS.has(r.status as VaultEntry['status']) ? (r.status as VaultEntry['status']) : 'active',
      createdDate: typeof r.createdDate === 'string' && r.createdDate ? r.createdDate : todayIso,
      contactEmail: sanitizeText(r.contactEmail, OS_LIMITS.emailMax),
      contactPhone: sanitizeText(r.contactPhone, OS_LIMITS.contactPhoneMax),
      contactOrganization: sanitizeText(r.contactOrganization, OS_LIMITS.contactOrgMax),
      contactRole: sanitizeText(r.contactRole, OS_LIMITS.contactRoleMax),
      contactLastContacted: isOptionalIsoDate(r.contactLastContacted) && typeof r.contactLastContacted === 'string' ? r.contactLastContacted : '',
      contactFollowUpDate: isOptionalIsoDate(r.contactFollowUpDate) && typeof r.contactFollowUpDate === 'string' ? r.contactFollowUpDate : '',
      contactTags: sanitizeStringArray(r.contactTags, OS_LIMITS.contactTagsMax, OS_LIMITS.contactTagMax),
    });
  }

  const events: OsCalendarEvent[] = [];
  for (const r of rawEvents as Record<string, unknown>[]) {
    const title = sanitizeText(r.title, OS_LIMITS.eventTitleMax);
    if (!title) {
      errors.push(`events[${String(r.id)}]: title is required.`);
      continue;
    }
    if (!isOptionalIsoDate(r.date) || typeof r.date !== 'string' || !r.date) {
      errors.push(`events[${String(r.id)}]: valid date (YYYY-MM-DD) is required.`);
      continue;
    }
    const allDay = typeof r.allDay === 'boolean' ? r.allDay : !r.startTime;
    const startTime = allDay ? '' : typeof r.startTime === 'string' ? r.startTime : '';
    const endTime = allDay ? '' : typeof r.endTime === 'string' ? r.endTime : '';
    const rangeErr = validateEventTimeRange(allDay, startTime, endTime);
    if (rangeErr) {
      errors.push(`events[${String(r.id)}]: ${rangeErr}`);
      continue;
    }
    let projectId = typeof r.projectId === 'string' ? r.projectId.slice(0, OS_LIMITS.idMax) : '';
    let courseId = typeof r.courseId === 'string' ? r.courseId.slice(0, OS_LIMITS.idMax) : '';
    let clientId = typeof r.clientId === 'string' ? r.clientId.slice(0, OS_LIMITS.idMax) : '';
    if (projectId && !projectIds.has(projectId)) {
      brokenReferences.push(`event ${String(r.id)} -> missing project ${projectId} (cleared)`);
      projectId = '';
    }
    if (courseId && !courseIds.has(courseId)) {
      brokenReferences.push(`event ${String(r.id)} -> missing course ${courseId} (cleared)`);
      courseId = '';
    }
    if (clientId && !clientIds.has(clientId)) {
      brokenReferences.push(`event ${String(r.id)} -> missing client ${clientId} (cleared)`);
      clientId = '';
    }
    events.push({
      id: String(r.id),
      ownerId: '',
      title,
      notes: sanitizeMultiline(r.notes, OS_LIMITS.eventNotesMax),
      kind: r.kind === 'study' || r.kind === 'deadline' || r.kind === 'review' ? r.kind : 'event',
      domain: VALID_DOMAINS.has(r.domain as OsCalendarEvent['domain']) ? (r.domain as OsCalendarEvent['domain']) : 'life',
      date: r.date,
      allDay,
      startTime,
      endTime,
      projectId,
      courseId,
      clientId,
    });
  }

  if (brokenReferences.length > 0) {
    warnings.push(`Cleared ${brokenReferences.length} dangling reference(s) inside import.`);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      bundle: null,
      errors,
      warnings,
      duplicateIds,
      brokenReferences,
      counts,
      totalRecords: 0,
    };
  }

  const profileRaw = (root.profile && typeof root.profile === 'object' ? root.profile : undefined) as
    | Record<string, unknown>
    | undefined;
  const profile: ValidatedOsImportBundle['profile'] = profileRaw
    ? {
        ...(typeof profileRaw.displayName === 'string'
          ? { displayName: sanitizeText(profileRaw.displayName, OS_LIMITS.displayNameMax) }
          : {}),
        ...(profileRaw.theme === 'light' || profileRaw.theme === 'dark' || profileRaw.theme === 'system'
          ? { theme: profileRaw.theme }
          : {}),
        ...(VALID_CURRENCIES.has(profileRaw.currencyCode as CurrencyCode)
          ? { currencyCode: profileRaw.currencyCode as CurrencyCode }
          : {}),
        ...(profileRaw.gpaScale === '4.0' || profileRaw.gpaScale === '5.0_ph'
          ? { gpaScale: profileRaw.gpaScale }
          : {}),
        ...(typeof profileRaw.studyStreak === 'number'
          ? { studyStreak: clampNumber(profileRaw.studyStreak, 0, 5000) }
          : {}),
        ...(Array.isArray(profileRaw.weeklyResetDoneIds)
          ? { weeklyResetDoneIds: sanitizeStringArray(profileRaw.weeklyResetDoneIds, OS_LIMITS.weeklyResetMax, 64) }
          : {}),
        ...(Array.isArray(profileRaw.enabledModules)
          ? { enabledModules: normalizeEnabledModules(profileRaw.enabledModules) }
          : {}),
        ...(typeof profileRaw.scratchpad === 'string'
          ? { scratchpad: sanitizeMultiline(profileRaw.scratchpad, OS_LIMITS.scratchpadMax) }
          : {}),
        ...(typeof profileRaw.weeklyReflection === 'string'
          ? { weeklyReflection: sanitizeMultiline(profileRaw.weeklyReflection, OS_LIMITS.reflectionMax) }
          : {}),
        ...(profileRaw.focusMode === 'simple' || profileRaw.focusMode === 'full'
          ? { focusMode: profileRaw.focusMode }
          : {}),
        ...(typeof profileRaw.onboardingCompleted === 'boolean'
          ? { onboardingCompleted: profileRaw.onboardingCompleted }
          : {}),
        ...(typeof profileRaw.onboardingStepId === 'string'
          ? { onboardingStepId: sanitizeText(profileRaw.onboardingStepId, 64) }
          : {}),
        ...(Array.isArray(profileRaw.onboardingCompletedSteps)
          ? { onboardingCompletedSteps: sanitizeStringArray(profileRaw.onboardingCompletedSteps, 30, 64) }
          : {}),
      }
    : undefined;

  counts.tasks = tasks.length;
  counts.habits = habits.length;
  counts.projects = projects.length;
  counts.courses = courses.length;
  counts.clients = clients.length;
  counts.finance = finance.length;
  counts.vault = vault.length;
  counts.events = events.length;

  const totalRecords =
    tasks.length +
    habits.length +
    projects.length +
    courses.length +
    clients.length +
    finance.length +
    vault.length +
    events.length;

  return {
    ok: true,
    bundle: {
      version: typeof root.version === 'number' ? root.version : 2,
      profile,
      tasks,
      habits,
      projects,
      courses,
      clients,
      finance,
      vault,
      events,
    },
    errors,
    warnings,
    duplicateIds,
    brokenReferences,
    counts,
    totalRecords,
  };
}

/**
 * Compares an import bundle against the COMPLETE set of remote IDs per collection
 * so merge conflict detection never relies on only the first loaded page.
 */
export function detectRemoteConflicts(
  bundle: ValidatedOsImportBundle,
  remoteIds: Record<OsCollectionName, Set<string>>
): RemoteConflictReport {
  const conflicts: Record<OsCollectionName, string[]> = {
    tasks: [],
    habits: [],
    projects: [],
    courses: [],
    clients: [],
    finance: [],
    vault: [],
    events: [],
  };
  let totalConflicts = 0;
  let totalNew = 0;

  for (const col of OS_COLLECTIONS) {
    const existing = remoteIds[col] ?? new Set<string>();
    for (const item of bundle[col] as { id: string }[]) {
      if (existing.has(item.id)) {
        conflicts[col].push(item.id);
        totalConflicts += 1;
      } else {
        totalNew += 1;
      }
    }
  }

  return { conflicts, totalConflicts, totalNew };
}

/**
 * Partitions records for Merge mode: preserves existing records and skips duplicate IDs.
 */
export function partitionMergeRecords<T extends { id: string }>(
  incoming: T[],
  existingIds: Set<string>
): { toWrite: T[]; skippedIds: string[] } {
  const toWrite: T[] = [];
  const skippedIds: string[] = [];
  for (const item of incoming) {
    if (existingIds.has(item.id)) skippedIds.push(item.id);
    else toWrite.push(item);
  }
  return { toWrite, skippedIds };
}

/**
 * Abstract Stage-Verify-Prune executor so replacement safety can be rigorously unit-tested
 * against failure at every boundary (before write, during staging, during verify, during prune).
 */
export interface StagedReplaceDriver {
  writeBatch: (col: OsCollectionName, docs: { id: string }[]) => Promise<void>;
  verifyIds: (col: OsCollectionName, ids: string[]) => Promise<{ missingIds: string[] }>;
  listRemoteIds: (col: OsCollectionName) => Promise<string[]>;
  deleteBatch: (col: OsCollectionName, ids: string[]) => Promise<void>;
}

export async function runStagedReplace(params: {
  bundle: ValidatedOsImportBundle;
  driver: StagedReplaceDriver;
  batchSize?: number;
  onProgress?: (p: { phase: 'staging' | 'verifying' | 'pruning' | 'done' | 'error'; completed: number; total: number; message: string }) => void;
}): Promise<{
  ok: boolean;
  stagedCount: number;
  prunedCount: number;
  failedPhase?: 'staging' | 'verifying' | 'pruning';
  errorMessage?: string;
  remainingStale: { col: OsCollectionName; ids: string[] }[];
}> {
  const { bundle, driver, batchSize = 400, onProgress } = params;
  const safeBatch = Math.max(1, Math.min(400, batchSize));

  let stagedCount = 0;
  let prunedCount = 0;
  const desiredByCol = new Map<OsCollectionName, Set<string>>();

  // Phase 1: Stage (upsert replacement records first — ZERO deletes!)
  const stageTasks: { col: OsCollectionName; chunk: { id: string }[] }[] = [];
  for (const col of OS_COLLECTIONS) {
    const items = bundle[col] as { id: string }[];
    desiredByCol.set(col, new Set(items.map((x) => x.id)));
    for (let i = 0; i < items.length; i += safeBatch) {
      stageTasks.push({ col, chunk: items.slice(i, i + safeBatch) });
    }
  }

  for (let i = 0; i < stageTasks.length; i += 1) {
    const t = stageTasks[i];
    onProgress?.({
      phase: 'staging',
      completed: i,
      total: Math.max(1, stageTasks.length),
      message: `Staging ${t.col} (${i + 1}/${stageTasks.length})…`,
    });
    try {
      await driver.writeBatch(t.col, t.chunk);
      stagedCount += t.chunk.length;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Staging batch failed.';
      onProgress?.({ phase: 'error', completed: i, total: Math.max(1, stageTasks.length), message: msg });
      return {
        ok: false,
        stagedCount,
        prunedCount: 0,
        failedPhase: 'staging',
        errorMessage: `Staging failed before pruning. Existing records were preserved. (${msg})`,
        remainingStale: [],
      };
    }
  }

  // Phase 2: Verify all staged replacement IDs exist remotely before deleting anything.
  onProgress?.({ phase: 'verifying', completed: 0, total: OS_COLLECTIONS.length, message: 'Verifying staged workspace…' });
  for (let i = 0; i < OS_COLLECTIONS.length; i += 1) {
    const col = OS_COLLECTIONS[i];
    const desired = Array.from(desiredByCol.get(col) ?? []);
    if (desired.length === 0) continue;
    try {
      const check = await driver.verifyIds(col, desired);
      if (check.missingIds.length > 0) {
        const msg = `Verification failed: ${check.missingIds.length} ${col} record(s) missing remotely. Existing records preserved.`;
        onProgress?.({ phase: 'error', completed: i, total: OS_COLLECTIONS.length, message: msg });
        return {
          ok: false,
          stagedCount,
          prunedCount: 0,
          failedPhase: 'verifying',
          errorMessage: msg,
          remainingStale: [],
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Remote verification failed.';
      onProgress?.({ phase: 'error', completed: i, total: OS_COLLECTIONS.length, message: msg });
      return {
        ok: false,
        stagedCount,
        prunedCount: 0,
        failedPhase: 'verifying',
        errorMessage: `Verification aborted before cleanup. Existing records preserved. (${msg})`,
        remainingStale: [],
      };
    }
  }

  // Phase 3: Prune stale remote IDs only after staging & verification succeeded.
  const remainingStale: { col: OsCollectionName; ids: string[] }[] = [];
  let pruneTotal = 0;
  const staleByCol: { col: OsCollectionName; ids: string[] }[] = [];
  try {
    for (const col of OS_COLLECTIONS) {
      const desired = desiredByCol.get(col) ?? new Set<string>();
      const remote = await driver.listRemoteIds(col);
      const stale = remote.filter((id) => !desired.has(id));
      if (stale.length > 0) {
        staleByCol.push({ col, ids: stale });
        pruneTotal += Math.ceil(stale.length / safeBatch);
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not enumerate stale records.';
    return {
      ok: false,
      stagedCount,
      prunedCount: 0,
      failedPhase: 'pruning',
      errorMessage: `Replacement data is staged & verified, but cleanup scan failed: ${msg}`,
      remainingStale: [],
    };
  }

  let pruneStep = 0;
  let lastPruneError: string | undefined;
  for (const group of staleByCol) {
    const unpruned: string[] = [];
    for (let i = 0; i < group.ids.length; i += safeBatch) {
      const chunk = group.ids.slice(i, i + safeBatch);
      onProgress?.({
        phase: 'pruning',
        completed: pruneStep,
        total: Math.max(1, pruneTotal),
        message: `Cleaning stale ${group.col} records (${pruneStep + 1}/${Math.max(1, pruneTotal)})…`,
      });
      try {
        await driver.deleteBatch(group.col, chunk);
        prunedCount += chunk.length;
      } catch (err) {
        lastPruneError = err instanceof Error ? err.message : 'Cleanup batch failed.';
        unpruned.push(...chunk);
      }
      pruneStep += 1;
    }
    if (unpruned.length > 0) {
      remainingStale.push({ col: group.col, ids: unpruned });
    }
  }

  if (remainingStale.length > 0) {
    const leftCount = remainingStale.reduce((sum, g) => sum + g.ids.length, 0);
    const msg = `All ${stagedCount} replacement records verified, but ${leftCount} stale record(s) remain to prune. Use Retry Cleanup.`;
    onProgress?.({ phase: 'error', completed: pruneStep, total: Math.max(1, pruneTotal), message: msg });
    return {
      ok: false,
      stagedCount,
      prunedCount,
      failedPhase: 'pruning',
      errorMessage: lastPruneError ? `${msg} (${lastPruneError})` : msg,
      remainingStale,
    };
  }

  onProgress?.({
    phase: 'done',
    completed: Math.max(1, pruneTotal),
    total: Math.max(1, pruneTotal),
    message: `Replacement verified (${stagedCount} records active, ${prunedCount} stale removed).`,
  });

  return { ok: true, stagedCount, prunedCount, remainingStale: [] };
}
