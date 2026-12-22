import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import {
  AiProposedAction,
  CapabilityId,
  EnvironmentConfig,
  OverviewSectionId,
  ProjectQuarter,
  TaskPriority,
  ThemeMode,
  WorkspaceView,
} from './types/os';
import {
  applyEnvironmentPatch,
  extractFirestoreModules,
  FULL_OVERVIEW_SECTIONS,
  isCapabilityEnabled,
  readLocalEnvironmentConfig,
  SIMPLE_OVERVIEW_SECTIONS,
  viewToDestination,
  writeLocalEnvironmentConfig,
} from './core/environment';
import { generateSafeId } from './core/osValidation';
import { toLocalIsoDate } from './core/osEngine';
import {
  buildTourSteps,
  ConfirmedWorkspaceAction,
  doesActionCompleteStep,
  findFeatureStepIndex,
  findStepIndexById,
  OnboardingArtifacts,
  OnboardingReflection,
  OnboardingTrack,
  PerUserOnboardingState,
  resolveEffectiveOnboardingState,
  writeLocalOnboardingState,
} from './core/onboarding';
import { useOrynWorkspace } from './hooks/useOrynWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLanding } from './components/PublicLanding';
import { AuthModal } from './components/AuthModal';
import { ToastHost, ToastItem } from './components/ToastHost';
import { PageTransition } from './components/MotionPrimitives';
import { OsShell } from './components/os/OsShell';
import { DestinationSubnav, SubnavItem } from './components/os/DestinationSubnav';
import { OverviewView } from './components/os/OverviewView';
import { InboxView } from './components/os/InboxView';
import { WorkView } from './components/os/WorkView';
import { HabitsHealthView } from './components/os/HabitsHealthView';
import { VaultCrmView } from './components/os/VaultCrmView';
import { CreateView } from './components/os/CreateView';
import { AcademicsView, AgencyView, FinanceView } from './components/os/OptionalModulesViews';
import { ReviewView } from './components/os/ReviewView';
import { OsSettingsView } from './components/os/OsSettingsView';
import { CommandPaletteDialog, UnifiedCaptureDialog } from './components/os/CaptureCommandModals';
import { FormaAiDrawer } from './components/os/FormaAiDrawer';
import { EnvironmentArchitectDialog } from './components/os/EnvironmentArchitectDialog';
import { OnboardingTour } from './components/os/OnboardingTour';
import { GuideDialog } from './components/os/GuideDialog';
import { SignOutGuardDialog, SyncStatusDialog } from './components/os/OsPrimitives';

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
  const [captureInitialKind, setCaptureInitialKind] = useState<'task' | 'inbox'>('task');
  const [aiOpen, setAiOpen] = useState(false);
  const [architectOpen, setArchitectOpen] = useState(false);
  const [architectMode, setArchitectMode] = useState<'discover' | 'customise'>('discover');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'flow' | 'spotlights' | 'shortcuts'>('flow');
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [tourArtifacts, setTourArtifacts] = useState<OnboardingArtifacts>({});
  const [focusStartSignal, setFocusStartSignal] = useState(0);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [showLandingOverride, setShowLandingOverride] = useState(false);
  const autoOpenedTourForOwnerRef = useRef<string | null>(null);
  const prevOwnerRef = useRef<string | null>(null);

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
      }),
    [simpleMode, os.profile.enabledModules, onboarding.track]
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
      setActiveView('command');
      setTourOpen(false);
      setGuideOpen(false);
      setSearchOpen(false);
      setCaptureOpen(false);
      setAiOpen(false);
      setArchitectOpen(false);
      setCaptureInitialKind('task');
      setTourArtifacts({});
      setFocusTaskId(null);
      autoOpenedTourForOwnerRef.current = null;
      setTourStep(
        findStepIndexById(
          buildTourSteps({
            simpleMode: resolvedEnv.pace === 'simple',
            enabledModules: os.profile.enabledModules,
            track: resolved.track,
          }),
          resolved.currentStepId
        )
      );
    }
  }, [os.authReady, os.loadingCloud, os.mode, os.profile, effectiveUid]);

  const handleSelectView = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    window.scrollTo({ top: 0 });
  }, []);

  const handleToggleTheme = useCallback(() => {
    os.setTheme(isDark ? 'light' : 'dark');
    if (tourOpen && activeTourStepIdRef.current === 'global-controls') {
      dispatchConfirmedAction({ type: 'theme_toggled' });
    }
  }, [isDark, os, tourOpen, dispatchConfirmedAction]);

  const persistEnvironmentPatch = useCallback(
    (patch: {
      enableCapabilities?: CapabilityId[];
      disableCapabilities?: CapabilityId[];
      overviewSections?: OverviewSectionId[];
      pace?: 'simple' | 'full';
      summary?: string;
      markArchitectCompleted?: boolean;
    }) => {
      const next = applyEnvironmentPatch(environmentConfigRef.current, patch);
      environmentConfigRef.current = next;
      setEnvironmentConfig(next);
      writeLocalEnvironmentConfig(effectiveUid, next);

      if (os.mode !== 'landing') {
        void os.updateProfilePatch(
          {
            enabledModules: extractFirestoreModules(next.enabledCapabilities),
            focusMode: next.pace,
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
      return next;
    },
    [effectiveUid, os]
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

  const handleOpenArchitect = useCallback((mode: 'discover' | 'customise' = 'customise') => {
    setArchitectMode(mode);
    setArchitectOpen(true);
  }, []);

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
    [os.profile.enabledModules, persistOnboarding]
  );

  const handleSwitchTrack = useCallback(
    (nextTrack: OnboardingTrack, startIndex = 0) => {
      const stepsForTrack = buildTourSteps({
        simpleMode: onboardingRef.current.focusMode === 'simple',
        enabledModules: os.profile.enabledModules,
        track: nextTrack,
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
  }, [tourSteps, persistOnboarding]);

  const handleStartFeatureTour = useCallback(
    (featureKey: string) => {
      const fullSteps = buildTourSteps({
        simpleMode: onboardingRef.current.focusMode === 'simple',
        enabledModules: os.profile.enabledModules,
        track: 'full',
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
    [tourSteps, tourStep, persistOnboarding]
  );

  const handleOpenGuide = useCallback((tab: 'flow' | 'spotlights' | 'shortcuts' = 'flow') => {
    setGuideTab(tab);
    setGuideOpen(true);
  }, []);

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
    async (title: string, cue = ''): Promise<boolean> => {
      const todayIso = toLocalIsoDate();
      return os.createHabit({
        title,
        category: 'Daily',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: [todayIso],
        trackingStartDate: todayIso,
        missedDates: [],
        cue,
      });
    },
    [os]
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

  // Live completion detection is now strictly event-driven via confirmedActionHandlerRef above
  // so failed or rolled-back optimistic writes NEVER falsely mark tutorial steps complete.

  // Gently open or resume the guided tour for first-time / mid-tour users (paused stays closed)
  useEffect(() => {
    const ownerKey = `${os.mode}:${effectiveUid}`;
    if (autoOpenedTourForOwnerRef.current === ownerKey || tourOpen) return;
    if (!os.authReady || os.loadingCloud || os.mode === 'landing' || showLandingOverride) return;
    if (onboarding.completed || onboarding.paused) return;
    const skipAutoTour = new URLSearchParams(window.location.search).get('notour') === '1';
    if (skipAutoTour) return;

    const id = window.setTimeout(() => {
      if (autoOpenedTourForOwnerRef.current === ownerKey) return;
      autoOpenedTourForOwnerRef.current = ownerKey;
      const resumeIdx = findStepIndexById(tourSteps, onboarding.currentStepId);
      setTourStep(resumeIdx);
      setTourOpen(true);
    }, 450);
    return () => window.clearTimeout(id);
  }, [
    os.authReady,
    os.loadingCloud,
    os.mode,
    effectiveUid,
    showLandingOverride,
    onboarding.completed,
    onboarding.paused,
    onboarding.currentStepId,
    tourOpen,
    tourSteps,
  ]);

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
        setCaptureInitialKind('task');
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
  ]);

  const handleEnterPreview = useCallback(() => {
    os.enterPreview();
    setShowLandingOverride(false);
    setAuthModalOpen(false);
    handleSelectView('command');
  }, [os, handleSelectView]);

  const handleGoogleSignIn = useCallback(async () => {
    const ok = await os.handleGoogleSignIn();
    if (ok) {
      setShowLandingOverride(false);
      setAuthModalOpen(false);
      handleSelectView('command');
    }
  }, [os, handleSelectView]);

  const handleExecuteAiAction = useCallback(
    async (action: AiProposedAction): Promise<boolean> => {
      switch (action.type) {
        case 'create_task':
          return os.createTask({
            title: action.title,
            domain: 'life',
            status: 'todo',
            priority: action.priority || 'normal',
            dueDate: action.dueDate || toLocalIsoDate(),
            areaId: 'personal_dev',
            isExam: false,
            notes: action.notes || '',
          });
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
          return res.ok;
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
          return res.ok;
        }
        case 'create_project':
          return os.createProject({
            kind: action.kind || 'project',
            title: action.title,
            purpose: action.purpose || '',
            domain: 'life',
            areaId: 'personal_dev',
            quarter: 'Q1',
            status: 'in_progress',
            actionSteps: [],
            dueDate: '',
          });
        case 'create_habit':
          return os.createHabit({
            title: action.title,
            category: 'Daily',
            polarity: 'good',
            targetDaysPerMonth: 20,
            completedDates: [],
            missedDates: [],
            trackingStartDate: toLocalIsoDate(),
            cue: action.cue || '',
          });
        case 'update_environment':
          persistEnvironmentPatch({
            enableCapabilities: action.enableCapabilities,
            disableCapabilities: action.disableCapabilities,
            overviewSections: action.overviewSections,
            pace: action.pace,
            summary: action.summary,
          });
          pushToast('Environment updated.', 'positive');
          return true;
        case 'navigate':
          handleSelectView(action.view);
          setAiOpen(false);
          return true;
      }
    },
    [os, persistEnvironmentPatch, handleSelectView, pushToast]
  );

  const inboxCount = os.vault.filter((v) => v.status === 'to_review' || v.kind === 'inbox').length;
  const activeDestination = viewToDestination(activeView);

  const aiContextSummary = useMemo(() => {
    const openTasks = os.tasks.filter((t) => t.status !== 'done');
    const activeProjs = os.projects.filter((p) => p.status !== 'completed');
    const notesCount = os.vault.filter((v) => v.kind !== 'contact' && v.kind !== 'health').length;
    const topTasks = openTasks.slice(0, 4).map((t) => t.title).join('; ');
    const topProjs = activeProjs.slice(0, 3).map((p) => p.title).join('; ');
    return [
      `Open tasks: ${openTasks.length}${topTasks ? ` (${topTasks})` : ''}`,
      `Active projects: ${activeProjs.length}${topProjs ? ` (${topProjs})` : ''}`,
      `Knowledge entries: ${notesCount}, Inbox items: ${inboxCount}`,
      `Habits tracked: ${os.habits.length}`,
      `Enabled capabilities: ${environmentConfig.enabledCapabilities.join(', ') || 'none'}`,
    ].join(' | ');
  }, [os.tasks, os.projects, os.vault, os.habits, inboxCount, environmentConfig.enabledCapabilities]);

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
      { id: 'inbox', label: 'Inbox', badge: inboxCount > 0 ? inboxCount : undefined },
    ];
    if (isCapabilityEnabled(environmentConfig, 'contacts')) items.push({ id: 'contacts', label: 'People' });
    if (isCapabilityEnabled(environmentConfig, 'academics')) items.push({ id: 'student', label: 'Academics' });
    return items;
  }, [environmentConfig, inboxCount]);

  const growthSubnav = useMemo<SubnavItem[]>(() => {
    const items: SubnavItem[] = [];
    if (isCapabilityEnabled(environmentConfig, 'habits')) items.push({ id: 'habits', label: 'Habits' });
    if (isCapabilityEnabled(environmentConfig, 'health')) items.push({ id: 'health', label: 'Health' });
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
        <PublicLanding
          isAuthenticated={Boolean(os.user)}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenAuth={() => {
            os.setAuthError(null);
            setAuthModalOpen(true);
          }}
          onEnterPreview={handleEnterPreview}
          onEnterWorkspace={() => {
            setShowLandingOverride(false);
            if (os.mode === 'landing') os.enterPreview();
          }}
        />
      ) : (
        <OsShell
          activeView={activeView}
          onSelectView={handleSelectView}
          environmentConfig={environmentConfig}
          readingWidth={os.profile.readingWidth}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenCapture={() => {
            setCaptureInitialKind('task');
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

          <AnimatePresence mode="wait" initial={false}>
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
                  scratchpad={os.profile.scratchpad}
                  onChangeScratchpad={(val) => void os.updateProfilePatch({ scratchpad: val }, true)}
                  tasks={os.tasks}
                  habits={os.habits}
                  projects={os.projects}
                  courses={os.courses}
                  clients={os.clients}
                  finance={os.finance}
                  events={os.events}
                  onSetTaskStatus={(id, status) => void os.setTaskStatus(id, status)}
                  onToggleHabitToday={(habitId, iso) => void os.cycleHabitDate(habitId, iso, 'toggle')}
                  onNavigate={handleSelectView}
                  simpleMode={simpleMode}
                  onToggleSimpleMode={() => handleSetSimpleMode(!simpleMode)}
                  onOpenTour={hasPausedProgress ? handleResumeTour : () => handleStartTour('essentials', 0)}
                  onOpenGuide={() => handleOpenGuide('flow')}
                  onOpenArchitect={() => handleOpenArchitect('customise')}
                  onOpenAi={() => setAiOpen(true)}
                  onOpenCapture={() => {
                    setCaptureInitialKind('task');
                    setCaptureOpen(true);
                  }}
                  onQuickCreateTask={handleQuickCreateTask}
                  onLoadStarterData={os.loadStarterData}
                  tourCompleted={onboarding.completed}
                  hideChecklist={tourOpen}
                  checklistDismissed={onboarding.dismissedChecklist}
                  onDismissChecklist={() =>
                    persistOnboarding((prev) => ({ ...prev, dismissedChecklist: true }), false)
                  }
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
                />
              )}

              {activeView === 'inbox' && (
                <InboxView
                  vault={os.vault}
                  pageState={os.pagination.vault}
                  onLoadMore={() => void os.loadMoreCollection('vault')}
                  onCreateInbox={os.createVaultEntry}
                  onUpdateVault={(next) => os.updateVaultEntry(next, false)}
                  onDeleteVault={(id) => void os.deleteVaultEntry(id)}
                  onPromoteToTask={os.createTask}
                  onPromoteToProject={os.createProject}
                />
              )}

              {(activeView === 'projects' || activeView === 'tasks' || activeView === 'calendar') && (
                <WorkView
                  activeTab={activeView}
                  onChangeTab={handleSelectView}
                  hideTabs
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
                  activeTab={activeView}
                  onChangeTab={handleSelectView}
                  hideTabs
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
                />
              )}

              {(activeView === 'vault' || activeView === 'contacts') && (
                <VaultCrmView
                  activeTab={activeView}
                  onChangeTab={handleSelectView}
                  hideTabs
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
                  doneIds={os.profile.weeklyResetDoneIds}
                  onToggleStep={os.toggleWeeklyResetStep}
                  reflection={os.profile.weeklyReflection}
                  onChangeReflection={(val) => os.updateProfilePatch({ weeklyReflection: val }, true)}
                  projects={os.projects}
                  tasks={os.tasks}
                  habits={os.habits}
                  events={os.events}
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
                  onChangeCurrency={os.changeCurrency}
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
                  onOpenArchitect={() => handleOpenArchitect('customise')}
                />
              )}
            </PageTransition>
          </AnimatePresence>

          <UnifiedCaptureDialog
            key={captureOpen ? `cap-${captureInitialKind}` : 'cap-closed'}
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

          <CommandPaletteDialog
            key={searchOpen ? 'cmd-open' : 'cmd-closed'}
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
            onNavigate={handleSelectView}
            enabledModules={os.profile.enabledModules}
            environmentConfig={environmentConfig}
            simpleMode={simpleMode}
            onOpenAi={() => setAiOpen(true)}
            onOpenArchitect={() => handleOpenArchitect('customise')}
            tasks={os.tasks}
            projects={os.projects}
            courses={os.courses}
            clients={os.clients}
            vault={os.vault}
            events={os.events}
          />

          <FormaAiDrawer
            open={aiOpen}
            onClose={() => setAiOpen(false)}
            destination={activeDestination}
            activeView={activeView}
            config={environmentConfig}
            contextSummary={aiContextSummary}
            onOpenArchitect={() => {
              setAiOpen(false);
              handleOpenArchitect('customise');
            }}
            onExecuteAction={handleExecuteAiAction}
          />

          <EnvironmentArchitectDialog
            key={architectOpen ? `arch-${architectMode}` : 'arch-closed'}
            open={architectOpen}
            onClose={() => setArchitectOpen(false)}
            config={environmentConfig}
            initialMode={architectMode}
            onApplyEnvironment={(patch) => {
              persistEnvironmentPatch(patch);
              pushToast('Your personal environment has been updated.', 'positive');
            }}
            onCaptureSuggested={(title) => handleQuickCreateInbox(title)}
          />

          <SyncStatusDialog
            open={syncModalOpen}
            failedOps={os.failedOps}
            onClose={() => setSyncModalOpen(false)}
            onRetryOp={(id) => void os.retryFailedOp(id)}
            onDismissOp={os.dismissFailedOp}
            onFlushNow={() => void os.flushPendingSaves()}
          />

          <SignOutGuardDialog
            open={os.signOutBlockedOpen}
            errorMessage={os.signOutErrorMsg}
            failedOps={os.failedOps}
            onClose={() => os.setSignOutBlockedOpen(false)}
            onRetrySave={() => void os.requestSignOut()}
            onDiscardAndSignOut={() => void os.finishSignOut()}
          />

          <GuideDialog
            key={guideOpen ? `guide-${guideTab}` : 'guide-closed'}
            open={guideOpen}
            initialTab={guideTab}
            onClose={() => setGuideOpen(false)}
            simpleMode={simpleMode}
            enabledModules={os.profile.enabledModules}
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

          <OnboardingTour
            open={tourOpen}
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
              setCaptureInitialKind(kind ?? 'task');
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
