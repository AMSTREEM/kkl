import { cleanWorkLog, clampHours } from '../core/retainer';
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  documentId,
  DocumentReference,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AgencyClient,
  CurrencyCode,
  FinanceEntry,
  HabitItem,
  OsCalendarEvent,
  OsCollectionName,
  OsPaginationMap,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  UserProfileData,
  VaultEntry,
} from '../types/os';
import { db, handleFirestoreError, OperationType, testFirestoreConnection } from './firebase';
import {
  emptyOsPagination,
  loadPreviewOsWorkspace,
  OS_PAGE_SIZES,
  readThemePreference,
  resetPreviewOsWorkspace,
  savePreviewOsWorkspace,
  writeThemePreference,
} from './osLocalStore';
import {
  clampNumber,
  DEFAULT_ENABLED_MODULES,
  normalizeEnabledModules,
  resolveDisplayedAmount,
  toLocalIsoDate,
} from '../core/osEngine';
import { createStarterOsWorkspace } from '../core/osSeed';
import { sanitizeUserLifeProfile } from '../core/lifeProfile';
import {
  finiteNumber,
  isOptionalIsoDate,
  normalizeEnumValue,
  normalizeOsRecordByCollection,
  OS_LIMITS,
  sanitizeMultiline,
  sanitizeOptionalIsoDate,
  sanitizeOptionalTimeHHMM,
  sanitizeStringArray,
  sanitizeText,
  sanitizeUrl,
  VALID_CLIENT_STAGE,
  VALID_CURRENCIES,
  VALID_DOMAINS,
  VALID_EVENT_KIND,
  VALID_FINANCE_TX,
  VALID_FINANCE_TYPE,
  VALID_HABIT_POLARITY,
  VALID_PROJECT_KIND,
  VALID_PROJECT_QUARTER,
  VALID_PROJECT_STATUS,
  VALID_TASK_PRIORITY,
  VALID_TASK_RECURRENCE,
  VALID_TASK_STATUS,
  VALID_VAULT_KIND,
  VALID_VAULT_STATUS,
} from '../core/osValidation';
import {
  OS_COLLECTIONS,
  runStagedReplace,
  StagedReplaceDriver,
  ValidatedOsImportBundle,
} from '../core/safeImport';

export {
  emptyOsPagination,
  loadPreviewOsWorkspace,
  OS_PAGE_SIZES,
  readThemePreference,
  resetPreviewOsWorkspace,
  savePreviewOsWorkspace,
  testFirestoreConnection,
  writeThemePreference,
};

const BATCH_LIMIT = 400;

export type OsCursorMap = Partial<Record<OsCollectionName, QueryDocumentSnapshot<DocumentData> | null>>;

export interface OsCloudLoadResult {
  profile: UserProfileData;
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
  cursors: OsCursorMap;
  pagination: OsPaginationMap;
}

// ------------------------------------------------------------------
// Payload Builders (Strict match with firestore.rules)
// ------------------------------------------------------------------
function buildProfilePayload(uid: string, profile: Partial<UserProfileData>, isCreate: boolean) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    displayName: sanitizeText(profile.displayName, OS_LIMITS.displayNameMax) || 'Workspace Member',
    theme: profile.theme === 'dark' || profile.theme === 'system' ? profile.theme : 'light',
    editorFont: profile.editorFont === 'serif' ? 'serif' : 'sans',
    readingWidth:
      profile.readingWidth === 'narrow' || profile.readingWidth === 'wide'
        ? profile.readingWidth
        : 'standard',
    currencyCode: normalizeEnumValue(profile.currencyCode, VALID_CURRENCIES, 'USD'),
    gpaScale: profile.gpaScale === '5.0_ph' ? '5.0_ph' : '4.0',
    studyStreak: Math.round(finiteNumber(profile.studyStreak, 0, 0, 5000)),
    weeklyResetDoneIds: sanitizeStringArray(profile.weeklyResetDoneIds, OS_LIMITS.weeklyResetMax, 64),
    enabledModules: normalizeEnabledModules(profile.enabledModules),
    scratchpad: sanitizeMultiline(profile.scratchpad, OS_LIMITS.scratchpadMax),
    weeklyReflection: sanitizeMultiline(profile.weeklyReflection, OS_LIMITS.reflectionMax),
    ...(profile.focusMode === 'simple' || profile.focusMode === 'full'
      ? { focusMode: profile.focusMode }
      : {}),
    ...(typeof profile.onboardingCompleted === 'boolean'
      ? { onboardingCompleted: profile.onboardingCompleted }
      : {}),
    ...(typeof profile.onboardingStepId === 'string' && sanitizeText(profile.onboardingStepId, 64)
      ? { onboardingStepId: sanitizeText(profile.onboardingStepId, 64) }
      : {}),
    ...(Array.isArray(profile.onboardingCompletedSteps)
      ? { onboardingCompletedSteps: sanitizeStringArray(profile.onboardingCompletedSteps, 30, 64) }
      : {}),
    ...(typeof profile.environmentConfigJson === 'string' &&
    new TextEncoder().encode(profile.environmentConfigJson).length <= 4000
      ? { environmentConfigJson: profile.environmentConfigJson }
      : {}),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    if (typeof profile.email === 'string' && profile.email.length <= OS_LIMITS.emailMax) {
      base.email = profile.email;
    }
    base.createdAt = serverTimestamp();
  }
  return base;
}

