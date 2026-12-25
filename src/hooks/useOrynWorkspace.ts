import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AgencyClient,
  CurrencyCode,
  FailedOp,
  FinanceEntry,
  GpaScale,
  HabitItem,
  ImportMode,
  ImportProgress,
  OptionalModuleId,
  OsCalendarEvent,
  OsCollectionName,
  OsPaginationMap,
  ProjectOrGoal,
  SaveState,
  StudentCourse,
  TaskItem,
  TaskStatus,
  ThemeMode,
  UserProfileData,
  VaultEntry,
} from '../types/os';
import type { OsCursorMap } from '../lib/osStore';
import {
  emptyOsPagination,
  loadPreviewOsWorkspace,
  readCloudSessionHint,
  readPreviewSessionHint,
  readThemePreference,
  resetPreviewOsWorkspace,
  savePreviewOsWorkspace,
  writeCloudSessionHint,
  writePreviewSessionHint,
  writeThemePreference,
} from '../lib/osLocalStore';
import {
  clearRefField,
  computeNextRecurrenceDate,
  DEFAULT_ENABLED_MODULES,
  mergeRecordsById,
  resolveDisplayedAmount,
  toLocalIsoDate,
} from '../core/osEngine';
import { createStarterOsWorkspace } from '../core/osSeed';
import { generateSafeId, validateEntityReferences, validateEventTimeRange } from '../core/osValidation';
import {
  detectRemoteConflicts,
  OS_COLLECTIONS,
  partitionMergeRecords,
  RemoteConflictReport,
  ValidatedOsImportBundle,
} from '../core/safeImport';
import { ConfirmedWorkspaceAction } from '../core/onboarding';
import { ToastItem } from '../components/ToastHost';

export type AppMode = 'landing' | 'preview' | 'cloud';

interface RetryEntry {
  op: FailedOp;
  retryFn: () => Promise<void>;
}

let cloudStorePromise: Promise<typeof import('../lib/osStore')> | null = null;
function getCloudStore() {
  if (!cloudStorePromise) cloudStorePromise = import('../lib/osStore');
  return cloudStorePromise;
}

let firebaseAuthPromise: Promise<typeof import('../lib/firebaseAuth')> | null = null;
function getFirebaseAuth() {
  if (!firebaseAuthPromise) firebaseAuthPromise = import('../lib/firebaseAuth');
  return firebaseAuthPromise;
}

function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded');
}

const upsertOsDoc = async (...args: Parameters<typeof import('../lib/osStore').upsertOsDoc>) =>
  (await getCloudStore()).upsertOsDoc(...args);
const deleteOsDoc = async (...args: Parameters<typeof import('../lib/osStore').deleteOsDoc>) =>
  (await getCloudStore()).deleteOsDoc(...args);
const deleteWithRelationshipCleanup = async (
  ...args: Parameters<typeof import('../lib/osStore').deleteWithRelationshipCleanup>
) => (await getCloudStore()).deleteWithRelationshipCleanup(...args);
const updateCloudProfile = async (...args: Parameters<typeof import('../lib/osStore').updateCloudProfile>) =>
  (await getCloudStore()).updateCloudProfile(...args);
const ensureCloudOsWorkspace = async (
  ...args: Parameters<typeof import('../lib/osStore').ensureCloudOsWorkspace>
) => (await getCloudStore()).ensureCloudOsWorkspace(...args);
const fetchOsCollectionPage = async (
  ...args: Parameters<typeof import('../lib/osStore').fetchOsCollectionPage>
) => (await getCloudStore()).fetchOsCollectionPage(...args);
const switchCloudCurrency = async (
  ...args: Parameters<typeof import('../lib/osStore').switchCloudCurrency>
) => (await getCloudStore()).switchCloudCurrency(...args);
const fetchAllRemoteIds = async (...args: Parameters<typeof import('../lib/osStore').fetchAllRemoteIds>) =>
  (await getCloudStore()).fetchAllRemoteIds(...args);
const executeCloudSafeMerge = async (
  ...args: Parameters<typeof import('../lib/osStore').executeCloudSafeMerge>
) => (await getCloudStore()).executeCloudSafeMerge(...args);
const executeCloudStagedReplace = async (
  ...args: Parameters<typeof import('../lib/osStore').executeCloudStagedReplace>
) => (await getCloudStore()).executeCloudStagedReplace(...args);
const retryPruneStaleDocs = async (
  ...args: Parameters<typeof import('../lib/osStore').retryPruneStaleDocs>
) => (await getCloudStore()).retryPruneStaleDocs(...args);
const seedCloudOsStarter = async (...args: Parameters<typeof import('../lib/osStore').seedCloudOsStarter>) =>
  (await getCloudStore()).seedCloudOsStarter(...args);

