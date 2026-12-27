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
  VaultEntry,
  WorkspaceTrackId,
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
  getScheduledSessionForDate,
  readGymState,
  writeGymState,
} from './core/gymTraining';
import {
  defaultUserLifeProfile,
  isLightDayActive,
  recordWorkspaceVisit,
  resolveRhythmTimeWindow,
  shouldShowFreshStart,
} from './core/lifeProfile';
import {
  applyTrackCapabilities,
  getTrackPreset,
  getTrackSubnavItems,
  resolveWorkspaceTrack,
} from './core/workspaceTrack';
import { buildAiContextSummary, executeAiAction } from './lib/aiActionRunner';
import { seedStarterTemplatesForProfile } from './lib/starterTemplates';
import {
  clearLandingCustomTask,
  clearLandingSeed,
  loadPreviewOsWorkspace,
  readCloudSessionHint,
  readDismissedRhythmKey,
  readHandledMissedHabitIds,
  readLandingSeed,
  readMissedDismissedIso,
  readPreviewSessionHint,
  writeDismissedRhythmKey,
  writeHandledMissedHabitIds,
  writeMissedDismissedIso,
} from './lib/osLocalStore';
import { generateSafeId } from './core/osValidation';
import { toLocalIsoDate } from './core/osEngine';
import type { ValidatedOsImportBundle } from './core/safeImport';
import {
  buildLifeProfileFromQuickSetup,
  buildPersonalizedLaunchSeed,
  buildTourSteps,
  ConfirmedWorkspaceAction,
  doesActionCompleteStep,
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
import {
  buildMorningBriefing,
  dispatchMorningNudge,
  readMorningNudgePrefs,
  shouldTriggerMorningNudge,
  writeMorningNudgePrefs,
} from './lib/morningNudge';
import {
  BillingConfigResponse,
  BillingStatusResponse,
  clearPendingCheckoutIntent,
  fetchBillingConfig,
  fetchBillingStatus,
  readPendingCheckoutIntent,
  startDirectCheckout,
  verifyRegionalPaymentSession,
  verifyStripeCheckoutSession,
  writePendingCheckoutIntent,
} from './lib/billingClient';
import { useOrynWorkspace } from './hooks/useOrynWorkspace';
import { useGoogleCalendarSync } from './hooks/useGoogleCalendarSync';
import type {
  BillingInterval,
  BillingPaymentRail,
  IntelligenceEngineId,
  PaidBillingPlanId,
} from './core/billingPlans';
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
import { BootSplashScreen } from './components/os/LoadingAndEmptyStates';

const SignOutGuardDialog = lazy(() =>
  import('./components/os/OsPrimitives').then((m) => ({ default: m.SignOutGuardDialog }))
);
const SyncStatusDialog = lazy(() =>
  import('./components/os/OsPrimitives').then((m) => ({ default: m.SyncStatusDialog }))
);
const ConfirmActionDialog = lazy(() =>
  import('./components/os/OsPrimitives').then((m) => ({ default: m.ConfirmActionDialog }))
);

const loadPublicLandingModule = () =>
  import('./components/PublicLanding').then((m) => ({ default: m.PublicLanding }));

if (typeof window !== 'undefined' && !readCloudSessionHint() && !readPreviewSessionHint()) {
  void loadPublicLandingModule();
}

const PublicLanding = lazy(loadPublicLandingModule);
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
const ProBillingDialog = lazy(() =>
  import('./components/os/ProBillingDialog').then((m) => ({ default: m.ProBillingDialog }))
);

const FREE_BILLING_STATUS: BillingStatusResponse = {
  isPro: false,
  planTier: 'free',
  planInterval: null,
  status: 'free',
  currentPeriodEnd: null,
  hasProAccess: false,
  hasOperatorAccess: false,
  trialActive: false,
  trialDaysRemaining: 0,
  trialEndsAt: null,
};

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
  const [aiHandoffPrompt, setAiHandoffPrompt] = useState<{
    id: number;
    text: string;
    engine?: IntelligenceEngineId;
  } | null>(null);
  const [architectState, setArchitectState] = useState({ open: false, mounted: false });
  const [architectMode, setArchitectMode] = useState<'discover' | 'customise'>('discover');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'flow' | 'spotlights' | 'shortcuts'>('flow');
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [billingConfig, setBillingConfig] = useState<BillingConfigResponse | null>(null);
  const [upgradingPlanId, setUpgradingPlanId] = useState<PaidBillingPlanId | null>(null);
  const [billingStatusState, setBillingStatusState] = useState<{
    uid: string;
    data: BillingStatusResponse;
  } | null>(null);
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
  const pendingSeedTaskRef = useRef(false);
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
  const effectiveBillingStatus =
    os.mode === 'cloud' && os.user?.uid && billingStatusState?.uid === os.user.uid
      ? billingStatusState.data
      : FREE_BILLING_STATUS;

  const googleSync = useGoogleCalendarSync({
    isCloudUser: os.mode === 'cloud' && Boolean(os.user?.uid),
    events: os.events,
    onCreateEvent: os.createEvent,
    onUpdateEvent: os.updateEvent,
    onDeleteEvent: os.deleteEvent,
    onToast: pushToast,
  });

  useEffect(() => {
    let active = true;
    void fetchBillingConfig().then((cfg) => {
      if (active) setBillingConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!os.authReady || os.loadingCloud || os.mode !== 'cloud' || !os.user?.uid) return;
    const uid = os.user.uid;
    let active = true;

    const params = new URLSearchParams(window.location.search);
    const checkoutResult = params.get('checkout');
    const sessionId = params.get('session_id');
    const paystackRef = params.get('reference') || params.get('trxref');
    const flutterwaveTxId = params.get('transaction_id');

    const cleanCheckoutUrl = () => {
      params.delete('checkout');
      params.delete('session_id');
      params.delete('reference');
      params.delete('trxref');
      params.delete('transaction_id');
      params.delete('tx_ref');
      params.delete('status');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    };

    if (checkoutResult === 'success' && sessionId) {
      cleanCheckoutUrl();
      void verifyStripeCheckoutSession(sessionId)
        .then((statusData) => {
          if (!active) return;
          setBillingStatusState({ uid, data: statusData });
          void fetchBillingConfig().then((cfg) => {
            if (active) setBillingConfig(cfg);
          });
          pushToast(
            statusData.isPro
              ? `Welcome to FORMA ${statusData.planTier === 'operator' ? 'Operator' : 'Pro'} — your membership is active.`
              : 'Checkout completed — verifying subscription status.',
            statusData.isPro ? 'positive' : 'neutral'
          );
        })
        .catch((err) => {
          if (!active) return;
          pushToast(
            err instanceof Error ? err.message : 'Could not verify Stripe session.',
            'danger'
          );
        });
    } else if (checkoutResult === 'paystack' && paystackRef) {
      cleanCheckoutUrl();
      void verifyRegionalPaymentSession({ rail: 'paystack', reference: paystackRef })
        .then((statusData) => {
          if (!active) return;
          setBillingStatusState({ uid, data: statusData });
          void fetchBillingConfig().then((cfg) => {
            if (active) setBillingConfig(cfg);
          });
          pushToast(
            statusData.isPro
              ? `Welcome to FORMA ${statusData.planTier === 'operator' ? 'Operator' : 'Pro'} — Paystack payment verified.`
              : 'Payment verified.',
            statusData.isPro ? 'positive' : 'neutral'
          );
        })
        .catch((err) => {
          if (!active) return;
          pushToast(
            err instanceof Error ? err.message : 'Could not verify Paystack payment.',
            'danger'
          );
        });
    } else if (checkoutResult === 'flutterwave' && flutterwaveTxId) {
      cleanCheckoutUrl();
      void verifyRegionalPaymentSession({ rail: 'flutterwave', transactionId: flutterwaveTxId })
        .then((statusData) => {
          if (!active) return;
          setBillingStatusState({ uid, data: statusData });
          void fetchBillingConfig().then((cfg) => {
            if (active) setBillingConfig(cfg);
          });
          pushToast(
            statusData.isPro
              ? `Welcome to FORMA ${statusData.planTier === 'operator' ? 'Operator' : 'Pro'} — Flutterwave payment verified.`
              : 'Payment verified.',
            statusData.isPro ? 'positive' : 'neutral'
          );
        })
        .catch((err) => {
          if (!active) return;
          pushToast(
            err instanceof Error ? err.message : 'Could not verify Flutterwave payment.',
            'danger'
          );
        });
    } else {
      if (checkoutResult === 'canceled') {
        cleanCheckoutUrl();
        void Promise.resolve().then(() => {
          if (active) pushToast('Checkout canceled — your Free OS keeps everything safe.', 'neutral');
        });
      }
      void fetchBillingStatus().then((statusData) => {
        if (active) setBillingStatusState({ uid, data: statusData });
      });
    }

    return () => {
      active = false;
    };
  }, [os.authReady, os.loadingCloud, os.mode, os.user?.uid, pushToast]);

  const handleInstantCheckout = useCallback(
    async (opts: {
      planId: PaidBillingPlanId;
      interval: BillingInterval;
      rail?: BillingPaymentRail;
    }) => {
      if (upgradingPlanId) return;
      const resolvedRail: BillingPaymentRail =
        opts.rail ??
        (billingConfig?.stripeConfigured
          ? 'stripe'
          : billingConfig?.paystackConfigured
          ? 'paystack'
          : billingConfig?.flutterwaveConfigured
          ? 'flutterwave'
          : 'stripe');

      if (os.mode !== 'cloud' || !os.user?.uid) {
        writePendingCheckoutIntent({
          planId: opts.planId,
          interval: opts.interval,
          rail: resolvedRail,
        });
        os.setAuthError(null);
        setAuthModalOpen(true);
        pushToast('Sign in with Google and FORMA will take you straight to checkout.', 'neutral');
        return;
      }

      setUpgradingPlanId(opts.planId);
      try {
        const res = await startDirectCheckout({
          planId: opts.planId,
          interval: opts.interval,
          rail: resolvedRail,
        });
        if (res.redirectedToPortal) {
          pushToast('Opening your Billing Portal to manage your plan.', 'neutral');
        }
        try {
          if (window.top && window.top !== window) {
            window.top.location.href = res.url;
            return;
          }
        } catch {
          // Fall back to current frame navigation
        }
        window.location.assign(res.url);
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Unable to start checkout.',
          'danger'
        );
      } finally {
        setUpgradingPlanId(null);
      }
    },
    [upgradingPlanId, billingConfig, os, pushToast]
  );

  useEffect(() => {
    if (!os.authReady || os.loadingCloud || os.mode !== 'cloud' || !os.user?.uid) return;
    const pending = readPendingCheckoutIntent();
    if (!pending) return;
    clearPendingCheckoutIntent();
    queueMicrotask(() => {
      void handleInstantCheckout({
        planId: pending.planId,
        interval: pending.interval,
        rail: pending.rail,
      });
    });
  }, [os.authReady, os.loadingCloud, os.mode, os.user?.uid, handleInstantCheckout]);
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
      void Promise.resolve()
        .then(() => copyGuestLocalStateToUser(uid, previewGoal, previewData.displayName))
        .finally(() => {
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

  const handleToggleOptionalLifeTag = useCallback(
    (tagId: 'faith' | 'family') => {
      const existing = environmentConfigRef.current.userLifeProfile ?? defaultUserLifeProfile();
      const currentTags = Array.isArray(existing.focusTags) ? existing.focusTags : [];
      const nextTags = currentTags.includes(tagId)
        ? currentTags.filter((t) => t !== tagId)
        : [...currentTags, tagId];
      void persistEnvironmentPatch({
        userLifeProfile: {
          ...existing,
          focusTags: nextTags,
        },
      });
    },
    [persistEnvironmentPatch]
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

  // Gentle daily morning nudge check (fires at most once per day after user's chosen time).
  useEffect(() => {
    if (!os.authReady || os.loadingCloud || os.mode === 'landing' || showLandingOverride) return;
    let initialTimer: number | null = null;
    const evaluateNudge = () => {
      const prefs = readMorningNudgePrefs(effectiveUid);
      const now = new Date();
      const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const openTasks = os.tasks.filter((t) => t.status !== 'done');
      if (!shouldTriggerMorningNudge(prefs, nowHHMM, currentDayIso, openTasks.length)) return;
      const overdueCount = openTasks.filter((t) => Boolean(t.dueDate) && t.dueDate < currentDayIso).length;
      const goodHabits = os.habits.filter((h) => h.polarity === 'good');
      const habitsOpenCount = goodHabits.filter(
        (h) => !(h.completedDates ?? []).includes(currentDayIso)
      ).length;
      const gym = readGymState(effectiveUid);
      const gymToday = getScheduledSessionForDate(gym, currentDayIso);
      const heavyGymLabelToday =
        !gymToday.isRest &&
        (/leg|lower|full|heavy|squat|deadlift/i.test(gymToday.label) ||
          (gymToday.exercises?.length ?? 0) >= 5)
          ? gymToday.label
          : null;
      const briefing = buildMorningBriefing({
        tasks: os.tasks,
        events: os.events,
        clients: os.clients,
        contacts: os.vault.filter((v) => v.kind === 'contact'),
        heavyGymLabelToday,
        todayIso: currentDayIso,
      });
      writeMorningNudgePrefs(effectiveUid, { ...prefs, lastSentIso: currentDayIso });
      dispatchMorningNudge({
        openTaskCount: openTasks.length,
        overdueCount,
        topTaskTitle: briefing.bigMove.taskId ? briefing.bigMove.title : openTasks[0]?.title,
        habitsOpenCount,
        quickWinCount: briefing.quickWins.length,
        warningHeadline: briefing.warning.kind === 'clear' ? undefined : briefing.warning.title,
        pushToast,
      });
    };
    initialTimer = window.setTimeout(evaluateNudge, 900);
    const intervalId = window.setInterval(evaluateNudge, 60_000 * 5);
    return () => {
      if (initialTimer !== null) window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [
    os.authReady,
    os.loadingCloud,
    os.mode,
    os.tasks,
    os.habits,
    os.events,
    os.clients,
    os.vault,
    showLandingOverride,
    effectiveUid,
    currentDayIso,
    pushToast,
  ]);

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
      const targetTask = os.tasks.find((t) => t.id === id);
      const prevStatus: TaskStatus = targetTask?.status ?? 'todo';
      const ok = await os.setTaskStatus(id, status);
      if (ok && status === 'done') {
        if (environmentConfigRef.current.lastActiveIso !== currentDayIso) {
          setSessionLastActiveIso(currentDayIso);
          void persistEnvironmentPatch({ lastActiveIso: currentDayIso });
        }
        const tone = environmentConfigRef.current.feedbackTone || 'gentle';
        const picked = pickFeedbackMessage(tone, 'taskCompleted', lastFeedbackIndexRef.current['taskCompleted']);
        lastFeedbackIndexRef.current['taskCompleted'] = picked.index;
        pushToast(picked.message, 'neutral', 'Undo', () => {
          void os.setTaskStatus(id, prevStatus);
        });
      }
    },
    [os, pushToast, persistEnvironmentPatch, currentDayIso]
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

  const handleBatchUpdateTaskDates = useCallback(
    async (
      updates: Array<{ task: TaskItem; nextDueDate: string }>,
      toastMessage?: string
    ): Promise<boolean> => {
      if (updates.length === 0) return true;
      const results = await Promise.all(
        updates.map(({ task, nextDueDate }) => os.updateTask({ ...task, dueDate: nextDueDate }))
      );
      const allOk = results.every(Boolean);
      if (allOk) {
        pushToast(toastMessage || 'Tomorrow recalibrated calmly.', 'positive');
      } else {
        pushToast('Some tasks could not be updated — please retry.', 'danger');
      }
      return allOk;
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
  const handleOpenAiEngine = useCallback(
    (engine: IntelligenceEngineId, prompt: string) => {
      setAiHandoffPrompt({ id: Date.now(), text: prompt, engine });
      setAiOpen(true);
    },
    [setAiOpen]
  );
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
  const handleDismissTourInvite = useCallback(() => {}, []);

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
      const { userLifeProfile, enabledCapabilities, pace } = buildLifeProfileFromQuickSetup(
        payload.selectedCardIds,
        environmentConfigRef.current.userLifeProfile,
        payload.occupation,
        {
          energyWindow: payload.energyWindow,
          bottleneck: payload.bottleneck,
          identityTier: payload.identityTier,
          identityTiers: payload.identityTiers,
          dailyBudget: payload.dailyBudget,
        }
      );
      const resolvedTrack: WorkspaceTrackId = payload.identityTiers?.includes('active_builder') ||
        payload.identityTier === 'active_builder'
        ? 'solopreneur'
        : 'aspiring_builder';
      const nextCapabilities = applyTrackCapabilities(enabledCapabilities, resolvedTrack);
      const nextLifeProfile: UserLifeProfile = {
        ...userLifeProfile,
        workspaceTrack: resolvedTrack,
      };
      await persistEnvironmentPatch({
        userLifeProfile: nextLifeProfile,
        enableCapabilities: nextCapabilities,
        pace: resolvedTrack === 'solopreneur' ? 'full' : pace,
        overviewSections: getTrackPreset(resolvedTrack).overviewSections,
        markArchitectCompleted: true,
        summary: '',
      });
      if (payload.focusGoal.trim()) {
        const cleanGoal = payload.focusGoal.trim();
        writeSavedThirtyDayGoal(effectiveUid, cleanGoal);
        const launchSeed = buildPersonalizedLaunchSeed({
          focusGoal: cleanGoal,
          identityTier: payload.identityTier,
          identityTiers: payload.identityTiers,
          dailyBudget: payload.dailyBudget,
          energyWindow: payload.energyWindow,
          todayIso: currentDayIso,
        });
        if (launchSeed) {
          const projExists = os.projects.some(
            (p) => p.title.trim().toLowerCase() === launchSeed.project.title.toLowerCase()
          );
          if (!projExists) {
            await os.createProject({
              kind: 'project',
              title: launchSeed.project.title,
              purpose: launchSeed.project.purpose,
              successCriteria: launchSeed.project.successCriteria,
              domain: launchSeed.project.domain,
              areaId: launchSeed.project.domain === 'agency' ? 'business_agency' : 'personal_dev',
              quarter: launchSeed.project.quarter,
              status: 'in_progress',
              actionSteps: launchSeed.project.actionSteps,
              dueDate: launchSeed.project.dueDate,
            });
          }
          const existingTaskTitles = new Set(
            os.tasks.filter((t) => t.status !== 'done').map((t) => t.title.trim().toLowerCase())
          );
          for (const taskSeed of launchSeed.tasks) {
            if (!existingTaskTitles.has(taskSeed.title.toLowerCase())) {
              existingTaskTitles.add(taskSeed.title.toLowerCase());
              await handleQuickCreateTask(taskSeed.title, taskSeed.priority);
            }
          }
          const blockExists = os.events.some(
            (e) =>
              e.date === launchSeed.focusBlock.date &&
              e.title.trim().toLowerCase() === launchSeed.focusBlock.title.toLowerCase()
          );
          if (!blockExists) {
            await os.createEvent({
              title: launchSeed.focusBlock.title,
              notes: 'Protected Day 1 focus block created from onboarding.',
              kind: 'event',
              domain: launchSeed.focusBlock.domain,
              date: launchSeed.focusBlock.date,
              allDay: false,
              startTime: launchSeed.focusBlock.startTime,
              endTime: launchSeed.focusBlock.endTime,
            });
          }
        }
      }
      clearLandingSeed();
      const existingHabitTitles = new Set(
        os.habits.map((h) => h.title.trim().toLowerCase())
      );
      for (const h of payload.tinyHabits) {
        const cleanHabit = h.title.trim();
        if (cleanHabit && !existingHabitTitles.has(cleanHabit.toLowerCase())) {
          existingHabitTitles.add(cleanHabit.toLowerCase());
          await handleQuickCreateHabit(cleanHabit, h.cue, false);
        }
      }
      setGuideOpen(false);
      setActiveView('command');
      pushToast(cleanName ? `Welcome, ${cleanName}. Your workspace is ready.` : 'Your workspace is ready.', 'positive');
    },
    [os, effectiveUid, currentDayIso, persistEnvironmentPatch, handleQuickCreateTask, handleQuickCreateHabit, pushToast]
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

  const handlePromoteNoteToTask = useCallback(
    async (entry: VaultEntry) => {
      const ok = await os.createTask({
        title: entry.title.trim() || 'Untitled note task',
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate: toLocalIsoDate(),
        areaId: entry.areaId || 'knowledge',
        projectId: '',
        sourceNoteId: entry.id,
        isExam: false,
        notes: entry.body.trim().slice(0, 400),
      });
      if (ok) {
        pushToast(`Added "${entry.title}" to Tasks in Work.`, 'positive');
      } else {
        pushToast('Could not create task from note.', 'danger');
      }
    },
    [os, pushToast]
  );

  const handlePromoteNoteToProject = useCallback(
    async (entry: VaultEntry) => {
      const ok = await os.createProject({
        kind: 'project',
        title: entry.title.trim() || 'Untitled project',
        purpose: entry.body.trim().slice(0, 280),
        successCriteria: '',
        domain: 'life',
        areaId: entry.areaId || 'personal_dev',
        quarter: 'Q1',
        status: 'in_progress',
        actionSteps: [],
        dueDate: '',
      });
      if (ok) {
        pushToast(`Promoted "${entry.title}" to Projects in Work.`, 'positive');
      } else {
        pushToast('Could not promote note to project.', 'danger');
      }
    },
    [os, pushToast]
  );

  const seedStarterTemplates = useCallback(
    async (profile: UserLifeProfile): Promise<string[]> =>
      seedStarterTemplatesForProfile(os, profile),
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
        setBillingOpen(false);
        if (tourOpen) handleCloseTour(false);
        return;
      }
      if (os.mode === 'landing' || showLandingOverride) return;
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (searchOpen || captureOpen || aiOpen || architectOpen || authModalOpen || syncModalOpen || guideOpen || billingOpen || tourOpen) return;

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
    billingOpen,
    tourOpen,
    handleCloseTour,
    handleOpenGuide,
    handleSelectView,
    handleToggleTheme,
    setAiOpen,
    setArchitectOpen,
  ]);

  useEffect(() => {
    if (!pendingSeedTaskRef.current) return;
    if (!os.authReady || os.loadingCloud || os.mode === 'landing' || tourOpen) return;
    pendingSeedTaskRef.current = false;
    const customTask = readLandingSeed()?.customTaskText?.trim();
    if (!customTask) return;
    clearLandingCustomTask();
    const normalized = customTask.toLowerCase();
    const exists = os.tasks.some(
      (t) => t.status !== 'done' && t.title.trim().toLowerCase() === normalized
    );
    if (!exists) {
      void handleQuickCreateTask(customTask, 'now');
    }
  }, [os.authReady, os.loadingCloud, os.mode, os.tasks, tourOpen, handleQuickCreateTask]);

  const handleEnterPreview = useCallback(() => {
    pendingInterviewRef.current = false;
    pendingSeedTaskRef.current = true;
    setEnteredFromPortal(false);
    os.enterPreview();
    setShowLandingOverride(false);
    setAuthModalOpen(false);
    handleSelectView('command');
  }, [os, handleSelectView]);

  const handleEnterOnboardingInterview = useCallback(() => {
    pendingSeedTaskRef.current = false;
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
    async (action: AiProposedAction): Promise<AiActionExecutionResult> =>
      executeAiAction(action, {
        os,
        getEnvironmentConfig: () => environmentConfigRef.current,
        persistEnvironmentPatch,
        handleSelectView,
        pushToast,
        recordAudit,
        closeAiPanel: () => setAiOpen(false),
      }),
    [os, persistEnvironmentPatch, handleSelectView, pushToast, recordAudit, setAiOpen]
  );

  const inboxCount = os.vault.filter((v) => v.status === 'to_review' || v.kind === 'inbox').length;
  const activeDestination = viewToDestination(activeView);

  const aiContextSummary = useMemo(
    () => (aiOpen ? buildAiContextSummary(os, environmentConfig, inboxCount) : ''),
    [aiOpen, os, inboxCount, environmentConfig]
  );

  const workspaceTrack = useMemo(
    () => resolveWorkspaceTrack(environmentConfig.userLifeProfile),
    [environmentConfig.userLifeProfile]
  );

  const handleSwitchWorkspaceTrack = useCallback(
    async (nextTrack: WorkspaceTrackId) => {
      const currentProfile = environmentConfigRef.current.userLifeProfile ?? defaultUserLifeProfile();
      const preset = getTrackPreset(nextTrack);
      const currentCaps = environmentConfigRef.current.enabledCapabilities;
      const nextCaps = applyTrackCapabilities(currentCaps, nextTrack);
      const nextProfile: UserLifeProfile = {
        ...currentProfile,
        workspaceTrack: nextTrack,
        occupation:
          nextTrack === 'solopreneur'
            ? currentProfile.occupation === 'entrepreneur' || currentProfile.occupation === 'freelancer'
              ? currentProfile.occupation
              : preset.defaultOccupation
            : currentProfile.occupation === 'entrepreneur' || currentProfile.occupation === 'freelancer'
            ? 'side_builder'
            : currentProfile.occupation || preset.defaultOccupation,
        updatedAt: new Date().toISOString(),
      };
      await persistEnvironmentPatch({
        userLifeProfile: nextProfile,
        enableCapabilities: nextCaps,
        pace: preset.pace,
        overviewSections: preset.overviewSections,
      });
      setActiveView('command');
      pushToast(
        nextTrack === 'solopreneur'
          ? 'Switched to Solopreneur & Freelancer mode — all records kept.'
          : 'Switched to Aspiring Builder mode — focus narrowed to your build.',
        'positive'
      );
    },
    [persistEnvironmentPatch, pushToast]
  );

  const activeSubnavItems = useMemo<SubnavItem[]>(
    () =>
      getTrackSubnavItems(workspaceTrack, activeView, environmentConfig, inboxCount).map((item) => ({
        id: item.view,
        label: item.label,
        badge: item.badge,
      })),
    [workspaceTrack, activeView, environmentConfig, inboxCount]
  );

  const hasPausedProgress = !onboarding.completed && onboarding.paused;
  const pausedStepLabel =
    tourSteps.find((s) => s.id === onboarding.currentStepId)?.sectionLabel || 'Walkthrough';

  if (!os.authReady || os.loadingCloud) {
    return <BootSplashScreen isDark={isDark} />;
  }

  const showingLanding = os.mode === 'landing' || showLandingOverride;

  return (
    <>
      {showingLanding ? (
        <Suspense fallback={<div className="min-h-screen w-full bg-[#111113]" />}>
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
              pendingSeedTaskRef.current = true;
              setShowLandingOverride(false);
              if (os.mode === 'landing') os.enterPreview();
            }}
            billingConfig={billingConfig}
            onInstantUpgrade={(opts) => void handleInstantCheckout(opts)}
            upgradingPlanId={upgradingPlanId}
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
          showResumeTour={false}
          onResumeTour={() => setTourOpen(true)}
          onOpenSync={() => setSyncModalOpen(true)}
          onGoLanding={() => setShowLandingOverride(true)}
          saveState={os.saveState}
          mode={os.mode === 'cloud' ? 'cloud' : 'preview'}
          failedCount={os.failedOps.length}
          inboxCount={inboxCount}
          isPro={effectiveBillingStatus.isPro}
          trialActive={effectiveBillingStatus.trialActive}
          trialDaysRemaining={effectiveBillingStatus.trialDaysRemaining}
          billingStatus={effectiveBillingStatus.status}
          cancelAtPeriodEnd={Boolean(effectiveBillingStatus.cancelAtPeriodEnd)}
          billingConfig={billingConfig}
          onOpenBilling={() => setBillingOpen(true)}
          onInstantUpgrade={(opts) => void handleInstantCheckout(opts)}
          upgradingPlanId={upgradingPlanId}
        >
          {activeSubnavItems.length > 0 && (
            <DestinationSubnav
              items={activeSubnavItems}
              activeView={activeView}
              onSelect={handleSelectView}
              layoutId={`forma-subnav-${workspaceTrack}-${activeDestination}`}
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
                  vault={os.vault}
                  onSetTaskStatus={handleOverviewTaskStatus}
                  onToggleHabitToday={handleOverviewHabitToggle}
                  onNavigate={handleSelectView}
                  simpleMode={simpleMode}
                  onToggleSimpleMode={() => handleSetSimpleMode(!simpleMode)}
                  onOpenTour={() => setTourOpen(true)}
                  onOpenGuide={handleOpenDefaultGuide}
                  onOpenArchitect={handleOpenDiscoverArchitect}
                  onDismissSetupInvite={handleDismissSetupInvite}
                  onOpenAi={handleOpenAiPanel}
                  onOpenAiEngine={handleOpenAiEngine}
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
                  showTourInvite={false}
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
                  onBatchUpdateTaskDates={handleBatchUpdateTaskDates}
                  onUpdateEvent={os.updateEvent}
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
                  vault={os.vault}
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
                  onBatchUpdateTaskDates={handleBatchUpdateTaskDates}
                  onSetTaskStatus={os.setTaskStatus}
                  onDeleteTask={os.deleteTask}
                  onCreateEvent={os.createEvent}
                  onUpdateEvent={os.updateEvent}
                  onDeleteEvent={os.deleteEvent}
                  canSyncGoogle={os.mode === 'cloud'}
                  canUseProFeatures={os.mode !== 'cloud' || effectiveBillingStatus.hasProAccess}
                  onOpenBilling={() => setBillingOpen(true)}
                  googleConnected={googleSync.googleConnected}
                  googleNeedsReconnect={googleSync.googleNeedsReconnect}
                  syncingGoogle={googleSync.syncingGoogle}
                  lastGoogleSyncAt={googleSync.lastGoogleSyncAt}
                  onSyncGoogleCalendar={() => void googleSync.startSyncPreview()}
                  onOpenAiEngine={handleOpenAiEngine}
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
                  onOpenAiEngine={handleOpenAiEngine}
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
                  onPromoteNoteToTask={handlePromoteNoteToTask}
                  onPromoteNoteToProject={handlePromoteNoteToProject}
                  onOpenAiEngine={handleOpenAiEngine}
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
                  canUseStatements={os.mode !== 'cloud' || effectiveBillingStatus.hasProAccess}
                  clients={os.clients}
                  currencyCode={os.profile.currencyCode}
                  pageState={os.pagination.clients}
                  onLoadMore={() => void os.loadMoreCollection('clients')}
                  onCreateClient={os.createClient}
                  onUpdateClient={os.updateClient}
                  onDeleteClient={os.deleteClient}
                  onOpenAiEngine={handleOpenAiEngine}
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
                  clients={os.clients}
                  vault={os.vault}
                  userLifeProfile={environmentConfig.userLifeProfile}
                  gymEnabled={isCapabilityEnabled(environmentConfig, 'health')}
                  onOpenArchitect={() => handleOpenArchitect('customise')}
                  onNavigate={handleSelectView}
                  onLockInFreshWeek={handleLockInFreshWeek}
                  onOpenAiEngine={handleOpenAiEngine}
                />
              )}

              {activeView === 'settings' && (
                <OsSettingsView
                  ownerId={effectiveUid}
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
                  onOpenTour={() => setTourOpen(true)}
                  onOpenGuide={() => handleOpenGuide('flow')}
                  environmentConfig={environmentConfig}
                  workspaceTrack={workspaceTrack}
                  onSwitchWorkspaceTrack={handleSwitchWorkspaceTrack}
                  onToggleCapability={handleToggleCapability}
                  onToggleOverviewSection={handleToggleOverviewSection}
                  onMoveOverviewSection={handleMoveOverviewSection}
                  onSetFeedbackTone={handleSetFeedbackTone}
                  onRetryEnvironmentSync={handleRetryEnvironmentSync}
                  retryingEnvSync={retryingEnvSync}
                  onOpenArchitect={() => handleOpenArchitect('customise')}
                  onShowToast={pushToast}
                  billingConfig={billingConfig}
                  billingStatus={effectiveBillingStatus}
                  onOpenBilling={() => setBillingOpen(true)}
                  onInstantUpgrade={(opts) => void handleInstantCheckout(opts)}
                  upgradingPlanId={upgradingPlanId}
                  onToggleOptionalLifeTag={handleToggleOptionalLifeTag}
                  googleConnected={googleSync.googleConnected}
                  googleNeedsReconnect={googleSync.googleNeedsReconnect}
                  syncingGoogle={googleSync.syncingGoogle}
                  lastGoogleSyncAt={googleSync.lastGoogleSyncAt}
                  onConnectGoogleCalendar={async () => {
                    await googleSync.connectGoogleCalendar();
                  }}
                  onSyncGoogleCalendar={() => void googleSync.startSyncPreview()}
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
                onOpenAi={(initialPrompt) => {
                  if (initialPrompt?.trim()) {
                    setAiHandoffPrompt({ id: Date.now(), text: initialPrompt.trim() });
                  }
                  setAiOpen(true);
                }}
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
                isAuthenticated={os.mode === 'cloud'}
                hasProAccess={os.mode !== 'cloud' ? true : effectiveBillingStatus.hasProAccess}
                trialActive={effectiveBillingStatus.trialActive}
                trialDaysRemaining={effectiveBillingStatus.trialDaysRemaining}
                onOpenBilling={() => setBillingOpen(true)}
                onOpenAuth={() => {
                  os.setAuthError(null);
                  setAuthModalOpen(true);
                }}
                handoffPrompt={aiHandoffPrompt}
                aiUsage={effectiveBillingStatus.aiUsage}
                onUsageUpdated={(usage) => {
                  if (os.mode === 'cloud' && os.user?.uid) {
                    const uid = os.user.uid;
                    setBillingStatusState((prev) =>
                      prev && prev.uid === uid
                        ? { uid, data: { ...prev.data, aiUsage: usage } }
                        : prev
                    );
                  }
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
                onOpenAiRefine={() => setAiOpen(true)}
                config={environmentConfig}
                initialMode={architectMode}
                isAuthenticated={os.mode === 'cloud'}
                hasProAccess={os.mode !== 'cloud' ? true : effectiveBillingStatus.hasProAccess}
                onOpenBilling={() => setBillingOpen(true)}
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
                onResumeTour={() => setTourOpen(true)}
                onRestartTour={() => setTourOpen(true)}
                onStartFeatureTour={() => setTourOpen(true)}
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

      {billingOpen && (
        <Suspense fallback={null}>
          <ProBillingDialog
            open={billingOpen}
            onClose={() => setBillingOpen(false)}
            isAuthenticated={os.mode === 'cloud'}
            onOpenAuth={() => {
              os.setAuthError(null);
              setAuthModalOpen(true);
            }}
            billingConfig={billingConfig}
            billingStatus={effectiveBillingStatus}
            currencyCode={os.profile.currencyCode}
            onToast={pushToast}
          />
        </Suspense>
      )}

      {googleSync.pendingSyncPreview && (
        <Suspense fallback={null}>
          <ConfirmActionDialog
            open={Boolean(googleSync.pendingSyncPreview)}
            title="Sync with Google Calendar?"
            description={googleSync.pendingSyncPreview.summaryLines.join(' · ')}
            confirmLabel="Apply Sync"
            destructive={false}
            busy={googleSync.syncingGoogle}
            onConfirm={() => void googleSync.confirmAndExecuteSync()}
            onCancel={googleSync.cancelPendingSync}
          />
        </Suspense>
      )}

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
