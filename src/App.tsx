import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  AiAuditEntry,
  AiProposedAction,
  CapabilityId,
  EnvironmentConfig,
  FeedbackTone,
  OverviewSectionId,
  PrimaryDestination,
  ProjectQuarter,
  TaskItem,
  TaskPriority,
  TaskStatus,
  ThemeMode,
  UserLifeProfile,
  WorkspaceView,
} from './types/os';
import {
  applyEnvironmentPatch,
  extractFirestoreModules,
  FULL_OVERVIEW_SECTIONS,
  getEnvironmentStorageKey,
  isCapabilityEnabled,
  PRIMARY_DESTINATIONS,
  readLocalEnvironmentConfig,
  resolveDefaultViewForDestination,
  serializeEnvironmentConfigForCloud,
  SIMPLE_OVERVIEW_SECTIONS,
  viewToDestination,
  writeLocalEnvironmentConfig,
} from './core/environment';
import {
  getGymStorageKey,
  readGymState,
  writeGymState,
} from './core/gymTraining';
import {
  buildSeededTemplates,
  isLightDayActive,
  recordWorkspaceVisit,
  resolveRhythmTimeWindow,
  shouldShowFreshStart,
} from './core/lifeProfile';
import {
  loadPreviewOsWorkspace,
  readDismissedRhythmKey,
  readHandledMissedHabitIds,
  readMissedDismissedIso,
  writeDismissedRhythmKey,
  writeHandledMissedHabitIds,
  writeMissedDismissedIso,
} from './lib/osLocalStore';
import { generateSafeId } from './core/osValidation';
import { toLocalIsoDate } from './core/osEngine';
import type { ValidatedOsImportBundle } from './core/safeImport';
import {
  buildLifeProfileFromQuickSetup,
  buildTourSteps,
  ConfirmedWorkspaceAction,
  doesActionCompleteStep,
  findFeatureStepIndex,
  findStepIndexById,
  OnboardingArtifacts,
  OnboardingReflection,
  OnboardingTrack,
  PerUserOnboardingState,
  readLocalOnboardingState,
  resolveEffectiveOnboardingState,
  writeLocalOnboardingState,
} from './core/onboarding';
import {
  migrateGuestAnchorsToUser,
  readFreshWeekLock,
  readSavedThirtyDayGoal,
  writeFreshWeekLock,
  writeSavedThirtyDayGoal,
} from './core/todayMomentum';
import { isHabitMilestoneCount, pickFeedbackMessage } from './core/feedback';
import { computeHabitStreak } from './core/osEngine';
import { useOrynWorkspace } from './hooks/useOrynWorkspace';
import { DestinationErrorBoundary, ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { ToastHost, ToastItem } from './components/ToastHost';
import { PageTransition } from './components/MotionPrimitives';
import { OsShell } from './components/os/OsShell';
import { DestinationSubnav, SubnavItem } from './components/os/DestinationSubnav';
import { ViewInlineTip } from './components/os/ViewInlineTip';
import type { AiActionExecutionResult } from './components/os/FormaAiDrawer';
import type { ApplyEnvironmentPatch } from './components/os/EnvironmentArchitectDialog';
import type { QuickSetupPayload } from './components/os/OnboardingTour';
import { WorkspaceSkeleton } from './components/os/LoadingAndEmptyStates';

const SignOutGuardDialog = lazy(() =>
  import('./components/os/OsPrimitives').then((m) => ({ default: m.SignOutGuardDialog }))
);
const SyncStatusDialog = lazy(() =>
  import('./components/os/OsPrimitives').then((m) => ({ default: m.SyncStatusDialog }))
);
const ConfirmActionDialog = lazy(() =>
  import('./components/os/OsPrimitives').then((m) => ({ default: m.ConfirmActionDialog }))
);

const PublicLanding = lazy(() =>
  import('./components/PublicLanding').then((m) => ({ default: m.PublicLanding }))
);
const OverviewView = lazy(() =>
  import('./components/os/OverviewView').then((m) => ({ default: m.OverviewView }))
);
const InboxView = lazy(() =>
  import('./components/os/InboxView').then((m) => ({ default: m.InboxView }))
);
const WorkView = lazy(() =>
  import('./components/os/WorkView').then((m) => ({ default: m.WorkView }))
);
const HabitsHealthView = lazy(() =>
  import('./components/os/HabitsHealthView').then((m) => ({ default: m.HabitsHealthView }))
);
const VaultCrmView = lazy(() =>
  import('./components/os/VaultCrmView').then((m) => ({ default: m.VaultCrmView }))
);
const CreateView = lazy(() =>
  import('./components/os/CreateView').then((m) => ({ default: m.CreateView }))
);
const AcademicsView = lazy(() =>
  import('./components/os/OptionalModulesViews').then((m) => ({ default: m.AcademicsView }))
);
const AgencyView = lazy(() =>
  import('./components/os/OptionalModulesViews').then((m) => ({ default: m.AgencyView }))
);
const FinanceView = lazy(() =>
  import('./components/os/OptionalModulesViews').then((m) => ({ default: m.FinanceView }))
);
const ReviewView = lazy(() =>
  import('./components/os/ReviewView').then((m) => ({ default: m.ReviewView }))
);
const OsSettingsView = lazy(() =>
  import('./components/os/OsSettingsView').then((m) => ({ default: m.OsSettingsView }))
);
const UnifiedCaptureDialog = lazy(() =>
  import('./components/os/CaptureCommandModals').then((m) => ({ default: m.UnifiedCaptureDialog }))
);
const CommandPaletteDialog = lazy(() =>
  import('./components/os/CaptureCommandModals').then((m) => ({ default: m.CommandPaletteDialog }))
);
const FormaAiDrawer = lazy(() =>
  import('./components/os/FormaAiDrawer').then((m) => ({ default: m.FormaAiDrawer }))
);
const EnvironmentArchitectDialog = lazy(() =>
  import('./components/os/EnvironmentArchitectDialog').then((m) => ({
    default: m.EnvironmentArchitectDialog,
  }))
);
const OnboardingTour = lazy(() =>
  import('./components/os/OnboardingTour').then((m) => ({ default: m.OnboardingTour }))
);
const GuideDialog = lazy(() =>
  import('./components/os/GuideDialog').then((m) => ({ default: m.GuideDialog }))
);

function DestinationFallback() {
  return (
    <div className="space-y-5 animate-pulse py-2" aria-busy="true" aria-label="Loading view">
      <div className="h-36 rounded-[32px] border border-rule bg-surface" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="h-52 rounded-[32px] border border-rule bg-surface" />
        <div className="h-52 rounded-[32px] border border-rule bg-surface" />
      </div>
    </div>
  );
}

function resolveIsDark(pref: ThemeMode): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

function FormaOrynApp() {
  const [activeView, setActiveView] = useState<WorkspaceView>('command');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureInitialKind, setCaptureInitialKind] = useState<'inbox' | 'task'>('inbox');
  const [focusedRecord, setFocusedRecord] = useState<{ view: WorkspaceView; id: string } | null>(null);
  const [aiState, setAiState] = useState({ open: false, mounted: false });
  const [architectState, setArchitectState] = useState({ open: false, mounted: false });
  const [architectMode, setArchitectMode] = useState<'discover' | 'customise'>('discover');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'flow' | 'spotlights' | 'shortcuts'>('flow');
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [tourState, setTourState] = useState({ open: false, mounted: false });
  const aiOpen = aiState.open;
  const aiMounted = aiState.mounted;
  const setAiOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setAiState((prev) => {
      const nextOpen = typeof next === 'function' ? next(prev.open) : next;
      return { open: nextOpen, mounted: prev.mounted || nextOpen };
    });
  }, []);
  const architectOpen = architectState.open;
  const architectMounted = architectState.mounted;
  const setArchitectOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setArchitectState((prev) => {
      const nextOpen = typeof next === 'function' ? next(prev.open) : next;
      return { open: nextOpen, mounted: prev.mounted || nextOpen };
    });
  }, []);
  const tourOpen = tourState.open;
  const tourMounted = tourState.mounted;
  const setTourOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setTourState((prev) => {
      const nextOpen = typeof next === 'function' ? next(prev.open) : next;
      return { open: nextOpen, mounted: prev.mounted || nextOpen };
    });
  }, []);
  const [tourStep, setTourStep] = useState(0);
  const [tourArtifacts, setTourArtifacts] = useState<OnboardingArtifacts>({});
  const [focusStartSignal, setFocusStartSignal] = useState(0);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [showLandingOverride, setShowLandingOverride] = useState(false);
  const [aiAuditLog, setAiAuditLog] = useState<AiAuditEntry[]>([]);
  const [showTourInvite, setShowTourInvite] = useState(false);
  const [retryingEnvSync, setRetryingEnvSync] = useState(false);
  const [enteredFromPortal, setEnteredFromPortal] = useState(false);
  const [sessionLastActiveIso, setSessionLastActiveIso] = useState<string | undefined>(undefined);
  const [localDismissedRhythmKey, setLocalDismissedRhythmKey] = useState<string | undefined>(undefined);
  const [localMissedDismissedIso, setLocalMissedDismissedIso] = useState<string | undefined>(undefined);
  const [handledMissedHabitIds, setHandledMissedHabitIds] = useState<string[]>([]);
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());
  useEffect(() => {
    const id = window.setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60_000 * 5);
    return () => window.clearInterval(id);
  }, []);
  const lastFeedbackIndexRef = useRef<Record<string, number>>({});
  const aiUndoMapRef = useRef<Record<string, () => Promise<boolean>>>({});
  const prevOwnerRef = useRef<string | null>(null);
  const pendingInterviewRef = useRef(false);
  const recordedLastActiveOwnerRef = useRef<string | null>(null);
  const guestSyncInFlightRef = useRef<string | null>(null);
  const [guestMergePrompt, setGuestMergePrompt] = useState<{
    uid: string;
    bundle: ValidatedOsImportBundle;
    recordCount: number;
    previewGoal: string;
    previewDisplayName: string;
  } | null>(null);
  const [guestMergeBusy, setGuestMergeBusy] = useState(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      message: string,
      tone: ToastItem['tone'] = 'neutral',
      actionLabel?: string,
      onAction?: () => void
    ) => {
      const id = generateSafeId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, message, tone, actionLabel, onAction }]);
      window.setTimeout(
        () => setToasts((prev) => prev.filter((t) => t.id !== id)),
        actionLabel ? 5500 : 3800
      );
    },
    []
  );

  // Ref-backed confirmed-action handler wired to useOrynWorkspace so tour completion
  // ONLY triggers after Firestore / preview persistence genuinely succeeds.
  const confirmedActionHandlerRef = useRef<(action: ConfirmedWorkspaceAction) => void>(() => {});
  const dispatchConfirmedAction = useCallback((action: ConfirmedWorkspaceAction) => {
    confirmedActionHandlerRef.current(action);
  }, []);

  const os = useOrynWorkspace(pushToast, dispatchConfirmedAction);
  const isDark = resolveIsDark(os.profile.theme);

  const effectiveUid = os.mode === 'cloud' && os.user?.uid ? os.user.uid : 'preview';
  const [onboarding, setOnboarding] = useState<PerUserOnboardingState>(() =>
    resolveEffectiveOnboardingState('preview', os.profile)
  );
  const onboardingRef = useRef(onboarding);
  useEffect(() => {
    onboardingRef.current = onboarding;
  }, [onboarding]);

  const [environmentConfig, setEnvironmentConfig] = useState<EnvironmentConfig>(() =>
    readLocalEnvironmentConfig('preview', os.profile)
  );
  const environmentConfigRef = useRef(environmentConfig);
  useEffect(() => {
    environmentConfigRef.current = environmentConfig;
  }, [environmentConfig]);

  const simpleMode = environmentConfig.pace === 'simple';

  const tourSteps = useMemo(
    () =>
      buildTourSteps({
        simpleMode,
        enabledModules: os.profile.enabledModules,
        track: onboarding.track,
        environmentConfig,
      }),
    [simpleMode, os.profile.enabledModules, onboarding.track, environmentConfig]
  );

  const activeTourStepId = tourOpen ? tourSteps[tourStep]?.id : null;
  const activeTourStepIdRef = useRef<string | null>(activeTourStepId);
  useEffect(() => {
    activeTourStepIdRef.current = activeTourStepId;
  }, [activeTourStepId]);

  const persistOnboarding = useCallback(
    (
      updater: PerUserOnboardingState | ((prev: PerUserOnboardingState) => PerUserOnboardingState),
      syncProfile = true
    ) => {
      const next = typeof updater === 'function' ? updater(onboardingRef.current) : updater;
      onboardingRef.current = next;
      setOnboarding(next);
      writeLocalOnboardingState(effectiveUid, next);
      if (syncProfile && os.mode !== 'landing') {
        void os.updateProfilePatch(
          {
            focusMode: next.focusMode,
            onboardingCompleted: next.completed,
            onboardingStepId: next.currentStepId,
            onboardingCompletedSteps: next.completedStepIds,
          },
          false
        );
      }
      return next;
    },
    [effectiveUid, os]
  );

  // Sync per-user onboarding + environment config & reset local UI state cleanly on account switch / sign-out
  useEffect(() => {
    if (!os.authReady || os.loadingCloud) return;
    const ownerKey = `${os.mode}:${effectiveUid}`;
    if (prevOwnerRef.current !== ownerKey) {
      prevOwnerRef.current = ownerKey;
      const resolved = resolveEffectiveOnboardingState(effectiveUid, os.profile);
      onboardingRef.current = resolved;
      setOnboarding(resolved);
      const resolvedEnv = readLocalEnvironmentConfig(effectiveUid, os.profile);
      environmentConfigRef.current = resolvedEnv;
      setEnvironmentConfig(resolvedEnv);
      setSessionLastActiveIso(resolvedEnv.lastActiveIso);
      const todayKey = toLocalIsoDate();
      setLocalDismissedRhythmKey(
        readDismissedRhythmKey(effectiveUid) ?? resolvedEnv.dismissedRhythmKey
      );
      setLocalMissedDismissedIso(
        readMissedDismissedIso(effectiveUid) ?? resolvedEnv.missedDismissedIso
      );
      setHandledMissedHabitIds(readHandledMissedHabitIds(effectiveUid, todayKey));
      recordedLastActiveOwnerRef.current = null;
      const preferredView = resolvedEnv.architectCompleted
        ? PRIMARY_DESTINATIONS.find((d) => d.id === resolvedEnv.defaultDestination)?.defaultView || 'command'
        : 'command';
      setActiveView(preferredView);
      setTourOpen(false);
      setGuideOpen(false);
      setSearchOpen(false);
      setCaptureOpen(false);
      setAiOpen(false);
      if (pendingInterviewRef.current && os.mode !== 'landing') {
        pendingInterviewRef.current = false;
        setArchitectOpen(false);
        setTourOpen(true);
      } else {
        setArchitectOpen(false);
      }
      setCaptureInitialKind('inbox');
      setFocusedRecord(null);
      setTourArtifacts({});
      setFocusTaskId(null);
      setAiAuditLog([]);
      aiUndoMapRef.current = {};
      setTourStep(
        findStepIndexById(
          buildTourSteps({
            simpleMode: resolvedEnv.pace === 'simple',
            enabledModules: os.profile.enabledModules,
            track: resolved.track,
            environmentConfig: resolvedEnv,
          }),
          resolved.currentStepId
        )
      );
    }
  }, [os.authReady, os.loadingCloud, os.mode, os.profile, effectiveUid, setAiOpen, setArchitectOpen, setTourOpen]);

  // Seamless guest-to-cloud handshake: copy local guest preferences/anchors on sign-in,
  // auto-migrate records when cloud workspace is empty, or prompt to merge if cloud already has data.
  const copyGuestLocalStateToUser = useCallback(
    async (uid: string, previewGoal: string, previewDisplayName: string) => {
      const todayIso = toLocalIsoDate();
      if (previewGoal && !readSavedThirtyDayGoal(uid)) {
        writeSavedThirtyDayGoal(uid, previewGoal);
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        const previewGymRaw = window.localStorage.getItem(getGymStorageKey('preview'));
        const userGymRaw = window.localStorage.getItem(getGymStorageKey(uid));
        if (previewGymRaw && !userGymRaw) {
          writeGymState(uid, readGymState('preview'));
        }
        const previewEnvRaw = window.localStorage.getItem(getEnvironmentStorageKey('preview'));
        const previewEnv = readLocalEnvironmentConfig('preview', os.profile);
        if (previewEnvRaw && !os.profile.environmentConfigJson) {
          const mergedEnv = applyEnvironmentPatch(previewEnv, { syncPending: false });
          writeLocalEnvironmentConfig(uid, mergedEnv);
          environmentConfigRef.current = mergedEnv;
          setEnvironmentConfig(mergedEnv);
          void os.updateProfilePatch(
            {
              enabledModules: extractFirestoreModules(mergedEnv.enabledCapabilities),
              focusMode: mergedEnv.pace,
              environmentConfigJson: serializeEnvironmentConfigForCloud(mergedEnv),
              ...(mergedEnv.userLifeProfile ? { userLifeProfile: mergedEnv.userLifeProfile } : {}),
              ...(previewDisplayName && previewDisplayName !== 'Member' && os.profile.displayName === 'Member'
                ? { displayName: previewDisplayName }
                : {}),
            },
            false
          );
        }
      }
      const previewOnboarding = readLocalOnboardingState('preview');
      if (previewOnboarding && !readLocalOnboardingState(uid)) {
        writeLocalOnboardingState(uid, previewOnboarding);
        onboardingRef.current = previewOnboarding;
        setOnboarding(previewOnboarding);
      }
      migrateGuestAnchorsToUser('preview', uid);
      const previewWeekLock = readFreshWeekLock('preview', todayIso);
      if (previewWeekLock && !readFreshWeekLock(uid, todayIso)) {
        writeFreshWeekLock(uid, previewWeekLock);
      }
    },
    [os]
  );

  useEffect(() => {
    if (!os.authReady || os.loadingCloud || os.mode !== 'cloud' || !os.user?.uid) return;
    const uid = os.user.uid;
    const sentinelKey = `forma_guest_migrated_v1:${uid}`;
    let alreadyHandled = false;
    try {
      alreadyHandled = Boolean(window.localStorage.getItem(sentinelKey));
    } catch {
      alreadyHandled = false;
    }
    if (alreadyHandled || guestSyncInFlightRef.current === uid) return;

    const previewData = loadPreviewOsWorkspace();
    const previewGoal = readSavedThirtyDayGoal('preview');
    const hasPreviewEnv =
      typeof window !== 'undefined' &&
      Boolean(window.localStorage.getItem(getEnvironmentStorageKey('preview')));
    const hasPreviewGym =
      typeof window !== 'undefined' &&
      Boolean(window.localStorage.getItem(getGymStorageKey('preview')));
    const guestRecordCount =
      previewData.tasks.length +
      previewData.habits.length +
      previewData.projects.length +
      previewData.courses.length +
      previewData.clients.length +
      previewData.finance.length +
      previewData.vault.length +
      previewData.events.length;

    const hasGuestSetup =
      guestRecordCount > 0 ||
      Boolean(previewGoal) ||
      hasPreviewEnv ||
      hasPreviewGym ||
      (previewData.displayName && previewData.displayName !== 'Member');

    if (!hasGuestSetup) {
      try {
        window.localStorage.setItem(sentinelKey, 'empty');
      } catch {
        // ignore storage errors
      }
      return;
    }

    const bundle: ValidatedOsImportBundle = {
      version: 1,
      profile: {
        ...(previewData.displayName && previewData.displayName !== 'Member'
          ? { displayName: previewData.displayName }
          : {}),
        theme: previewData.theme,
        currencyCode: previewData.currencyCode,
        gpaScale: previewData.gpaScale,
        studyStreak: previewData.studyStreak,
        weeklyResetDoneIds: previewData.weeklyResetDoneIds,
        enabledModules: previewData.enabledModules,
        scratchpad: previewData.scratchpad,
        weeklyReflection: previewData.weeklyReflection,
        focusMode: previewData.focusMode,
        onboardingCompleted: previewData.onboardingCompleted,
        onboardingStepId: previewData.onboardingStepId,
        onboardingCompletedSteps: previewData.onboardingCompletedSteps,
      },
      tasks: previewData.tasks,
      habits: previewData.habits,
      projects: previewData.projects,
      courses: previewData.courses,
      clients: previewData.clients,
      finance: previewData.finance,
      vault: previewData.vault,
      events: previewData.events,
    };

    const cloudRecordCount =
      os.tasks.length +
      os.habits.length +
      os.projects.length +
      os.courses.length +
      os.clients.length +
      os.finance.length +
      os.vault.length +
      os.events.length;

    if (cloudRecordCount === 0) {
      guestSyncInFlightRef.current = uid;
      void (async () => {
        try {
          await copyGuestLocalStateToUser(uid, previewGoal, previewData.displayName);
          if (guestRecordCount > 0) {
            await os.executeImport(bundle, 'merge', () => {});
          }
          try {
            window.localStorage.setItem(sentinelKey, 'auto-migrated');
          } catch {
            // ignore storage errors
          }
          pushToast('Synced your guest setup to your cloud account.', 'positive');
        } finally {
          guestSyncInFlightRef.current = null;
        }
      })();
    } else if (guestRecordCount > 0) {
      guestSyncInFlightRef.current = uid;
      void Promise.resolve().then(() => {
        setGuestMergePrompt({
          uid,
          bundle,
          recordCount: guestRecordCount,
          previewGoal,
          previewDisplayName: previewData.displayName,
        });
      });
    } else {
      guestSyncInFlightRef.current = uid;
      void copyGuestLocalStateToUser(uid, previewGoal, previewData.displayName).finally(() => {
        try {
          window.localStorage.setItem(sentinelKey, 'prefs-migrated');
        } catch {
          // ignore storage errors
        }
        guestSyncInFlightRef.current = null;
      });
    }
  }, [os, copyGuestLocalStateToUser, pushToast]);

  const handleConfirmGuestMerge = useCallback(async () => {
    if (!guestMergePrompt || guestMergeBusy) return;
    setGuestMergeBusy(true);
    try {
      await copyGuestLocalStateToUser(
        guestMergePrompt.uid,
        guestMergePrompt.previewGoal,
        guestMergePrompt.previewDisplayName
      );
      await os.executeImport(guestMergePrompt.bundle, 'merge', () => {});
      try {
        window.localStorage.setItem(`forma_guest_migrated_v1:${guestMergePrompt.uid}`, 'merged');
      } catch {
        // ignore storage errors
      }
      setGuestMergePrompt(null);
      guestSyncInFlightRef.current = null;
      pushToast('Merged your guest setup into your cloud workspace.', 'positive');
    } finally {
      setGuestMergeBusy(false);
    }
  }, [guestMergePrompt, guestMergeBusy, copyGuestLocalStateToUser, os, pushToast]);

  const handleDeclineGuestMerge = useCallback(() => {
    if (!guestMergePrompt || guestMergeBusy) return;
    try {
      window.localStorage.setItem(`forma_guest_migrated_v1:${guestMergePrompt.uid}`, 'declined');
    } catch {
      // ignore storage errors
    }
    setGuestMergePrompt(null);
    guestSyncInFlightRef.current = null;
    pushToast('Kept your existing cloud workspace.', 'neutral');
  }, [guestMergePrompt, guestMergeBusy, pushToast]);

  const handleSelectView = useCallback((view: WorkspaceView) => {
    setFocusedRecord(null);
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenRecord = useCallback((view: WorkspaceView, id: string) => {
    setFocusedRecord({ view, id });
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleToggleTheme = useCallback(() => {
    os.setTheme(isDark ? 'light' : 'dark');
    if (tourOpen && activeTourStepIdRef.current === 'global-controls') {
      dispatchConfirmedAction({ type: 'theme_toggled' });
    }
  }, [isDark, os, tourOpen, dispatchConfirmedAction]);

  const persistEnvironmentPatch = useCallback(
    async (
      patch: ApplyEnvironmentPatch & {
        markArchitectSkipped?: boolean;
        lightDayIso?: string | null;
        freshStartDismissedIso?: string | null;
        lastActiveIso?: string | null;
        dismissedRhythmKey?: string | null;
        missedDismissedIso?: string | null;
      }
    ): Promise<boolean> => {
      const next = applyEnvironmentPatch(environmentConfigRef.current, patch);
      environmentConfigRef.current = next;
      setEnvironmentConfig(next);
      writeLocalEnvironmentConfig(effectiveUid, next);

      let saved = true;
      if (os.mode === 'cloud') {
        saved = await os.updateProfilePatch(
          {
            enabledModules: extractFirestoreModules(next.enabledCapabilities),
            focusMode: next.pace,
            environmentConfigJson: serializeEnvironmentConfigForCloud(next),
          },
          false
        );
        const reconciled = applyEnvironmentPatch(next, { syncPending: !saved });
        environmentConfigRef.current = reconciled;
        setEnvironmentConfig(reconciled);
        writeLocalEnvironmentConfig(effectiveUid, reconciled);
      } else if (os.mode !== 'landing') {
        saved = await os.updateProfilePatch(
          {
            enabledModules: extractFirestoreModules(next.enabledCapabilities),
            focusMode: next.pace,
            environmentConfigJson: serializeEnvironmentConfigForCloud(next),
            ...(next.userLifeProfile ? { userLifeProfile: next.userLifeProfile } : {}),
          },
          false
        );
      }

      // Gracefully redirect if user hid the capability backing the current view (never deletes records).
      setActiveView((curr) => {
        if (curr === 'habits' && !isCapabilityEnabled(next, 'habits')) return 'reset';
        if (curr === 'health' && !isCapabilityEnabled(next, 'health')) return 'reset';
        if (curr === 'contacts' && !isCapabilityEnabled(next, 'contacts')) return 'vault';
        if (curr === 'student' && !isCapabilityEnabled(next, 'academics')) return 'vault';
        if (curr === 'agency' && !isCapabilityEnabled(next, 'agency')) return 'tasks';
        if (curr === 'finance' && !isCapabilityEnabled(next, 'finance')) return 'tasks';
        return curr;
      });
      return saved;
    },
    [effectiveUid, os]
  );

  const handleRetryEnvironmentSync = useCallback(async () => {
    if (retryingEnvSync) return;
    setRetryingEnvSync(true);
    try {
      const ok = await persistEnvironmentPatch({});
      if (ok) {
        pushToast('Environment synced to your account.', 'positive');
      } else {
        pushToast('Cloud sync is still pending. Your setup remains saved on this device.', 'neutral');
      }
    } finally {
      setRetryingEnvSync(false);
    }
  }, [persistEnvironmentPatch, pushToast, retryingEnvSync]);

  const handleSetFeedbackTone = useCallback(
    (tone: FeedbackTone) => {
      void persistEnvironmentPatch({ feedbackTone: tone });
      pushToast(
        tone === 'quiet'
          ? 'Feedback set to quiet.'
          : tone === 'direct'
          ? 'Direct accountability enabled.'
          : 'Gentle encouragement enabled.',
        'neutral'
      );
    },
    [persistEnvironmentPatch, pushToast]
  );

  const emitFeedbackToast = useCallback(
    (event: 'taskCompleted' | 'habitLogged' | 'habitMilestone') => {
      const tone = environmentConfigRef.current.feedbackTone || 'gentle';
      const picked = pickFeedbackMessage(tone, event, lastFeedbackIndexRef.current[event]);
      lastFeedbackIndexRef.current[event] = picked.index;
      pushToast(picked.message, event === 'habitMilestone' ? 'positive' : 'neutral');
    },
    [pushToast]
  );

  const currentDayIso = toLocalIsoDate();
  const openTasksCount = os.tasks.filter((t) => t.status !== 'done').length;
  const lightDayActive = isLightDayActive(environmentConfig.lightDayIso, currentDayIso);
  const freshStartState = shouldShowFreshStart(
    sessionLastActiveIso,
    environmentConfig.freshStartDismissedIso,
    currentDayIso,
    openTasksCount
  );
  const activeMoment = resolveRhythmTimeWindow(
    environmentConfig.userLifeProfile,
    currentHour
  );

  // Record today's visit locally once per session when no Fresh Start prompt needs to stay visible.
  useEffect(() => {
    if (!os.authReady || os.loadingCloud || os.mode === 'landing' || showLandingOverride) return;
    const ownerKey = `${os.mode}:${effectiveUid}:${currentDayIso}`;
    if (recordedLastActiveOwnerRef.current === ownerKey) return;
    if (freshStartState.show) return;
    if (environmentConfigRef.current.lastActiveIso === currentDayIso) {
      recordedLastActiveOwnerRef.current = ownerKey;
      return;
    }
    recordedLastActiveOwnerRef.current = ownerKey;
    void persistEnvironmentPatch({ lastActiveIso: currentDayIso });
  }, [
    os.authReady,
    os.loadingCloud,
    os.mode,
    showLandingOverride,
    effectiveUid,
    currentDayIso,
    freshStartState.show,
    persistEnvironmentPatch,
  ]);

  // Track room visits strictly in local browser storage for gentle weekly adaptation suggestions.
  useEffect(() => {
    if (!os.authReady || os.loadingCloud || os.mode === 'landing' || showLandingOverride) return;
    recordWorkspaceVisit(effectiveUid, activeView, currentDayIso);
  }, [os.authReady, os.loadingCloud, os.mode, showLandingOverride, effectiveUid, activeView, currentDayIso]);

  const handleToggleLightDay = useCallback(() => {
    const currentlyActive = isLightDayActive(environmentConfigRef.current.lightDayIso, currentDayIso);
    void persistEnvironmentPatch({ lightDayIso: currentlyActive ? null : currentDayIso });
    pushToast(
      currentlyActive
        ? 'Full rhythm restored for today.'
        : 'Light Day on — narrowed to 1 habit and 1 priority until tomorrow.',
      'neutral'
    );
  }, [persistEnvironmentPatch, pushToast, currentDayIso]);

  const handleDismissFreshStart = useCallback(() => {
    setSessionLastActiveIso(currentDayIso);
    void persistEnvironmentPatch({
      freshStartDismissedIso: currentDayIso,
      lastActiveIso: currentDayIso,
    });
    pushToast('Fresh start ready — take today at your own pace.', 'neutral');
  }, [persistEnvironmentPatch, pushToast, currentDayIso]);

  const handlePickFreshStartTask = useCallback(
    async (taskId: string) => {
      const target = os.tasks.find((t) => t.id === taskId);
      setSessionLastActiveIso(currentDayIso);
      void persistEnvironmentPatch({
        freshStartDismissedIso: currentDayIso,
        lastActiveIso: currentDayIso,
      });
      if (target) {
        const ok = await os.updateTask({ ...target, dueDate: currentDayIso, priority: 'now' });
        if (ok) {
          pushToast(`Picked for today: ${target.title}`, 'positive');
        }
      }
    },
    [os, persistEnvironmentPatch, pushToast, currentDayIso]
  );

  const handleSetTaskStatusWithFeedback = useCallback(
    async (id: string, status: TaskStatus) => {
      const ok = await os.setTaskStatus(id, status);
      if (ok && status === 'done') {
        if (environmentConfigRef.current.lastActiveIso !== currentDayIso) {
          setSessionLastActiveIso(currentDayIso);
          void persistEnvironmentPatch({ lastActiveIso: currentDayIso });
        }
        emitFeedbackToast('taskCompleted');
      }
    },
    [os, emitFeedbackToast, persistEnvironmentPatch, currentDayIso]
  );

  const handleToggleHabitWithFeedback = useCallback(
    async (habitId: string, iso: string): Promise<boolean> => {
      const habit = os.habits.find((h) => h.id === habitId);
      const prevDates = habit?.completedDates ?? [];
      const wasDone = prevDates.includes(iso);
      const ok = await os.cycleHabitDate(habitId, iso, 'toggle');
      if (!ok) return false;
      if (!wasDone) {
        if (environmentConfigRef.current.lastActiveIso !== currentDayIso) {
          setSessionLastActiveIso(currentDayIso);
          void persistEnvironmentPatch({ lastActiveIso: currentDayIso });
        }
        const nextDates = [...prevDates, iso];
        const streak = computeHabitStreak(nextDates, iso);
        emitFeedbackToast(isHabitMilestoneCount(streak) ? 'habitMilestone' : 'habitLogged');
      }
      return true;
    },
    [os, emitFeedbackToast, persistEnvironmentPatch, currentDayIso]
  );

  const handleDismissRhythmCard = useCallback(
    (key: string) => {
      setLocalDismissedRhythmKey(key);
      writeDismissedRhythmKey(effectiveUid, key);
      void persistEnvironmentPatch({ dismissedRhythmKey: key });
    },
    [effectiveUid, persistEnvironmentPatch]
  );

  const handleDismissMissedCard = useCallback(
    (iso: string) => {
      setLocalMissedDismissedIso(iso);
      writeMissedDismissedIso(effectiveUid, iso);
      void persistEnvironmentPatch({ missedDismissedIso: iso });
    },
    [effectiveUid, persistEnvironmentPatch]
  );

  const handleSkipMissedHabit = useCallback(
    (habitId: string) => {
      setHandledMissedHabitIds((prev) => {
        const next = prev.includes(habitId) ? prev : [...prev, habitId];
        writeHandledMissedHabitIds(effectiveUid, currentDayIso, next);
        return next;
      });
    },
    [effectiveUid, currentDayIso]
  );

  const handleRescheduleTask = useCallback(
    async (task: TaskItem, nextDueDate: string) => {
      const ok = await os.updateTask({ ...task, dueDate: nextDueDate });
      if (ok) {
        pushToast(
          nextDueDate === currentDayIso
            ? `Moved to today.`
            : nextDueDate
            ? `Moved to ${nextDueDate}.`
            : `Parked for later.`,
          'neutral'
        );
      }
      return ok;
    },
    [os, pushToast, currentDayIso]
  );

  const handleDropTask = useCallback(
    async (taskId: string) => {
      const ok = await os.deleteTask(taskId);
      if (ok) pushToast('Item dropped cleanly.', 'neutral');
      return ok;
    },
    [os, pushToast]
  );

  const handleMoveAllMissedToToday = useCallback(
    async (tasksToMove: TaskItem[], habitIdsToClear: string[]): Promise<boolean> => {
      let allOk = true;
      if (tasksToMove.length > 0) {
        const results = await Promise.all(
          tasksToMove.map((t) => os.updateTask({ ...t, dueDate: currentDayIso }))
        );
        allOk = results.every(Boolean);
      }
      if (allOk && habitIdsToClear.length > 0) {
        setHandledMissedHabitIds((prev) => {
          const next = Array.from(new Set([...prev, ...habitIdsToClear]));
          writeHandledMissedHabitIds(effectiveUid, currentDayIso, next);
          return next;
        });
      }
      if (allOk) {
        pushToast('Moved missed items to today.', 'positive');
      } else {
        pushToast('Some missed items could not be moved — please retry.', 'danger');
      }
      return allOk;
    },
    [os, effectiveUid, currentDayIso, pushToast]
  );

  const handleLowerTaskPriority = useCallback(
    async (task: TaskItem) => {
      const ok = await os.updateTask({ ...task, priority: 'normal' });
      if (ok) pushToast('Priority eased to normal.', 'neutral');
      return ok;
    },
    [os, pushToast]
  );

  const handleToggleCapability = useCallback(
    (cap: CapabilityId) => {
      const enabled = isCapabilityEnabled(environmentConfigRef.current, cap);
      persistEnvironmentPatch(
        enabled ? { disableCapabilities: [cap] } : { enableCapabilities: [cap] }
      );
      pushToast(
        enabled ? 'Capability hidden — saved records remain intact.' : 'Capability enabled in your workspace.',
        'neutral'
      );
    },
    [persistEnvironmentPatch, pushToast]
  );

  const handleToggleOverviewSection = useCallback(
    (section: OverviewSectionId) => {
      if (section === 'today') return;
      const curr = environmentConfigRef.current.overviewSections;
      const nextSections = curr.includes(section)
        ? curr.filter((s) => s !== section)
        : [...curr, section];
      persistEnvironmentPatch({ overviewSections: nextSections });
    },
    [persistEnvironmentPatch]
  );

  const handleMoveOverviewSection = useCallback(
    (section: OverviewSectionId, dir: -1 | 1) => {
      if (section === 'today' || section === 'focus') return;
      const curr = environmentConfigRef.current.overviewSections;
      const idx = curr.indexOf(section);
      if (idx < 0) return;
      let target = idx + dir;
      while (target >= 0 && target < curr.length && (curr[target] === 'today' || curr[target] === 'focus')) {
        target += dir;
      }
      if (target < 0 || target >= curr.length) return;
      const copy = [...curr];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      void persistEnvironmentPatch({ overviewSections: copy });
    },
    [persistEnvironmentPatch]
  );

  const handleOpenArchitect = useCallback((mode: 'discover' | 'customise' = 'customise') => {
    setEnteredFromPortal(false);
    setArchitectMode(mode);
    setArchitectOpen(true);
  }, [setArchitectOpen]);

  const handleChangeScratchpad = useCallback(
    (val: string) => void os.updateProfilePatch({ scratchpad: val }, true),
    [os]
  );

  const handleOverviewTaskStatus = useCallback(
    (id: string, status: TaskStatus) => void handleSetTaskStatusWithFeedback(id, status),
    [handleSetTaskStatusWithFeedback]
  );

  const handleOverviewHabitToggle = useCallback(
    (habitId: string, iso: string) => handleToggleHabitWithFeedback(habitId, iso),
    [handleToggleHabitWithFeedback]
  );

  const handleOpenInboxCapture = useCallback(() => {
    setCaptureInitialKind('inbox');
    setCaptureOpen(true);
  }, []);

  const handleOpenAiPanel = useCallback(() => setAiOpen(true), [setAiOpen]);
  const handleDismissSetupInvite = useCallback(
    () => void persistEnvironmentPatch({ markArchitectSkipped: true }),
    [persistEnvironmentPatch]
  );
  const handleDismissChecklist = useCallback(
    () => persistOnboarding((prev) => ({ ...prev, dismissedChecklist: true }), false),
    [persistOnboarding]
  );
  const handleOpenDiscoverArchitect = useCallback(
    () => handleOpenArchitect('discover'),
    [handleOpenArchitect]
  );
  const handleOpenGuide = useCallback((tab: 'flow' | 'spotlights' | 'shortcuts' = 'flow') => {
    setGuideTab(tab);
    setGuideOpen(true);
  }, []);
  const handleOpenDefaultGuide = useCallback(() => handleOpenGuide('flow'), [handleOpenGuide]);
  const handleDismissTourInvite = useCallback(() => setShowTourInvite(false), []);

  const handleSetSimpleMode = useCallback(
    (nextSimple: boolean) => {
      persistOnboarding((prev) => ({
        ...prev,
        focusMode: nextSimple ? 'simple' : 'full',
      }));
      persistEnvironmentPatch({
        pace: nextSimple ? 'simple' : 'full',
        overviewSections: nextSimple ? [...SIMPLE_OVERVIEW_SECTIONS] : [...FULL_OVERVIEW_SECTIONS],
      });
    },
    [persistOnboarding, persistEnvironmentPatch]
  );

  const markTourStepDone = useCallback(
    (stepId: string) => {
      if (onboardingRef.current.completedStepIds.includes(stepId)) return;
      persistOnboarding((prev) => {
        if (prev.completedStepIds.includes(stepId)) return prev;
        return {
          ...prev,
          completedStepIds: [...prev.completedStepIds, stepId].slice(0, 30),
        };
      });
    },
    [persistOnboarding]
  );

  // Wire real confirmed persistence actions directly to onboarding step completion
  useEffect(() => {
    confirmedActionHandlerRef.current = (action) => {
      if (!tourOpen) return;
      if (action.type === 'vault_inbox_created' || action.type === 'vault_note_created') {
        if (action.title) {
          setTourArtifacts((prev) => ({ ...prev, capturedTitle: action.title }));
        }
      } else if (action.type === 'task_created') {
        if (action.title) {
          setTourArtifacts((prev) => ({
            ...prev,
            organisedTitle: action.title,
            organisedKind: 'task',
          }));
        }
      } else if (action.type === 'project_created') {
        if (action.title) {
          setTourArtifacts((prev) => ({
            ...prev,
            organisedTitle: action.title,
            organisedKind: 'project',
          }));
        }
      } else if (action.type === 'event_created') {
        if (action.title) {
          setTourArtifacts((prev) => ({ ...prev, plannedTitle: action.title }));
        }
      } else if (action.type === 'focus_started') {
        if (action.title) {
          setTourArtifacts((prev) => ({ ...prev, focusedTitle: action.title }));
        }
      }
      const stepId = activeTourStepIdRef.current;
      if (doesActionCompleteStep(stepId, action)) {
        if (stepId) markTourStepDone(stepId);
      }
    };
  }, [tourOpen, markTourStepDone]);

  const handleUpdateReflection = useCallback(
    (patch: OnboardingReflection) => {
      persistOnboarding(
        (prev) => ({
          ...prev,
          reflection: patch.skipped ? { skipped: true } : { ...prev.reflection, ...patch, skipped: false },
        }),
        false
      );
    },
    [persistOnboarding]
  );

  const handleTourStepChange = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(tourSteps.length - 1, nextIdx));
      setTourStep(clamped);
      const stepId = tourSteps[clamped]?.id || 'welcome';
      persistOnboarding((prev) => ({
        ...prev,
        paused: false,
        currentStepId: stepId,
      }));
    },
    [tourSteps, persistOnboarding]
  );

  const handleStartTour = useCallback(
    (track: OnboardingTrack = 'essentials', startIndex = 0) => {
      const stepsForTrack = buildTourSteps({
        simpleMode: onboardingRef.current.focusMode === 'simple',
        enabledModules: os.profile.enabledModules,
        track,
        environmentConfig: environmentConfigRef.current,
      });
      const clamped = Math.max(0, Math.min(stepsForTrack.length - 1, startIndex));
      const stepId = stepsForTrack[clamped]?.id || 'welcome';
      setTourStep(clamped);
      setTourOpen(true);
      if (startIndex === 0) setTourArtifacts({});
      persistOnboarding((prev) => ({
        ...prev,
        track,
        completed: startIndex === 0 ? false : prev.completed,
        paused: false,
        currentStepId: stepId,
        completedStepIds: startIndex === 0 ? [] : prev.completedStepIds,
      }));
    },
    [os.profile.enabledModules, persistOnboarding, setTourOpen]
  );

  const handleSwitchTrack = useCallback(
    (nextTrack: OnboardingTrack, startIndex = 0) => {
      const stepsForTrack = buildTourSteps({
        simpleMode: onboardingRef.current.focusMode === 'simple',
        enabledModules: os.profile.enabledModules,
        track: nextTrack,
        environmentConfig: environmentConfigRef.current,
      });
      const clamped = Math.max(0, Math.min(stepsForTrack.length - 1, startIndex));
      const stepId = stepsForTrack[clamped]?.id || 'welcome';
      setTourStep(clamped);
      persistOnboarding((prev) => ({
        ...prev,
        track: nextTrack,
        paused: false,
        currentStepId: stepId,
      }));
    },
    [os.profile.enabledModules, persistOnboarding]
  );

  const handleResumeTour = useCallback(() => {
    const idx = findStepIndexById(tourSteps, onboardingRef.current.currentStepId);
    setTourStep(idx);
    setTourOpen(true);
    persistOnboarding((prev) => ({
      ...prev,
      paused: false,
    }));
  }, [tourSteps, persistOnboarding, setTourOpen]);

  const handleStartFeatureTour = useCallback(
    (featureKey: string) => {
      const fullSteps = buildTourSteps({
        simpleMode: onboardingRef.current.focusMode === 'simple',
        enabledModules: os.profile.enabledModules,
        track: 'full',
        environmentConfig: environmentConfigRef.current,
      });
      const idx = findFeatureStepIndex(fullSteps, featureKey);
      const stepId = fullSteps[idx]?.id || 'welcome';
      setTourStep(idx);
      setTourOpen(true);
      persistOnboarding((prev) => ({
        ...prev,
        track: 'full',
        paused: false,
        currentStepId: stepId,
      }));
    },
    [os.profile.enabledModules, persistOnboarding, setTourOpen]
  );

  const handleCloseTour = useCallback(
    (markCompleted: boolean) => {
      setTourOpen(false);
      const currStepId = tourSteps[tourStep]?.id || onboardingRef.current.currentStepId;
      const doneStepId = onboardingRef.current.track === 'full' ? 'settings-ready' : 'essential-ready';
      persistOnboarding((prev) => ({
        ...prev,
        completed: markCompleted ? true : prev.completed,
        paused: !markCompleted,
        currentStepId: markCompleted ? doneStepId : currStepId,
      }));
    },
    [tourSteps, tourStep, persistOnboarding, setTourOpen]
  );

  const handleToggleModule = useCallback(
    (mod: 'academics' | 'agency' | 'finance') => {
      handleToggleCapability(mod);
    },
    [handleToggleCapability]
  );

  const handleQuickCreateInbox = useCallback(
    async (title: string): Promise<boolean> => {
      const res = await os.createVaultEntry({
        kind: 'inbox',
        title,
        body: '',
        topic: 'Brain Dump',
        areaId: 'knowledge',
        favorite: false,
        status: 'to_review',
        createdDate: toLocalIsoDate(),
      });
      return res.ok;
    },
    [os]
  );

  const handleQuickCreateProject = useCallback(
    async (title: string, quarter: ProjectQuarter): Promise<boolean> => {
      return os.createProject({
        kind: 'project',
        title,
        purpose: '',
        successCriteria: '',
        domain: 'life',
        areaId: 'personal_dev',
        quarter,
        status: 'in_progress',
        actionSteps: [],
        dueDate: '',
      });
    },
    [os]
  );

  const handleQuickCreateTask = useCallback(
    async (title: string, priority: TaskPriority = 'normal'): Promise<boolean> => {
      return os.createTask({
        title,
        domain: 'life',
        status: 'todo',
        priority,
        dueDate: toLocalIsoDate(),
        areaId: 'personal_dev',
        projectId: '',
        isExam: false,
      });
    },
    [os]
  );

  const handleQuickCreateEvent = useCallback(
    async (title: string, startTime: string): Promise<boolean> => {
      const [hStr, mStr] = startTime.split(':');
      const startH = Number(hStr);
      const endH = Number.isFinite(startH) ? Math.min(23, startH + 1) : 15;
      const endTime = `${String(endH).padStart(2, '0')}:${mStr || '00'}`;
      return os.createEvent({
        title,
        notes: 'Scheduled during FORMA walkthrough',
        kind: 'event',
        domain: 'life',
        date: toLocalIsoDate(),
        allDay: false,
        startTime,
        endTime,
      });
    },
    [os]
  );

  const handleQuickCreateHabit = useCallback(
    async (title: string, cue = '', markDoneToday = true): Promise<boolean> => {
      const todayIso = toLocalIsoDate();
      return os.createHabit({
        title,
        category: 'Daily',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: markDoneToday ? [todayIso] : [],
        trackingStartDate: todayIso,
        missedDates: [],
        cue,
      });
    },
    [os]
  );

  const handleFinishQuickSetup = useCallback(
    async (payload: QuickSetupPayload) => {
      const cleanName = payload.name.trim();
      if (cleanName) {
        os.updateProfilePatch({ displayName: cleanName });
      }
      const { userLifeProfile, enabledCapabilities } = buildLifeProfileFromQuickSetup(
        payload.selectedCardIds,
        environmentConfigRef.current.userLifeProfile
      );
      await persistEnvironmentPatch({
        userLifeProfile,
        enableCapabilities: enabledCapabilities,
        markArchitectCompleted: true,
        summary: '',
      });
      if (payload.focusGoal.trim()) {
        writeSavedThirtyDayGoal(effectiveUid, payload.focusGoal.trim());
        await handleQuickCreateTask(payload.focusGoal.trim(), 'now');
      }
      for (const h of payload.tinyHabits) {
        if (h.title.trim()) {
          await handleQuickCreateHabit(h.title.trim(), h.cue, false);
        }
      }
      setShowTourInvite(false);
      setGuideOpen(false);
      setActiveView('command');
      pushToast(cleanName ? `Welcome, ${cleanName}. Your day is ready.` : 'Your day is ready.', 'positive');
    },
    [os, effectiveUid, persistEnvironmentPatch, handleQuickCreateTask, handleQuickCreateHabit, pushToast]
  );

  const handleLockInFreshWeek = useCallback(
    async (nextOneThing: string): Promise<boolean> => {
      const todayIso = toLocalIsoDate();
      const clean = nextOneThing.trim();
      if (clean) {
        const existingOneThing = os.tasks.find(
          (t) => t.status !== 'done' && t.priority === 'now'
        );
        if (existingOneThing && existingOneThing.title.toLowerCase() === clean.toLowerCase()) {
          await os.updateTask({ ...existingOneThing, dueDate: todayIso, priority: 'now' });
        } else {
          await os.createTask({
            title: clean,
            domain: 'life',
            status: 'todo',
            priority: 'now',
            dueDate: todayIso,
            areaId: 'personal_dev',
            projectId: '',
            isExam: false,
          });
        }
      }
      const currDone = new Set(os.profile.weeklyResetDoneIds ?? []);
      if (!currDone.has('plan_top_3')) {
        void os.toggleWeeklyResetStep('plan_top_3');
      } else if (!currDone.has('reflect_win')) {
        void os.toggleWeeklyResetStep('reflect_win');
      }
      pushToast(
        clean
          ? `Fresh week locked in — "${clean}" is Today's One Thing.`
          : 'Fresh week locked in — Monday is primed.',
        'positive'
      );
      return true;
    },
    [os, pushToast]
  );

  const handleQuickCreateNote = useCallback(
    async (title: string, body: string): Promise<boolean> => {
      const res = await os.createVaultEntry({
        kind: 'note',
        title,
        body: body ? `# ${title}\n\n${body}` : `# ${title}`,
        topic: 'North Star',
        areaId: 'knowledge',
        favorite: true,
        status: 'active',
        createdDate: toLocalIsoDate(),
      });
      return res.ok;
    },
    [os]
  );

  const seedStarterTemplates = useCallback(
    async (profile: UserLifeProfile): Promise<string[]> => {
      const existing = new Set(profile.seededTemplates || []);
      const candidates = buildSeededTemplates(profile)
        .filter((item) => !existing.has(item.key))
        .slice(0, 8);
      if (candidates.length === 0) return Array.from(existing);

      const todayIso = toLocalIsoDate();
      const addedKeys: string[] = [];

      for (const item of candidates) {
        let ok = false;
        switch (item.kind) {
          case 'habit':
            ok = await os.createHabit({
              title: item.title,
              category: item.category || 'Daily',
              polarity: 'good',
              targetDaysPerMonth: 20,
              completedDates: [],
              trackingStartDate: todayIso,
              missedDates: [],
              cue: item.cue || '',
            });
            break;
          case 'task':
            ok = await os.createTask({
              title: item.title,
              domain: 'life',
              status: 'todo',
              priority: item.priority || 'normal',
              dueDate: todayIso,
              areaId: item.areaId || 'personal_dev',
              projectId: '',
              isExam: false,
              notes: item.detail || '',
            });
            break;
          case 'project':
            ok = await os.createProject({
              kind: 'project',
              title: item.title,
              purpose: item.detail || '',
              successCriteria: '',
              domain: 'life',
              areaId: item.areaId || 'personal_dev',
              quarter: 'Q1',
              status: 'in_progress',
              actionSteps: [],
              dueDate: '',
            });
            break;
          case 'note': {
            const res = await os.createVaultEntry({
              kind: 'note',
              title: item.title,
              body: `# ${item.title}\n\n${item.detail || ''}`.trim(),
              topic: 'Starter',
              areaId: item.areaId || 'creative',
              favorite: false,
              status: 'active',
              createdDate: todayIso,
            });
            ok = res.ok;
            break;
          }
          case 'inbox': {
            const res = await os.createVaultEntry({
              kind: 'inbox',
              title: item.title,
              body: item.detail || '',
              topic: 'Inbox',
              areaId: item.areaId || 'knowledge',
              favorite: false,
              status: 'to_review',
              createdDate: todayIso,
            });
            ok = res.ok;
            break;
          }
          case 'contact': {
            const res = await os.createVaultEntry({
              kind: 'contact',
              title: item.title,
              body: item.detail || '',
              topic: 'People',
              areaId: item.areaId || 'relationships',
              favorite: false,
              status: 'active',
              createdDate: todayIso,
            });
            ok = res.ok;
            break;
          }
          case 'event':
            ok = await os.createEvent({
              title: item.title,
              notes: item.detail || '',
              kind: 'review',
              domain: 'life',
              date: todayIso,
              allDay: false,
              startTime: '09:00',
              endTime: '09:30',
            });
            break;
        }
        if (ok) addedKeys.push(item.key);
      }

      return Array.from(new Set([...Array.from(existing), ...addedKeys])).slice(0, 20);
    },
    [os]
  );

  // Live completion detection is strictly event-driven via confirmedActionHandlerRef above
  // so failed or rolled-back optimistic writes never falsely mark tutorial steps complete.
  // First-time users arrive calmly on Overview and can open Personalise my FORMA from the invite strip whenever ready.

  // Global keyboard shortcuts (Cmd/Ctrl+K, Escape, plus single-key navigation when not typing)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (os.mode === 'landing' || showLandingOverride) return;
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        if (os.mode === 'landing' || showLandingOverride) return;
        e.preventDefault();
        setAiOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setCaptureOpen(false);
        setAiOpen(false);
        setArchitectOpen(false);
        setAuthModalOpen(false);
        setGuideOpen(false);
        setSyncModalOpen(false);
        if (tourOpen) handleCloseTour(false);
        return;
      }
      if (os.mode === 'landing' || showLandingOverride) return;
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (searchOpen || captureOpen || aiOpen || architectOpen || authModalOpen || syncModalOpen || guideOpen || tourOpen) return;

      const key = e.key.toLowerCase();
      if (key === '?') {
        e.preventDefault();
        handleOpenGuide('shortcuts');
      } else if (key === 'c') {
        e.preventDefault();
        setCaptureInitialKind('inbox');
        setCaptureOpen(true);
      } else if (key === 'd') {
        e.preventDefault();
        handleToggleTheme();
      } else if (key === '1') {
        handleSelectView('command');
      } else if (key === '2') {
        handleSelectView('tasks');
      } else if (key === '3') {
        handleSelectView('vault');
      } else if (key === '4') {
        handleSelectView('create');
      } else if (key === '5') {
        handleSelectView(isCapabilityEnabled(environmentConfigRef.current, 'habits') ? 'habits' : 'reset');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    os.mode,
    showLandingOverride,
    searchOpen,
    captureOpen,
    aiOpen,
    architectOpen,
    authModalOpen,
    syncModalOpen,
    guideOpen,
    tourOpen,
    handleCloseTour,
    handleOpenGuide,
    handleSelectView,
    handleToggleTheme,
    setAiOpen,
    setArchitectOpen,
  ]);

  const handleEnterPreview = useCallback(() => {
    pendingInterviewRef.current = false;
    setEnteredFromPortal(false);
    os.enterPreview();
    setShowLandingOverride(false);
    setAuthModalOpen(false);
    handleSelectView('command');
  }, [os, handleSelectView]);

  const handleEnterOnboardingInterview = useCallback(() => {
    setEnteredFromPortal(true);
    setShowLandingOverride(false);
    setAuthModalOpen(false);
    if (os.mode === 'landing') {
      pendingInterviewRef.current = true;
      os.enterPreview();
      handleSelectView('command');
    } else {
      setActiveView('command');
      setArchitectOpen(false);
      setTourOpen(true);
    }
  }, [os, handleSelectView, setArchitectOpen, setTourOpen]);

  const handleGoogleSignIn = useCallback(async () => {
    const ok = await os.handleGoogleSignIn();
    if (ok) {
      setShowLandingOverride(false);
      setAuthModalOpen(false);
      handleSelectView('command');
    }
  }, [os, handleSelectView]);

  const recordAudit = useCallback(
    (
      label: string,
      destination: PrimaryDestination,
      risk: 'low' | 'consequential',
      status: 'done' | 'failed',
      error?: string,
      undo?: () => Promise<boolean>
    ) => {
      const id = generateSafeId('audit');
      if (undo) aiUndoMapRef.current[id] = undo;
      setAiAuditLog((prev) => [
        {
          id,
          label,
          destination,
          risk,
          status,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          error,
          canUndo: Boolean(undo),
        },
        ...prev.slice(0, 39),
      ]);
    },
    []
  );

  const handleUndoAuditEntry = useCallback(async (id: string) => {
    const fn = aiUndoMapRef.current[id];
    if (!fn) return;
    const ok = await fn();
    if (ok) {
      delete aiUndoMapRef.current[id];
      setAiAuditLog((prev) =>
        prev.map((e) => (e.id === id ? { ...e, status: 'undone', canUndo: false } : e))
      );
      pushToast('Undid AI action.', 'neutral');
    }
  }, [pushToast]);

  const handleExecuteAiAction = useCallback(
    async (action: AiProposedAction): Promise<AiActionExecutionResult> => {
      const dest: PrimaryDestination = action.destination || 'overview';
      const risk: 'low' | 'consequential' = action.risk === 'consequential' ? 'consequential' : 'low';
      const finish = (
        label: string,
        ok: boolean,
        error?: string,
        undo?: () => Promise<boolean>
      ): AiActionExecutionResult => {
        recordAudit(label, dest, risk, ok ? 'done' : 'failed', error, ok ? undo : undefined);
        return { ok, error, undo: ok ? undo : undefined };
      };

      switch (action.type) {
        case 'create_task': {
          const ok = await os.createTask({
            title: action.title,
            domain: 'life',
            status: 'todo',
            priority: action.priority || 'normal',
            dueDate: action.dueDate || toLocalIsoDate(),
            dueTime: action.dueTime || '',
            areaId: 'personal_dev',
            projectId: action.projectId || '',
            isExam: false,
            notes: action.notes || '',
          });
          return finish(`Added task: ${action.title}`, ok, ok ? undefined : 'Failed to save task.');
        }
        case 'complete_task': {
          const target = os.tasks.find((t) => t.id === action.taskId);
          if (!target) return finish(`Complete task: ${action.title}`, false, 'Task not found in current workspace.');
          const prevStatus = target.status;
          const ok = await os.setTaskStatus(target.id, 'done');
          return finish(
            `Completed task: ${target.title}`,
            ok,
            ok ? undefined : 'Failed to update task.',
            async () => os.setTaskStatus(target.id, prevStatus)
          );
        }
        case 'update_task': {
          const target = os.tasks.find((t) => t.id === action.taskId);
          if (!target) return finish(`Update task: ${action.title}`, false, 'Task not found in current workspace.');
          const ok = await os.updateTask({
            ...target,
            status: action.status ?? target.status,
            priority: action.priority ?? target.priority,
            dueDate: action.dueDate ?? target.dueDate,
            projectId: action.projectId ?? target.projectId,
          });
          return finish(
            `Updated task: ${target.title}`,
            ok,
            ok ? undefined : 'Failed to update task.',
            async () => os.updateTask(target)
          );
        }
        case 'delete_task': {
          const target = os.tasks.find((t) => t.id === action.taskId);
          if (!target) return finish(`Delete task: ${action.title}`, false, 'Task not found in current workspace.');
          const ok = await os.deleteTask(target.id);
          return finish(`Deleted task: ${target.title}`, ok, ok ? undefined : 'Failed to delete task.');
        }
        case 'create_event': {
          const ok = await os.createEvent({
            title: action.title,
            notes: action.notes || '',
            kind: action.kind || 'event',
            domain: 'life',
            date: action.date,
            allDay: action.allDay ?? !action.startTime,
            startTime: action.startTime || '',
            endTime: action.endTime || '',
          });
          return finish(`Scheduled event: ${action.title}`, ok, ok ? undefined : 'Failed to schedule event.');
        }
        case 'create_inbox': {
          const res = await os.createVaultEntry({
            kind: 'inbox',
            title: action.title,
            body: action.body || '',
            topic: 'Inbox',
            areaId: 'knowledge',
            favorite: false,
            status: 'to_review',
            createdDate: toLocalIsoDate(),
          });
          return finish(
            `Captured to Inbox: ${action.title}`,
            res.ok,
            res.ok ? undefined : 'Failed to save inbox capture.',
            async () => os.deleteVaultEntry(res.entry.id)
          );
        }
        case 'create_note': {
          const res = await os.createVaultEntry({
            kind: 'note',
            title: action.title,
            body: action.body || `# ${action.title}\n\n`,
            topic: action.topic || 'General',
            areaId: 'knowledge',
            favorite: false,
            status: 'active',
            createdDate: toLocalIsoDate(),
          });
          return finish(
            `Created note: ${action.title}`,
            res.ok,
            res.ok ? undefined : 'Failed to save note.',
            async () => os.deleteVaultEntry(res.entry.id)
          );
        }
        case 'update_note': {
          const target = os.vault.find((v) => v.id === action.noteId);
          if (!target) return finish(`Append note: ${action.title}`, false, 'Note not found in current workspace.');
          const ok = await os.updateVaultEntry(
            { ...target, body: `${target.body}\n\n${action.appendBody}`.trim() },
            false
          );
          return finish(
            `Updated note: ${target.title}`,
            ok,
            ok ? undefined : 'Failed to update note.',
            async () => os.updateVaultEntry(target, false)
          );
        }
        case 'delete_note': {
          const target = os.vault.find((v) => v.id === action.noteId);
          if (!target) return finish(`Delete note: ${action.title}`, false, 'Note not found in current workspace.');
          const ok = await os.deleteVaultEntry(target.id);
          return finish(`Deleted note: ${target.title}`, ok, ok ? undefined : 'Failed to delete note.');
        }
        case 'create_draft': {
          const res = await os.createVaultEntry({
            kind: 'note',
            title: action.title,
            body: action.body || `# ${action.title}\n\n`,
            topic: action.topic || 'Draft',
            areaId: 'knowledge',
            favorite: false,
            status: 'active',
            createdDate: toLocalIsoDate(),
          });
          return finish(
            `Started draft: ${action.title}`,
            res.ok,
            res.ok ? undefined : 'Failed to create draft.',
            async () => os.deleteVaultEntry(res.entry.id)
          );
        }
        case 'create_project': {
          const ok = await os.createProject({
            kind: action.kind || 'project',
            title: action.title,
            purpose: action.purpose || '',
            domain: 'life',
            areaId: 'personal_dev',
            quarter: 'Q1',
            status: 'in_progress',
            actionSteps: action.actionSteps || [],
            dueDate: action.dueDate || '',
          });
          return finish(`Created project: ${action.title}`, ok, ok ? undefined : 'Failed to create project.');
        }
        case 'update_project_status': {
          const target = os.projects.find((p) => p.id === action.projectId);
          if (!target) return finish(`Update project: ${action.title}`, false, 'Project not found.');
          const ok = await os.updateProject({ ...target, status: action.status });
          return finish(
            `Updated project status: ${target.title}`,
            ok,
            ok ? undefined : 'Failed to update project.',
            async () => os.updateProject(target)
          );
        }
        case 'create_habit': {
          const ok = await os.createHabit({
            title: action.title,
            category: action.category || 'Daily',
            polarity: 'good',
            targetDaysPerMonth: 20,
            completedDates: [],
            missedDates: [],
            trackingStartDate: toLocalIsoDate(),
            cue: action.cue || '',
          });
          return finish(`Tracked habit: ${action.title}`, ok, ok ? undefined : 'Failed to save habit.');
        }
        case 'toggle_habit_today': {
          const target = os.habits.find((h) => h.id === action.habitId);
          if (!target) return finish(`Toggle habit: ${action.title}`, false, 'Habit not found.');
          const todayIso = toLocalIsoDate();
          const ok = await os.cycleHabitDate(target.id, todayIso, 'toggle');
          return finish(
            `Toggled habit today: ${target.title}`,
            ok,
            ok ? undefined : 'Failed to update habit.',
            async () => os.cycleHabitDate(target.id, todayIso, 'toggle')
          );
        }
        case 'delete_habit': {
          const target = os.habits.find((h) => h.id === action.habitId);
          if (!target) return finish(`Delete habit: ${action.title}`, false, 'Habit not found.');
          const ok = await os.deleteHabit(target.id);
          return finish(`Deleted habit: ${target.title}`, ok, ok ? undefined : 'Failed to delete habit.');
        }
        case 'create_course': {
          if (!isCapabilityEnabled(environmentConfigRef.current, 'academics')) {
            return finish(`Add course: ${action.code}`, false, 'Enable Academics first.');
          }
          const ok = await os.createCourse({
            code: action.code,
            name: action.name,
            instructor: '',
            schedule: '',
            credits: action.credits ?? 3,
            gradePoints: 4,
            letterGrade: 'In progress',
            semester: action.semester || 'Current',
          });
          return finish(`Added course: ${action.code}`, ok, ok ? undefined : 'Failed to add course.');
        }
        case 'create_client': {
          if (!isCapabilityEnabled(environmentConfigRef.current, 'agency')) {
            return finish(`Add client: ${action.company}`, false, 'Enable Client Pipeline first.');
          }
          const ok = await os.createClient({
            name: action.name,
            company: action.company,
            serviceType: action.serviceType || 'Retainer',
            stage: action.stage || 'lead',
            monthlyValue: action.monthlyValue ?? 0,
            nextAction: '',
            nextActionDate: '',
          });
          return finish(`Added client: ${action.company}`, ok, ok ? undefined : 'Failed to add client.');
        }
        case 'create_finance_entry': {
          if (!isCapabilityEnabled(environmentConfigRef.current, 'finance')) {
            return finish(`Log finance entry: ${action.title}`, false, 'Enable Personal Finance first.');
          }
          const ok = await os.createFinanceEntry({
            entryType: 'transaction',
            title: action.title,
            amount: action.amount,
            txType: action.txType,
            category: action.category || 'General',
            accountName: 'Primary',
            date: toLocalIsoDate(),
          });
          return finish(`Logged ${action.txType}: ${action.title}`, ok, ok ? undefined : 'Failed to save finance entry.');
        }
        case 'update_environment': {
          const prevCfg = environmentConfigRef.current;
          const ok = await persistEnvironmentPatch({
            enableCapabilities: action.enableCapabilities,
            disableCapabilities: action.disableCapabilities,
            overviewSections: action.overviewSections,
            defaultDestination: action.defaultDestination,
            pace: action.pace,
            summary: action.summary,
          });
          if (ok) pushToast('Personal environment updated.', 'positive');
          return finish(
            `Updated environment: ${action.summary}`,
            ok,
            ok ? undefined : 'Failed to save environment settings.',
            async () =>
              persistEnvironmentPatch({
                enableCapabilities: prevCfg.enabledCapabilities,
                disableCapabilities: (['habits', 'health', 'contacts', 'academics', 'agency', 'finance'] as CapabilityId[]).filter(
                  (c) => !prevCfg.enabledCapabilities.includes(c)
                ),
                overviewSections: prevCfg.overviewSections,
                defaultDestination: prevCfg.defaultDestination,
                pace: prevCfg.pace,
              })
          );
        }
        case 'navigate':
          handleSelectView(action.view);
          setAiOpen(false);
          return finish(`Opened ${action.label || action.view}`, true);
      }
    },
    [os, persistEnvironmentPatch, handleSelectView, pushToast, recordAudit, setAiOpen]
  );

  const inboxCount = os.vault.filter((v) => v.status === 'to_review' || v.kind === 'inbox').length;
  const activeDestination = viewToDestination(activeView);

  const aiContextSummary = useMemo(() => {
    if (!aiOpen) return '';
    const caps = environmentConfig.enabledCapabilities;
    const openTasks = os.tasks.filter((t) => t.status !== 'done').slice(0, 10);
    const activeProjs = os.projects.filter((p) => p.status !== 'completed').slice(0, 6);
    const recentNotes = os.vault
      .filter((v) => v.kind !== 'contact' && v.kind !== 'health')
      .slice(0, 6);
    const lines = [
      `Enabled capabilities: ${caps.join(', ') || 'none'}`,
      `Overview sections order: ${environmentConfig.overviewSections.join(', ')}`,
      `Open tasks (${os.tasks.filter((t) => t.status !== 'done').length}): ${
        openTasks.map((t) => `[${t.id}] "${t.title}" (${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ''})`).join('; ') || 'none'
      }`,
      `Active projects (${os.projects.filter((p) => p.status !== 'completed').length}): ${
        activeProjs.map((p) => `[${p.id}] "${p.title}" (${p.status})`).join('; ') || 'none'
      }`,
      `Inbox items waiting: ${inboxCount}`,
      `Recent notes: ${recentNotes.map((n) => `[${n.id}] "${n.title}"`).join('; ') || 'none'}`,
    ];
    if (caps.includes('habits')) {
      lines.push(
        `Habits (${os.habits.length}): ${os.habits.slice(0, 8).map((h) => `[${h.id}] "${h.title}"`).join('; ') || 'none'}`
      );
    }
    if (caps.includes('academics')) {
      lines.push(
        `Courses (${os.courses.length}): ${os.courses.slice(0, 6).map((c) => `${c.code} ${c.name}`).join('; ') || 'none'}`
      );
    }
    if (caps.includes('agency')) {
      lines.push(
        `Clients (${os.clients.length}): ${os.clients.slice(0, 6).map((c) => `${c.company} (${c.stage})`).join('; ') || 'none'}`
      );
    }
    if (caps.includes('finance')) {
      lines.push(`Finance entries count: ${os.finance.length}`);
    }
    return lines.join('\n');
  }, [aiOpen, os.tasks, os.projects, os.vault, os.habits, os.courses, os.clients, os.finance, inboxCount, environmentConfig]);

  const organiseSubnav = useMemo<SubnavItem[]>(() => {
    const items: SubnavItem[] = [
      { id: 'tasks', label: 'Tasks' },
      { id: 'projects', label: 'Projects' },
      { id: 'calendar', label: 'Calendar' },
    ];
    if (isCapabilityEnabled(environmentConfig, 'agency')) items.push({ id: 'agency', label: 'Clients' });
    if (isCapabilityEnabled(environmentConfig, 'finance')) items.push({ id: 'finance', label: 'Finance' });
    return items;
  }, [environmentConfig]);

  const knowledgeSubnav = useMemo<SubnavItem[]>(() => {
    const items: SubnavItem[] = [
      { id: 'vault', label: 'Vault' },
      { id: 'inbox', label: 'Inbox', badge: inboxCount > 3 ? inboxCount : undefined },
    ];
    if (isCapabilityEnabled(environmentConfig, 'contacts')) items.push({ id: 'contacts', label: 'People' });
    if (isCapabilityEnabled(environmentConfig, 'academics')) items.push({ id: 'student', label: 'Academics' });
    return items;
  }, [environmentConfig, inboxCount]);

  const growthSubnav = useMemo<SubnavItem[]>(() => {
    const items: SubnavItem[] = [];
    if (isCapabilityEnabled(environmentConfig, 'habits')) items.push({ id: 'habits', label: 'Habits' });
    if (isCapabilityEnabled(environmentConfig, 'health')) items.push({ id: 'health', label: 'Gym' });
    items.push({ id: 'reset', label: 'Weekly Review' });
    return items;
  }, [environmentConfig]);

  const hasPausedProgress = !onboarding.completed && onboarding.paused;
  const pausedStepLabel =
    tourSteps.find((s) => s.id === onboarding.currentStepId)?.sectionLabel || 'Walkthrough';

  if (!os.authReady || os.loadingCloud) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-semibold tracking-[0.08em] text-ink">FORMA</p>
          <p className="text-xs font-mono text-ink-muted">Loading personal operating environment…</p>
        </div>
      </div>
    );
  }

  const showingLanding = os.mode === 'landing' || showLandingOverride;

  return (
    <>
      {showingLanding ? (
        <Suspense fallback={<WorkspaceSkeleton />}>
          <PublicLanding
            isAuthenticated={Boolean(os.user)}
            isDark={isDark}
            onToggleTheme={handleToggleTheme}
            onOpenAuth={() => {
              os.setAuthError(null);
              setAuthModalOpen(true);
            }}
            onEnterPreview={handleEnterPreview}
            onEnterOnboardingInterview={handleEnterOnboardingInterview}
            onEnterWorkspace={() => {
              setShowLandingOverride(false);
              if (os.mode === 'landing') os.enterPreview();
            }}
          />
        </Suspense>
      ) : (
        <OsShell
          activeView={activeView}
          onSelectView={handleSelectView}
          environmentConfig={environmentConfig}
          userLifeProfile={environmentConfig.userLifeProfile}
          readingWidth={os.profile.readingWidth}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenCapture={() => {
            setCaptureInitialKind('inbox');
            setCaptureOpen(true);
          }}
          onOpenAi={() => setAiOpen(true)}
          onOpenArchitect={() => handleOpenArchitect('customise')}
          onOpenGuide={() => handleOpenGuide('flow')}
          showResumeTour={hasPausedProgress && !tourOpen}
          onResumeTour={handleResumeTour}
          onOpenSync={() => setSyncModalOpen(true)}
          onGoLanding={() => setShowLandingOverride(true)}
          saveState={os.saveState}
          mode={os.mode === 'cloud' ? 'cloud' : 'preview'}
          failedCount={os.failedOps.length}
          inboxCount={inboxCount}
        >
          {activeDestination === 'organise' && (
            <DestinationSubnav
              items={organiseSubnav}
              activeView={activeView}
              onSelect={handleSelectView}
              layoutId="forma-subnav-organise"
            />
          )}
          {activeDestination === 'knowledge' && (
            <DestinationSubnav
              items={knowledgeSubnav}
              activeView={activeView}
              onSelect={handleSelectView}
              layoutId="forma-subnav-knowledge"
            />
          )}
          {activeDestination === 'growth' && (
            <DestinationSubnav
              items={growthSubnav}
              activeView={activeView}
              onSelect={handleSelectView}
              layoutId="forma-subnav-growth"
            />
          )}

          <ViewInlineTip ownerId={effectiveUid} view={activeView} />

          <DestinationErrorBoundary
            key={activeDestination}
            destinationLabel={activeDestination}
            onGoOverview={() => handleSelectView('command')}
          >
          <Suspense fallback={<DestinationFallback />}>
            <PageTransition
              key={
                activeView === 'projects' || activeView === 'tasks' || activeView === 'calendar'
                  ? 'group-work'
                  : activeView === 'habits' || activeView === 'health'
                  ? 'group-habits'
                  : activeView === 'vault' || activeView === 'contacts'
                  ? 'group-vault'
                  : activeView
              }
            >
              {activeView === 'command' && (
                <OverviewView
                  ownerId={effectiveUid}
                  displayName={os.profile.displayName}
                  currencyCode={os.profile.currencyCode}
                  gpaScale={os.profile.gpaScale}
                  enabledModules={os.profile.enabledModules}
                  environmentConfig={environmentConfig}
                  userLifeProfile={environmentConfig.userLifeProfile}
                  scratchpad={os.profile.scratchpad}
                  onChangeScratchpad={handleChangeScratchpad}
                  tasks={os.tasks}
                  habits={os.habits}
                  projects={os.projects}
                  courses={os.courses}
                  clients={os.clients}
                  finance={os.finance}
                  events={os.events}
                  onSetTaskStatus={handleOverviewTaskStatus}
                  onToggleHabitToday={handleOverviewHabitToggle}
                  onNavigate={handleSelectView}
                  simpleMode={simpleMode}
                  onToggleSimpleMode={() => handleSetSimpleMode(!simpleMode)}
                  onOpenTour={hasPausedProgress ? handleResumeTour : () => handleStartTour('full', 0)}
                  onOpenGuide={handleOpenDefaultGuide}
                  onOpenArchitect={handleOpenDiscoverArchitect}
                  onDismissSetupInvite={handleDismissSetupInvite}
                  onOpenAi={handleOpenAiPanel}
                  onOpenCapture={handleOpenInboxCapture}
                  onQuickCreateTask={handleQuickCreateTask}
                  onQuickCaptureInbox={handleQuickCreateInbox}
                  onLoadStarterData={os.loadStarterData}
                  tourCompleted={onboarding.completed}
                  hideChecklist={tourOpen}
                  checklistDismissed={onboarding.dismissedChecklist}
                  onDismissChecklist={handleDismissChecklist}
                  onFocusStarted={(taskId) => {
                    if (tourOpen) {
                      const taskTitle = taskId
                        ? os.tasks.find((t) => t.id === taskId)?.title
                        : undefined;
                      dispatchConfirmedAction({ type: 'focus_started', taskId, title: taskTitle });
                    }
                  }}
                  focusStartSignal={focusStartSignal}
                  preferredFocusTaskId={focusTaskId}
                  showTourInvite={showTourInvite && !tourOpen}
                  onStartTailoredTour={() => {
                    setShowTourInvite(false);
                    handleStartTour('full', 0);
                  }}
                  onDismissTourInvite={handleDismissTourInvite}
                  syncPending={Boolean(environmentConfig.syncPending)}
                  retryingSync={retryingEnvSync}
                  onRetrySync={handleRetryEnvironmentSync}
                  onRescheduleTask={handleRescheduleTask}
                  onLowerTaskPriority={handleLowerTaskPriority}
                  lightDayActive={lightDayActive}
                  currentHour={currentHour}
                  onToggleLightDay={handleToggleLightDay}
                  dismissedRhythmKey={localDismissedRhythmKey ?? environmentConfig.dismissedRhythmKey}
                  onDismissRhythmCard={handleDismissRhythmCard}
                  missedDismissedIso={localMissedDismissedIso ?? environmentConfig.missedDismissedIso}
                  onDismissMissedCard={handleDismissMissedCard}
                  handledMissedHabitIds={handledMissedHabitIds}
                  onSkipMissedHabit={handleSkipMissedHabit}
                  onDropTask={handleDropTask}
                  onMoveAllMissedToToday={handleMoveAllMissedToToday}
                  freshStartDays={freshStartState.show ? freshStartState.daysAway : 0}
                  onPickFreshStartTask={handlePickFreshStartTask}
                  onDismissFreshStart={handleDismissFreshStart}
                />
              )}

              {activeView === 'inbox' && (
                <InboxView
                  vault={os.vault}
                  pageState={os.pagination.vault}
                  focusedRecordId={focusedRecord?.view === 'inbox' ? focusedRecord.id : null}
                  userLifeProfile={environmentConfig.userLifeProfile}
                  onLoadMore={() => void os.loadMoreCollection('vault')}
                  onCreateInbox={os.createVaultEntry}
                  onUpdateVault={(next) => os.updateVaultEntry(next, false)}
                  onDeleteVault={os.deleteVaultEntry}
                  onPromoteToTask={os.createTask}
                  onPromoteToProject={os.createProject}
                  onPromoteToHabit={os.createHabit}
                />
              )}

              {(activeView === 'projects' || activeView === 'tasks' || activeView === 'calendar') && (
                <WorkView
                  ownerId={effectiveUid}
                  activeTab={activeView}
                  onChangeTab={handleSelectView}
                  hideTabs
                  focusedRecordId={
                    focusedRecord?.view === 'tasks' || focusedRecord?.view === 'projects'
                      ? focusedRecord.id
                      : null
                  }
                  projects={os.projects}
                  tasks={os.tasks}
                  events={os.events}
                  habits={os.habits}
                  courses={os.courses}
                  clients={os.clients}
                  projectsPage={os.pagination.projects}
                  tasksPage={os.pagination.tasks}
                  eventsPage={os.pagination.events}
                  onLoadMoreProjects={() => void os.loadMoreCollection('projects')}
                  onLoadMoreTasks={() => void os.loadMoreCollection('tasks')}
                  onLoadMoreEvents={() => void os.loadMoreCollection('events')}
                  onCreateProject={os.createProject}
                  onUpdateProject={os.updateProject}
                  onDeleteProject={os.deleteProject}
                  onCreateTask={os.createTask}
                  onUpdateTask={os.updateTask}
                  onSetTaskStatus={os.setTaskStatus}
                  onDeleteTask={os.deleteTask}
                  onCreateEvent={os.createEvent}
                  onUpdateEvent={os.updateEvent}
                  onDeleteEvent={os.deleteEvent}
                />
              )}

              {(activeView === 'habits' || activeView === 'health') && (
                <HabitsHealthView
                  ownerId={effectiveUid}
                  activeTab={activeView}
                  onChangeTab={handleSelectView}
                  hideTabs
                  focusedRecordId={
                    focusedRecord?.view === 'habits' || focusedRecord?.view === 'health'
                      ? focusedRecord.id
                      : null
                  }
                  habits={os.habits}
                  tasks={os.tasks}
                  vault={os.vault}
                  habitsPage={os.pagination.habits}
                  onLoadMoreHabits={() => void os.loadMoreCollection('habits')}
                  onCreateHabit={os.createHabit}
                  onCycleHabitDate={os.cycleHabitDate}
                  onDeleteHabit={os.deleteHabit}
                  onCreateVaultEntry={os.createVaultEntry}
                  onDeleteVaultEntry={os.deleteVaultEntry}
                  userLifeProfile={environmentConfig.userLifeProfile}
                  lightDayActive={lightDayActive}
                  onToggleLightDay={handleToggleLightDay}
                />
              )}

              {(activeView === 'vault' || activeView === 'contacts') && (
                <VaultCrmView
                  activeTab={activeView}
                  onChangeTab={handleSelectView}
                  hideTabs
                  focusedRecordId={
                    focusedRecord?.view === 'vault' || focusedRecord?.view === 'contacts'
                      ? focusedRecord.id
                      : null
                  }
                  vault={os.vault}
                  editorFont={os.profile.editorFont}
                  pageState={os.pagination.vault}
                  onLoadMore={() => void os.loadMoreCollection('vault')}
                  onCreateVault={os.createVaultEntry}
                  onUpdateVault={os.updateVaultEntry}
                  onDeleteVault={os.deleteVaultEntry}
                />
              )}

              {activeView === 'create' && (
                <CreateView
                  vault={os.vault}
                  projects={os.projects}
                  tasks={os.tasks}
                  focusedRecordId={focusedRecord?.view === 'create' ? focusedRecord.id : null}
                  onCreateVault={os.createVaultEntry}
                  onUpdateVault={os.updateVaultEntry}
                  onCreateProject={os.createProject}
                  onCreateTask={os.createTask}
                  onNavigate={handleSelectView}
                  onOpenAi={() => setAiOpen(true)}
                />
              )}

              {activeView === 'student' && (
                <AcademicsView
                  courses={os.courses}
                  tasks={os.tasks}
                  gpaScale={os.profile.gpaScale}
                  pageState={os.pagination.courses}
                  onLoadMore={() => void os.loadMoreCollection('courses')}
                  onCreateCourse={os.createCourse}
                  onUpdateCourse={os.updateCourse}
                  onDeleteCourse={os.deleteCourse}
                />
              )}

              {activeView === 'agency' && (
                <AgencyView
                  clients={os.clients}
                  currencyCode={os.profile.currencyCode}
                  pageState={os.pagination.clients}
                  onLoadMore={() => void os.loadMoreCollection('clients')}
                  onCreateClient={os.createClient}
                  onUpdateClient={os.updateClient}
                  onDeleteClient={os.deleteClient}
                />
              )}

              {activeView === 'finance' && (
                <FinanceView
                  entries={os.finance}
                  currencyCode={os.profile.currencyCode}
                  pageState={os.pagination.finance}
                  onLoadMore={() => void os.loadMoreCollection('finance')}
                  onCreateEntry={os.createFinanceEntry}
                  onDeleteEntry={os.deleteFinanceEntry}
                />
              )}

              {activeView === 'reset' && (
                <ReviewView
                  ownerId={effectiveUid}
                  doneIds={os.profile.weeklyResetDoneIds}
                  onToggleStep={os.toggleWeeklyResetStep}
                  reflection={os.profile.weeklyReflection}
                  onChangeReflection={(val) => os.updateProfilePatch({ weeklyReflection: val }, true)}
                  projects={os.projects}
                  tasks={os.tasks}
                  habits={os.habits}
                  events={os.events}
                  userLifeProfile={environmentConfig.userLifeProfile}
                  gymEnabled={isCapabilityEnabled(environmentConfig, 'health')}
                  onOpenArchitect={() => handleOpenArchitect('customise')}
                  onNavigate={handleSelectView}
                  onLockInFreshWeek={handleLockInFreshWeek}
                />
              )}

              {activeView === 'settings' && (
                <OsSettingsView
                  mode={os.mode === 'cloud' ? 'cloud' : 'preview'}
                  userEmail={os.user?.email}
                  profile={os.profile}
                  tasks={os.tasks}
                  habits={os.habits}
                  projects={os.projects}
                  courses={os.courses}
                  clients={os.clients}
                  finance={os.finance}
                  vault={os.vault}
                  events={os.events}
                  pendingCleanup={os.pendingCleanup}
                  onSetTheme={os.setTheme}
                  onSetEditorFont={(editorFont) => os.updateProfilePatch({ editorFont })}
                  onSetReadingWidth={(readingWidth) => os.updateProfilePatch({ readingWidth })}
                  onChangeCurrency={async (currency) => { await os.changeCurrency(currency); }}
                  onSetGpaScale={os.setGpaScale}
                  onToggleModule={os.toggleModule}
                  onGoogleSignIn={() => {
                    os.setAuthError(null);
                    setAuthModalOpen(true);
                  }}
                  onRequestSignOut={() => void os.requestSignOut()}
                  onScanRemoteConflicts={os.scanRemoteConflicts}
                  onExecuteImport={os.executeImport}
                  onRetryStaleCleanup={os.retryStaleCleanup}
                  onLoadStarterData={os.loadStarterData}
                  onResetPreview={os.resetPreview}
                  simpleMode={simpleMode}
                  onSetSimpleMode={handleSetSimpleMode}
                  onOpenTour={() => handleStartTour('essentials', 0)}
                  onOpenFullTour={() => handleStartTour('full', 0)}
                  onOpenGuide={() => handleOpenGuide('flow')}
                  environmentConfig={environmentConfig}
                  onToggleCapability={handleToggleCapability}
                  onToggleOverviewSection={handleToggleOverviewSection}
                  onMoveOverviewSection={handleMoveOverviewSection}
                  onSetFeedbackTone={handleSetFeedbackTone}
                  onRetryEnvironmentSync={handleRetryEnvironmentSync}
                  retryingEnvSync={retryingEnvSync}
                  onOpenArchitect={() => handleOpenArchitect('customise')}
                />
              )}
            </PageTransition>
          </Suspense>
          </DestinationErrorBoundary>

          {captureOpen && (
            <Suspense fallback={null}>
              <UnifiedCaptureDialog
                key={`cap-${captureInitialKind}`}
                open={captureOpen}
                initialKind={captureInitialKind}
                currencyCode={os.profile.currencyCode}
                environmentConfig={environmentConfig}
                onClose={() => setCaptureOpen(false)}
                onCreateTask={os.createTask}
                onCreateVault={os.createVaultEntry}
                onCreateHabit={os.createHabit}
                onCreateProject={os.createProject}
                onCreateEvent={os.createEvent}
                onCreateFinance={os.createFinanceEntry}
              />
            </Suspense>
          )}

          {searchOpen && (
            <Suspense fallback={null}>
              <CommandPaletteDialog
                open={searchOpen}
                onClose={() => setSearchOpen(false)}
                onNavigate={handleSelectView}
                onOpenRecord={handleOpenRecord}
                onQuickCaptureInbox={async (title) => {
                  const ok = await handleQuickCreateInbox(title);
                  if (ok) pushToast('Saved to Inbox.', 'positive');
                }}
                enabledModules={os.profile.enabledModules}
                environmentConfig={environmentConfig}
                simpleMode={simpleMode}
                onOpenAi={() => setAiOpen(true)}
                onOpenArchitect={() => handleOpenArchitect('customise')}
                tasks={os.tasks}
                projects={os.projects}
                habits={os.habits}
                courses={os.courses}
                clients={os.clients}
                finance={os.finance}
                vault={os.vault}
                events={os.events}
              />
            </Suspense>
          )}

          {aiMounted && (
            <Suspense fallback={null}>
              <FormaAiDrawer
                open={aiOpen}
                onClose={() => setAiOpen(false)}
                destination={activeDestination}
                activeView={activeView}
                config={environmentConfig}
                userLifeProfile={environmentConfig.userLifeProfile}
                lightDayActive={lightDayActive}
                freshStartActive={freshStartState.show}
                activeMoment={activeMoment}
                contextSummary={aiContextSummary}
                auditLog={aiAuditLog}
                onUndoAuditEntry={handleUndoAuditEntry}
                onOpenArchitect={() => {
                  setAiOpen(false);
                  handleOpenArchitect('customise');
                }}
                onStartTour={() => handleStartTour('full', 0)}
                isAuthenticated={os.mode === 'cloud'}
                onOpenAuth={() => {
                  os.setAuthError(null);
                  setAuthModalOpen(true);
                }}
                onExecuteAction={handleExecuteAiAction}
              />
            </Suspense>
          )}

          {architectMounted && (
            <Suspense fallback={null}>
              <EnvironmentArchitectDialog
                key={architectOpen ? `arch-${architectMode}` : 'arch-closed'}
                open={architectOpen}
                enteredFromPortal={enteredFromPortal}
                onClose={() => {
                  setArchitectOpen(false);
                  setEnteredFromPortal(false);
                }}
                onSkip={() => {
                  void persistEnvironmentPatch({ markArchitectSkipped: true });
                  setArchitectOpen(false);
                  setEnteredFromPortal(false);
                  pushToast('You can personalise FORMA anytime from Overview or Settings.', 'neutral');
                }}
                onEnterDestination={(dest) => {
                  handleSelectView(resolveDefaultViewForDestination(environmentConfigRef.current, dest));
                }}
                onStartTour={() => {
                  setShowTourInvite(false);
                  handleStartTour('full', 0);
                }}
                onOpenAiRefine={() => setAiOpen(true)}
                config={environmentConfig}
                initialMode={architectMode}
                isAuthenticated={os.mode === 'cloud'}
                onOpenAuth={() => {
                  os.setAuthError(null);
                  setAuthModalOpen(true);
                }}
                onApplyEnvironment={async (patch) => {
                  let finalPatch = patch;
                  if (patch.seedStarterItems && patch.userLifeProfile) {
                    const updatedSeedKeys = await seedStarterTemplates(patch.userLifeProfile);
                    finalPatch = {
                      ...patch,
                      userLifeProfile: {
                        ...patch.userLifeProfile,
                        seededTemplates: updatedSeedKeys,
                      },
                    };
                  }
                  const ok = await persistEnvironmentPatch(finalPatch);
                  setShowTourInvite(false);
                  if (ok) {
                    pushToast('Your personal environment is ready.', 'positive');
                  } else if (os.mode === 'cloud') {
                    pushToast('Saved on this device — cloud sync failed and will need retry.', 'neutral');
                  }
                  return ok;
                }}
                onCaptureSuggested={(title) => handleQuickCreateInbox(title)}
              />
            </Suspense>
          )}

          {syncModalOpen && (
            <Suspense fallback={null}>
              <SyncStatusDialog
                open={syncModalOpen}
                failedOps={os.failedOps}
                onClose={() => setSyncModalOpen(false)}
                onRetryOp={(id) => void os.retryFailedOp(id)}
                onDismissOp={os.dismissFailedOp}
                onFlushNow={() => void os.flushPendingSaves()}
              />
            </Suspense>
          )}

          {os.signOutBlockedOpen && (
            <Suspense fallback={null}>
              <SignOutGuardDialog
                open={os.signOutBlockedOpen}
                errorMessage={os.signOutErrorMsg}
                failedOps={os.failedOps}
                onClose={() => os.setSignOutBlockedOpen(false)}
                onRetrySave={() => void os.requestSignOut()}
                onDiscardAndSignOut={() => void os.finishSignOut()}
              />
            </Suspense>
          )}

          {guideOpen && (
            <Suspense fallback={null}>
              <GuideDialog
                key={`guide-${guideTab}`}
                open={guideOpen}
                initialTab={guideTab}
                onClose={() => setGuideOpen(false)}
                simpleMode={simpleMode}
                enabledModules={os.profile.enabledModules}
                userLifeProfile={environmentConfig.userLifeProfile}
                completedStepIds={onboarding.completedStepIds}
                tourCompleted={onboarding.completed}
                hasPausedProgress={hasPausedProgress}
                pausedStepLabel={pausedStepLabel}
                onResumeTour={handleResumeTour}
                onRestartTour={() => handleStartTour('essentials', 0)}
                onStartFullTour={() => handleStartTour('full', 0)}
                onStartFeatureTour={handleStartFeatureTour}
                onNavigate={handleSelectView}
                onSwitchToFullMode={() => handleSetSimpleMode(false)}
              />
            </Suspense>
          )}

          {tourMounted && (
            <Suspense fallback={null}>
              <OnboardingTour
                open={tourOpen}
                initialName={os.profile.displayName}
                onFinishQuickSetup={handleFinishQuickSetup}
                track={onboarding.track}
                stepIndex={tourStep}
                onStepChange={handleTourStepChange}
                onSwitchTrack={handleSwitchTrack}
                onClose={handleCloseTour}
                onNavigate={handleSelectView}
                simpleMode={simpleMode}
                onSetSimpleMode={handleSetSimpleMode}
                enabledModules={os.profile.enabledModules}
                onToggleModule={handleToggleModule}
                environmentConfig={environmentConfig}
                completedStepIds={onboarding.completedStepIds}
                reflection={onboarding.reflection}
                onUpdateReflection={handleUpdateReflection}
                artifacts={tourArtifacts}
                isDark={isDark}
                onToggleTheme={handleToggleTheme}
                tasks={os.tasks}
                onStartFocusPreview={(taskId) => {
                  setFocusTaskId(taskId ?? null);
                  setFocusStartSignal((n) => n + 1);
                }}
                onQuickCreateInbox={handleQuickCreateInbox}
                onQuickCreateProject={handleQuickCreateProject}
                onQuickCreateTask={handleQuickCreateTask}
                onQuickCreateEvent={handleQuickCreateEvent}
                onQuickCreateHabit={handleQuickCreateHabit}
                onQuickCreateNote={handleQuickCreateNote}
                onOpenCapture={(kind) => {
                  setCaptureInitialKind(kind ?? 'inbox');
                  setCaptureOpen(true);
                }}
                onOpenSearch={() => setSearchOpen(true)}
                isWorkspaceEmpty={
                  os.tasks.length === 0 &&
                  os.habits.length === 0 &&
                  os.projects.length === 0 &&
                  os.vault.length === 0
                }
                onLoadStarterData={os.loadStarterData}
              />
            </Suspense>
          )}
        </OsShell>
      )}

      <AuthModal
        open={authModalOpen}
        signingIn={os.signingIn}
        error={os.authError}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onEnterPreview={handleEnterPreview}
      />

      {guestMergePrompt && (
        <Suspense fallback={null}>
          <ConfirmActionDialog
            open={Boolean(guestMergePrompt)}
            title="Merge guest setup into cloud?"
            description={`You have ${guestMergePrompt.recordCount} item${guestMergePrompt.recordCount === 1 ? '' : 's'} created while signed out. Merge them into your existing cloud workspace safely without overwriting matching records?`}
            confirmLabel="Merge Guest Setup"
            destructive={false}
            busy={guestMergeBusy}
            onConfirm={handleConfirmGuestMerge}
            onCancel={handleDeclineGuestMerge}
          />
        </Suspense>
      )}

      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <FormaOrynApp />
      </MotionConfig>
    </ErrorBoundary>
  );
}