function buildTaskPayload(uid: string, item: TaskItem, isCreate: boolean) {
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    title: sanitizeText(item.title, OS_LIMITS.taskTitleMax) || 'Untitled Task',
    domain: normalizeEnumValue(item.domain, VALID_DOMAINS, 'life'),
    status: normalizeEnumValue(item.status, VALID_TASK_STATUS, 'todo'),
    priority: normalizeEnumValue(item.priority, VALID_TASK_PRIORITY, 'normal'),
    dueDate: sanitizeOptionalIsoDate(item.dueDate),
    dueTime: sanitizeOptionalTimeHHMM(item.dueTime),
    recurrence: normalizeEnumValue(item.recurrence, VALID_TASK_RECURRENCE, 'none'),
    areaId: sanitizeText(item.areaId, 64) || 'personal_dev',
    projectId: (item.projectId ?? '').slice(0, OS_LIMITS.idMax),
    courseId: (item.courseId ?? '').slice(0, OS_LIMITS.idMax),
    clientId: (item.clientId ?? '').slice(0, OS_LIMITS.idMax),
    notes: sanitizeMultiline(item.notes, OS_LIMITS.taskNotesMax),
    isExam: Boolean(item.isExam),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildHabitPayload(uid: string, item: HabitItem, isCreate: boolean) {
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    title: sanitizeText(item.title, OS_LIMITS.habitTitleMax) || 'Daily Habit',
    category: sanitizeText(item.category, OS_LIMITS.habitCategoryMax) || 'Personal',
    polarity: normalizeEnumValue(item.polarity, VALID_HABIT_POLARITY, 'good'),
    targetDaysPerMonth: Math.round(finiteNumber(item.targetDaysPerMonth, 20, 1, 31)),
    completedDates: sanitizeStringArray(item.completedDates, OS_LIMITS.habitDatesMax, 16)
      .filter((d) => isOptionalIsoDate(d) && d.length > 0),
    missedDates: sanitizeStringArray(item.missedDates, OS_LIMITS.habitDatesMax, 16)
      .filter((d) => isOptionalIsoDate(d) && d.length > 0),
    trackingStartDate: sanitizeOptionalIsoDate(item.trackingStartDate),
    cue: sanitizeText(item.cue, OS_LIMITS.habitCueMax),
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(item.scheduleDays)) {
    base.scheduleDays = Array.from(
      new Set(
        item.scheduleDays
          .map((d) => (typeof d === 'number' && Number.isFinite(d) ? Math.trunc(d) : -1))
          .filter((n) => n >= 0 && n <= 6)
      )
    ).slice(0, 7);
  }
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildProjectPayload(uid: string, item: ProjectOrGoal, isCreate: boolean) {
  const steps = sanitizeStringArray(item.actionSteps, OS_LIMITS.actionStepsMax, OS_LIMITS.actionStepMax);
  const stepIds = steps.map((_, idx) => item.actionStepIds?.[idx]?.slice(0, 128) || `${item.id}-step-${idx + 1}`);
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    kind: normalizeEnumValue(item.kind, VALID_PROJECT_KIND, 'project'),
    title: sanitizeText(item.title, OS_LIMITS.projectTitleMax) || 'Untitled Project',
    purpose: sanitizeMultiline(item.purpose, OS_LIMITS.projectPurposeMax),
    successCriteria: sanitizeMultiline(item.successCriteria, OS_LIMITS.projectCriteriaMax),
    domain: normalizeEnumValue(item.domain, VALID_DOMAINS, 'life'),
    areaId: sanitizeText(item.areaId, 64) || 'personal_dev',
    quarter: normalizeEnumValue(item.quarter, VALID_PROJECT_QUARTER, 'Q1'),
    status: normalizeEnumValue(item.status, VALID_PROJECT_STATUS, 'in_progress'),
    actionSteps: steps,
    actionStepIds: stepIds,
    completedActionStepIds: sanitizeStringArray(item.completedActionStepIds, OS_LIMITS.actionStepsMax, 128),
    dueDate: sanitizeOptionalIsoDate(item.dueDate),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildCoursePayload(uid: string, item: StudentCourse, isCreate: boolean) {
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    code: sanitizeText(item.code, OS_LIMITS.courseCodeMax) || 'CRS 101',
    name: sanitizeText(item.name, OS_LIMITS.courseNameMax) || 'Untitled Course',
    instructor: sanitizeText(item.instructor, OS_LIMITS.courseInstructorMax),
    schedule: sanitizeText(item.schedule, OS_LIMITS.courseScheduleMax),
    credits: finiteNumber(item.credits, 3, 0.5, 15),
    gradePoints: finiteNumber(item.gradePoints, 4, 0, 5),
    letterGrade: sanitizeText(item.letterGrade, OS_LIMITS.courseLetterMax) || 'A',
    semester: sanitizeText(item.semester, OS_LIMITS.courseSemesterMax) || 'Spring 2027',
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildClientPayload(uid: string, item: AgencyClient, isCreate: boolean) {
  const hasValidOrigCurrency =
    typeof item.originalCurrencyCode === 'string' && VALID_CURRENCIES.has(item.originalCurrencyCode);
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    name: sanitizeText(item.name, OS_LIMITS.clientNameMax) || 'Client Contact',
    company: sanitizeText(item.company, OS_LIMITS.clientCompanyMax) || 'Company',
    serviceType: sanitizeText(item.serviceType, OS_LIMITS.clientServiceMax) || 'Retainer',
    stage: normalizeEnumValue(item.stage, VALID_CLIENT_STAGE, 'lead'),
    monthlyValue: finiteNumber(item.monthlyValue, 0, 0, OS_LIMITS.moneyMax),
    ...(item.originalMonthlyValue !== undefined
      ? { originalMonthlyValue: finiteNumber(item.originalMonthlyValue, 0, 0, OS_LIMITS.moneyMax) }
      : {}),
    ...(hasValidOrigCurrency ? { originalCurrencyCode: item.originalCurrencyCode } : {}),
    ...(item.hoursIncluded !== undefined ? { hoursIncluded: clampHours(item.hoursIncluded) } : {}),
    ...(item.hoursUsed !== undefined ? { hoursUsed: clampHours(item.hoursUsed) } : {}),
    ...(typeof item.hoursMonth === 'string' && /^\d{4}-\d{2}$/.test(item.hoursMonth) ? { hoursMonth: item.hoursMonth } : {}),
    ...(item.workLog?.length ? { workLog: cleanWorkLog(item.workLog) } : {}),
    nextAction: sanitizeText(item.nextAction, OS_LIMITS.clientActionMax),
    nextActionDate: sanitizeOptionalIsoDate(item.nextActionDate),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildFinancePayload(uid: string, item: FinanceEntry, isCreate: boolean) {
  const hasValidOrigCurrency =
    typeof item.originalCurrencyCode === 'string' && VALID_CURRENCIES.has(item.originalCurrencyCode);
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    entryType: normalizeEnumValue(item.entryType, VALID_FINANCE_TYPE, 'transaction'),
    title: sanitizeText(item.title, OS_LIMITS.financeTitleMax) || 'Entry',
    amount: finiteNumber(item.amount, 0, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax),
    ...(item.originalAmount !== undefined
      ? { originalAmount: finiteNumber(item.originalAmount, 0, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax) }
      : {}),
    ...(hasValidOrigCurrency ? { originalCurrencyCode: item.originalCurrencyCode } : {}),
    txType: normalizeEnumValue(item.txType, VALID_FINANCE_TX, 'expense'),
    category: sanitizeText(item.category, OS_LIMITS.financeCategoryMax) || 'General',
    accountName: sanitizeText(item.accountName, OS_LIMITS.financeAccountMax) || 'Main',
    date: sanitizeOptionalIsoDate(item.date),
    cadence: item.cadence === 'monthly' || item.cadence === 'yearly' ? item.cadence : '',
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildVaultPayload(uid: string, item: VaultEntry, isCreate: boolean) {
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    kind: normalizeEnumValue(item.kind, VALID_VAULT_KIND, 'note'),
    title: sanitizeText(item.title, OS_LIMITS.vaultTitleMax) || 'Untitled Note',
    body: sanitizeMultiline(item.body, OS_LIMITS.vaultBodyMax),
    topic: sanitizeText(item.topic, OS_LIMITS.vaultTopicMax),
    url: sanitizeUrl(item.url),
    areaId: sanitizeText(item.areaId, 64) || 'knowledge',
    favorite: Boolean(item.favorite),
    status: normalizeEnumValue(item.status, VALID_VAULT_STATUS, 'active'),
    createdDate: sanitizeOptionalIsoDate(item.createdDate),
    contactEmail: sanitizeText(item.contactEmail, OS_LIMITS.emailMax),
    contactPhone: sanitizeText(item.contactPhone, OS_LIMITS.contactPhoneMax),
    contactOrganization: sanitizeText(item.contactOrganization, OS_LIMITS.contactOrgMax),
    contactRole: sanitizeText(item.contactRole, OS_LIMITS.contactRoleMax),
    contactLastContacted: sanitizeOptionalIsoDate(item.contactLastContacted),
    contactFollowUpDate: sanitizeOptionalIsoDate(item.contactFollowUpDate),
    contactTags: sanitizeStringArray(item.contactTags, OS_LIMITS.contactTagsMax, OS_LIMITS.contactTagMax),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildEventPayload(uid: string, item: OsCalendarEvent, isCreate: boolean) {
  const rawStart = sanitizeOptionalTimeHHMM(item.startTime);
  const rawEnd = sanitizeOptionalTimeHHMM(item.endTime);
  const allDay = typeof item.allDay === 'boolean' ? item.allDay : !rawStart;
  const startTime = allDay ? '' : rawStart;
  const endTime = allDay || !startTime || (rawEnd && rawEnd <= startTime) ? '' : rawEnd;
  const date = sanitizeOptionalIsoDate(item.date) || toLocalIsoDate();
  const base: Record<string, unknown> = {
    id: item.id,
    ownerId: uid,
    title: sanitizeText(item.title, OS_LIMITS.eventTitleMax) || 'Untitled Event',
    notes: sanitizeMultiline(item.notes, OS_LIMITS.eventNotesMax),
    kind: normalizeEnumValue(item.kind, VALID_EVENT_KIND, 'event'),
    domain: normalizeEnumValue(item.domain, VALID_DOMAINS, 'life'),
    date,
    allDay,
    startTime,
    endTime,
    projectId: (item.projectId ?? '').slice(0, OS_LIMITS.idMax),
    courseId: (item.courseId ?? '').slice(0, OS_LIMITS.idMax),
    clientId: (item.clientId ?? '').slice(0, OS_LIMITS.idMax),
    updatedAt: serverTimestamp(),
  };
  if (typeof item.googleEventId === 'string' && item.googleEventId.trim()) {
    base.googleEventId = item.googleEventId.trim().slice(0, OS_LIMITS.googleEventIdMax);
  }
  if (item.syncSource === 'forma' || item.syncSource === 'google') {
    base.syncSource = item.syncSource;
  }
  if (typeof item.googleUpdatedAt === 'string' && item.googleUpdatedAt.trim()) {
    base.googleUpdatedAt = item.googleUpdatedAt.trim().slice(0, OS_LIMITS.googleUpdatedAtMax);
  }
  if (isCreate) base.createdAt = serverTimestamp();
  return base;
}

function buildAnyPayload(col: OsCollectionName, uid: string, item: unknown, isCreate: boolean) {
  switch (col) {
    case 'tasks': return buildTaskPayload(uid, item as TaskItem, isCreate);
    case 'habits': return buildHabitPayload(uid, item as HabitItem, isCreate);
    case 'projects': return buildProjectPayload(uid, item as ProjectOrGoal, isCreate);
    case 'courses': return buildCoursePayload(uid, item as StudentCourse, isCreate);
    case 'clients': return buildClientPayload(uid, item as AgencyClient, isCreate);
    case 'finance': return buildFinancePayload(uid, item as FinanceEntry, isCreate);
    case 'vault': return buildVaultPayload(uid, item as VaultEntry, isCreate);
    case 'events': return buildEventPayload(uid, item as OsCalendarEvent, isCreate);
  }
}

// ------------------------------------------------------------------
// Generic Cursor Pagination Helpers
// ------------------------------------------------------------------
function mapDoc<T>(col: OsCollectionName, d: QueryDocumentSnapshot<DocumentData>, uid: string): T {
  const data = d.data();
  return normalizeOsRecordByCollection(col, { ...data, id: d.id, ownerId: uid }, uid, d.id) as T;
}

export async function fetchOsCollectionPage<T>(
  uid: string,
  col: OsCollectionName,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<{ items: T[]; lastDoc: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean }> {
  const pageSize = OS_PAGE_SIZES[col];
  const ref = collection(db, 'users', uid, col);
  const constraints = cursor
    ? [orderBy(documentId()), startAfter(cursor), limit(pageSize + 1)]
    : [orderBy(documentId()), limit(pageSize + 1)];
  try {
    const snap = await getDocs(query(ref, ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map((d) => mapDoc<T>(col, d, uid)),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/${col}`);
  }
}

export async function fetchAllRemoteIds(uid: string): Promise<Record<OsCollectionName, Set<string>>> {
  const result = {} as Record<OsCollectionName, Set<string>>;
  try {
    await Promise.all(
      OS_COLLECTIONS.map(async (col) => {
        const ids = new Set<string>();
        let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
        while (true) {
          const ref = collection(db, 'users', uid, col);
          const snap = await getDocs(
            cursor
              ? query(ref, orderBy(documentId()), startAfter(cursor), limit(400))
              : query(ref, orderBy(documentId()), limit(400))
          );
          for (const d of snap.docs) ids.add(d.id);
          if (snap.docs.length < 400) break;
          cursor = snap.docs[snap.docs.length - 1] as QueryDocumentSnapshot<DocumentData>;
        }
        result[col] = ids;
      })
    );
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

export async function ensureCloudOsWorkspace(
  uid: string,
  displayName: string,
  email: string | null
): Promise<OsCloudLoadResult> {
  const userRef = doc(db, 'users', uid);
  let profile: UserProfileData;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data();
      profile = {
        ownerId: uid,
        email: typeof d.email === 'string' && d.email.length <= OS_LIMITS.emailMax ? d.email : email ?? undefined,
        displayName: sanitizeText(d.displayName, OS_LIMITS.displayNameMax) || displayName || 'Member',
        theme: d.theme === 'dark' || d.theme === 'system' ? d.theme : 'light',
        editorFont: d.editorFont === 'serif' ? 'serif' : 'sans',
        readingWidth: d.readingWidth === 'narrow' || d.readingWidth === 'wide' ? d.readingWidth : 'standard',
        currencyCode: normalizeEnumValue(d.currencyCode, VALID_CURRENCIES, 'USD'),
        gpaScale: d.gpaScale === '5.0_ph' ? '5.0_ph' : '4.0',
        studyStreak: Math.round(finiteNumber(d.studyStreak, 0, 0, 5000)),
        weeklyResetDoneIds: sanitizeStringArray(d.weeklyResetDoneIds, OS_LIMITS.weeklyResetMax, 64),
        enabledModules: normalizeEnabledModules(d.enabledModules),
        scratchpad: sanitizeMultiline(d.scratchpad, OS_LIMITS.scratchpadMax),
        weeklyReflection: sanitizeMultiline(d.weeklyReflection, OS_LIMITS.reflectionMax),
        focusMode: d.focusMode === 'simple' ? 'simple' : 'full',
        onboardingCompleted: Boolean(d.onboardingCompleted),
        onboardingStepId:
          typeof d.onboardingStepId === 'string' && sanitizeText(d.onboardingStepId, 64)
            ? sanitizeText(d.onboardingStepId, 64)
            : 'welcome',
        onboardingCompletedSteps: sanitizeStringArray(d.onboardingCompletedSteps, 30, 64),
        ...(typeof d.environmentConfigJson === 'string' && d.environmentConfigJson.length <= 4000
          ? { environmentConfigJson: d.environmentConfigJson }
          : {}),
        userLifeProfile: (() => {
          if (typeof d.environmentConfigJson !== 'string' || !d.environmentConfigJson.trim()) return undefined;
          try {
            const parsed = JSON.parse(d.environmentConfigJson) as { userLifeProfile?: unknown };
            return sanitizeUserLifeProfile(parsed.userLifeProfile);
          } catch {
            return undefined;
          }
        })(),
      };
    } else {
      profile = {
        ownerId: uid,
        email: email ?? undefined,
        displayName: sanitizeText(displayName, OS_LIMITS.displayNameMax) || 'Workspace Member',
        theme: readThemePreference(),
        editorFont: 'sans',
        readingWidth: 'standard',
        currencyCode: 'USD',
        gpaScale: '4.0',
        studyStreak: 0,
        weeklyResetDoneIds: [],
        enabledModules: [...DEFAULT_ENABLED_MODULES],
        scratchpad: '',
        weeklyReflection: '',
        focusMode: 'full',
        onboardingCompleted: false,
        onboardingStepId: 'welcome',
        onboardingCompletedSteps: [],
      };
      await setDoc(userRef, buildProfilePayload(uid, profile, true));
    }

    const [tRes, hRes, pRes, cRes, clRes, fRes, vRes, eRes] = await Promise.all([
      fetchOsCollectionPage<TaskItem>(uid, 'tasks'),
      fetchOsCollectionPage<HabitItem>(uid, 'habits'),
      fetchOsCollectionPage<ProjectOrGoal>(uid, 'projects'),
      fetchOsCollectionPage<StudentCourse>(uid, 'courses'),
      fetchOsCollectionPage<AgencyClient>(uid, 'clients'),
      fetchOsCollectionPage<FinanceEntry>(uid, 'finance'),
      fetchOsCollectionPage<VaultEntry>(uid, 'vault'),
      fetchOsCollectionPage<OsCalendarEvent>(uid, 'events'),
    ]);

    return {
      profile,
      tasks: tRes.items,
      habits: hRes.items,
      projects: pRes.items,
      courses: cRes.items,
      clients: clRes.items,
      finance: fRes.items,
      vault: vRes.items,
      events: eRes.items,
      cursors: {
        tasks: tRes.lastDoc,
        habits: hRes.lastDoc,
        projects: pRes.lastDoc,
        courses: cRes.lastDoc,
        clients: clRes.lastDoc,
        finance: fRes.lastDoc,
        vault: vRes.lastDoc,
        events: eRes.lastDoc,
      },
      pagination: {
        tasks: { hasMore: tRes.hasMore, loading: false, error: null },
        habits: { hasMore: hRes.hasMore, loading: false, error: null },
        projects: { hasMore: pRes.hasMore, loading: false, error: null },
        courses: { hasMore: cRes.hasMore, loading: false, error: null },
        clients: { hasMore: clRes.hasMore, loading: false, error: null },
        finance: { hasMore: fRes.hasMore, loading: false, error: null },
        vault: { hasMore: vRes.hasMore, loading: false, error: null },
        events: { hasMore: eRes.hasMore, loading: false, error: null },
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

function getFirestoreErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) return 'permission-denied';
  if (msg.includes('not-found') || msg.includes('No document to update')) return 'not-found';
  return '';
}

export async function updateCloudProfile(uid: string, next: UserProfileData): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, buildProfilePayload(uid, next, false));
  } catch (error) {
    const code = getFirestoreErrorCode(error);
    if (code === 'not-found' || code === 'permission-denied') {
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, buildProfilePayload(uid, next, true));
          return;
        }
        const existingData = snap.data();
        const email =
          typeof existingData.email === 'string' && existingData.email.length <= OS_LIMITS.emailMax
            ? existingData.email
            : typeof next.email === 'string' && next.email.length <= OS_LIMITS.emailMax
            ? next.email
            : undefined;
        const cleanPayload = buildProfilePayload(uid, { ...next, email }, false);
        if (typeof email === 'string') {
          cleanPayload.email = email;
        }
        cleanPayload.createdAt = existingData.createdAt ?? serverTimestamp();
        await setDoc(userRef, cleanPayload);
        return;
      } catch (recoveryError) {
        handleFirestoreError(recoveryError, OperationType.UPDATE, `users/${uid}`);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function upsertOsDoc(
  uid: string,
  col: OsCollectionName,
  item: { id: string },
  isCreate: boolean
): Promise<void> {
  const ref = doc(db, 'users', uid, col, item.id);
  try {
    if (isCreate) {
      await setDoc(ref, buildAnyPayload(col, uid, item, true));
    } else {
      await updateDoc(ref, buildAnyPayload(col, uid, item, false));
    }
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `users/${uid}/${col}/${item.id}`);
  }
}

export async function deleteOsDoc(uid: string, col: OsCollectionName, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/${col}/${id}`);
  }
}

type BatchOp =
  | { type: 'set'; ref: DocumentReference<DocumentData>; data: Record<string, unknown> }
  | { type: 'update'; ref: DocumentReference<DocumentData>; data: Record<string, unknown> }
  | { type: 'delete'; ref: DocumentReference<DocumentData> };

async function commitOpsChunked(ops: BatchOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const chunk = ops.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') batch.set(op.ref, op.data);
      else if (op.type === 'update') batch.update(op.ref, op.data);
      else batch.delete(op.ref);
    }
    await batch.commit();
  }
}

/**
 * Recoverable relationship cleanup: clears references first in bounded batches,
 * then deletes the parent record last so partial failures never silently leave orphans.
 */
export async function deleteWithRelationshipCleanup(
  uid: string,
  parentCol: 'projects' | 'courses' | 'clients',
  parentId: string
): Promise<void> {
  const refField = parentCol === 'projects' ? 'projectId' : parentCol === 'courses' ? 'courseId' : 'clientId';
  const cleanupOps: BatchOp[] = [];
  try {
    const [taskSnap, eventSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), where(refField, '==', parentId))),
      getDocs(query(collection(db, 'users', uid, 'events'), where('ownerId', '==', uid), where(refField, '==', parentId))),
    ]);
    for (const d of taskSnap.docs) {
      cleanupOps.push({ type: 'update', ref: d.ref, data: { [refField]: '', updatedAt: serverTimestamp() } });
    }
    for (const d of eventSnap.docs) {
      cleanupOps.push({ type: 'update', ref: d.ref, data: { [refField]: '', updatedAt: serverTimestamp() } });
    }
    // Commit reference cleanup before deleting parent document.
    if (cleanupOps.length > 0) await commitOpsChunked(cleanupOps);
    await deleteDoc(doc(db, 'users', uid, parentCol, parentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/${parentCol}/${parentId}`);
  }
}

export async function switchCloudCurrency(
  uid: string,
  nextCurrency: CurrencyCode,
  clients: AgencyClient[],
  finance: FinanceEntry[],
  profile: UserProfileData
): Promise<{ clients: AgencyClient[]; finance: FinanceEntry[] }> {
  const safeNextCurrency = normalizeEnumValue(nextCurrency, VALID_CURRENCIES, 'USD');
  const safeBaseCurrency = normalizeEnumValue(profile.currencyCode, VALID_CURRENCIES, 'USD');
  const updatedClients = clients.map((c) => {
    const origVal = finiteNumber(c.originalMonthlyValue ?? c.monthlyValue, 0, 0, OS_LIMITS.moneyMax);
    const origCur = normalizeEnumValue(c.originalCurrencyCode, VALID_CURRENCIES, safeBaseCurrency);
    return {
      ...c,
      originalMonthlyValue: origVal,
      originalCurrencyCode: origCur,
      monthlyValue: finiteNumber(
        resolveDisplayedAmount(finiteNumber(c.monthlyValue, 0, 0, OS_LIMITS.moneyMax), origVal, origCur, safeNextCurrency),
        0,
        0,
        OS_LIMITS.moneyMax
      ),
    };
  });
  const updatedFinance = finance.map((f) => {
    const origVal = finiteNumber(f.originalAmount ?? f.amount, 0, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax);
    const origCur = normalizeEnumValue(f.originalCurrencyCode, VALID_CURRENCIES, safeBaseCurrency);
    return {
      ...f,
      originalAmount: origVal,
      originalCurrencyCode: origCur,
      amount: finiteNumber(
        resolveDisplayedAmount(
          finiteNumber(f.amount, 0, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax),
          origVal,
          origCur,
          safeNextCurrency
        ),
        0,
        -OS_LIMITS.moneyMax,
        OS_LIMITS.moneyMax
      ),
    };
  });
  const ops: BatchOp[] = [
    ...updatedClients.map((c) => ({
      type: 'update' as const,
      ref: doc(db, 'users', uid, 'clients', c.id),
      data: {
        monthlyValue: clampNumber(c.monthlyValue, 0, OS_LIMITS.moneyMax),
        originalMonthlyValue: c.originalMonthlyValue,
        originalCurrencyCode: c.originalCurrencyCode,
        updatedAt: serverTimestamp(),
      },
    })),
    ...updatedFinance.map((f) => ({
      type: 'update' as const,
      ref: doc(db, 'users', uid, 'finance', f.id),
      data: {
        amount: clampNumber(f.amount, -OS_LIMITS.moneyMax, OS_LIMITS.moneyMax),
        originalAmount: f.originalAmount,
        originalCurrencyCode: f.originalCurrencyCode,
        updatedAt: serverTimestamp(),
      },
    })),
  ];
  try {
    if (ops.length > 0) await commitOpsChunked(ops);
    await updateDoc(doc(db, 'users', uid), { currencyCode: safeNextCurrency, updatedAt: serverTimestamp() });
    return { clients: updatedClients, finance: updatedFinance };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/currency`);
  }
}

export async function seedCloudOsStarter(uid: string): Promise<{
  createdCount: number;
  skippedCount: number;
  added: Record<OsCollectionName, unknown[]>;
}> {
  const starter = createStarterOsWorkspace(uid);
  try {
    const remoteIds = await fetchAllRemoteIds(uid);
    const ops: BatchOp[] = [];
    const added: Record<OsCollectionName, unknown[]> = {
      tasks: [], habits: [], projects: [], courses: [], clients: [], finance: [], vault: [], events: [],
    };
    let skippedCount = 0;

    for (const col of OS_COLLECTIONS) {
      const items = starter[col] as { id: string }[];
      for (const item of items) {
        if (remoteIds[col].has(item.id)) {
          skippedCount += 1;
        } else {
          added[col].push(item);
          ops.push({ type: 'set', ref: doc(db, 'users', uid, col, item.id), data: buildAnyPayload(col, uid, item, true) });
        }
      }
    }

    if (ops.length > 0) await commitOpsChunked(ops);
    return { createdCount: ops.length, skippedCount, added };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/starter`);
  }
}

export async function executeCloudSafeMerge(params: {
  uid: string;
  bundle: ValidatedOsImportBundle;
  remoteIds: Record<OsCollectionName, Set<string>>;
}): Promise<{ written: number; skipped: number }> {
  const { uid, bundle, remoteIds } = params;
  const ops: BatchOp[] = [];
  let skipped = 0;

  for (const col of OS_COLLECTIONS) {
    const existing = remoteIds[col] ?? new Set<string>();
    const items = bundle[col] as { id: string }[];
    for (const item of items) {
      if (existing.has(item.id)) {
        skipped += 1;
      } else {
        ops.push({
          type: 'set',
          ref: doc(db, 'users', uid, col, item.id),
          data: buildAnyPayload(col, uid, { ...item, ownerId: uid }, true),
        });
      }
    }
  }

  if (ops.length > 0) await commitOpsChunked(ops);
  return { written: ops.length, skipped };
}

export async function executeCloudStagedReplace(params: {
  uid: string;
  bundle: ValidatedOsImportBundle;
  profile: UserProfileData;
  onProgress?: (p: { phase: 'staging' | 'verifying' | 'pruning' | 'done' | 'error'; completed: number; total: number; message: string }) => void;
}) {
  const { uid, bundle, profile, onProgress } = params;
  const existingRemote = await fetchAllRemoteIds(uid);
  const driver: StagedReplaceDriver = {
    writeBatch: async (col, docs) => {
      const existingSet = existingRemote[col] ?? new Set<string>();
      const batch = writeBatch(db);
      for (const d of docs) {
        const ref = doc(db, 'users', uid, col, d.id);
        if (existingSet.has(d.id)) {
          batch.update(ref, buildAnyPayload(col, uid, { ...d, ownerId: uid }, false));
        } else {
          batch.set(ref, buildAnyPayload(col, uid, { ...d, ownerId: uid }, true));
        }
      }
      await batch.commit();
    },
    verifyIds: async (col, ids) => {
      const missingIds: string[] = [];
      for (const id of ids) {
        const snap = await getDoc(doc(db, 'users', uid, col, id));
        if (!snap.exists()) missingIds.push(id);
      }
      return { missingIds };
    },
    listRemoteIds: async (col) => {
      const all = await fetchAllRemoteIds(uid);
      return Array.from(all[col]);
    },
    deleteBatch: async (col, ids) => {
      const batch = writeBatch(db);
      for (const id of ids) {
        batch.delete(doc(db, 'users', uid, col, id));
      }
      await batch.commit();
    },
  };

  const res = await runStagedReplace({ bundle, driver, batchSize: BATCH_LIMIT, onProgress });
  if (res.ok && bundle.profile) {
    await updateCloudProfile(uid, { ...profile, ...bundle.profile, ownerId: uid });
  }
  return res;
}

export async function retryPruneStaleDocs(
  uid: string,
  remaining: { col: OsCollectionName; ids: string[] }[]
): Promise<{ pruned: number; remaining: { col: OsCollectionName; ids: string[] }[] }> {
  let pruned = 0;
  const stillLeft: { col: OsCollectionName; ids: string[] }[] = [];
  for (const group of remaining) {
    const failedIds: string[] = [];
    for (let i = 0; i < group.ids.length; i += BATCH_LIMIT) {
      const chunk = group.ids.slice(i, i + BATCH_LIMIT);
      try {
        const batch = writeBatch(db);
        for (const id of chunk) batch.delete(doc(db, 'users', uid, group.col, id));
        await batch.commit();
        pruned += chunk.length;
      } catch {
        failedIds.push(...chunk);
      }
    }
    if (failedIds.length > 0) stillLeft.push({ col: group.col, ids: failedIds });
  }
  return { pruned, remaining: stillLeft };
}
