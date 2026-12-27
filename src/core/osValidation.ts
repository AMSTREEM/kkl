import { cleanWorkLog, clampHours } from './retainer';
import {
  AgencyClient,
  CalendarEventKind,
  ClientStage,
  CurrencyCode,
  DomainType,
  FinanceEntry,
  FinanceEntryType,
  FinanceTxType,
  HabitItem,
  HabitPolarity,
  OsCalendarEvent,
  OsCollectionName,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  StudentCourse,
  TaskItem,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
  VaultEntry,
  VaultKind,
  VaultStatus,
} from '../types/os';

export const OS_LIMITS = {
  idMax: 128,
  displayNameMax: 120,
  emailMax: 254,
  taskTitleMax: 200,
  taskNotesMax: 1000,
  habitTitleMax: 140,
  habitCategoryMax: 48,
  habitCueMax: 200,
  habitDatesMax: 120,
  projectTitleMax: 180,
  projectPurposeMax: 500,
  projectCriteriaMax: 500,
  actionStepsMax: 15,
  actionStepMax: 150,
  courseCodeMax: 32,
  courseNameMax: 160,
  courseInstructorMax: 120,
  courseScheduleMax: 120,
  courseLetterMax: 12,
  courseSemesterMax: 48,
  clientNameMax: 140,
  clientCompanyMax: 140,
  clientServiceMax: 100,
  clientActionMax: 200,
  financeTitleMax: 160,
  financeCategoryMax: 64,
  financeAccountMax: 64,
  vaultTitleMax: 200,
  vaultBodyMax: 50000,
  vaultTopicMax: 64,
  vaultUrlMax: 500,
  contactPhoneMax: 64,
  contactOrgMax: 140,
  contactRoleMax: 120,
  contactTagsMax: 12,
  contactTagMax: 40,
  eventTitleMax: 160,
  eventNotesMax: 600,
  googleEventIdMax: 160,
  googleUpdatedAtMax: 48,
  scratchpadMax: 10000,
  reflectionMax: 10000,
  moneyMax: 1_000_000_000,
  weeklyResetMax: 20,
} as const;

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const VALID_CURRENCIES = new Set<CurrencyCode>([
  'USD', 'NGN', 'GBP', 'EUR', 'CAD', 'GHS', 'KES', 'ZAR', 'INR', 'JPY',
]);
export const VALID_DOMAINS = new Set<DomainType>(['life', 'student', 'agency']);
export const VALID_TASK_STATUS = new Set<TaskStatus>(['todo', 'doing', 'done']);
export const VALID_TASK_PRIORITY = new Set<TaskPriority>(['now', 'high', 'normal', 'quick']);
export const VALID_TASK_RECURRENCE = new Set<TaskRecurrence>([
  'none',
  'daily',
  'weekdays',
  'weekly',
  'monthly',
]);
export const VALID_HABIT_POLARITY = new Set<HabitPolarity>(['good', 'bad']);
export const VALID_PROJECT_KIND = new Set<ProjectKind>(['project', 'goal', 'milestone']);
export const VALID_PROJECT_QUARTER = new Set<ProjectQuarter>(['Q1', 'Q2', 'Q3', 'Q4', '2027']);
export const VALID_PROJECT_STATUS = new Set<ProjectStatus>(['not_started', 'in_progress', 'on_hold', 'completed']);
export const VALID_CLIENT_STAGE = new Set<ClientStage>(['lead', 'discovery', 'proposal', 'active', 'completed']);
export const VALID_FINANCE_TYPE = new Set<FinanceEntryType>(['account', 'transaction', 'subscription']);
export const VALID_FINANCE_TX = new Set<FinanceTxType>(['income', 'expense', 'balance']);
export const VALID_VAULT_KIND = new Set<VaultKind>([
  'inbox', 'note', 'resource', 'idea', 'book', 'journal', 'health', 'contact',
]);
export const VALID_VAULT_STATUS = new Set<VaultStatus>(['to_review', 'active', 'archived']);
export const VALID_EVENT_KIND = new Set<CalendarEventKind>(['event', 'study', 'deadline', 'review']);

export function normalizeEnumValue<T extends string>(value: unknown, valid: Set<T>, fallback: T): T {
  return typeof value === 'string' && valid.has(value as T) ? (value as T) : fallback;
}