const EMPTY_PROFILE: UserProfileData = {
  ownerId: 'preview',
  displayName: 'Member',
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

function computeInitialBootState() {
  const hasCloudHint = typeof window !== 'undefined' && readCloudSessionHint();
  const hasPreviewHint = typeof window !== 'undefined' && readPreviewSessionHint();
  const wantsAutostart =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';
  if (!hasCloudHint && (wantsAutostart || hasPreviewHint)) {
    const snap = loadPreviewOsWorkspace();
    return {
      authReady: true,
      mode: 'preview' as AppMode,
      profile: snap as UserProfileData,
      tasks: snap.tasks,
      habits: snap.habits,
      projects: snap.projects,
      courses: snap.courses,
      clients: snap.clients,
      finance: snap.finance,
      vault: snap.vault,
      events: snap.events,
    };
  }
  return {
    authReady: !hasCloudHint,
    mode: 'landing' as AppMode,
    profile: EMPTY_PROFILE,
    tasks: [] as TaskItem[],
    habits: [] as HabitItem[],
    projects: [] as ProjectOrGoal[],
    courses: [] as StudentCourse[],
    clients: [] as AgencyClient[],
    finance: [] as FinanceEntry[],
    vault: [] as VaultEntry[],
    events: [] as OsCalendarEvent[],
  };
}

export function useOrynWorkspace(
  pushToast: (msg: string, tone?: ToastItem['tone'], actionLabel?: string, onAction?: () => void) => void,
  onConfirmedAction?: (action: ConfirmedWorkspaceAction) => void
) {
  const onConfirmedActionRef = useRef(onConfirmedAction);
  useEffect(() => {
    onConfirmedActionRef.current = onConfirmedAction;
  }, [onConfirmedAction]);
  const [initialBoot] = useState(computeInitialBootState);
  const [authReady, setAuthReady] = useState(initialBoot.authReady);
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(user);
  useEffect(() => { userRef.current = user; }, [user]);
  const [mode, setMode] = useState<AppMode>(initialBoot.mode);
  const modeRef = useRef<AppMode>(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfileData>(initialBoot.profile);
  const [tasks, setTasks] = useState<TaskItem[]>(initialBoot.tasks);
  const [habits, setHabits] = useState<HabitItem[]>(initialBoot.habits);
  const [projects, setProjects] = useState<ProjectOrGoal[]>(initialBoot.projects);
  const [courses, setCourses] = useState<StudentCourse[]>(initialBoot.courses);
  const [clients, setClients] = useState<AgencyClient[]>(initialBoot.clients);
  const [finance, setFinance] = useState<FinanceEntry[]>(initialBoot.finance);
  const [vault, setVault] = useState<VaultEntry[]>(initialBoot.vault);
  const [events, setEvents] = useState<OsCalendarEvent[]>(initialBoot.events);

  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [pendingCount, setPendingCount] = useState(0);
  const [failedOps, setFailedOps] = useState<FailedOp[]>([]);
  const [pagination, setPagination] = useState<OsPaginationMap>(emptyOsPagination);
  const [signOutBlockedOpen, setSignOutBlockedOpen] = useState(false);
  const [signOutErrorMsg, setSignOutErrorMsg] = useState<string | null>(null);
  const [pendingCleanup, setPendingCleanup] = useState<{ col: OsCollectionName; ids: string[] }[]>([]);

  const cursorsRef = useRef<OsCursorMap>({});
  const authGenRef = useRef(0);
  const profileWriteGenRef = useRef(0);
  const prevSignedInUidRef = useRef<string | null>(null);
  const retryMapRef = useRef<Map<string, RetryEntry>>(new Map());
  const inFlightRetryRef = useRef<Set<string>>(new Set());

  // Always-fresh mirrors preventing stale closures across rapid sequential mutations
  const profileRef = useRef<UserProfileData>(profile);
  const tasksRef = useRef<TaskItem[]>(tasks);
  const habitsRef = useRef<HabitItem[]>(habits);
  const projectsRef = useRef<ProjectOrGoal[]>(projects);
  const coursesRef = useRef<StudentCourse[]>(courses);
  const clientsRef = useRef<AgencyClient[]>(clients);
  const financeRef = useRef<FinanceEntry[]>(finance);
  const vaultRef = useRef<VaultEntry[]>(vault);
  const eventsRef = useRef<OsCalendarEvent[]>(events);

  useEffect(() => { profileRef.current = profile; }, [profile]);
  useEffect(() => { tasksRef.current = tasks; }, [tasks]);
  useEffect(() => { habitsRef.current = habits; }, [habits]);
  useEffect(() => { projectsRef.current = projects; }, [projects]);
  useEffect(() => { coursesRef.current = courses; }, [courses]);
  useEffect(() => { clientsRef.current = clients; }, [clients]);
  useEffect(() => { financeRef.current = finance; }, [finance]);
  useEffect(() => { vaultRef.current = vault; }, [vault]);
  useEffect(() => { eventsRef.current = events; }, [events]);

  // Debounced dirty tracking for vault note editor + scratchpad + reflection
  const pendingVaultMapRef = useRef<Map<string, VaultEntry>>(new Map());
  const pendingVaultTimerRef = useRef<number | null>(null);
  const pendingProfilePatchRef = useRef<Partial<UserProfileData> | null>(null);
  const pendingProfileTimerRef = useRef<number | null>(null);
  const paginationRef = useRef<OsPaginationMap>(pagination);
  useEffect(() => { paginationRef.current = pagination; }, [pagination]);
  const previewSaveTimerRef = useRef<number | null>(null);
  const pendingPreviewSnapshotRef = useRef<Parameters<typeof savePreviewOsWorkspace>[0] | null>(null);

  const ownerId = mode === 'cloud' && user ? user.uid : 'preview';

  const formatErr = useCallback((err: unknown, fallback: string) => {
    if (isQuotaError(err)) return 'Daily Firestore quota exceeded. Try again after midnight Pacific.';
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'You appear to be offline.';
    if (err instanceof Error && err.message) {
      let msg = err.message;
      if (msg.startsWith('{') && msg.includes('"error"')) {
        try {
          const parsed = JSON.parse(msg) as { error?: unknown };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            msg = parsed.error.trim();
          }
        } catch {
          // Keep original message
        }
      }
      if (msg.toLowerCase().includes('quota exceeded')) {
        return 'Daily Firestore quota exceeded. Try again after midnight Pacific.';
      }
      if (msg.toLowerCase().includes('permission-denied') || msg.toLowerCase().includes('insufficient permissions')) {
        return 'Permission denied while saving to your account. Please sign in again or retry.';
      }
      if (msg.length < 180) return msg;
    }
    return fallback;
  }, []);

  const retryFailedOpRef = useRef<(id: string) => Promise<void>>(async () => {});

  const clearFailure = useCallback((id: string) => {
    if (retryMapRef.current.delete(id)) {
      const next = Array.from(retryMapRef.current.values()).map((r) => r.op);
      setFailedOps(next);
      if (next.length === 0) setSaveState('saved');
    }
  }, []);

  const recordFailure = useCallback(
    (id: string, label: string, err: unknown, retryFn: () => Promise<void>) => {
      const message = formatErr(err, `Failed: ${label}`);
      retryMapRef.current.set(id, {
        op: { id, label, message, timestamp: new Date().toISOString() },
        retryFn,
      });
      setFailedOps(Array.from(retryMapRef.current.values()).map((r) => r.op));
      setSaveState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      pushToast(`${label} failed.`, 'danger', 'Retry', () => {
        void retryFailedOpRef.current(id);
      });
    },
    [formatErr, pushToast]
  );

  const retryFailedOp = useCallback(
    async (id: string) => {
      const entry = retryMapRef.current.get(id);
      if (!entry || inFlightRetryRef.current.has(id)) return;
      inFlightRetryRef.current.add(id);
      entry.op = { ...entry.op, retrying: true };
      setFailedOps(Array.from(retryMapRef.current.values()).map((r) => r.op));
      try {
        await entry.retryFn();
        clearFailure(id);
        pushToast(`Retried “${entry.op.label}”.`, 'positive');
      } catch (err) {
        entry.op = { ...entry.op, retrying: false, message: formatErr(err, 'Retry failed.') };
        setFailedOps(Array.from(retryMapRef.current.values()).map((r) => r.op));
        pushToast(`Retry failed: ${entry.op.label}`, 'danger');
      } finally {
        inFlightRetryRef.current.delete(id);
      }
    },
    [clearFailure, formatErr, pushToast]
  );

  useEffect(() => {
    retryFailedOpRef.current = retryFailedOp;
  }, [retryFailedOp]);

  const dismissFailedOp = useCallback((id: string) => clearFailure(id), [clearFailure]);

  const runMutation = useCallback(
    async (params: {
      opId: string;
      extraClearOpIds?: string[];
      label: string;
      optimistic?: () => void;
      rollback?: () => void;
      cloudCall: () => Promise<void>;
      onConfirmed?: () => void;
      successMessage?: string;
    }): Promise<boolean> => {
      params.optimistic?.();
      if (modeRef.current !== 'cloud') {
        if (params.successMessage) pushToast(params.successMessage, 'positive');
        setSaveState('saved');
        params.onConfirmed?.();
        return true;
      }
      setPendingCount((c) => c + 1);
      setSaveState('saving');
      try {
        await params.cloudCall();
        clearFailure(params.opId);
        if (params.extraClearOpIds) {
          for (const extraId of params.extraClearOpIds) clearFailure(extraId);
        }
        if (params.successMessage) pushToast(params.successMessage, 'positive');
        setSaveState(retryMapRef.current.size > 0 ? 'error' : 'saved');
        params.onConfirmed?.();
        return true;
      } catch (err) {
        params.rollback?.();
        recordFailure(params.opId, params.label, err, async () => {
          params.optimistic?.();
          await params.cloudCall();
          params.onConfirmed?.();
        });
        return false;
      } finally {
        setPendingCount((c) => Math.max(0, c - 1));
      }
    },
    [clearFailure, recordFailure, pushToast]
  );

  // Flush ALL pending debounced saves (vault notes + scratchpad + reflection)
  const flushPendingSaves = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (pendingVaultTimerRef.current) {
      window.clearTimeout(pendingVaultTimerRef.current);
      pendingVaultTimerRef.current = null;
    }
    if (pendingProfileTimerRef.current) {
      window.clearTimeout(pendingProfileTimerRef.current);
      pendingProfileTimerRef.current = null;
    }

    const activeUser = userRef.current;
    if (modeRef.current !== 'cloud' || !activeUser) {
      pendingVaultMapRef.current.clear();
      pendingProfilePatchRef.current = null;
      return { ok: true };
    }

    const uid = activeUser.uid;
    const vaultBatch = Array.from(pendingVaultMapRef.current.values());
    const patchSnapshot = pendingProfilePatchRef.current;
    const profSnapshot: UserProfileData | null = patchSnapshot
      ? { ...profileRef.current, ...patchSnapshot, ownerId: uid }
      : null;
    pendingVaultMapRef.current.clear();
    pendingProfilePatchRef.current = null;

    if (vaultBatch.length === 0 && !profSnapshot) {
      return retryMapRef.current.size === 0
        ? { ok: true }
        : { ok: false, error: `${retryMapRef.current.size} failed operation(s) remain unresolved.` };
    }

    setPendingCount((c) => c + 1);
    setSaveState('saving');
    try {
      const vaultResults = await Promise.allSettled(
        vaultBatch.map((entry) => upsertOsDoc(uid, 'vault', entry, false))
      );
      const profileResult = profSnapshot
        ? await Promise.allSettled([updateCloudProfile(uid, profSnapshot)])
        : [];

      let firstError: unknown = null;

      vaultResults.forEach((res, idx) => {
        const entry = vaultBatch[idx];
        const opId = `vault_save:${entry.id}`;
        if (res.status === 'fulfilled') {
          clearFailure(opId);
          clearFailure(`vlt_upd:${entry.id}`);
        } else {
          if (!firstError) firstError = res.reason;
          if (!pendingVaultMapRef.current.has(entry.id)) {
            pendingVaultMapRef.current.set(entry.id, entry);
          }
          recordFailure(opId, `Save “${entry.title}”`, res.reason, async () => {
            await upsertOsDoc(uid, 'vault', entry, false);
            pendingVaultMapRef.current.delete(entry.id);
            clearFailure(`vlt_upd:${entry.id}`);
          });
        }
      });

      if (profSnapshot && profileResult[0]) {
        const res = profileResult[0];
        if (res.status === 'fulfilled') {
          clearFailure('profile_debounce');
          clearFailure('upd_profile');
        } else {
          if (!firstError) firstError = res.reason;
          if (patchSnapshot) {
            pendingProfilePatchRef.current = {
              ...patchSnapshot,
              ...(pendingProfilePatchRef.current || {}),
            };
          }
          recordFailure('profile_debounce', 'Save notes & preferences', res.reason, async () => {
            await updateCloudProfile(uid, { ...profileRef.current, ...patchSnapshot, ownerId: uid });
            clearFailure('upd_profile');
          });
        }
      }

      if (firstError) {
        const msg = formatErr(firstError, 'Could not flush unsaved changes.');
        setSaveState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        return { ok: false, error: msg };
      }

      setSaveState(retryMapRef.current.size > 0 ? 'error' : 'saved');
      return retryMapRef.current.size === 0
        ? { ok: true }
        : { ok: false, error: `${retryMapRef.current.size} failed operation(s) remain unresolved.` };
    } finally {
      setPendingCount((c) => Math.max(0, c - 1));
    }
  }, [clearFailure, recordFailure, formatErr]);

  const scheduleVaultSave = useCallback(
    (entry: VaultEntry) => {
      if (modeRef.current !== 'cloud' || !userRef.current) return;
      pendingVaultMapRef.current.set(entry.id, entry);
      setSaveState('saving');
      if (pendingVaultTimerRef.current) window.clearTimeout(pendingVaultTimerRef.current);
      pendingVaultTimerRef.current = window.setTimeout(() => {
        void flushPendingSaves();
      }, 900);
    },
    [flushPendingSaves]
  );

  const scheduleProfileSave = useCallback(
    (patch: Partial<UserProfileData>) => {
      if (modeRef.current !== 'cloud' || !userRef.current) return;
      pendingProfilePatchRef.current = { ...(pendingProfilePatchRef.current || {}), ...patch };
      setSaveState('saving');
      if (pendingProfileTimerRef.current) window.clearTimeout(pendingProfileTimerRef.current);
      pendingProfileTimerRef.current = window.setTimeout(() => {
        void flushPendingSaves();
      }, 900);
    },
    [flushPendingSaves]
  );

  // Warn user before closing tab with unresolved edits
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingVaultMapRef.current.size > 0 || pendingProfilePatchRef.current !== null || pendingCount > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [pendingCount]);

  useEffect(() => {
    return () => {
      if (pendingVaultTimerRef.current) {
        window.clearTimeout(pendingVaultTimerRef.current);
        pendingVaultTimerRef.current = null;
      }
      if (pendingProfileTimerRef.current) {
        window.clearTimeout(pendingProfileTimerRef.current);
        pendingProfileTimerRef.current = null;
      }
    };
  }, []);

  // Apply theme attribute to document root
  useEffect(() => {
    const root = document.documentElement;
    const apply = (resolved: 'light' | 'dark') => {
      root.setAttribute('data-theme', resolved);
      root.classList.toggle('dark', resolved === 'dark');
    };
    if (profile.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches ? 'dark' : 'light');
      const onChange = (ev: MediaQueryListEvent) => apply(ev.matches ? 'dark' : 'light');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    apply(profile.theme);
    writeThemePreference(profile.theme);
  }, [profile.theme]);

  // Auth subscription (lazy-loaded so Landing & Preview paint immediately without Firebase blocking)
  useEffect(() => {
    let disposed = false;
    let unsub: (() => void) | undefined;
    const wantsAutostart = new URLSearchParams(window.location.search).get('autostart') === '1';

    void getFirebaseAuth()
      .then(({ subscribeAuthState }) => {
        if (disposed) return;
        unsub = subscribeAuthState(async (nextUser) => {
          const gen = ++authGenRef.current;
          setUser(nextUser);
          if (nextUser) {
            writeCloudSessionHint(true);
            writePreviewSessionHint(false);
            prevSignedInUidRef.current = nextUser.uid;
            setLoadingCloud(true);
            try {
              const store = await getCloudStore();
              void store.testFirestoreConnection();
              const data = await store.ensureCloudOsWorkspace(
                nextUser.uid,
                nextUser.displayName || 'Workspace Member',
                nextUser.email
              );
              if (gen !== authGenRef.current) return;
              setProfile(data.profile);
              setTasks(data.tasks);
              setHabits(data.habits);
              setProjects(data.projects);
              setCourses(data.courses);
              setClients(data.clients);
              setFinance(data.finance);
              setVault(data.vault);
              setEvents(data.events);
              cursorsRef.current = data.cursors;
              setPagination(data.pagination);
              setMode('cloud');
              setSaveState('saved');
            } catch (err) {
              if (gen !== authGenRef.current) return;
              pushToast(formatErr(err, 'Could not load cloud workspace. Please refresh or retry.'), 'danger');
              setSaveState('error');
            } finally {
              if (gen === authGenRef.current) {
                setLoadingCloud(false);
                setAuthReady(true);
              }
            }
          } else {
            writeCloudSessionHint(false);
            // Clear any previously authenticated user's in-memory records on external sign-out/session loss
            const wasSignedIn = prevSignedInUidRef.current !== null;
            if (wasSignedIn) {
              writePreviewSessionHint(false);
              prevSignedInUidRef.current = null;
              pendingVaultMapRef.current.clear();
              pendingProfilePatchRef.current = null;
              retryMapRef.current.clear();
              setFailedOps([]);
              setPendingCleanup([]);
              const resetProf: UserProfileData = { ...EMPTY_PROFILE, theme: readThemePreference() };
              profileRef.current = resetProf;
              tasksRef.current = [];
              habitsRef.current = [];
              projectsRef.current = [];
              coursesRef.current = [];
              clientsRef.current = [];
              financeRef.current = [];
              vaultRef.current = [];
              eventsRef.current = [];
              setProfile(resetProf);
              setTasks([]);
              setHabits([]);
              setProjects([]);
              setCourses([]);
              setClients([]);
              setFinance([]);
              setVault([]);
              setEvents([]);
              cursorsRef.current = {};
              setPagination(emptyOsPagination());
              setMode('landing');
              setSaveState('saved');
            }
            if (!wasSignedIn && (wantsAutostart || readPreviewSessionHint()) && modeRef.current !== 'preview') {
              const snap = loadPreviewOsWorkspace();
              setProfile(snap);
              setTasks(snap.tasks);
              setHabits(snap.habits);
              setProjects(snap.projects);
              setCourses(snap.courses);
              setClients(snap.clients);
              setFinance(snap.finance);
              setVault(snap.vault);
              setEvents(snap.events);
              setPagination(emptyOsPagination());
              setMode('preview');
            }
            setAuthReady(true);
          }
        });
      })
      .catch(() => {
        if (!disposed) setAuthReady(true);
      });

    return () => {
      disposed = true;
      unsub?.();
    };
  }, [formatErr, pushToast]);

  // Persist local preview changes with debouncing and guaranteed flush on page hide/unload
  const flushPreviewSnapshot = useCallback(() => {
    if (previewSaveTimerRef.current) {
      window.clearTimeout(previewSaveTimerRef.current);
      previewSaveTimerRef.current = null;
    }
    const snap = pendingPreviewSnapshotRef.current;
    if (!snap) return;
    pendingPreviewSnapshotRef.current = null;
    savePreviewOsWorkspace(snap);
  }, []);

  useEffect(() => {
    if (mode !== 'preview') {
      if (previewSaveTimerRef.current) {
        window.clearTimeout(previewSaveTimerRef.current);
        previewSaveTimerRef.current = null;
      }
      pendingPreviewSnapshotRef.current = null;
      return;
    }
    pendingPreviewSnapshotRef.current = {
      ...profile,
      ownerId: 'preview',
      tasks,
      habits,
      projects,
      courses,
      clients,
      finance,
      vault,
      events,
    };
    if (previewSaveTimerRef.current) window.clearTimeout(previewSaveTimerRef.current);
    previewSaveTimerRef.current = window.setTimeout(() => {
      flushPreviewSnapshot();
    }, 300);
    return () => {
      if (previewSaveTimerRef.current) {
        window.clearTimeout(previewSaveTimerRef.current);
        previewSaveTimerRef.current = null;
      }
    };
  }, [mode, profile, tasks, habits, projects, courses, clients, finance, vault, events, flushPreviewSnapshot]);

  useEffect(() => {
    if (mode !== 'preview') return;
    const onHide = () => flushPreviewSnapshot();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushPreviewSnapshot();
    };
    window.addEventListener('beforeunload', onHide);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', onHide);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [mode, flushPreviewSnapshot]);

  // Pagination helpers
  const loadMoreCollection = useCallback(
    async (col: OsCollectionName) => {
      if (mode !== 'cloud' || !user) return;
      const cursor = cursorsRef.current[col];
      const pageMeta = paginationRef.current[col];
      if (!cursor || !pageMeta.hasMore || pageMeta.loading) return;
      setPagination((prev) => ({ ...prev, [col]: { ...prev[col], loading: true, error: null } }));
      try {
        const res = await fetchOsCollectionPage(user.uid, col, cursor);
        cursorsRef.current[col] = res.lastDoc;
        setPagination((prev) => ({ ...prev, [col]: { hasMore: res.hasMore, loading: false, error: null } }));
        switch (col) {
          case 'tasks': setTasks((prev) => mergeRecordsById(prev, res.items as TaskItem[])); break;
          case 'habits': setHabits((prev) => mergeRecordsById(prev, res.items as HabitItem[])); break;
          case 'projects': setProjects((prev) => mergeRecordsById(prev, res.items as ProjectOrGoal[])); break;
          case 'courses': setCourses((prev) => mergeRecordsById(prev, res.items as StudentCourse[])); break;
          case 'clients': setClients((prev) => mergeRecordsById(prev, res.items as AgencyClient[])); break;
          case 'finance': setFinance((prev) => mergeRecordsById(prev, res.items as FinanceEntry[])); break;
          case 'vault': setVault((prev) => mergeRecordsById(prev, res.items as VaultEntry[])); break;
          case 'events': setEvents((prev) => mergeRecordsById(prev, res.items as OsCalendarEvent[])); break;
        }
      } catch (err) {
        const msg = formatErr(err, `Failed to load more ${col}.`);
        setPagination((prev) => ({ ...prev, [col]: { ...prev[col], loading: false, error: msg } }));
        pushToast(msg, 'danger');
      }
    },
    [mode, user, formatErr, pushToast]
  );

  // Auth Actions
  const enterPreview = useCallback(() => {
    if (previewSaveTimerRef.current) {
      window.clearTimeout(previewSaveTimerRef.current);
      previewSaveTimerRef.current = null;
    }
    pendingPreviewSnapshotRef.current = null;
    const snap = loadPreviewOsWorkspace();
    setProfile(snap);
    setTasks(snap.tasks);
    setHabits(snap.habits);
    setProjects(snap.projects);
    setCourses(snap.courses);
    setClients(snap.clients);
    setFinance(snap.finance);
    setVault(snap.vault);
    setEvents(snap.events);
    setPagination(emptyOsPagination());
    retryMapRef.current.clear();
    setFailedOps([]);
    writePreviewSessionHint(true);
    setMode('preview');
    setSaveState('saved');
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const { signInWithGooglePopup } = await getFirebaseAuth();
      await signInWithGooglePopup();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) setAuthError('Sign-in cancelled.');
      else if (msg.includes('popup-blocked')) setAuthError('Popup blocked by browser. Allow popups or use preview mode.');
      else setAuthError('Unable to sign in with Google.');
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const finishSignOut = useCallback(async () => {
    try {
      pendingVaultMapRef.current.clear();
      pendingProfilePatchRef.current = null;
      if (pendingVaultTimerRef.current) {
        window.clearTimeout(pendingVaultTimerRef.current);
        pendingVaultTimerRef.current = null;
      }
      if (pendingProfileTimerRef.current) {
        window.clearTimeout(pendingProfileTimerRef.current);
        pendingProfileTimerRef.current = null;
      }
      const { signOutFirebase } = await getFirebaseAuth();
      await signOutFirebase();
      writeCloudSessionHint(false);
      writePreviewSessionHint(false);
      const resetProf: UserProfileData = { ...EMPTY_PROFILE, theme: readThemePreference() };
      profileRef.current = resetProf;
      tasksRef.current = [];
      habitsRef.current = [];
      projectsRef.current = [];
      coursesRef.current = [];
      clientsRef.current = [];
      financeRef.current = [];
      vaultRef.current = [];
      eventsRef.current = [];
      setSignOutBlockedOpen(false);
      setSignOutErrorMsg(null);
      setPendingCleanup([]);
      setMode('landing');
      setProfile(resetProf);
      setTasks([]);
      setHabits([]);
      setProjects([]);
      setCourses([]);
      setClients([]);
      setFinance([]);
      setVault([]);
      setEvents([]);
      cursorsRef.current = {};
      retryMapRef.current.clear();
      setFailedOps([]);
      setPagination(emptyOsPagination());
      setSaveState('saved');
      pushToast('Signed out cleanly.', 'neutral');
    } catch {
      pushToast('Sign-out failed. Please retry.', 'danger');
    }
  }, [pushToast]);

  const requestSignOut = useCallback(async () => {
    const flush = await flushPendingSaves();
    if (!flush.ok) {
      setSignOutErrorMsg(flush.error ?? 'Some edits could not be saved.');
      setSignOutBlockedOpen(true);
      return;
    }
    await finishSignOut();
  }, [flushPendingSaves, finishSignOut]);

  // Reference guard helper reading fresh refs
  const checkRefs = useCallback(
    (item: { projectId?: string; courseId?: string; clientId?: string }) =>
      validateEntityReferences(item, {
        projectIds: new Set(projectsRef.current.map((p) => p.id)),
        courseIds: new Set(coursesRef.current.map((c) => c.id)),
        clientIds: new Set(clientsRef.current.map((cl) => cl.id)),
      }),
    []
  );

  // Profile updates (merges pending debounced patches + avoids stale rollbacks)
  const updateProfilePatch = useCallback(
    async (patch: Partial<UserProfileData>, debounced = false): Promise<boolean> => {
      const activeUser = userRef.current;
      const isCloud = modeRef.current === 'cloud' && Boolean(activeUser);
      const activeOwnerId = isCloud && activeUser ? activeUser.uid : 'preview';
      const prevSnapshot = profileRef.current;
      const mergedPending = debounced
        ? patch
        : { ...pendingProfilePatchRef.current, ...patch };
      const next: UserProfileData = { ...prevSnapshot, ...mergedPending, ownerId: activeOwnerId };
      profileRef.current = next;
      setProfile((curr) => ({ ...curr, ...mergedPending, ownerId: activeOwnerId }));
      if (!isCloud || !activeUser) return true;
      if (debounced) {
        scheduleProfileSave(patch);
        return true;
      }
      if (pendingProfileTimerRef.current) {
        window.clearTimeout(pendingProfileTimerRef.current);
        pendingProfileTimerRef.current = null;
      }
      pendingProfilePatchRef.current = null;
      const writeGen = ++profileWriteGenRef.current;
      const revertedFields: Partial<UserProfileData> = {};
      for (const key of Object.keys(mergedPending) as (keyof UserProfileData)[]) {
        (revertedFields as Record<string, unknown>)[key] = prevSnapshot[key];
      }
      return runMutation({
        opId: 'upd_profile',
        extraClearOpIds: ['profile_debounce'],
        label: 'Update settings',
        rollback: () => {
          // Only rollback if no newer profile mutation superseded this write.
          if (profileWriteGenRef.current !== writeGen) return;
          setProfile((curr) => {
            const restored = { ...curr, ...revertedFields };
            profileRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => updateCloudProfile(activeUser.uid, next),
      });
    },
    [scheduleProfileSave, runMutation]
  );

  const changeCurrency = useCallback(
    async (nextCurrency: CurrencyCode): Promise<boolean> => {
      const prevClients = clientsRef.current;
      const prevFinance = financeRef.current;
      const prevProfile = profileRef.current;
      const convertLocal = () => {
        setProfile((p) => {
          const next = { ...p, currencyCode: nextCurrency };
          profileRef.current = next;
          return next;
        });
        setClients((arr) => {
          const next = arr.map((c) => {
            const orig = c.originalMonthlyValue ?? c.monthlyValue;
            const origCur = c.originalCurrencyCode ?? prevProfile.currencyCode;
            return {
              ...c,
              originalMonthlyValue: orig,
              originalCurrencyCode: origCur,
              monthlyValue: resolveDisplayedAmount(c.monthlyValue, orig, origCur, nextCurrency),
            };
          });
          clientsRef.current = next;
          return next;
        });
        setFinance((arr) => {
          const next = arr.map((f) => {
            const orig = f.originalAmount ?? f.amount;
            const origCur = f.originalCurrencyCode ?? prevProfile.currencyCode;
            return {
              ...f,
              originalAmount: orig,
              originalCurrencyCode: origCur,
              amount: resolveDisplayedAmount(f.amount, orig, origCur, nextCurrency),
            };
          });
          financeRef.current = next;
          return next;
        });
      };
      return runMutation({
        opId: 'upd_currency',
        label: `Switch currency to ${nextCurrency}`,
        optimistic: convertLocal,
        rollback: () => {
          profileRef.current = prevProfile;
          clientsRef.current = prevClients;
          financeRef.current = prevFinance;
          setProfile(prevProfile);
          setClients(prevClients);
          setFinance(prevFinance);
        },
        cloudCall: async () => {
          const activeUser = userRef.current;
          if (!activeUser) throw new Error('Not signed in.');
          await switchCloudCurrency(activeUser.uid, nextCurrency, prevClients, prevFinance, prevProfile);
        },
        successMessage: `Currency switched to ${nextCurrency}.`,
      });
    },
    [runMutation]
  );

  const toggleModule = useCallback(
    (moduleId: OptionalModuleId): Promise<boolean> => {
      const curr = profileRef.current.enabledModules ?? [];
      const next = curr.includes(moduleId)
        ? curr.filter((m) => m !== moduleId)
        : [...curr, moduleId];
      return updateProfilePatch({ enabledModules: next });
    },
    [updateProfilePatch]
  );

  const toggleWeeklyResetStep = useCallback(
    (stepId: string): Promise<boolean> => {
      const curr = profileRef.current.weeklyResetDoneIds ?? [];
      const next = curr.includes(stepId)
        ? curr.filter((id) => id !== stepId)
        : [...curr, stepId];
      return updateProfilePatch({ weeklyResetDoneIds: next });
    },
    [updateProfilePatch]
  );

  // Tasks CRUD
  const createTask = useCallback(
    async (input: Omit<TaskItem, 'id' | 'ownerId'>) => {
      const refCheck = checkRefs(input);
      if (!refCheck.valid) pushToast(refCheck.warnings[0], 'danger');
      const task: TaskItem = {
        ...input,
        id: generateSafeId('task'),
        ownerId,
        projectId: input.projectId && projectsRef.current.some((p) => p.id === input.projectId) ? input.projectId : '',
        courseId: input.courseId && coursesRef.current.some((c) => c.id === input.courseId) ? input.courseId : '',
        clientId: input.clientId && clientsRef.current.some((cl) => cl.id === input.clientId) ? input.clientId : '',
      };
      return runMutation({
        opId: `task_add:${task.id}`,
        label: `Add task “${task.title}”`,
        optimistic: () => {
          setTasks((prev) => {
            const next = [task, ...prev];
            tasksRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setTasks((prev) => {
            const next = prev.filter((t) => t.id !== task.id);
            tasksRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'tasks', task, true),
        onConfirmed: () =>
          onConfirmedActionRef.current?.({ type: 'task_created', id: task.id, title: task.title }),
        successMessage: `Added “${task.title}”.`,
      });
    },
    [ownerId, checkRefs, runMutation, pushToast]
  );

  const updateTask = useCallback(
    async (next: TaskItem) => {
      const prev = tasksRef.current.find((t) => t.id === next.id);
      return runMutation({
        opId: `task_upd:${next.id}`,
        label: `Update “${next.title}”`,
        optimistic: () => {
          setTasks((arr) => {
            const updated = arr.map((t) => (t.id === next.id ? next : t));
            tasksRef.current = updated;
            return updated;
          });
        },
        rollback: () => {
          if (!prev) return;
          setTasks((arr) => {
            const restored = arr.map((t) => (t.id === next.id ? prev : t));
            tasksRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'tasks', next, false),
      });
    },
    [ownerId, runMutation]
  );

  const setTaskStatus = useCallback(
    async (id: string, status: TaskStatus) => {
      const target = tasksRef.current.find((t) => t.id === id);
      if (!target) return false;
      const ok = await updateTask({ ...target, status });
      if (
        ok &&
        status === 'done' &&
        target.status !== 'done' &&
        target.recurrence &&
        target.recurrence !== 'none'
      ) {
        const anchorDate = target.dueDate || toLocalIsoDate();
        const nextDue = computeNextRecurrenceDate(anchorDate, target.recurrence);
        const alreadyScheduled = tasksRef.current.some(
          (t) =>
            t.status !== 'done' &&
            t.title.trim().toLowerCase() === target.title.trim().toLowerCase() &&
            t.dueDate === nextDue &&
            t.recurrence === target.recurrence
        );
        if (!alreadyScheduled) {
          const spawned = await createTask({
            title: target.title,
            domain: target.domain,
            status: 'todo',
            priority: target.priority,
            dueDate: nextDue,
            dueTime: target.dueTime,
            recurrence: target.recurrence,
            areaId: target.areaId,
            projectId: target.projectId,
            courseId: target.courseId,
            clientId: target.clientId,
            isExam: target.isExam,
            notes: target.notes,
          });
          if (spawned) {
            pushToast(`Next occurrence scheduled for ${nextDue}.`, 'positive');
          }
        }
      }
      return ok;
    },
    [updateTask, createTask, pushToast]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const removed = tasksRef.current.find((t) => t.id === id);
      return runMutation({
        opId: `task_del:${id}`,
        label: 'Delete task',
        optimistic: () => {
          setTasks((arr) => {
            const next = arr.filter((t) => t.id !== id);
            tasksRef.current = next;
            return next;
          });
        },
        rollback: () => {
          if (!removed) return;
          setTasks((arr) => {
            const next = arr.some((t) => t.id === removed.id) ? arr : [removed, ...arr];
            tasksRef.current = next;
            return next;
          });
        },
        cloudCall: () => deleteOsDoc(ownerId, 'tasks', id),
        successMessage: 'Task deleted.',
      });
    },
    [ownerId, runMutation]
  );

  // Habits CRUD (supports done / missed / unknown cycling!)
  const createHabit = useCallback(
    async (input: Omit<HabitItem, 'id' | 'ownerId'>) => {
      const habit: HabitItem = { ...input, id: generateSafeId('habit'), ownerId };
      return runMutation({
        opId: `habit_add:${habit.id}`,
        label: `Add habit “${habit.title}”`,
        optimistic: () => {
          setHabits((prev) => {
            const next = [...prev, habit];
            habitsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setHabits((prev) => {
            const next = prev.filter((h) => h.id !== habit.id);
            habitsRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'habits', habit, true),
        onConfirmed: () =>
          onConfirmedActionRef.current?.({ type: 'habit_created', id: habit.id, title: habit.title }),
        successMessage: `Tracking “${habit.title}”.`,
      });
    },
    [ownerId, runMutation]
  );

  const cycleHabitDate = useCallback(
    async (habitId: string, iso: string, modeCycle: 'toggle' | 'tri' = 'toggle') => {
      const target = habitsRef.current.find((h) => h.id === habitId);
      if (!target) return false;
      const completed = target.completedDates ?? [];
      const missedList = target.missedDates ?? [];
      const done = completed.includes(iso);
      const missed = missedList.includes(iso);
      let nextDone = completed.filter((d) => d !== iso);
      let nextMissed = missedList.filter((d) => d !== iso);

      if (modeCycle === 'tri') {
        if (!done && !missed) nextDone = [...nextDone, iso].sort().slice(-120);
        else if (done) nextMissed = [...nextMissed, iso].sort().slice(-120);
      } else {
        if (!done) nextDone = [...nextDone, iso].sort().slice(-120);
      }

      const next: HabitItem = { ...target, completedDates: nextDone, missedDates: nextMissed };
      return runMutation({
        opId: `habit_log:${habitId}:${iso}`,
        label: 'Update habit log',
        optimistic: () => {
          setHabits((arr) => {
            const updated = arr.map((h) => (h.id === habitId ? next : h));
            habitsRef.current = updated;
            return updated;
          });
        },
        rollback: () => {
          setHabits((arr) => {
            const restored = arr.map((h) => (h.id === habitId ? target : h));
            habitsRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'habits', next, false),
        onConfirmed: () => {
          if (nextDone.includes(iso)) {
            onConfirmedActionRef.current?.({ type: 'habit_logged', id: habitId });
          }
        },
      });
    },
    [ownerId, runMutation]
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      const removed = habitsRef.current.find((h) => h.id === id);
      return runMutation({
        opId: `habit_del:${id}`,
        label: 'Delete habit',
        optimistic: () => {
          setHabits((arr) => {
            const next = arr.filter((h) => h.id !== id);
            habitsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          if (!removed) return;
          setHabits((arr) => {
            const next = arr.some((h) => h.id === removed.id) ? arr : [...arr, removed];
            habitsRef.current = next;
            return next;
          });
        },
        cloudCall: () => deleteOsDoc(ownerId, 'habits', id),
        successMessage: 'Habit removed.',
      });
    },
    [ownerId, runMutation]
  );

  // Projects & Goals CRUD (with recoverable cascade reference cleanup)
  const createProject = useCallback(
    async (input: Omit<ProjectOrGoal, 'id' | 'ownerId'>) => {
      const id = generateSafeId('proj');
      const steps = Array.isArray(input.actionSteps) ? input.actionSteps : [];
      const project: ProjectOrGoal = {
        ...input,
        actionSteps: steps,
        id,
        ownerId,
        actionStepIds: steps.map((_, idx) => `${id}-step-${idx + 1}`),
        completedActionStepIds: input.completedActionStepIds ?? [],
      };
      return runMutation({
        opId: `proj_add:${id}`,
        label: `Create “${project.title}”`,
        optimistic: () => {
          setProjects((prev) => {
            const next = [project, ...prev];
            projectsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setProjects((prev) => {
            const next = prev.filter((p) => p.id !== id);
            projectsRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'projects', project, true),
        onConfirmed: () =>
          onConfirmedActionRef.current?.({
            type: 'project_created',
            id: project.id,
            title: project.title,
          }),
        successMessage: `Created “${project.title}”.`,
      });
    },
    [ownerId, runMutation]
  );

  const updateProject = useCallback(
    async (next: ProjectOrGoal) => {
      const prev = projectsRef.current.find((p) => p.id === next.id);
      return runMutation({
        opId: `proj_upd:${next.id}`,
        label: `Update “${next.title}”`,
        optimistic: () => {
          setProjects((arr) => {
            const updated = arr.map((p) => (p.id === next.id ? next : p));
            projectsRef.current = updated;
            return updated;
          });
        },
        rollback: () => {
          if (!prev) return;
          setProjects((arr) => {
            const restored = arr.map((p) => (p.id === next.id ? prev : p));
            projectsRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'projects', next, false),
      });
    },
    [ownerId, runMutation]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      const prevP = projectsRef.current;
      const prevT = tasksRef.current;
      const prevE = eventsRef.current;
      return runMutation({
        opId: `proj_del:${id}`,
        label: 'Delete project',
        optimistic: () => {
          setProjects((arr) => {
            const next = arr.filter((p) => p.id !== id);
            projectsRef.current = next;
            return next;
          });
          setTasks((arr) => {
            const next = clearRefField(arr, 'projectId', id).updated;
            tasksRef.current = next;
            return next;
          });
          setEvents((arr) => {
            const next = clearRefField(arr, 'projectId', id).updated;
            eventsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          projectsRef.current = prevP;
          tasksRef.current = prevT;
          eventsRef.current = prevE;
          setProjects(prevP);
          setTasks(prevT);
          setEvents(prevE);
        },
        cloudCall: () => deleteWithRelationshipCleanup(ownerId, 'projects', id),
        successMessage: 'Project deleted and linked references cleared.',
      });
    },
    [ownerId, runMutation]
  );

  // Courses CRUD (with cascade cleanup)
  const createCourse = useCallback(
    async (input: Omit<StudentCourse, 'id' | 'ownerId'>) => {
      const course: StudentCourse = { ...input, id: generateSafeId('course'), ownerId };
      return runMutation({
        opId: `crs_add:${course.id}`,
        label: `Add course ${course.code}`,
        optimistic: () => {
          setCourses((prev) => {
            const next = [...prev, course];
            coursesRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setCourses((prev) => {
            const next = prev.filter((c) => c.id !== course.id);
            coursesRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'courses', course, true),
        successMessage: `Added ${course.code}.`,
      });
    },
    [ownerId, runMutation]
  );

  const updateCourse = useCallback(
    async (next: StudentCourse) => {
      const prev = coursesRef.current.find((c) => c.id === next.id);
      return runMutation({
        opId: `crs_upd:${next.id}`,
        label: `Update ${next.code}`,
        optimistic: () => {
          setCourses((arr) => {
            const updated = arr.map((c) => (c.id === next.id ? next : c));
            coursesRef.current = updated;
            return updated;
          });
        },
        rollback: () => {
          if (!prev) return;
          setCourses((arr) => {
            const restored = arr.map((c) => (c.id === next.id ? prev : c));
            coursesRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'courses', next, false),
      });
    },
    [ownerId, runMutation]
  );

  const deleteCourse = useCallback(
    async (id: string) => {
      const prevC = coursesRef.current;
      const prevT = tasksRef.current;
      const prevE = eventsRef.current;
      return runMutation({
        opId: `crs_del:${id}`,
        label: 'Delete course',
        optimistic: () => {
          setCourses((arr) => {
            const next = arr.filter((c) => c.id !== id);
            coursesRef.current = next;
            return next;
          });
          setTasks((arr) => {
            const next = clearRefField(arr, 'courseId', id).updated;
            tasksRef.current = next;
            return next;
          });
          setEvents((arr) => {
            const next = clearRefField(arr, 'courseId', id).updated;
            eventsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          coursesRef.current = prevC;
          tasksRef.current = prevT;
          eventsRef.current = prevE;
          setCourses(prevC);
          setTasks(prevT);
          setEvents(prevE);
        },
        cloudCall: () => deleteWithRelationshipCleanup(ownerId, 'courses', id),
        successMessage: 'Course removed and linked references cleared.',
      });
    },
    [ownerId, runMutation]
  );

  // Clients CRUD (with cascade cleanup & original currency retention)
  const createClient = useCallback(
    async (input: Omit<AgencyClient, 'id' | 'ownerId'>) => {
      const client: AgencyClient = {
        ...input,
        id: generateSafeId('client'),
        ownerId,
        originalMonthlyValue: input.originalMonthlyValue ?? input.monthlyValue,
        originalCurrencyCode: input.originalCurrencyCode ?? profileRef.current.currencyCode,
      };
      return runMutation({
        opId: `cli_add:${client.id}`,
        label: `Add client ${client.company}`,
        optimistic: () => {
          setClients((prev) => {
            const next = [client, ...prev];
            clientsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setClients((prev) => {
            const next = prev.filter((c) => c.id !== client.id);
            clientsRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'clients', client, true),
        successMessage: `Added ${client.company}.`,
      });
    },
    [ownerId, runMutation]
  );

  const updateClient = useCallback(
    async (next: AgencyClient) => {
      const prev = clientsRef.current.find((c) => c.id === next.id);
      return runMutation({
        opId: `cli_upd:${next.id}`,
        label: `Update ${next.company}`,
        optimistic: () => {
          setClients((arr) => {
            const updated = arr.map((c) => (c.id === next.id ? next : c));
            clientsRef.current = updated;
            return updated;
          });
        },
        rollback: () => {
          if (!prev) return;
          setClients((arr) => {
            const restored = arr.map((c) => (c.id === next.id ? prev : c));
            clientsRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'clients', next, false),
      });
    },
    [ownerId, runMutation]
  );

  const deleteClient = useCallback(
    async (id: string) => {
      const prevCl = clientsRef.current;
      const prevT = tasksRef.current;
      const prevE = eventsRef.current;
      return runMutation({
        opId: `cli_del:${id}`,
        label: 'Delete client',
        optimistic: () => {
          setClients((arr) => {
            const next = arr.filter((c) => c.id !== id);
            clientsRef.current = next;
            return next;
          });
          setTasks((arr) => {
            const next = clearRefField(arr, 'clientId', id).updated;
            tasksRef.current = next;
            return next;
          });
          setEvents((arr) => {
            const next = clearRefField(arr, 'clientId', id).updated;
            eventsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          clientsRef.current = prevCl;
          tasksRef.current = prevT;
          eventsRef.current = prevE;
          setClients(prevCl);
          setTasks(prevT);
          setEvents(prevE);
        },
        cloudCall: () => deleteWithRelationshipCleanup(ownerId, 'clients', id),
        successMessage: 'Client removed and linked references cleared.',
      });
    },
    [ownerId, runMutation]
  );

  // Finance CRUD
  const createFinanceEntry = useCallback(
    async (input: Omit<FinanceEntry, 'id' | 'ownerId'>) => {
      const entry: FinanceEntry = {
        ...input,
        id: generateSafeId('fin'),
        ownerId,
        originalAmount: input.originalAmount ?? input.amount,
        originalCurrencyCode: input.originalCurrencyCode ?? profileRef.current.currencyCode,
      };
      return runMutation({
        opId: `fin_add:${entry.id}`,
        label: `Log “${entry.title}”`,
        optimistic: () => {
          setFinance((prev) => {
            const next = [entry, ...prev];
            financeRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setFinance((prev) => {
            const next = prev.filter((f) => f.id !== entry.id);
            financeRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'finance', entry, true),
        successMessage: `Logged “${entry.title}”.`,
      });
    },
    [ownerId, runMutation]
  );

  const deleteFinanceEntry = useCallback(
    async (id: string) => {
      const removed = financeRef.current.find((f) => f.id === id);
      return runMutation({
        opId: `fin_del:${id}`,
        label: 'Delete finance entry',
        optimistic: () => {
          setFinance((arr) => {
            const next = arr.filter((f) => f.id !== id);
            financeRef.current = next;
            return next;
          });
        },
        rollback: () => {
          if (!removed) return;
          setFinance((arr) => {
            const next = arr.some((f) => f.id === removed.id) ? arr : [removed, ...arr];
            financeRef.current = next;
            return next;
          });
        },
        cloudCall: () => deleteOsDoc(ownerId, 'finance', id),
        successMessage: 'Finance entry removed.',
      });
    },
    [ownerId, runMutation]
  );

  // Vault / Inbox / Health / Personal CRM CRUD (with debounced dirty save & save status!)
  const createVaultEntry = useCallback(
    async (input: Omit<VaultEntry, 'id' | 'ownerId'>): Promise<{ ok: boolean; entry: VaultEntry }> => {
      const entry: VaultEntry = { ...input, id: generateSafeId('vault'), ownerId };
      const ok = await runMutation({
        opId: `vlt_add:${entry.id}`,
        label: `Save “${entry.title}”`,
        optimistic: () => {
          setVault((prev) => {
            const next = [entry, ...prev];
            vaultRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setVault((prev) => {
            const next = prev.filter((v) => v.id !== entry.id);
            vaultRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'vault', entry, true),
        onConfirmed: () => {
          if (entry.kind === 'inbox' || entry.status === 'to_review') {
            onConfirmedActionRef.current?.({
              type: 'vault_inbox_created',
              id: entry.id,
              title: entry.title,
            });
          } else if (entry.kind !== 'contact') {
            onConfirmedActionRef.current?.({
              type: 'vault_note_created',
              id: entry.id,
              title: entry.title,
            });
          }
        },
        successMessage: `Saved “${entry.title}”.`,
      });
      return { ok, entry };
    },
    [ownerId, runMutation]
  );

  const updateVaultEntry = useCallback(
    async (next: VaultEntry, debounced = false): Promise<boolean> => {
      const prev = vaultRef.current.find((v) => v.id === next.id);
      setVault((arr) => {
        const updated = arr.map((v) => (v.id === next.id ? next : v));
        vaultRef.current = updated;
        return updated;
      });
      if (modeRef.current !== 'cloud') return true;
      if (debounced) {
        scheduleVaultSave(next);
        return true;
      }
      pendingVaultMapRef.current.delete(next.id);
      const activeUid = userRef.current?.uid ?? ownerId;
      return runMutation({
        opId: `vlt_upd:${next.id}`,
        extraClearOpIds: [`vault_save:${next.id}`],
        label: `Update “${next.title}”`,
        rollback: () => {
          if (!prev) return;
          setVault((arr) => {
            const restored = arr.map((v) => (v.id === next.id ? prev : v));
            vaultRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(activeUid, 'vault', next, false),
      });
    },
    [ownerId, scheduleVaultSave, runMutation]
  );

  const deleteVaultEntry = useCallback(
    async (id: string) => {
      const removed = vaultRef.current.find((v) => v.id === id);
      pendingVaultMapRef.current.delete(id);
      return runMutation({
        opId: `vlt_del:${id}`,
        label: 'Delete vault item',
        optimistic: () => {
          setVault((arr) => {
            const next = arr.filter((v) => v.id !== id);
            vaultRef.current = next;
            return next;
          });
        },
        rollback: () => {
          if (!removed) return;
          setVault((arr) => {
            const next = arr.some((v) => v.id === removed.id) ? arr : [removed, ...arr];
            vaultRef.current = next;
            return next;
          });
        },
        cloudCall: () => deleteOsDoc(ownerId, 'vault', id),
        successMessage: 'Item removed.',
      });
    },
    [ownerId, runMutation]
  );

  // Calendar Events CRUD
  const createEvent = useCallback(
    async (input: Omit<OsCalendarEvent, 'id' | 'ownerId'>) => {
      const isAllDay = input.allDay ?? !input.startTime;
      const startTime = isAllDay ? '' : input.startTime;
      const endTime = isAllDay || !startTime ? '' : input.endTime;
      const rangeErr = validateEventTimeRange(isAllDay, startTime, endTime);
      if (rangeErr) {
        pushToast(rangeErr, 'danger');
        return false;
      }
      const evt: OsCalendarEvent = {
        ...input,
        id: generateSafeId('evt'),
        ownerId,
        allDay: isAllDay,
        startTime,
        endTime,
      };
      return runMutation({
        opId: `evt_add:${evt.id}`,
        label: `Schedule “${evt.title}”`,
        optimistic: () => {
          setEvents((prev) => {
            const next = [...prev, evt];
            eventsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          setEvents((prev) => {
            const next = prev.filter((e) => e.id !== evt.id);
            eventsRef.current = next;
            return next;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'events', evt, true),
        onConfirmed: () =>
          onConfirmedActionRef.current?.({ type: 'event_created', id: evt.id, title: evt.title }),
        successMessage: `Scheduled “${evt.title}”.`,
      });
    },
    [ownerId, runMutation, pushToast]
  );

  const updateEvent = useCallback(
    async (next: OsCalendarEvent) => {
      const prev = eventsRef.current.find((e) => e.id === next.id);
      const isAllDay = next.allDay ?? !next.startTime;
      const startTime = isAllDay ? '' : next.startTime;
      const endTime = isAllDay || !startTime ? '' : next.endTime;
      const rangeErr = validateEventTimeRange(isAllDay, startTime, endTime);
      if (rangeErr) {
        pushToast(rangeErr, 'danger');
        return false;
      }
      const norm: OsCalendarEvent = {
        ...next,
        allDay: isAllDay,
        startTime,
        endTime,
      };
      return runMutation({
        opId: `evt_upd:${next.id}`,
        label: `Update “${next.title}”`,
        optimistic: () => {
          setEvents((arr) => {
            const updated = arr.map((e) => (e.id === next.id ? norm : e));
            eventsRef.current = updated;
            return updated;
          });
        },
        rollback: () => {
          if (!prev) return;
          setEvents((arr) => {
            const restored = arr.map((e) => (e.id === next.id ? prev : e));
            eventsRef.current = restored;
            return restored;
          });
        },
        cloudCall: () => upsertOsDoc(ownerId, 'events', norm, false),
        successMessage: `Updated “${next.title}”.`,
      });
    },
    [ownerId, runMutation, pushToast]
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      const removed = eventsRef.current.find((e) => e.id === id);
      return runMutation({
        opId: `evt_del:${id}`,
        label: 'Delete event',
        optimistic: () => {
          setEvents((arr) => {
            const next = arr.filter((e) => e.id !== id);
            eventsRef.current = next;
            return next;
          });
        },
        rollback: () => {
          if (!removed) return;
          setEvents((arr) => {
            const next = arr.some((e) => e.id === removed.id) ? arr : [...arr, removed];
            eventsRef.current = next;
            return next;
          });
        },
        cloudCall: () => deleteOsDoc(ownerId, 'events', id),
        successMessage: 'Event removed.',
      });
    },
    [ownerId, runMutation]
  );

  // Full-dataset remote conflict inspection for Safe Import
  const scanRemoteConflicts = useCallback(
    async (bundle: ValidatedOsImportBundle): Promise<{ remoteIds: Record<OsCollectionName, Set<string>>; report: RemoteConflictReport }> => {
      const remoteIds: Record<OsCollectionName, Set<string>> =
        mode === 'cloud' && user
          ? await fetchAllRemoteIds(user.uid)
          : {
              tasks: new Set(tasks.map((x) => x.id)),
              habits: new Set(habits.map((x) => x.id)),
              projects: new Set(projects.map((x) => x.id)),
              courses: new Set(courses.map((x) => x.id)),
              clients: new Set(clients.map((x) => x.id)),
              finance: new Set(finance.map((x) => x.id)),
              vault: new Set(vault.map((x) => x.id)),
              events: new Set(events.map((x) => x.id)),
            };
      return { remoteIds, report: detectRemoteConflicts(bundle, remoteIds) };
    },
    [mode, user, tasks, habits, projects, courses, clients, finance, vault, events]
  );

  // Safe Import Execution (Merge or Stage-Verify-Prune Replace)
  const executeImport = useCallback(
    async (
      bundle: ValidatedOsImportBundle,
      importMode: ImportMode,
      onProgress: (p: ImportProgress) => void
    ): Promise<boolean> => {
      const flushed = await flushPendingSaves();
      if (!flushed.ok) {
        onProgress({ phase: 'error', completed: 0, total: 1, failedChunks: 1, message: 'Flush pending saves before importing.' });
        return false;
      }

      if (mode === 'cloud' && user) {
        try {
          const { remoteIds } = await scanRemoteConflicts(bundle);
          if (importMode === 'merge') {
            onProgress({ phase: 'staging', completed: 0, total: 1, failedChunks: 0, message: 'Merging non-conflicting records…' });
            const res = await executeCloudSafeMerge({ uid: user.uid, bundle, remoteIds });
            const fresh = await ensureCloudOsWorkspace(user.uid, profileRef.current.displayName, user.email);
            tasksRef.current = fresh.tasks;
            habitsRef.current = fresh.habits;
            projectsRef.current = fresh.projects;
            coursesRef.current = fresh.courses;
            clientsRef.current = fresh.clients;
            financeRef.current = fresh.finance;
            vaultRef.current = fresh.vault;
            eventsRef.current = fresh.events;
            setTasks(fresh.tasks);
            setHabits(fresh.habits);
            setProjects(fresh.projects);
            setCourses(fresh.courses);
            setClients(fresh.clients);
            setFinance(fresh.finance);
            setVault(fresh.vault);
            setEvents(fresh.events);
            cursorsRef.current = fresh.cursors;
            setPagination(fresh.pagination);
            onProgress({
              phase: 'done',
              completed: 1,
              total: 1,
              failedChunks: 0,
              message: `Merged ${res.written} new record(s) (${res.skipped} existing preserved).`,
            });
            pushToast(`Merged ${res.written} records (${res.skipped} skipped).`, 'positive');
            return true;
          }

          const res = await executeCloudStagedReplace({
            uid: user.uid,
            bundle,
            profile: profileRef.current,
            onProgress: (p) =>
              onProgress({
                phase: p.phase,
                completed: p.completed,
                total: p.total,
                failedChunks: p.phase === 'error' ? 1 : 0,
                message: p.message,
              }),
          });
          setPendingCleanup(res.remainingStale);
          if (res.ok) {
            const fresh = await ensureCloudOsWorkspace(user.uid, profileRef.current.displayName, user.email);
            profileRef.current = fresh.profile;
            tasksRef.current = fresh.tasks;
            habitsRef.current = fresh.habits;
            projectsRef.current = fresh.projects;
            coursesRef.current = fresh.courses;
            clientsRef.current = fresh.clients;
            financeRef.current = fresh.finance;
            vaultRef.current = fresh.vault;
            eventsRef.current = fresh.events;
            setProfile(fresh.profile);
            setTasks(fresh.tasks);
            setHabits(fresh.habits);
            setProjects(fresh.projects);
            setCourses(fresh.courses);
            setClients(fresh.clients);
            setFinance(fresh.finance);
            setVault(fresh.vault);
            setEvents(fresh.events);
            cursorsRef.current = fresh.cursors;
            setPagination(fresh.pagination);
            pushToast(`Replaced workspace safely (${res.stagedCount} verified).`, 'positive');
            return true;
          }
          pushToast(res.errorMessage || 'Replacement did not finish cleanly.', 'danger');
          return false;
        } catch (err) {
          const msg = formatErr(err, 'Import failed.');
          onProgress({ phase: 'error', completed: 0, total: 1, failedChunks: 1, message: msg });
          pushToast(msg, 'danger');
          return false;
        }
      }

      // Preview mode
      const stamp = <T extends { ownerId: string }>(arr: T[]) => arr.map((x) => ({ ...x, ownerId: 'preview' }));
      if (importMode === 'replace') {
        const nextTasks = stamp(bundle.tasks);
        const nextHabits = stamp(bundle.habits);
        const nextProjects = stamp(bundle.projects);
        const nextCourses = stamp(bundle.courses);
        const nextClients = stamp(bundle.clients);
        const nextFinance = stamp(bundle.finance);
        const nextVault = stamp(bundle.vault);
        const nextEvents = stamp(bundle.events);
        tasksRef.current = nextTasks;
        habitsRef.current = nextHabits;
        projectsRef.current = nextProjects;
        coursesRef.current = nextCourses;
        clientsRef.current = nextClients;
        financeRef.current = nextFinance;
        vaultRef.current = nextVault;
        eventsRef.current = nextEvents;
        setTasks(nextTasks);
        setHabits(nextHabits);
        setProjects(nextProjects);
        setCourses(nextCourses);
        setClients(nextClients);
        setFinance(nextFinance);
        setVault(nextVault);
        setEvents(nextEvents);
        if (bundle.profile) {
          setProfile((p) => {
            const nextProf = { ...p, ...bundle.profile };
            profileRef.current = nextProf;
            return nextProf;
          });
        }
        const total = OS_COLLECTIONS.reduce((s, c) => s + bundle[c].length, 0);
        onProgress({ phase: 'done', completed: 1, total: 1, failedChunks: 0, message: `Replaced preview with ${total} records.` });
        pushToast(`Replaced preview with ${total} records.`, 'positive');
      } else {
        const tP = partitionMergeRecords(stamp(bundle.tasks), new Set(tasksRef.current.map((x) => x.id)));
        const hP = partitionMergeRecords(stamp(bundle.habits), new Set(habitsRef.current.map((x) => x.id)));
        const pP = partitionMergeRecords(stamp(bundle.projects), new Set(projectsRef.current.map((x) => x.id)));
        const cP = partitionMergeRecords(stamp(bundle.courses), new Set(coursesRef.current.map((x) => x.id)));
        const clP = partitionMergeRecords(stamp(bundle.clients), new Set(clientsRef.current.map((x) => x.id)));
        const fP = partitionMergeRecords(stamp(bundle.finance), new Set(financeRef.current.map((x) => x.id)));
        const vP = partitionMergeRecords(stamp(bundle.vault), new Set(vaultRef.current.map((x) => x.id)));
        const eP = partitionMergeRecords(stamp(bundle.events), new Set(eventsRef.current.map((x) => x.id)));
        setTasks((prev) => {
          const next = mergeRecordsById(prev, tP.toWrite);
          tasksRef.current = next;
          return next;
        });
        setHabits((prev) => {
          const next = mergeRecordsById(prev, hP.toWrite);
          habitsRef.current = next;
          return next;
        });
        setProjects((prev) => {
          const next = mergeRecordsById(prev, pP.toWrite);
          projectsRef.current = next;
          return next;
        });
        setCourses((prev) => {
          const next = mergeRecordsById(prev, cP.toWrite);
          coursesRef.current = next;
          return next;
        });
        setClients((prev) => {
          const next = mergeRecordsById(prev, clP.toWrite);
          clientsRef.current = next;
          return next;
        });
        setFinance((prev) => {
          const next = mergeRecordsById(prev, fP.toWrite);
          financeRef.current = next;
          return next;
        });
        setVault((prev) => {
          const next = mergeRecordsById(prev, vP.toWrite);
          vaultRef.current = next;
          return next;
        });
        setEvents((prev) => {
          const next = mergeRecordsById(prev, eP.toWrite);
          eventsRef.current = next;
          return next;
        });
        const written =
          tP.toWrite.length + hP.toWrite.length + pP.toWrite.length + cP.toWrite.length +
          clP.toWrite.length + fP.toWrite.length + vP.toWrite.length + eP.toWrite.length;
        const skipped =
          tP.skippedIds.length + hP.skippedIds.length + pP.skippedIds.length + cP.skippedIds.length +
          clP.skippedIds.length + fP.skippedIds.length + vP.skippedIds.length + eP.skippedIds.length;
        onProgress({ phase: 'done', completed: 1, total: 1, failedChunks: 0, message: `Merged ${written} new (${skipped} skipped).` });
        pushToast(`Merged ${written} records (${skipped} skipped).`, 'positive');
      }
      return true;
    },
    [mode, user, flushPendingSaves, scanRemoteConflicts, formatErr, pushToast]
  );

  const retryStaleCleanup = useCallback(async () => {
    if (mode !== 'cloud' || !user || pendingCleanup.length === 0) return;
    const res = await retryPruneStaleDocs(user.uid, pendingCleanup);
    setPendingCleanup(res.remaining);
    if (res.remaining.length === 0) pushToast(`Cleaned up ${res.pruned} stale record(s).`, 'positive');
    else pushToast(`Cleaned ${res.pruned}, but some stale records remain.`, 'danger');
  }, [mode, user, pendingCleanup, pushToast]);

  const loadStarterData = useCallback(async () => {
    if (mode === 'cloud' && user) {
      try {
        const res = await seedCloudOsStarter(user.uid);
        if (res.createdCount === 0) {
          pushToast(`All ${res.skippedCount} starter records are already present.`, 'neutral');
          return;
        }
        setTasks((p) => {
          const next = mergeRecordsById(p, res.added.tasks as TaskItem[]);
          tasksRef.current = next;
          return next;
        });
        setHabits((p) => {
          const next = mergeRecordsById(p, res.added.habits as HabitItem[]);
          habitsRef.current = next;
          return next;
        });
        setProjects((p) => {
          const next = mergeRecordsById(p, res.added.projects as ProjectOrGoal[]);
          projectsRef.current = next;
          return next;
        });
        setCourses((p) => {
          const next = mergeRecordsById(p, res.added.courses as StudentCourse[]);
          coursesRef.current = next;
          return next;
        });
        setClients((p) => {
          const next = mergeRecordsById(p, res.added.clients as AgencyClient[]);
          clientsRef.current = next;
          return next;
        });
        setFinance((p) => {
          const next = mergeRecordsById(p, res.added.finance as FinanceEntry[]);
          financeRef.current = next;
          return next;
        });
        setVault((p) => {
          const next = mergeRecordsById(p, res.added.vault as VaultEntry[]);
          vaultRef.current = next;
          return next;
        });
        setEvents((p) => {
          const next = mergeRecordsById(p, res.added.events as OsCalendarEvent[]);
          eventsRef.current = next;
          return next;
        });
        pushToast(`Added ${res.createdCount} starter record(s).`, 'positive');
      } catch (err) {
        pushToast(formatErr(err, 'Failed to seed starter data.'), 'danger');
      }
      return;
    }

    const starter = createStarterOsWorkspace('preview');
    const tAdd = partitionMergeRecords(starter.tasks, new Set(tasksRef.current.map((x) => x.id)));
    const hAdd = partitionMergeRecords(starter.habits, new Set(habitsRef.current.map((x) => x.id)));
    const pAdd = partitionMergeRecords(starter.projects, new Set(projectsRef.current.map((x) => x.id)));
    const cAdd = partitionMergeRecords(starter.courses, new Set(coursesRef.current.map((x) => x.id)));
    const clAdd = partitionMergeRecords(starter.clients, new Set(clientsRef.current.map((x) => x.id)));
    const fAdd = partitionMergeRecords(starter.finance, new Set(financeRef.current.map((x) => x.id)));
    const vAdd = partitionMergeRecords(starter.vault, new Set(vaultRef.current.map((x) => x.id)));
    const eAdd = partitionMergeRecords(starter.events, new Set(eventsRef.current.map((x) => x.id)));
    const totalAdded =
      tAdd.toWrite.length + hAdd.toWrite.length + pAdd.toWrite.length + cAdd.toWrite.length +
      clAdd.toWrite.length + fAdd.toWrite.length + vAdd.toWrite.length + eAdd.toWrite.length;
    const totalSkipped =
      tAdd.skippedIds.length + hAdd.skippedIds.length + pAdd.skippedIds.length + cAdd.skippedIds.length +
      clAdd.skippedIds.length + fAdd.skippedIds.length + vAdd.skippedIds.length + eAdd.skippedIds.length;
    if (totalAdded === 0) {
      pushToast(`All ${totalSkipped} starter records are already present.`, 'neutral');
      return;
    }
    setTasks((p) => {
      const next = mergeRecordsById(p, tAdd.toWrite);
      tasksRef.current = next;
      return next;
    });
    setHabits((p) => {
      const next = mergeRecordsById(p, hAdd.toWrite);
      habitsRef.current = next;
      return next;
    });
    setProjects((p) => {
      const next = mergeRecordsById(p, pAdd.toWrite);
      projectsRef.current = next;
      return next;
    });
    setCourses((p) => {
      const next = mergeRecordsById(p, cAdd.toWrite);
      coursesRef.current = next;
      return next;
    });
    setClients((p) => {
      const next = mergeRecordsById(p, clAdd.toWrite);
      clientsRef.current = next;
      return next;
    });
    setFinance((p) => {
      const next = mergeRecordsById(p, fAdd.toWrite);
      financeRef.current = next;
      return next;
    });
    setVault((p) => {
      const next = mergeRecordsById(p, vAdd.toWrite);
      vaultRef.current = next;
      return next;
    });
    setEvents((p) => {
      const next = mergeRecordsById(p, eAdd.toWrite);
      eventsRef.current = next;
      return next;
    });
    pushToast(`Added ${totalAdded} missing starter record(s).`, 'positive');
  }, [mode, user, formatErr, pushToast]);

  const resetPreview = useCallback(() => {
    if (previewSaveTimerRef.current) {
      window.clearTimeout(previewSaveTimerRef.current);
      previewSaveTimerRef.current = null;
    }
    pendingPreviewSnapshotRef.current = null;
    const fresh = resetPreviewOsWorkspace();
    setProfile(fresh);
    setTasks(fresh.tasks);
    setHabits(fresh.habits);
    setProjects(fresh.projects);
    setCourses(fresh.courses);
    setClients(fresh.clients);
    setFinance(fresh.finance);
    setVault(fresh.vault);
    setEvents(fresh.events);
    pushToast('Preview reset to clean starter workspace.', 'neutral');
  }, [pushToast]);

  const setTheme = useCallback(
    (theme: ThemeMode) => updateProfilePatch({ theme }),
    [updateProfilePatch]
  );

  const setGpaScale = useCallback(
    (gpaScale: GpaScale) => updateProfilePatch({ gpaScale }),
    [updateProfilePatch]
  );

  return useMemo(
    () => ({
      authReady,
      user,
      mode,
      loadingCloud,
      signingIn,
      authError,
      setAuthError,
      ownerId,
      profile,
      tasks,
      habits,
      projects,
      courses,
      clients,
      finance,
      vault,
      events,
      saveState,
      pendingCount,
      failedOps,
      pagination,
      pendingCleanup,
      signOutBlockedOpen,
      setSignOutBlockedOpen,
      signOutErrorMsg,
      enterPreview,
      handleGoogleSignIn,
      requestSignOut,
      finishSignOut,
      flushPendingSaves,
      retryFailedOp,
      dismissFailedOp,
      loadMoreCollection,
      updateProfilePatch,
      changeCurrency,
      toggleModule,
      toggleWeeklyResetStep,
      createTask,
      updateTask,
      setTaskStatus,
      deleteTask,
      createHabit,
      cycleHabitDate,
      deleteHabit,
      createProject,
      updateProject,
      deleteProject,
      createCourse,
      updateCourse,
      deleteCourse,
      createClient,
      updateClient,
      deleteClient,
      createFinanceEntry,
      deleteFinanceEntry,
      createVaultEntry,
      updateVaultEntry,
      deleteVaultEntry,
      createEvent,
      updateEvent,
      deleteEvent,
      scanRemoteConflicts,
      executeImport,
      retryStaleCleanup,
      loadStarterData,
      resetPreview,
      setTheme,
      setGpaScale,
    }),
    [
      authReady,
      user,
      mode,
      loadingCloud,
      signingIn,
      authError,
      ownerId,
      profile,
      tasks,
      habits,
      projects,
      courses,
      clients,
      finance,
      vault,
      events,
      saveState,
      pendingCount,
      failedOps,
      pagination,
      pendingCleanup,
      signOutBlockedOpen,
      signOutErrorMsg,
      enterPreview,
      handleGoogleSignIn,
      requestSignOut,
      finishSignOut,
      flushPendingSaves,
      retryFailedOp,
      dismissFailedOp,
      loadMoreCollection,
      updateProfilePatch,
      changeCurrency,
      toggleModule,
      toggleWeeklyResetStep,
      createTask,
      updateTask,
      setTaskStatus,
      deleteTask,
      createHabit,
      cycleHabitDate,
      deleteHabit,
      createProject,
      updateProject,
      deleteProject,
      createCourse,
      updateCourse,
      deleteCourse,
      createClient,
      updateClient,
      deleteClient,
      createFinanceEntry,
      deleteFinanceEntry,
      createVaultEntry,
      updateVaultEntry,
      deleteVaultEntry,
      createEvent,
      updateEvent,
      deleteEvent,
      scanRemoteConflicts,
      executeImport,
      retryStaleCleanup,
      loadStarterData,
      resetPreview,
      setTheme,
      setGpaScale,
    ]
  );
}
