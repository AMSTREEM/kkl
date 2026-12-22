import {
  ClientStage,
  CurrencyCode,
  DomainType,
  FinanceEntryType,
  FinanceTxType,
  HabitPolarity,
  ProjectKind,
  ProjectQuarter,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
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