export function sanitizeOptionalIsoDate(value: unknown): string {
  return typeof value === 'string' && value.length > 0 && isOptionalIsoDate(value) ? value : '';
}

export function sanitizeOptionalTimeHHMM(value: unknown): string {
  return typeof value === 'string' && TIME_HHMM_REGEX.test(value) ? value : '';
}

export function finiteNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function fallbackLocalIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeMultiline(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID_REGEX.test(value);
}

export function isOptionalIsoDate(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string' || !ISO_DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isOptionalTimeHHMM(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (typeof value === 'string' && TIME_HHMM_REGEX.test(value));
}

export function generateSafeId(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'rec';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${safePrefix}_${Date.now().toString(36)}_${rand}`;
}

export function sanitizeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, OS_LIMITS.vaultUrlMax);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return '';
  } catch {
    return '';
  }
}

export function sanitizeStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, maxLen);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function validateEventTimeRange(allDay: boolean, startTime: string, endTime: string): string | null {
  if (allDay) return null;
  if (startTime && !TIME_HHMM_REGEX.test(startTime)) return 'Start time must use HH:MM format.';
  if (endTime && !TIME_HHMM_REGEX.test(endTime)) return 'End time must use HH:MM format.';
  if (endTime && !startTime) return 'Please provide a start time before setting an end time.';
  if (startTime && endTime && endTime < startTime) {
    return 'End time must be after or equal to start time.';
  }
  return null;
}

export interface ReferenceCheckResult {
  valid: boolean;
  warnings: string[];
}

export function validateEntityReferences(
  item: { projectId?: string; courseId?: string; clientId?: string },
  known: { projectIds: Set<string>; courseIds: Set<string>; clientIds: Set<string> }
): ReferenceCheckResult {
  const warnings: string[] = [];
  if (item.projectId && !known.projectIds.has(item.projectId)) {
    warnings.push(`Referenced project "${item.projectId}" does not exist.`);
  }
  if (item.courseId && !known.courseIds.has(item.courseId)) {
    warnings.push(`Referenced course "${item.courseId}" does not exist.`);
  }
  if (item.clientId && !known.clientIds.has(item.clientId)) {
    warnings.push(`Referenced client "${item.clientId}" does not exist.`);
  }
  return { valid: warnings.length === 0, warnings };
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function resolveRecordId(rawId: unknown, fallbackId: string | undefined, prefix: string): string {
  if (isValidId(rawId)) return rawId;
  if (isValidId(fallbackId)) return fallbackId;
  return generateSafeId(prefix);
}

export function normalizeTaskRecord(raw: unknown, ownerId: string, fallbackId?: string): TaskItem {
  const rec = asRecord(raw);
  return {
    id: resolveRecordId(rec.id, fallbackId, 'task'),
    ownerId,
    title: sanitizeText(rec.title, OS_LIMITS.taskTitleMax) || 'Untitled Task',
    domain: normalizeEnumValue(rec.domain, VALID_DOMAINS, 'life'),
    status: normalizeEnumValue(rec.status, VALID_TASK_STATUS, 'todo'),
    priority: normalizeEnumValue(rec.priority, VALID_TASK_PRIORITY, 'normal'),
    dueDate: sanitizeOptionalIsoDate(rec.dueDate),
    dueTime: sanitizeOptionalTimeHHMM(rec.dueTime),
    recurrence: normalizeEnumValue(rec.recurrence, VALID_TASK_RECURRENCE, 'none'),
    areaId: sanitizeText(rec.areaId, 64) || 'personal_dev',
    projectId: typeof rec.projectId === 'string' ? rec.projectId.slice(0, OS_LIMITS.idMax) : '',
    courseId: typeof rec.courseId === 'string' ? rec.courseId.slice(0, OS_LIMITS.idMax) : '',
    clientId: typeof rec.clientId === 'string' ? rec.clientId.slice(0, OS_LIMITS.idMax) : '',
    isExam: Boolean(rec.isExam),
    notes: sanitizeMultiline(rec.notes, OS_LIMITS.taskNotesMax),
    ...(typeof rec.createdAt === 'string' ? { createdAt: rec.createdAt } : {}),
  };
}

export function normalizeHabitRecord(raw: unknown, ownerId: string, fallbackId?: string): HabitItem {
  const rec = asRecord(raw);
  const completedDates = sanitizeStringArray(rec.completedDates, OS_LIMITS.habitDatesMax, 16)
    .filter((d) => isOptionalIsoDate(d) && d.length > 0);
  const missedDates = sanitizeStringArray(rec.missedDates, OS_LIMITS.habitDatesMax, 16)
    .filter((d) => isOptionalIsoDate(d) && d.length > 0);
  const scheduleDays = Array.isArray(rec.scheduleDays)
    ? Array.from(
        new Set(
          rec.scheduleDays
            .map((d) => (typeof d === 'number' && Number.isFinite(d) ? Math.trunc(d) : -1))
            .filter((n) => n >= 0 && n <= 6)
        )
      ).slice(0, 7)
    : undefined;
  return {
    id: resolveRecordId(rec.id, fallbackId, 'habit'),
    ownerId,
    title: sanitizeText(rec.title, OS_LIMITS.habitTitleMax) || 'Daily Habit',
    category: sanitizeText(rec.category, OS_LIMITS.habitCategoryMax) || 'Personal',
    polarity: normalizeEnumValue(rec.polarity, VALID_HABIT_POLARITY, 'good'),
    targetDaysPerMonth: Math.round(finiteNumber(rec.targetDaysPerMonth, 20, 1, 31)),
    completedDates,
    missedDates,
    trackingStartDate: sanitizeOptionalIsoDate(rec.trackingStartDate),
    ...(scheduleDays ? { scheduleDays } : {}),
    cue: sanitizeText(rec.cue, OS_LIMITS.habitCueMax),
    ...(typeof rec.createdAt === 'string' ? { createdAt: rec.createdAt } : {}),
  };
}

export function normalizeProjectRecord(raw: unknown, ownerId: string, fallbackId?: string): ProjectOrGoal {
  const rec = asRecord(raw);
  const id = resolveRecordId(rec.id, fallbackId, 'proj');
  const actionSteps = sanitizeStringArray(rec.actionSteps, OS_LIMITS.actionStepsMax, OS_LIMITS.actionStepMax);
  const rawStepIds = Array.isArray(rec.actionStepIds) ? rec.actionStepIds : [];
  const actionStepIds = actionSteps.map((_, idx) => {
    const candidate = rawStepIds[idx];
    return typeof candidate === 'string' && candidate.trim().length > 0
      ? candidate.trim().slice(0, 128)
      : `${id}-step-${idx + 1}`;
  });
  return {
    id,
    ownerId,
    kind: normalizeEnumValue(rec.kind, VALID_PROJECT_KIND, 'project'),
    title: sanitizeText(rec.title, OS_LIMITS.projectTitleMax) || 'Untitled Project',
    purpose: sanitizeMultiline(rec.purpose, OS_LIMITS.projectPurposeMax),
    successCriteria: sanitizeMultiline(rec.successCriteria, OS_LIMITS.projectCriteriaMax),
    domain: normalizeEnumValue(rec.domain, VALID_DOMAINS, 'life'),
    areaId: sanitizeText(rec.areaId, 64) || 'personal_dev',
    quarter: normalizeEnumValue(rec.quarter, VALID_PROJECT_QUARTER, 'Q1'),
    status: normalizeEnumValue(rec.status, VALID_PROJECT_STATUS, 'in_progress'),
    actionSteps,
    actionStepIds,
    completedActionStepIds: sanitizeStringArray(rec.completedActionStepIds, OS_LIMITS.actionStepsMax, 128),
    dueDate: sanitizeOptionalIsoDate(rec.dueDate),
  };
}

export function normalizeCourseRecord(raw: unknown, ownerId: string, fallbackId?: string): StudentCourse {
  const rec = asRecord(raw);
  return {
    id: resolveRecordId(rec.id, fallbackId, 'course'),
    ownerId,
    code: sanitizeText(rec.code, OS_LIMITS.courseCodeMax) || 'CRS 101',
    name: sanitizeText(rec.name, OS_LIMITS.courseNameMax) || 'Untitled Course',
    instructor: sanitizeText(rec.instructor, OS_LIMITS.courseInstructorMax),
    schedule: sanitizeText(rec.schedule, OS_LIMITS.courseScheduleMax),
    credits: finiteNumber(rec.credits, 3, 0.5, 15),
    gradePoints: finiteNumber(rec.gradePoints, 4, 0, 5),
    letterGrade: sanitizeText(rec.letterGrade, OS_LIMITS.courseLetterMax) || 'A',
    semester: sanitizeText(rec.semester, OS_LIMITS.courseSemesterMax) || 'Spring 2027',
  };
}

export function normalizeClientRecord(raw: unknown, ownerId: string, fallbackId?: string): AgencyClient {
  const rec = asRecord(raw);
  const origCur =
    typeof rec.originalCurrencyCode === 'string' && VALID_CURRENCIES.has(rec.originalCurrencyCode as CurrencyCode)
      ? (rec.originalCurrencyCode as CurrencyCode)
      : undefined;
  return {
    id: resolveRecordId(rec.id, fallbackId, 'client'),
    ownerId,
    name: sanitizeText(rec.name, OS_LIMITS.clientNameMax) || 'Client Contact',
    company: sanitizeText(rec.company, OS_LIMITS.clientCompanyMax) || 'Company',
    serviceType: sanitizeText(rec.serviceType, OS_LIMITS.clientServiceMax) || 'Retainer',
    stage: normalizeEnumValue(rec.stage, VALID_CLIENT_STAGE, 'lead'),
    monthlyValue: finiteNumber(rec.monthlyValue, 0, 0, OS_LIMITS.moneyMax),
    ...(rec.originalMonthlyValue !== undefined
      ? { originalMonthlyValue: finiteNumber(rec.originalMonthlyValue, 0, 0, OS_LIMITS.moneyMax) }
      : {}),
    ...(origCur ? { originalCurrencyCode: origCur } : {}),
    ...(rec.hoursIncluded !== undefined ? { hoursIncluded: clampHours(rec.hoursIncluded) } : {}),
    ...(rec.hoursUsed !== undefined ? { hoursUsed: clampHours(rec.hoursUsed) } : {}),
    ...(typeof rec.hoursMonth === 'string' && /^\d{4}-\d{2}$/.test(rec.hoursMonth) ? { hoursMonth: rec.hoursMonth } : {}),
    ...(rec.workLog !== undefined ? { workLog: cleanWorkLog(rec.workLog) } : {}),
    nextAction: sanitizeText(rec.nextAction, OS_LIMITS.clientActionMax),
    nextActionDate: sanitizeOptionalIsoDate(rec.nextActionDate),
  };
}

export function normalizeFinanceRecord(raw: unknown, ownerId: string, fallbackId?: string): FinanceEntry {
  const rec = asRecord(raw);
  const origCur =
    typeof rec.originalCurrencyCode === 'string' && VALID_CURRENCIES.has(rec.originalCurrencyCode as CurrencyCode)
      ? (rec.originalCurrencyCode as CurrencyCode)
      : undefined;
  const cadence = rec.cadence === 'monthly' || rec.cadence === 'yearly' ? rec.cadence : undefined;
  return {
    id: resolveRecordId(rec.id, fallbackId, 'fin'),
    ownerId,
    entryType: normalizeEnumValue(rec.entryType, VALID_FINANCE_TYPE, 'transaction'),
    title: sanitizeText(rec.title, OS_LIMITS.financeTitleMax) || 'Entry',
    amount: finiteNumber(rec.amount, 0, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax),
    ...(rec.originalAmount !== undefined
      ? { originalAmount: finiteNumber(rec.originalAmount, 0, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax) }
      : {}),
    ...(origCur ? { originalCurrencyCode: origCur } : {}),
    txType: normalizeEnumValue(rec.txType, VALID_FINANCE_TX, 'expense'),
    category: sanitizeText(rec.category, OS_LIMITS.financeCategoryMax) || 'General',
    accountName: sanitizeText(rec.accountName, OS_LIMITS.financeAccountMax) || 'Main',
    date: sanitizeOptionalIsoDate(rec.date),
    ...(cadence ? { cadence } : {}),
  };
}

export function normalizeVaultRecord(raw: unknown, ownerId: string, fallbackId?: string): VaultEntry {
  const rec = asRecord(raw);
  return {
    id: resolveRecordId(rec.id, fallbackId, 'vault'),
    ownerId,
    kind: normalizeEnumValue(rec.kind, VALID_VAULT_KIND, 'note'),
    title: sanitizeText(rec.title, OS_LIMITS.vaultTitleMax) || 'Untitled Note',
    body: sanitizeMultiline(rec.body, OS_LIMITS.vaultBodyMax),
    topic: sanitizeText(rec.topic, OS_LIMITS.vaultTopicMax),
    url: sanitizeUrl(rec.url),
    areaId: sanitizeText(rec.areaId, 64) || 'knowledge',
    favorite: Boolean(rec.favorite),
    status: normalizeEnumValue(rec.status, VALID_VAULT_STATUS, 'active'),
    createdDate: sanitizeOptionalIsoDate(rec.createdDate),
    contactEmail: sanitizeText(rec.contactEmail, OS_LIMITS.emailMax),
    contactPhone: sanitizeText(rec.contactPhone, OS_LIMITS.contactPhoneMax),
    contactOrganization: sanitizeText(rec.contactOrganization, OS_LIMITS.contactOrgMax),
    contactRole: sanitizeText(rec.contactRole, OS_LIMITS.contactRoleMax),
    contactLastContacted: sanitizeOptionalIsoDate(rec.contactLastContacted),
    contactFollowUpDate: sanitizeOptionalIsoDate(rec.contactFollowUpDate),
    contactTags: sanitizeStringArray(rec.contactTags, OS_LIMITS.contactTagsMax, OS_LIMITS.contactTagMax),
  };
}

export function normalizeEventRecord(
  raw: unknown,
  ownerId: string,
  fallbackId?: string,
  defaultDate: string = fallbackLocalIsoDate()
): OsCalendarEvent {
  const rec = asRecord(raw);
  const validDate = sanitizeOptionalIsoDate(rec.date) || defaultDate;
  const rawStart = sanitizeOptionalTimeHHMM(rec.startTime);
  const rawEnd = sanitizeOptionalTimeHHMM(rec.endTime);
  const allDay = typeof rec.allDay === 'boolean' ? rec.allDay : !rawStart;
  const startTime = allDay ? '' : rawStart;
  const endTime = allDay || !startTime || (rawEnd && rawEnd < startTime) ? '' : rawEnd;
  return {
    id: resolveRecordId(rec.id, fallbackId, 'evt'),
    ownerId,
    title: sanitizeText(rec.title, OS_LIMITS.eventTitleMax) || 'Untitled Event',
    notes: sanitizeMultiline(rec.notes, OS_LIMITS.eventNotesMax),
    kind: normalizeEnumValue(rec.kind, VALID_EVENT_KIND, 'event'),
    domain: normalizeEnumValue(rec.domain, VALID_DOMAINS, 'life'),
    date: validDate,
    allDay,
    startTime,
    endTime,
    projectId: typeof rec.projectId === 'string' ? rec.projectId.slice(0, OS_LIMITS.idMax) : '',
    courseId: typeof rec.courseId === 'string' ? rec.courseId.slice(0, OS_LIMITS.idMax) : '',
    clientId: typeof rec.clientId === 'string' ? rec.clientId.slice(0, OS_LIMITS.idMax) : '',
    ...(typeof rec.googleEventId === 'string' && rec.googleEventId.trim()
      ? { googleEventId: rec.googleEventId.trim().slice(0, OS_LIMITS.googleEventIdMax) }
      : {}),
    ...(rec.syncSource === 'forma' || rec.syncSource === 'google'
      ? { syncSource: rec.syncSource }
      : {}),
    ...(typeof rec.googleUpdatedAt === 'string' && rec.googleUpdatedAt.trim()
      ? { googleUpdatedAt: rec.googleUpdatedAt.trim().slice(0, OS_LIMITS.googleUpdatedAtMax) }
      : {}),
  };
}

export function normalizeOsRecordByCollection(
  col: OsCollectionName,
  raw: unknown,
  ownerId: string,
  fallbackId?: string
): unknown {
  switch (col) {
    case 'tasks': return normalizeTaskRecord(raw, ownerId, fallbackId);
    case 'habits': return normalizeHabitRecord(raw, ownerId, fallbackId);
    case 'projects': return normalizeProjectRecord(raw, ownerId, fallbackId);
    case 'courses': return normalizeCourseRecord(raw, ownerId, fallbackId);
    case 'clients': return normalizeClientRecord(raw, ownerId, fallbackId);
    case 'finance': return normalizeFinanceRecord(raw, ownerId, fallbackId);
    case 'vault': return normalizeVaultRecord(raw, ownerId, fallbackId);
    case 'events': return normalizeEventRecord(raw, ownerId, fallbackId);
  }
}
