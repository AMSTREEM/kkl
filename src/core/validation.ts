import {
  CalendarEvent,
  CalendarEventKind,
  Folio,
  FolioStatus,
  Goal,
  GoalHorizon,
  GoalStatus,
  Habit,
  HabitFrequency,
  ImportIssue,
  ImportPreviewReport,
  LifeDomain,
  Project,
  ProjectKind,
  ProjectStatus,
  Shelf,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserPreferences,
} from '../types/forma';

/**
 * Exact validation constants synchronized with firebase-blueprint.json
 * and firestore.rules.
 */
export const LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  isoDatePattern: /^\d{4}-\d{2}-\d{2}$/,
  timePattern: /^([01]\d|2[0-3]):[0-5]\d$/,
  displayNameMax: 120,
  emailMax: 254,
  shelfNameMax: 80,
  shelfDescriptionMax: 300,
  shelfCodeMax: 16,
  shelfSortMax: 10000,
  folioTitleMax: 200,
  folioBodyMax: 200000,
  folioExcerptMax: 400,
  folioShelfIdsMax: 10,
  folioTagsMax: 12,
  folioTagLengthMax: 48,
  folioOutgoingMax: 60,
  folioWordCountMax: 500000,
  projectTitleMax: 160,
  projectDescriptionMax: 600,
  projectLinkedFoliosMax: 20,
  goalTitleMax: 160,
  goalDescriptionMax: 500,
  goalUnitMax: 24,
  goalValueMax: 1000000,
  taskTitleMax: 200,
  taskNotesMax: 1000,
  habitTitleMax: 120,
  habitCueMax: 200,
  habitDatesMax: 120,
  eventTitleMax: 160,
  eventNotesMax: 600,
} as const;

const VALID_DOMAINS = new Set<LifeDomain>([
  'thinking',
  'learning',
  'creating',
  'organising',
  'developing',
]);
const VALID_FOLIO_STATUSES = new Set<FolioStatus>(['draft', 'active', 'archived']);
const VALID_PROJECT_KINDS = new Set<ProjectKind>(['project', 'course', 'initiative']);
const VALID_PROJECT_STATUSES = new Set<ProjectStatus>(['planning', 'active', 'paused', 'completed']);
const VALID_GOAL_HORIZONS = new Set<GoalHorizon>(['month', 'quarter', 'year']);
const VALID_GOAL_STATUSES = new Set<GoalStatus>(['active', 'achieved', 'paused']);
const VALID_TASK_PRIORITIES = new Set<TaskPriority>(['low', 'medium', 'high']);
const VALID_TASK_STATUSES = new Set<TaskStatus>(['todo', 'doing', 'done']);
const VALID_HABIT_FREQS = new Set<HabitFrequency>(['daily', 'weekly']);
const VALID_EVENT_KINDS = new Set<CalendarEventKind>(['event', 'study', 'deadline', 'review']);

export function isValidId(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= LIMITS.idMax &&
    LIMITS.idPattern.test(value)
  );
}

export function isValidIsoDate(value: string): boolean {
  if (typeof value !== 'string' || !LIMITS.isoDatePattern.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTimeHHMM(value: string): boolean {
  return typeof value === 'string' && LIMITS.timePattern.test(value);
}

export function isValidTimeRange(startTime: string, endTime: string): boolean {
  if (!startTime && !endTime) return true;
  if (startTime && !isValidTimeHHMM(startTime)) return false;
  if (endTime && !isValidTimeHHMM(endTime)) return false;
  if (startTime && endTime && endTime < startTime) return false;
  return true;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'item';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${cleanPrefix}_${rand}`.slice(0, LIMITS.idMax);
}

export function sanitizeBoundedStringList(
  values: unknown,
  maxItems: number,
  maxLength = 128
): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, maxLength);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, LIMITS.folioTagLengthMax);
}

export function sanitizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = sanitizeTag(raw);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
    if (result.length >= LIMITS.folioTagsMax) break;
  }
  return result;
}

export function sanitizeShelfIds(ids: string[], validSet?: Set<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (!isValidId(id)) continue;
    if (validSet && !validSet.has(id)) continue;
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
    if (result.length >= LIMITS.folioShelfIdsMax) break;
  }
  return result;
}

export function sanitizeFolioTitle(title: string): string {
  const trimmed = title.replace(/\s+/g, ' ').trim();
  if (!trimmed) return 'Untitled Folio';
  return trimmed.slice(0, LIMITS.folioTitleMax);
}

export function sanitizeFolioBody(body: string): string {
  return body.slice(0, LIMITS.folioBodyMax);
}

function asDomain(value: unknown, fallback: LifeDomain): LifeDomain {
  return typeof value === 'string' && VALID_DOMAINS.has(value as LifeDomain)
    ? (value as LifeDomain)
    : fallback;
}

function asTimestamp(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.length >= 10 && !Number.isNaN(Date.parse(value))) {
    return value;
  }
  return fallback;
}

export function validateShelfInput(input: {
  name: string;
  description?: string;
  code?: string;
}): { ok: boolean; error?: string; name: string; description: string; code: string } {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'Shelf name is required.', name: '', description: '', code: '' };
  }
  if (name.length > LIMITS.shelfNameMax) {
    return {
      ok: false,
      error: `Shelf name must be ${LIMITS.shelfNameMax} characters or fewer.`,
      name,
      description: '',
      code: '',
    };
  }
  const description = (input.description ?? '').trim().slice(0, LIMITS.shelfDescriptionMax);
  const defaultCode =
    name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'SHLF';
  const code =
    (input.code ?? defaultCode).trim().toUpperCase().slice(0, LIMITS.shelfCodeMax) || defaultCode;
  return { ok: true, name, description, code };
}

export function validateCalendarEventInput(input: {
  title: string;
  date: string;
  allDay?: boolean;
  startTime?: string;
  endTime?: string;
  notes?: string;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  if (!title) return { ok: false, error: 'Event title is required.' };
  if (title.length > LIMITS.eventTitleMax) {
    return { ok: false, error: `Title must be ${LIMITS.eventTitleMax} characters or fewer.` };
  }
  if (!isValidIsoDate(input.date)) {
    return { ok: false, error: 'Choose a valid date (YYYY-MM-DD).' };
  }
  if (!input.allDay) {
    const start = (input.startTime ?? '').trim();
    const end = (input.endTime ?? '').trim();
    if (start && !isValidTimeHHMM(start)) {
      return { ok: false, error: 'Start time must use HH:MM (24-hour) format.' };
    }
    if (end && !isValidTimeHHMM(end)) {
      return { ok: false, error: 'End time must use HH:MM (24-hour) format.' };
    }
    if (end && !start) {
      return { ok: false, error: 'Provide a start time when setting an end time.' };
    }
    if (start && end && end < start) {
      return { ok: false, error: 'End time must be after or equal to start time.' };
    }
  }
  if ((input.notes ?? '').length > LIMITS.eventNotesMax) {
    return { ok: false, error: `Notes must be ${LIMITS.eventNotesMax} characters or fewer.` };
  }
  return { ok: true };
}

export function validateTaskInput(input: {
  title: string;
  dueDate?: string;
  dueTime?: string;
  notes?: string;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  if (!title) return { ok: false, error: 'Task title is required.' };
  if (title.length > LIMITS.taskTitleMax) {
    return { ok: false, error: `Title must be ${LIMITS.taskTitleMax} characters or fewer.` };
  }
  if (input.dueDate && !isValidIsoDate(input.dueDate)) {
    return { ok: false, error: 'Due date must be a valid YYYY-MM-DD date.' };
  }
  if (input.dueTime && !isValidTimeHHMM(input.dueTime)) {
    return { ok: false, error: 'Due time must use HH:MM (24-hour) format.' };
  }
  if ((input.notes ?? '').length > LIMITS.taskNotesMax) {
    return { ok: false, error: `Notes must be ${LIMITS.taskNotesMax} characters or fewer.` };
  }
  return { ok: true };
}

export function validateProjectInput(input: {
  title: string;
  targetDate?: string;
  description?: string;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  if (!title) return { ok: false, error: 'Project or course title is required.' };
  if (title.length > LIMITS.projectTitleMax) {
    return { ok: false, error: `Title must be ${LIMITS.projectTitleMax} characters or fewer.` };
  }
  if (input.targetDate && !isValidIsoDate(input.targetDate)) {
    return { ok: false, error: 'Target date must be a valid YYYY-MM-DD date.' };
  }
  if ((input.description ?? '').length > LIMITS.projectDescriptionMax) {
    return { ok: false, error: `Description must be ${LIMITS.projectDescriptionMax} characters or fewer.` };
  }
  return { ok: true };
}

export function validateGoalInput(input: {
  title: string;
  targetValue: number;
  currentValue?: number;
  targetDate?: string;
  unit?: string;
  description?: string;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  if (!title) return { ok: false, error: 'Goal title is required.' };
  if (title.length > LIMITS.goalTitleMax) {
    return { ok: false, error: `Title must be ${LIMITS.goalTitleMax} characters or fewer.` };
  }
  if (!Number.isFinite(input.targetValue) || input.targetValue < 1 || input.targetValue > LIMITS.goalValueMax) {
    return { ok: false, error: `Target must be between 1 and ${LIMITS.goalValueMax}.` };
  }
  if (input.currentValue !== undefined && (!Number.isFinite(input.currentValue) || input.currentValue < 0)) {
    return { ok: false, error: 'Current progress cannot be negative.' };
  }
  if (input.targetDate && !isValidIsoDate(input.targetDate)) {
    return { ok: false, error: 'Target date must be a valid YYYY-MM-DD date.' };
  }
  if ((input.unit ?? '').length > LIMITS.goalUnitMax) {
    return { ok: false, error: `Unit must be ${LIMITS.goalUnitMax} characters or fewer.` };
  }
  if ((input.description ?? '').length > LIMITS.goalDescriptionMax) {
    return { ok: false, error: `Description must be ${LIMITS.goalDescriptionMax} characters or fewer.` };
  }
  return { ok: true };
}

export function validateHabitInput(input: {
  title: string;
  targetPerWeek: number;
  cue?: string;
}): { ok: boolean; error?: string } {
  const title = input.title.trim();
  if (!title) return { ok: false, error: 'Habit title is required.' };
  if (title.length > LIMITS.habitTitleMax) {
    return { ok: false, error: `Title must be ${LIMITS.habitTitleMax} characters or fewer.` };
  }
  if (!Number.isInteger(input.targetPerWeek) || input.targetPerWeek < 1 || input.targetPerWeek > 7) {
    return { ok: false, error: 'Target per week must be between 1 and 7.' };
  }
  if ((input.cue ?? '').length > LIMITS.habitCueMax) {
    return { ok: false, error: `Cue must be ${LIMITS.habitCueMax} characters or fewer.` };
  }
  return { ok: true };
}

/**
 * Fully validates an import JSON object field-by-field, deduplicates IDs,
 * repairs broken cross-entity foreign keys, and builds an honest preview report.
 */
export function buildImportPreviewReport(
  raw: unknown,
  existingIds?: {
    shelves?: Set<string>;
    folios?: Set<string>;
    projects?: Set<string>;
    goals?: Set<string>;
    tasks?: Set<string>;
    habits?: Set<string>;
    events?: Set<string>;
  }
): { ok: true; report: ImportPreviewReport } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Import file must be a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.folios) || !Array.isArray(obj.shelves)) {
    return {
      ok: false,
      error: 'Expected a FORMA bundle containing "shelves" and "folios" arrays.',
    };
  }

  const now = new Date().toISOString();
  const issues: ImportIssue[] = [];
  let duplicates = 0;
  let repairedRefs = 0;

  // Shelves
  const shelves: Shelf[] = [];
  const seenShelfIds = new Set<string>();
  const rawShelves = obj.shelves.slice(0, 100);
  if (obj.shelves.length > 100) {
    issues.push({ collection: 'shelves', index: 100, reason: `Truncated ${obj.shelves.length - 100} excess shelves.` });
  }
  for (let i = 0; i < rawShelves.length; i++) {
    const s = rawShelves[i];
    if (!s || typeof s !== 'object' || typeof (s as Record<string, unknown>).name !== 'string') {
      issues.push({ collection: 'shelves', index: i, reason: 'Missing required string "name".' });
      continue;
    }
    const rec = s as Record<string, unknown>;
    const valid = validateShelfInput({
      name: rec.name as string,
      description: typeof rec.description === 'string' ? rec.description : '',
      code: typeof rec.code === 'string' ? rec.code : undefined,
    });
    if (!valid.ok) {
      issues.push({ collection: 'shelves', index: i, reason: valid.error || 'Invalid shelf.' });
      continue;
    }
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('shelf');
    if (seenShelfIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.shelves?.has(id)) duplicates += 1;
    seenShelfIds.add(id);
    shelves.push({
      id,
      ownerId: 'import',
      name: valid.name,
      description: valid.description,
      code: valid.code,
      sortOrder:
        typeof rec.sortOrder === 'number' && Number.isInteger(rec.sortOrder)
          ? Math.max(0, Math.min(LIMITS.shelfSortMax, rec.sortOrder))
          : shelves.length,
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  // Goals
  const goals: Goal[] = [];
  const seenGoalIds = new Set<string>();
  const rawGoals = Array.isArray(obj.goals) ? obj.goals.slice(0, 120) : [];
  for (let i = 0; i < rawGoals.length; i++) {
    const g = rawGoals[i];
    if (!g || typeof g !== 'object') {
      issues.push({ collection: 'goals', index: i, reason: 'Record is not an object.' });
      continue;
    }
    const rec = g as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, LIMITS.goalTitleMax) : '';
    if (!title) {
      issues.push({ collection: 'goals', index: i, reason: 'Missing required "title".' });
      continue;
    }
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('goal');
    if (seenGoalIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.goals?.has(id)) duplicates += 1;
    seenGoalIds.add(id);
    const targetValue =
      typeof rec.targetValue === 'number' && Number.isFinite(rec.targetValue)
        ? Math.max(1, Math.min(LIMITS.goalValueMax, Math.round(rec.targetValue)))
        : 100;
    const currentValue =
      typeof rec.currentValue === 'number' && Number.isFinite(rec.currentValue)
        ? Math.max(0, Math.min(LIMITS.goalValueMax, Math.round(rec.currentValue)))
        : 0;
    const targetDate = typeof rec.targetDate === 'string' && isValidIsoDate(rec.targetDate) ? rec.targetDate : '';
    if (typeof rec.targetDate === 'string' && rec.targetDate && !targetDate) repairedRefs += 1;

    goals.push({
      id,
      ownerId: 'import',
      title,
      description: typeof rec.description === 'string' ? rec.description.slice(0, LIMITS.goalDescriptionMax) : '',
      domain: asDomain(rec.domain, 'developing'),
      horizon:
        typeof rec.horizon === 'string' && VALID_GOAL_HORIZONS.has(rec.horizon as GoalHorizon)
          ? (rec.horizon as GoalHorizon)
          : 'quarter',
      status:
        typeof rec.status === 'string' && VALID_GOAL_STATUSES.has(rec.status as GoalStatus)
          ? (rec.status as GoalStatus)
          : 'active',
      currentValue,
      targetValue,
      unit: typeof rec.unit === 'string' ? rec.unit.slice(0, LIMITS.goalUnitMax) : '%',
      targetDate,
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  // Folios (preliminary pass before repairing projectId refs)
  const folios: Folio[] = [];
  const seenFolioIds = new Set<string>();
  const rawFolios = obj.folios.slice(0, 500);
  if (obj.folios.length > 500) {
    issues.push({ collection: 'folios', index: 500, reason: `Truncated ${obj.folios.length - 500} excess folios.` });
  }
  const allValidShelfIds = new Set([...seenShelfIds, ...(existingIds?.shelves ?? [])]);

  for (let i = 0; i < rawFolios.length; i++) {
    const f = rawFolios[i];
    if (!f || typeof f !== 'object' || typeof (f as Record<string, unknown>).title !== 'string') {
      issues.push({ collection: 'folios', index: i, reason: 'Missing required string "title".' });
      continue;
    }
    const rec = f as Record<string, unknown>;
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('folio');
    if (seenFolioIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.folios?.has(id)) duplicates += 1;
    seenFolioIds.add(id);

    const title = sanitizeFolioTitle(rec.title as string);
    const body = sanitizeFolioBody(typeof rec.body === 'string' ? rec.body : '');
    const status: FolioStatus =
      typeof rec.status === 'string' && VALID_FOLIO_STATUSES.has(rec.status as FolioStatus)
        ? (rec.status as FolioStatus)
        : 'active';
    const rawShelfIds = Array.isArray(rec.shelfIds)
      ? rec.shelfIds.filter((x): x is string => typeof x === 'string')
      : [];
    const shelfIds = sanitizeShelfIds(rawShelfIds, allValidShelfIds);
    if (shelfIds.length < rawShelfIds.length) repairedRefs += rawShelfIds.length - shelfIds.length;
    const tags = Array.isArray(rec.tags)
      ? sanitizeTags(rec.tags.filter((x): x is string => typeof x === 'string'))
      : [];
    const outgoingTitles = sanitizeBoundedStringList(rec.outgoingTitles, LIMITS.folioOutgoingMax, 128);
    const wordCount = body.trim().length === 0 ? 0 : body.trim().split(/\s+/).length;

    folios.push({
      id,
      ownerId: 'import',
      title,
      body,
      excerpt: typeof rec.excerpt === 'string' ? rec.excerpt.slice(0, LIMITS.folioExcerptMax) : '',
      status,
      shelfIds,
      tags,
      outgoingTitles,
      isPinned: Boolean(rec.isPinned),
      isTrashed: Boolean(rec.isTrashed),
      wordCount: Math.min(LIMITS.folioWordCountMax, wordCount),
      domain: asDomain(rec.domain, 'thinking'),
      projectId: typeof rec.projectId === 'string' && isValidId(rec.projectId) ? rec.projectId : '',
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  // Projects
  const projects: Project[] = [];
  const seenProjectIds = new Set<string>();
  const allValidGoalIds = new Set([...seenGoalIds, ...(existingIds?.goals ?? [])]);
  const allValidFolioIds = new Set([...seenFolioIds, ...(existingIds?.folios ?? [])]);
  const rawProjects = Array.isArray(obj.projects) ? obj.projects.slice(0, 160) : [];

  for (let i = 0; i < rawProjects.length; i++) {
    const p = rawProjects[i];
    if (!p || typeof p !== 'object') {
      issues.push({ collection: 'projects', index: i, reason: 'Record is not an object.' });
      continue;
    }
    const rec = p as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, LIMITS.projectTitleMax) : '';
    if (!title) {
      issues.push({ collection: 'projects', index: i, reason: 'Missing required "title".' });
      continue;
    }
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('proj');
    if (seenProjectIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.projects?.has(id)) duplicates += 1;
    seenProjectIds.add(id);

    let goalId = typeof rec.goalId === 'string' && isValidId(rec.goalId) ? rec.goalId : '';
    if (goalId && !allValidGoalIds.has(goalId)) {
      goalId = '';
      repairedRefs += 1;
    }
    const rawLinks = sanitizeBoundedStringList(rec.linkedFolioIds, LIMITS.projectLinkedFoliosMax, LIMITS.idMax);
    const linkedFolioIds = rawLinks.filter((fid) => allValidFolioIds.has(fid));
    if (linkedFolioIds.length < rawLinks.length) repairedRefs += rawLinks.length - linkedFolioIds.length;
    const targetDate = typeof rec.targetDate === 'string' && isValidIsoDate(rec.targetDate) ? rec.targetDate : '';
    if (typeof rec.targetDate === 'string' && rec.targetDate && !targetDate) repairedRefs += 1;

    projects.push({
      id,
      ownerId: 'import',
      title,
      description: typeof rec.description === 'string' ? rec.description.slice(0, LIMITS.projectDescriptionMax) : '',
      kind:
        typeof rec.kind === 'string' && VALID_PROJECT_KINDS.has(rec.kind as ProjectKind)
          ? (rec.kind as ProjectKind)
          : 'project',
      domain: asDomain(rec.domain, 'creating'),
      status:
        typeof rec.status === 'string' && VALID_PROJECT_STATUSES.has(rec.status as ProjectStatus)
          ? (rec.status as ProjectStatus)
          : 'active',
      targetDate,
      goalId,
      linkedFolioIds,
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  // Repair folio.projectId references now that projects are parsed
  const allValidProjectIds = new Set([...seenProjectIds, ...(existingIds?.projects ?? [])]);
  for (const f of folios) {
    if (f.projectId && !allValidProjectIds.has(f.projectId)) {
      f.projectId = '';
      repairedRefs += 1;
    }
  }

  // Tasks
  const tasks: TaskItem[] = [];
  const seenTaskIds = new Set<string>();
  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks.slice(0, 500) : [];
  for (let i = 0; i < rawTasks.length; i++) {
    const t = rawTasks[i];
    if (!t || typeof t !== 'object') {
      issues.push({ collection: 'tasks', index: i, reason: 'Record is not an object.' });
      continue;
    }
    const rec = t as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, LIMITS.taskTitleMax) : '';
    if (!title) {
      issues.push({ collection: 'tasks', index: i, reason: 'Missing required "title".' });
      continue;
    }
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('task');
    if (seenTaskIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.tasks?.has(id)) duplicates += 1;
    seenTaskIds.add(id);

    const dueDate = typeof rec.dueDate === 'string' && isValidIsoDate(rec.dueDate) ? rec.dueDate : '';
    const dueTime = typeof rec.dueTime === 'string' && isValidTimeHHMM(rec.dueTime) ? rec.dueTime : '';
    let projectId = typeof rec.projectId === 'string' && isValidId(rec.projectId) ? rec.projectId : '';
    if (projectId && !allValidProjectIds.has(projectId)) {
      projectId = '';
      repairedRefs += 1;
    }
    let goalId = typeof rec.goalId === 'string' && isValidId(rec.goalId) ? rec.goalId : '';
    if (goalId && !allValidGoalIds.has(goalId)) {
      goalId = '';
      repairedRefs += 1;
    }

    tasks.push({
      id,
      ownerId: 'import',
      title,
      notes: typeof rec.notes === 'string' ? rec.notes.slice(0, LIMITS.taskNotesMax) : '',
      domain: asDomain(rec.domain, 'organising'),
      priority:
        typeof rec.priority === 'string' && VALID_TASK_PRIORITIES.has(rec.priority as TaskPriority)
          ? (rec.priority as TaskPriority)
          : 'medium',
      status:
        typeof rec.status === 'string' && VALID_TASK_STATUSES.has(rec.status as TaskStatus)
          ? (rec.status as TaskStatus)
          : 'todo',
      dueDate,
      dueTime,
      projectId,
      goalId,
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  // Habits
  const habits: Habit[] = [];
  const seenHabitIds = new Set<string>();
  const rawHabits = Array.isArray(obj.habits) ? obj.habits.slice(0, 100) : [];
  for (let i = 0; i < rawHabits.length; i++) {
    const h = rawHabits[i];
    if (!h || typeof h !== 'object') {
      issues.push({ collection: 'habits', index: i, reason: 'Record is not an object.' });
      continue;
    }
    const rec = h as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, LIMITS.habitTitleMax) : '';
    if (!title) {
      issues.push({ collection: 'habits', index: i, reason: 'Missing required "title".' });
      continue;
    }
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('habit');
    if (seenHabitIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.habits?.has(id)) duplicates += 1;
    seenHabitIds.add(id);

    const frequency: HabitFrequency =
      typeof rec.frequency === 'string' && VALID_HABIT_FREQS.has(rec.frequency as HabitFrequency)
        ? (rec.frequency as HabitFrequency)
        : 'daily';
    const targetPerWeek =
      typeof rec.targetPerWeek === 'number' && Number.isFinite(rec.targetPerWeek)
        ? Math.max(1, Math.min(7, Math.round(rec.targetPerWeek)))
        : frequency === 'daily'
        ? 7
        : 3;
    const completedDates = Array.isArray(rec.completedDates)
      ? Array.from(
          new Set(
            rec.completedDates.filter((d): d is string => typeof d === 'string' && isValidIsoDate(d))
          )
        )
          .sort()
          .slice(-LIMITS.habitDatesMax)
      : [];

    habits.push({
      id,
      ownerId: 'import',
      title,
      cue: typeof rec.cue === 'string' ? rec.cue.slice(0, LIMITS.habitCueMax) : '',
      domain: asDomain(rec.domain, 'developing'),
      frequency,
      targetPerWeek,
      completedDates,
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  // Events
  const events: CalendarEvent[] = [];
  const seenEventIds = new Set<string>();
  const rawEvents = Array.isArray(obj.events) ? obj.events.slice(0, 400) : [];
  for (let i = 0; i < rawEvents.length; i++) {
    const e = rawEvents[i];
    if (!e || typeof e !== 'object') {
      issues.push({ collection: 'events', index: i, reason: 'Record is not an object.' });
      continue;
    }
    const rec = e as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, LIMITS.eventTitleMax) : '';
    const date = typeof rec.date === 'string' ? rec.date : '';
    if (!title || !isValidIsoDate(date)) {
      issues.push({
        collection: 'events',
        index: i,
        reason: !title ? 'Missing required "title".' : 'Invalid or missing ISO "date".',
      });
      continue;
    }
    const id = typeof rec.id === 'string' && isValidId(rec.id) ? rec.id : generateSafeId('evt');
    if (seenEventIds.has(id)) {
      duplicates += 1;
      continue;
    }
    if (existingIds?.events?.has(id)) duplicates += 1;
    seenEventIds.add(id);

    const startTime = typeof rec.startTime === 'string' && isValidTimeHHMM(rec.startTime) ? rec.startTime : '';
    let endTime = typeof rec.endTime === 'string' && isValidTimeHHMM(rec.endTime) ? rec.endTime : '';
    if (endTime && (!startTime || endTime < startTime)) {
      endTime = '';
      repairedRefs += 1;
    }
    const allDay = typeof rec.allDay === 'boolean' ? rec.allDay : !startTime;
    let projectId = typeof rec.projectId === 'string' && isValidId(rec.projectId) ? rec.projectId : '';
    if (projectId && !allValidProjectIds.has(projectId)) {
      projectId = '';
      repairedRefs += 1;
    }

    events.push({
      id,
      ownerId: 'import',
      title,
      notes: typeof rec.notes === 'string' ? rec.notes.slice(0, LIMITS.eventNotesMax) : '',
      kind:
        typeof rec.kind === 'string' && VALID_EVENT_KINDS.has(rec.kind as CalendarEventKind)
          ? (rec.kind as CalendarEventKind)
          : 'event',
      domain: asDomain(rec.domain, 'organising'),
      date,
      allDay,
      startTime: allDay ? '' : startTime,
      endTime: allDay ? '' : endTime,
      projectId,
      createdAt: asTimestamp(rec.createdAt, now),
      updatedAt: asTimestamp(rec.updatedAt, now),
    });
  }

  let preferences: Partial<UserPreferences> | undefined;
  if (obj.preferences && typeof obj.preferences === 'object') {
    const p = obj.preferences as Record<string, unknown>;
    preferences = {};
    if (p.theme === 'light' || p.theme === 'dark' || p.theme === 'system') {
      preferences.theme = p.theme;
    }
    if (p.editorFont === 'serif' || p.editorFont === 'sans') {
      preferences.editorFont = p.editorFont;
    }
    if (p.readingWidth === 'narrow' || p.readingWidth === 'standard' || p.readingWidth === 'wide') {
      preferences.readingWidth = p.readingWidth;
    }
    if (typeof p.defaultShelfId === 'string' && isValidId(p.defaultShelfId) && allValidShelfIds.has(p.defaultShelfId)) {
      preferences.defaultShelfId = p.defaultShelfId;
    }
  }

  const hasOptionalOsArrays =
    Array.isArray(obj.projects) ||
    Array.isArray(obj.goals) ||
    Array.isArray(obj.tasks) ||
    Array.isArray(obj.habits) ||
    Array.isArray(obj.events);

  return {
    ok: true,
    report: {
      bundle: {
        shelves,
        folios,
        projects,
        goals,
        tasks,
        habits,
        events,
        hasOptionalOsArrays,
        preferences,
      },
      counts: {
        shelves: shelves.length,
        folios: folios.length,
        projects: projects.length,
        goals: goals.length,
        tasks: tasks.length,
        habits: habits.length,
        events: events.length,
      },
      duplicates,
      repairedRefs,
      issues,
    },
  };
}

/**
 * Legacy-friendly wrapper returning validated arrays without unsafe type casts.
 */
export function validateImportPayload(raw: unknown): {
  ok: boolean;
  error?: string;
  shelves: Shelf[];
  folios: Folio[];
  projects?: Project[];
  goals?: Goal[];
  tasks?: TaskItem[];
  habits?: Habit[];
  events?: CalendarEvent[];
  preferences?: Partial<UserPreferences>;
} {
  const res = buildImportPreviewReport(raw);
  if (!res.ok) {
    return { ok: false, error: res.error, shelves: [], folios: [] };
  }
  const { bundle } = res.report;
  return {
    ok: true,
    shelves: bundle.shelves,
    folios: bundle.folios,
    projects: bundle.hasOptionalOsArrays ? bundle.projects : undefined,
    goals: bundle.hasOptionalOsArrays ? bundle.goals : undefined,
    tasks: bundle.hasOptionalOsArrays ? bundle.tasks : undefined,
    habits: bundle.hasOptionalOsArrays ? bundle.habits : undefined,
    events: bundle.hasOptionalOsArrays ? bundle.events : undefined,
    preferences: bundle.preferences,
  };
}
