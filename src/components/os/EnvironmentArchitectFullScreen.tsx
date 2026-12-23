import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Loader2,
  LogIn,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AiDiscoveryResponse,
  AiDiscoveryTurn,
  AiEnvironmentProposal,
  CapabilityId,
  EnvironmentConfig,
  FeedbackTone,
  OverviewSectionId,
  PrimaryDestination,
} from '../../types/os';
import {
  CAPABILITY_CATALOG,
  OVERVIEW_SECTION_CATALOG,
  PRIMARY_DESTINATIONS,
} from '../../core/environment';
import {
  AiClientError,
  checkAiHealth,
  requestArchitectDiscovery,
  requestEnvironmentArchitecture,
} from '../../core/aiClient';
import { FEEDBACK_TONE_OPTIONS } from '../../core/feedback';
import { getArchitectOpeningPrompt } from '../../core/onboarding';
import { MOTION_EASE } from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

type Stage =
  | 'intro'
  | 'discovery'
  | 'understanding'
  | 'recommendation'
  | 'approval'
  | 'building'
  | 'welcome';

const STAGE_ORDER: Stage[] = [
  'intro',
  'discovery',
  'understanding',
  'recommendation',
  'approval',
  'building',
  'welcome',
];

const STAGE_LABELS: Record<Stage, string> = {
  intro: 'Introduction',
  discovery: 'Discovery',
  understanding: 'Understanding',
  recommendation: 'Recommendation',
  approval: 'Approval',
  building: 'Building',
  welcome: 'Welcome',
};

const OPENING_QUICK_REPLIES = [
  'Student balancing classes & training',
  'Creator writing, planning & researching',
  'Founder managing clients & finances',
  'Keep it calm — tasks, calendar & habits',
];

const QUICK_ADJUST_CHIPS = [
  'I don’t need Finance right now',
  'Add Academics for my courses',
  'Give me a calmer Overview',
  'Enable Client Pipeline and Health',
];

export interface ApplyEnvironmentPatch {
  enableCapabilities?: CapabilityId[];
  disableCapabilities?: CapabilityId[];
  overviewSections?: OverviewSectionId[];
  defaultDestination?: PrimaryDestination;
  pace?: 'simple' | 'full';
  feedbackTone?: FeedbackTone;
  summary?: string;
  understandingSummary?: string;
  suggestedWorkflows?: string[];
  markArchitectCompleted?: boolean;
}

export interface EnvironmentArchitectFullScreenProps {
  open: boolean;
  enteredFromPortal?: boolean;
  onClose: () => void;
  onSkip?: () => void;
  onEnterDestination?: (dest: PrimaryDestination) => void;
  config: EnvironmentConfig;
  initialMode?: 'discover' | 'customise';
  isAuthenticated?: boolean;
  onOpenAuth?: () => void;
  onApplyEnvironment: (patch: ApplyEnvironmentPatch) => Promise<boolean>;
  onCaptureSuggested?: (title: string) => Promise<boolean>;
}

const BUILD_STEPS = [
  'Shaping your five primary destinations',
  'Applying your Overview layout and section order',
  'Setting up your optional capabilities',
  'Saving your personal environment preferences',
];

export function EnvironmentArchitectFullScreen({
  open,
  enteredFromPortal = false,
  onClose,
  onSkip,
  onEnterDestination,
  config,
  initialMode = 'discover',
  isAuthenticated = true,
  onOpenAuth,
  onApplyEnvironment,
  onCaptureSuggested,
}: EnvironmentArchitectFullScreenProps) {
  const [stage, setStage] = useState<Stage>(initialMode === 'customise' ? 'discovery' : 'intro');
  const [quickMode, setQuickMode] = useState(initialMode === 'customise');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Discovery conversation state
  const [turns, setTurns] = useState<AiDiscoveryTurn[]>([
    {
      role: 'assistant',
      content: getArchitectOpeningPrompt(config),
    },
  ]);
  const [input, setInput] = useState('');
  const [quickReplies, setQuickReplies] = useState<string[]>(OPENING_QUICK_REPLIES);
  const [stageHint, setStageHint] = useState<'continue' | 'ready'>('continue');
  const [extractedProfile, setExtractedProfile] = useState<
    AiDiscoveryResponse['extractedProfile']
  >({});
  const [understandingDraft, setUnderstandingDraft] = useState(
    config.understandingSummary || ''
  );
  const [quickPrompt, setQuickPrompt] = useState('');

  // Proposal & approval editable state
  const [proposal, setProposal] = useState<AiEnvironmentProposal | null>(null);
  const [approvedCaps, setApprovedCaps] = useState<CapabilityId[]>(config.enabledCapabilities);
  const [approvedSections, setApprovedSections] = useState<OverviewSectionId[]>(
    config.overviewSections
  );
  const [approvedDest, setApprovedDest] = useState<PrimaryDestination>(
    config.defaultDestination
  );
  const [approvedPace, setApprovedPace] = useState<'simple' | 'full'>(config.pace);
  const [approvedTone, setApprovedTone] = useState<FeedbackTone>(config.feedbackTone || 'gentle');

  // Network / build / welcome states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authNeeded, setAuthNeeded] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [buildStepIdx, setBuildStepIdx] = useState(0);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [capturedFirst, setCapturedFirst] = useState(false);
  const [capturingFirst, setCapturingFirst] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const buildTimersRef = useRef<number[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      buildTimersRef.current.forEach((t) => window.clearTimeout(t));
      buildTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void checkAiHealth()
      .then((status) => {
        if (active) setAiConfigured(status.aiConfigured);
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const turnCount = turns.length;
  useEffect(() => {
    if (stage === 'discovery' && turnCount > 1) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turnCount, stage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stage !== 'building') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stage, onClose]);

  const userTurnsCount = turns.filter((t) => t.role === 'user').length;

  const handleSendDiscovery = async (overrideText?: string) => {
    const clean = (overrideText ?? input).trim();
    if (!clean || loading) return;
    setInput('');
    setError(null);
    const nextTurns: AiDiscoveryTurn[] = [...turns, { role: 'user', content: clean }];
    setTurns(nextTurns);
    setLoading(true);
    try {
      const res = await requestArchitectDiscovery({
        messages: nextTurns,
        currentCapabilities: config.enabledCapabilities,
        currentOverviewSections: config.overviewSections,
      });
      setTurns((prev) => [...prev, { role: 'assistant', content: res.reply }]);
      setQuickReplies(res.quickReplies.length > 0 ? res.quickReplies : []);
      setStageHint(res.stageHint);
      if (res.understandingSummary) {
        setUnderstandingDraft(res.understandingSummary);
      }
      setExtractedProfile((prev) => ({
        ...prev,
        ...Object.fromEntries(
          Object.entries(res.extractedProfile || {}).filter(([, v]) => Boolean(v))
        ),
      }));
    } catch (err) {
      const needsAuth = err instanceof AiClientError && err.code === 'auth_required';
      setAuthNeeded(needsAuth);
      setError(
        needsAuth
          ? 'Sign in with Google to continue AI-guided setup, or switch to Quick manual setup.'
          : err instanceof Error
          ? err.message
          : 'FORMA AI is temporarily unavailable right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSkipQuestion = () => {
    if (loading) return;
    if (userTurnsCount >= 1 && understandingDraft.trim()) {
      setStage('understanding');
    } else {
      void handleSendDiscovery('Skip that question and ask me what matters most next.');
    }
  };

  const handleRequestProposal = async (modeOverride?: 'discover' | 'customise') => {
    const mode = modeOverride ?? (quickMode ? 'customise' : 'discover');
    if (loading) return;
    if (mode === 'customise' && !quickPrompt.trim()) {
      setError('Describe what you would like to change first.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const rec = await requestEnvironmentArchitecture({
        mode,
        prompt: mode === 'customise' ? quickPrompt.trim() : undefined,
        understandingSummary: understandingDraft.trim() || undefined,
        messages: mode === 'discover' ? turns : undefined,
        answers:
          mode === 'discover'
            ? {
                everydayLife: extractedProfile.everydayLife,
                achievements: extractedProfile.goals,
                responsibilities: extractedProfile.responsibilities,
                improveAreas: extractedProfile.improveAreas,
                struggles: extractedProfile.struggles,
                helpWith: extractedProfile.helpWith,
              }
            : undefined,
        currentCapabilities: config.enabledCapabilities,
        currentOverviewSections: config.overviewSections,
      });
      setProposal(rec);
      setApprovedCaps(rec.recommendedCapabilities);
      setApprovedSections(rec.recommendedOverviewSections);
      setApprovedDest(rec.defaultDestination || 'overview');
      setApprovedPace(rec.pace);
      if (rec.understandingSummary) {
        setUnderstandingDraft(rec.understandingSummary);
      }
      setStage('recommendation');
    } catch (err) {
      const needsAuth = err instanceof AiClientError && err.code === 'auth_required';
      setAuthNeeded(needsAuth);
      setError(
        needsAuth
          ? 'Sign in with Google to generate an AI recommendation, or finish with Quick manual setup.'
          : err instanceof Error
          ? err.message
          : 'FORMA AI could not generate your recommendation right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleCap = (capId: CapabilityId) => {
    setApprovedCaps((prev) => {
      const has = prev.includes(capId);
      const next = has ? prev.filter((c) => c !== capId) : [...prev, capId];
      if (capId === 'habits') {
        setApprovedSections((sec) => {
          if (has) return sec.filter((s) => s !== 'habits');
          return sec.includes('habits') ? sec : [...sec, 'habits'];
        });
      }
      return next;
    });
  };

  const toggleSection = (secId: OverviewSectionId) => {
    if (secId === 'today') return; // anchor always stays visible
    setApprovedSections((prev) =>
      prev.includes(secId) ? prev.filter((s) => s !== secId) : [...prev, secId]
    );
  };

  const moveSection = (secId: OverviewSectionId, dir: -1 | 1) => {
    setApprovedSections((prev) => {
      if (secId === 'today' || secId === 'focus') return prev;
      const idx = prev.indexOf(secId);
      if (idx < 0) return prev;
      let target = idx + dir;
      while (target >= 0 && target < prev.length && (prev[target] === 'today' || prev[target] === 'focus')) {
        target += dir;
      }
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleBuildEnvironment = async () => {
    setBuildError(null);
    setBuildStepIdx(0);
    setStage('building');

    const allCapIds = CAPABILITY_CATALOG.map((c) => c.id);
    const disableCapabilities = allCapIds.filter((id) => !approvedCaps.includes(id));

    const clearBuildTimers = () => {
      buildTimersRef.current.forEach((t) => window.clearTimeout(t));
      buildTimersRef.current = [];
    };
    clearBuildTimers();

    const timer1 = window.setTimeout(() => {
      if (mountedRef.current) setBuildStepIdx(1);
    }, 420);
    const timer2 = window.setTimeout(() => {
      if (mountedRef.current) setBuildStepIdx(2);
    }, 840);
    const timer3 = window.setTimeout(() => {
      if (mountedRef.current) setBuildStepIdx(3);
    }, 1200);
    buildTimersRef.current = [timer1, timer2, timer3];

    try {
      const ok = await onApplyEnvironment({
        enableCapabilities: approvedCaps,
        disableCapabilities,
        overviewSections: approvedSections,
        defaultDestination: approvedDest,
        pace: approvedPace,
        feedbackTone: approvedTone,
        summary: proposal?.summary || (manualMode ? 'Configured manually during personal setup.' : undefined),
        understandingSummary: understandingDraft.trim() || proposal?.understandingSummary,
        suggestedWorkflows: proposal?.workflows,
        markArchitectCompleted: true,
      });

      clearBuildTimers();
      if (!mountedRef.current) return;

      if (!ok) {
        setBuildError(
          'Your personal environment could not be saved right now. Please check your connection and try again.'
        );
        return;
      }
      setBuildStepIdx(BUILD_STEPS.length);
      const welcomeTimer = window.setTimeout(() => {
        if (mountedRef.current) setStage('welcome');
      }, 480);
      buildTimersRef.current = [welcomeTimer];
    } catch (err) {
      clearBuildTimers();
      if (!mountedRef.current) return;
      setBuildError(err instanceof Error ? err.message : 'Unable to save your environment.');
    }
  };

  const handleCaptureFirst = async () => {
    if (!proposal?.suggestedFirstCapture || !onCaptureSuggested || capturingFirst) return;
    setCapturingFirst(true);
    try {
      const ok = await onCaptureSuggested(proposal.suggestedFirstCapture);
      if (ok) setCapturedFirst(true);
    } finally {
      setCapturingFirst(false);
    }
  };

  const handleSkipSetup = () => {
    if (onSkip) onSkip();
    else onClose();
  };

  const currentStageIndex = STAGE_ORDER.indexOf(stage);

  const orderedSectionCatalog = [
    ...approvedSections
      .map((id) => OVERVIEW_SECTION_CATALOG.find((s) => s.id === id))
      .filter((s): s is (typeof OVERVIEW_SECTION_CATALOG)[number] => Boolean(s)),
    ...OVERVIEW_SECTION_CATALOG.filter((s) => !approvedSections.includes(s.id)),
  ];

  const learnedItems = [
    { label: 'Everyday life', value: extractedProfile.everydayLife },
    { label: 'Priorities & goals', value: extractedProfile.goals },
    { label: 'Responsibilities', value: extractedProfile.responsibilities },
    { label: 'Focus areas', value: extractedProfile.improveAreas },
    { label: 'Biggest friction', value: extractedProfile.struggles },
    { label: 'Where FORMA helps', value: extractedProfile.helpWith },
  ].filter((x): x is { label: string; value: string } => Boolean(x.value));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Personalise my FORMA"
          initial={{ opacity: 0, scale: enteredFromPortal ? 0.955 : 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.3, ease: MOTION_EASE }}
          className="fixed inset-0 z-50 bg-canvas text-ink flex flex-col overflow-hidden will-change-transform"
        >
          {/* Ambient precision backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-45"
          >
            <div className="absolute -top-48 -right-48 w-[520px] h-[520px] rounded-full border border-rule forma-orbit-slow" />
            <div className="absolute -bottom-56 -left-56 w-[460px] h-[460px] rounded-full border border-rule forma-orbit-reverse" />
          </div>

          {/* Top studio header */}
          <header className="relative z-10 shrink-0 px-4 sm:px-8 h-16 border-b border-rule bg-canvas/96 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="h-8 w-8 rounded-full bg-accent text-accent-ink inline-flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold tracking-[-0.02em] truncate">
                  Personalise my FORMA
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted truncate">
                  {STAGE_LABELS[stage]} · Step {currentStageIndex + 1} of {STAGE_ORDER.length}
                </p>
              </div>
            </div>

            {/* Horizontal stage progress dots (desktop) */}
            <div className="hidden lg:flex items-center gap-2" aria-hidden="true">
              {STAGE_ORDER.map((s, idx) => (
                <div key={s} className="flex items-center gap-2">
                  <span
                    className={cn(
                      'h-2 rounded-full transition-[width,background-color] duration-300',
                      idx === currentStageIndex
                        ? 'w-6 bg-accent'
                        : idx < currentStageIndex
                        ? 'w-2 bg-ink'
                        : 'w-2 bg-rule-strong'
                    )}
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {stage === 'intro' && (
                <button
                  type="button"
                  onClick={handleSkipSetup}
                  className="px-3 py-1.5 rounded-full text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  Skip for now
                </button>
              )}
              <button
                type="button"
                disabled={stage === 'building'}
                onClick={onClose}
                aria-label="Close personal setup"
                className="h-11 w-11 sm:h-9 sm:w-9 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink hover:border-rule-strong inline-flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Main scrollable body */}
          <main className="relative z-10 flex-1 overflow-y-auto forma-scroll px-4 sm:px-8 py-8 sm:py-12 pb-[max(2rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto w-full max-w-5xl">
              {aiConfigured === false && stage !== 'welcome' && stage !== 'approval' && (
                <div
                  role="status"
                  className="mb-6 rounded-2xl border border-rule-strong bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-ink-secondary"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-ink-muted" />
                    <span>
                      FORMA AI is taking a short pause right now. You can configure your workspace
                      manually right here and adjust anytime later.
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setManualMode(true);
                      setStage('approval');
                    }}
                    className="shrink-0 min-h-[38px]"
                  >
                    Quick manual setup
                  </Button>
                </div>
              )}

              <AnimatePresence mode="wait">
                {/* STAGE 1 — INTRODUCTION */}
                {stage === 'intro' && (
                  <motion.section
                    key="stage-intro"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.32, ease: MOTION_EASE }}
                    className="max-w-2xl mx-auto text-center py-6 sm:py-14 space-y-8"
                  >
                    <div className="mx-auto relative h-24 w-24 flex items-center justify-center">
                      <span className="absolute inset-0 rounded-full border border-rule forma-orbit-slow" />
                      <span className="absolute inset-3 rounded-full border border-rule-strong forma-orbit-reverse" />
                      <span className="h-10 w-10 rounded-full bg-accent text-accent-ink flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </span>
                    </div>

                    <div className="space-y-4">
                      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                        Personal Environment Setup
                      </p>
                      <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.06] text-ink">
                        Build FORMA around your life.
                      </h1>
                      <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-xl mx-auto">
                        Instead of handing you a crowded dashboard, FORMA takes two quiet minutes
                        to understand what actually matters to you — then shapes your Overview,
                        navigation, and tools to fit. Nothing is permanent, and hiding an area
                        never deletes your data.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                      {isAuthenticated ? (
                        <>
                          <Button
                            size="lg"
                            className="w-full sm:w-auto min-h-[46px] px-7 rounded-full"
                            onClick={() => {
                              setManualMode(false);
                              setQuickMode(false);
                              setStage('discovery');
                            }}
                          >
                            Start personal setup
                            <ArrowRight className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="lg"
                            className="w-full sm:w-auto min-h-[46px] px-6 rounded-full"
                            onClick={() => {
                              setManualMode(true);
                              setStage('approval');
                            }}
                          >
                            Quick manual setup
                          </Button>
                        </>
                      ) : (
                        <>
                          {onOpenAuth && (
                            <Button
                              size="lg"
                              className="w-full sm:w-auto min-h-[46px] px-7 rounded-full"
                              onClick={() => {
                                onClose();
                                onOpenAuth();
                              }}
                            >
                              <LogIn className="w-4 h-4" />
                              Sign in for AI setup
                            </Button>
                          )}
                          <Button
                            variant={onOpenAuth ? 'outline' : 'default'}
                            size="lg"
                            className="w-full sm:w-auto min-h-[46px] px-6 rounded-full"
                            onClick={() => {
                              setManualMode(true);
                              setStage('approval');
                            }}
                          >
                            Quick manual setup
                            <ArrowRight className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                    </div>

                    <div className="pt-4 border-t border-rule flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] text-ink-muted">
                      <span>2–3 natural questions</span>
                      <span>You approve every change</span>
                      <span>Re-personalise anytime</span>
                    </div>
                  </motion.section>
                )}

                {/* STAGE 2 — DISCOVERY */}
                {stage === 'discovery' && (
                  <motion.section
                    key="stage-discovery"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28, ease: MOTION_EASE }}
                    className="space-y-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                          {quickMode ? 'Tell FORMA what to adjust.' : 'A short conversation.'}
                        </h2>
                        <p className="text-xs sm:text-sm text-ink-secondary mt-1">
                          {quickMode
                            ? 'Describe additions, removals, or a calmer layout in plain English.'
                            : 'Answer in your own words or tap a quick reply. Skip any question anytime.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 p-1 rounded-full bg-surface border border-rule">
                        <button
                          type="button"
                          onClick={() => setQuickMode(false)}
                          className={cn(
                            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer',
                            !quickMode ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink'
                          )}
                        >
                          Guided chat
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickMode(true)}
                          className={cn(
                            'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer',
                            quickMode ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink'
                          )}
                        >
                          Quick adjust
                        </button>
                      </div>
                    </div>

                    {quickMode ? (
                      <div className="max-w-2xl rounded-[28px] bg-surface border border-rule p-5 sm:p-7 space-y-5">
                        <Textarea
                          value={quickPrompt}
                          onChange={(e) => setQuickPrompt(e.target.value)}
                          placeholder='e.g., "Turn off Finance and Agency. Keep Academics, Habits, and a calmer Overview focused on priorities."'
                          className="min-h-[140px] rounded-2xl text-sm"
                        />
                        <div className="flex flex-wrap gap-2">
                          {QUICK_ADJUST_CHIPS.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setQuickPrompt(chip)}
                              className="px-3.5 py-1.5 rounded-full bg-canvas border border-rule text-xs text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>

                        {error && (
                          <div
                            role="alert"
                            className="rounded-2xl border border-danger/35 bg-danger/10 p-3 flex flex-col gap-2 text-xs text-danger"
                          >
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{error}</span>
                            </div>
                            {authNeeded && (
                              <div className="flex flex-wrap gap-2 pl-6">
                                {onOpenAuth && (
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      onClose();
                                      onOpenAuth();
                                    }}
                                    className="min-h-[36px] rounded-full"
                                  >
                                    <LogIn className="w-3.5 h-3.5" />
                                    Sign in with Google
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setError(null);
                                    setAuthNeeded(false);
                                    setManualMode(true);
                                    setStage('approval');
                                  }}
                                  className="min-h-[36px] rounded-full bg-surface text-ink"
                                >
                                  Quick manual setup
                                </Button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-rule">
                          <Button variant="ghost" onClick={() => setStage('intro')} disabled={loading}>
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Back
                          </Button>
                          <Button
                            onClick={() => void handleRequestProposal('customise')}
                            disabled={loading || !quickPrompt.trim()}
                          >
                            {loading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Designing setup…
                              </>
                            ) : (
                              <>
                                Design my environment
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* Conversation pane */}
                        <div className="lg:col-span-8 rounded-[28px] bg-surface border border-rule flex flex-col min-h-[420px] max-h-[64svh] overflow-hidden">
                          <div className="flex-1 overflow-y-auto forma-scroll p-5 sm:p-6 space-y-4">
                            {turns.map((turn, idx) => (
                              <motion.div
                                key={`${turn.role}-${idx}`}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.2 }}
                                className={cn(
                                  'flex',
                                  turn.role === 'user' ? 'justify-end' : 'justify-start'
                                )}
                              >
                                <div
                                  className={cn(
                                    'max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
                                    turn.role === 'user'
                                      ? 'bg-accent text-accent-ink'
                                      : 'bg-canvas border border-rule text-ink'
                                  )}
                                >
                                  {turn.content}
                                </div>
                              </motion.div>
                            ))}

                            {loading && (
                              <div className="flex items-center gap-2 text-xs text-ink-muted px-1">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Reflecting on what you shared…</span>
                              </div>
                            )}
                            <div ref={chatEndRef} />
                          </div>

                          {/* Quick replies */}
                          {quickReplies.length > 0 && !loading && (
                            <div className="px-5 pb-3 flex flex-wrap gap-1.5 border-t border-rule/60 pt-3 bg-surface">
                              {quickReplies.map((qr) => (
                                <button
                                  key={qr}
                                  type="button"
                                  onClick={() => void handleSendDiscovery(qr)}
                                  className="px-3 py-1.5 rounded-full bg-canvas border border-rule text-xs text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
                                >
                                  {qr}
                                </button>
                              ))}
                            </div>
                          )}

                          {error && (
                            <div
                              role="alert"
                              className="mx-5 mb-3 rounded-2xl border border-danger/35 bg-danger/10 p-3 flex flex-col gap-2 text-xs text-danger"
                            >
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{error}</span>
                              </div>
                              {authNeeded && (
                                <div className="flex flex-wrap gap-2 pl-6">
                                  {onOpenAuth && (
                                    <Button
                                      size="sm"
                                      onClick={() => {
                                        onClose();
                                        onOpenAuth();
                                      }}
                                      className="h-8 rounded-full"
                                    >
                                      <LogIn className="w-3.5 h-3.5" />
                                      Sign in with Google
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setError(null);
                                      setAuthNeeded(false);
                                      setManualMode(true);
                                      setStage('approval');
                                    }}
                                    className="h-8 rounded-full bg-surface text-ink"
                                  >
                                    Quick manual setup
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Composer */}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleSendDiscovery();
                            }}
                            className="p-3.5 border-t border-rule bg-surface flex items-center gap-2"
                          >
                            <Input
                              value={input}
                              onChange={(e) => setInput(e.target.value)}
                              placeholder="Type your answer…"
                              disabled={loading}
                              className="flex-1 h-10 text-sm"
                            />
                            <button
                              type="button"
                              onClick={handleSkipQuestion}
                              disabled={loading}
                              className="px-3 h-10 rounded-full text-xs text-ink-muted hover:text-ink transition-colors whitespace-nowrap cursor-pointer"
                            >
                              Skip
                            </button>
                            <Button
                              type="submit"
                              size="icon"
                              disabled={!input.trim() || loading}
                              className="h-10 w-10 rounded-full shrink-0"
                              aria-label="Send answer"
                            >
                              <Send className="w-4 h-4" />
                            </Button>
                          </form>
                        </div>

                        {/* Live Understanding Sidebar */}
                        <aside className="lg:col-span-4 rounded-[28px] bg-surface border border-rule p-5 space-y-4">
                          <div className="space-y-1">
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                              What I’m learning
                            </p>
                            <p className="text-xs text-ink-secondary leading-relaxed">
                              {understandingDraft ||
                                'Share a sentence or two about your week and I’ll summarise what matters here.'}
                            </p>
                          </div>

                          {learnedItems.length > 0 && (
                            <dl className="space-y-2.5 pt-3 border-t border-rule">
                              {learnedItems.map((item) => (
                                <div key={item.label}>
                                  <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                                    {item.label}
                                  </dt>
                                  <dd className="text-xs text-ink mt-0.5 leading-snug">
                                    {item.value}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}

                          <div className="pt-3 border-t border-rule space-y-2">
                            <Button
                              className="w-full"
                              variant={stageHint === 'ready' ? 'default' : 'outline'}
                              disabled={loading || userTurnsCount < 1}
                              onClick={() => {
                                if (!understandingDraft.trim()) {
                                  setUnderstandingDraft(
                                    turns
                                      .filter((t) => t.role === 'user')
                                      .map((t) => t.content)
                                      .join(' ')
                                      .slice(0, 500)
                                  );
                                }
                                setStage('understanding');
                              }}
                            >
                              {stageHint === 'ready'
                                ? 'Review my understanding'
                                : 'Design my environment'}
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                            {userTurnsCount < 1 && (
                              <p className="text-[11px] text-ink-muted text-center">
                                Send at least one reply to continue
                              </p>
                            )}
                          </div>
                        </aside>
                      </div>
                    )}
                  </motion.section>
                )}

                {/* STAGE 3 — UNDERSTANDING */}
                {stage === 'understanding' && (
                  <motion.section
                    key="stage-understanding"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28, ease: MOTION_EASE }}
                    className="max-w-2xl mx-auto space-y-6"
                  >
                    <div className="space-y-2">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Before we build anything
                      </p>
                      <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.03em]">
                        Here is what I understood.
                      </h2>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        Edit this freely if anything is off or missing. FORMA will design your
                        workspace around this exact picture.
                      </p>
                    </div>

                    <div className="rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-4">
                      <Textarea
                        value={understandingDraft}
                        onChange={(e) => setUnderstandingDraft(e.target.value)}
                        className="min-h-[150px] rounded-2xl text-sm leading-relaxed"
                        placeholder="Summarize your daily life, priorities, and what feels hardest to keep organised…"
                      />
                      {error && (
                        <div
                          role="alert"
                          className="rounded-2xl border border-danger/35 bg-danger/10 p-3 flex items-start gap-2 text-xs text-danger"
                        >
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{error}</span>
                        </div>
                      )}
                      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-rule">
                        <Button
                          variant="ghost"
                          onClick={() => setStage('discovery')}
                          disabled={loading}
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Back to conversation
                        </Button>
                        <Button
                          onClick={() => void handleRequestProposal('discover')}
                          disabled={loading || !understandingDraft.trim()}
                        >
                          {loading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Designing recommendation…
                            </>
                          ) : (
                            <>
                              Recommend my setup
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </motion.section>
                )}

                {/* STAGE 4 — RECOMMENDATION */}
                {stage === 'recommendation' && proposal && (
                  <motion.section
                    key="stage-recommendation"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28, ease: MOTION_EASE }}
                    className="space-y-6"
                  >
                    <div className="rounded-[28px] bg-invert text-invert-ink p-6 sm:p-8 space-y-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                        Recommended environment ·{' '}
                        {proposal.pace === 'simple' ? 'Calm & Focused' : 'Full Environment'} · Starts
                        on {PRIMARY_DESTINATIONS.find((d) => d.id === (proposal.defaultDestination || 'overview'))?.label || 'Overview'}
                      </p>
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] leading-tight">
                        {proposal.summary}
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {/* Enabled with reasons */}
                      <div className="rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          Included for you ({proposal.recommendedCapabilities.length})
                        </p>
                        {proposal.recommendedCapabilities.length === 0 ? (
                          <p className="text-xs text-ink-secondary">
                            A minimal core workspace — Tasks, Projects, Calendar, Notes, and Create.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {proposal.recommendedCapabilities.map((capId) => {
                              const meta = CAPABILITY_CATALOG.find((c) => c.id === capId);
                              const reason = proposal.reasoning.find(
                                (r) => r.capability === capId
                              )?.reason;
                              return (
                                <div
                                  key={capId}
                                  className="rounded-2xl bg-canvas border border-rule-strong p-3.5"
                                >
                                  <p className="text-sm font-semibold text-ink">
                                    {meta?.label || capId}
                                  </p>
                                  <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                                    {reason || meta?.description}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Hidden with reasons */}
                      <div className="rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          Kept out of your way for now
                        </p>
                        <div className="space-y-2.5">
                          {CAPABILITY_CATALOG.filter(
                            (c) => !proposal.recommendedCapabilities.includes(c.id)
                          ).map((meta) => {
                            const reason = proposal.hiddenReasons?.find(
                              (r) => r.capability === meta.id
                            )?.reason;
                            return (
                              <div
                                key={meta.id}
                                className="rounded-2xl bg-canvas/60 border border-rule p-3.5 opacity-85"
                              >
                                <p className="text-xs font-semibold text-ink-secondary">
                                  {meta.label}
                                </p>
                                <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                                  {reason || 'Not needed right now — you can turn this on anytime.'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Workflows + Overview preview */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div className="rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          Your Overview order
                        </p>
                        <ol className="space-y-1.5">
                          {proposal.recommendedOverviewSections.map((secId, idx) => {
                            const meta = OVERVIEW_SECTION_CATALOG.find((s) => s.id === secId);
                            return (
                              <li
                                key={secId}
                                className="flex items-center gap-3 text-xs text-ink py-1 border-b border-rule/60 last:border-b-0"
                              >
                                <span className="font-mono text-[10px] text-ink-muted w-4">
                                  {idx + 1}.
                                </span>
                                <span className="font-medium">{meta?.label || secId}</span>
                              </li>
                            );
                          })}
                        </ol>
                      </div>

                      {proposal.workflows && proposal.workflows.length > 0 && (
                        <div className="rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-3">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            How this works day-to-day
                          </p>
                          <ul className="space-y-2.5">
                            {proposal.workflows.map((wf) => (
                              <li
                                key={wf}
                                className="flex items-start gap-2.5 text-xs text-ink-secondary leading-relaxed"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-accent mt-1.5 shrink-0" />
                                <span>{wf}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2">
                      <Button
                        variant="ghost"
                        onClick={() => setStage(quickMode ? 'discovery' : 'understanding')}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Refine
                      </Button>
                      <Button size="lg" className="rounded-full" onClick={() => setStage('approval')}>
                        Review & customise
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.section>
                )}

                {/* STAGE 5 — APPROVAL */}
                {stage === 'approval' && (
                  <motion.section
                    key="stage-approval"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28, ease: MOTION_EASE }}
                    className="space-y-6"
                  >
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Final approval
                      </p>
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] mt-1">
                        Shape every detail before we build.
                      </h2>
                      <p className="text-xs sm:text-sm text-ink-secondary mt-1">
                        Hiding an area never deletes any of your saved records. You can adjust this
                        again anytime from Settings or FORMA AI.
                      </p>
                    </div>

                    {/* Capabilities */}
                    <div className="rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-3">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Optional capabilities
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {CAPABILITY_CATALOG.map((cap) => {
                          const enabled = approvedCaps.includes(cap.id);
                          return (
                            <button
                              key={cap.id}
                              type="button"
                              onClick={() => toggleCap(cap.id)}
                              className={cn(
                                'rounded-2xl border p-3.5 text-left transition-colors cursor-pointer',
                                enabled
                                  ? 'bg-canvas border-rule-strong text-ink'
                                  : 'bg-surface border-rule text-ink-muted hover:text-ink-secondary'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">{cap.label}</span>
                                <span
                                  className={cn(
                                    'h-5 w-5 rounded-full flex items-center justify-center border shrink-0',
                                    enabled
                                      ? 'bg-accent border-accent text-accent-ink'
                                      : 'border-rule-strong'
                                  )}
                                >
                                  {enabled && <Check className="w-3 h-3" />}
                                </span>
                              </div>
                              <p className="text-[11px] mt-1 leading-snug">{cap.description}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Overview ordering + pace/destination */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      <div className="lg:col-span-7 rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          Overview sections & order
                        </p>
                        <div className="space-y-2">
                          {orderedSectionCatalog.map((sec) => {
                            const visible = approvedSections.includes(sec.id);
                            const idx = approvedSections.indexOf(sec.id);
                            const blocked =
                              sec.requiresCapability && !approvedCaps.includes(sec.requiresCapability);
                            return (
                              <div
                                key={sec.id}
                                className={cn(
                                  'rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3',
                                  visible && !blocked
                                    ? 'bg-canvas border-rule-strong'
                                    : 'bg-surface border-rule opacity-70'
                                )}
                              >
                                <button
                                  type="button"
                                  disabled={sec.id === 'today' || Boolean(blocked)}
                                  onClick={() => toggleSection(sec.id)}
                                  className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer disabled:cursor-default"
                                >
                                  <span
                                    className={cn(
                                      'h-4 w-4 rounded-full border flex items-center justify-center shrink-0',
                                      visible && !blocked
                                        ? 'bg-accent border-accent text-accent-ink'
                                        : 'border-rule-strong'
                                    )}
                                  >
                                    {visible && !blocked && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-ink truncate">
                                      {sec.label}
                                      {sec.id === 'today' && (
                                        <span className="ml-1.5 font-mono text-[10px] font-normal text-ink-muted">
                                          Anchor
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[11px] text-ink-muted truncate">
                                      {blocked ? 'Enable Habits to show this section' : sec.description}
                                    </p>
                                  </div>
                                </button>
                                {visible && !blocked && sec.id !== 'today' && sec.id !== 'focus' && (() => {
                                  const canMoveUp = approvedSections
                                    .slice(0, idx)
                                    .some((s) => s !== 'today' && s !== 'focus');
                                  const canMoveDown = approvedSections
                                    .slice(idx + 1)
                                    .some((s) => s !== 'today' && s !== 'focus');
                                  return (
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={!canMoveUp}
                                        onClick={() => moveSection(sec.id, -1)}
                                        aria-label={`Move ${sec.label} up`}
                                        className="h-10 w-10 sm:h-8 sm:w-8 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <ArrowUp className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!canMoveDown}
                                        onClick={() => moveSection(sec.id, 1)}
                                        aria-label={`Move ${sec.label} down`}
                                        className="h-10 w-10 sm:h-8 sm:w-8 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <ArrowDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                      </button>
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="lg:col-span-5 rounded-[28px] bg-surface border border-rule p-5 sm:p-6 space-y-5">
                        <div className="space-y-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Workspace pace
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {(['simple', 'full'] as const).map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => setApprovedPace(p)}
                                className={cn(
                                  'rounded-2xl border p-3 text-left transition-colors cursor-pointer',
                                  approvedPace === p
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas border-rule text-ink hover:border-rule-strong'
                                )}
                              >
                                <p className="text-xs font-semibold">
                                  {p === 'simple' ? 'Calm & Focused' : 'Full Environment'}
                                </p>
                                <p
                                  className={cn(
                                    'text-[11px] mt-0.5',
                                    approvedPace === p ? 'text-accent-ink/75' : 'text-ink-muted'
                                  )}
                                >
                                  {p === 'simple' ? 'Minimal surface' : 'All views handy'}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Default starting screen
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {PRIMARY_DESTINATIONS.map((dest) => (
                              <button
                                key={dest.id}
                                type="button"
                                onClick={() => setApprovedDest(dest.id)}
                                className={cn(
                                  'px-3.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer',
                                  approvedDest === dest.id
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas border-rule text-ink-secondary hover:text-ink'
                                )}
                              >
                                {dest.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2 pt-3 border-t border-rule">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Feedback tone
                          </p>
                          <div className="space-y-1.5">
                            {FEEDBACK_TONE_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setApprovedTone(opt.id)}
                                className={cn(
                                  'w-full min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer',
                                  approvedTone === opt.id
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas border-rule text-ink hover:border-rule-strong'
                                )}
                              >
                                <p className="text-xs font-semibold">{opt.label}</p>
                                <p
                                  className={cn(
                                    'text-[11px] leading-snug mt-0.5',
                                    approvedTone === opt.id ? 'opacity-80' : 'text-ink-muted'
                                  )}
                                >
                                  {opt.description}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2">
                      <Button
                        variant="ghost"
                        onClick={() => setStage(proposal ? 'recommendation' : 'intro')}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        {proposal ? 'Back to summary' : 'Back'}
                      </Button>
                      <Button
                        size="lg"
                        className="min-h-[46px] rounded-full px-7"
                        onClick={() => void handleBuildEnvironment()}
                      >
                        <Check className="w-4 h-4" />
                        Build my FORMA
                      </Button>
                    </div>
                  </motion.section>
                )}

                {/* STAGE 6 — BUILDING */}
                {stage === 'building' && (
                  <motion.section
                    key="stage-building"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.28, ease: MOTION_EASE }}
                    className="max-w-lg mx-auto py-12 space-y-8 text-center"
                  >
                    <div className="mx-auto relative h-24 w-24 flex items-center justify-center">
                      <span className="absolute inset-0 rounded-full border border-rule-strong forma-orbit-slow" />
                      <span className="absolute inset-3 rounded-full border border-rule forma-orbit-reverse" />
                      {buildError ? (
                        <AlertTriangle className="w-7 h-7 text-danger" />
                      ) : (
                        <Loader2 className="w-6 h-6 animate-spin text-ink" />
                      )}
                    </div>

                    <div className="space-y-2">
                      <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
                        {buildError ? 'Could not save your setup.' : 'Assembling your environment…'}
                      </h2>
                      <p className="text-xs sm:text-sm text-ink-secondary">
                        {buildError || 'Every change is saved to your personal workspace.'}
                      </p>
                    </div>

                    <ul className="rounded-[28px] bg-surface border border-rule p-5 text-left space-y-3">
                      {BUILD_STEPS.map((label, idx) => {
                        const done = idx < buildStepIdx;
                        const active = idx === buildStepIdx && !buildError;
                        return (
                          <li key={label} className="flex items-center gap-3 text-xs">
                            <span
                              className={cn(
                                'h-5 w-5 rounded-full flex items-center justify-center border shrink-0 transition-colors duration-200',
                                done
                                  ? 'bg-accent border-accent text-accent-ink'
                                  : active
                                  ? 'border-ink text-ink'
                                  : 'border-rule text-ink-muted'
                              )}
                            >
                              {done ? (
                                <Check className="w-3 h-3" />
                              ) : active ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : null}
                            </span>
                            <span className={done ? 'text-ink font-medium' : 'text-ink-secondary'}>
                              {label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    {buildError && (
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <Button variant="outline" onClick={() => setStage('approval')}>
                          Back to approval
                        </Button>
                        <Button onClick={() => void handleBuildEnvironment()}>Try again</Button>
                        <Button variant="ghost" onClick={onClose}>
                          Continue on this device
                        </Button>
                      </div>
                    )}
                  </motion.section>
                )}

                {/* STAGE 7 — WELCOME */}
                {stage === 'welcome' && (
                  <motion.section
                    key="stage-welcome"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.32, ease: MOTION_EASE }}
                    className="max-w-xl mx-auto py-8 sm:py-14 space-y-7 text-center"
                  >
                    <div className="mx-auto h-16 w-16 rounded-full bg-accent text-accent-ink flex items-center justify-center">
                      <Check className="w-7 h-7" />
                    </div>

                    <div className="space-y-2.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                        Ready
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.035em]">
                        Your FORMA is built around you.
                      </h2>
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {approvedCaps.length > 0
                          ? `Enabled areas: ${approvedCaps
                              .map((id) => CAPABILITY_CATALOG.find((c) => c.id === id)?.label || id)
                              .join(', ')}. `
                          : 'Core focused workspace enabled. '}
                        Revisit <strong>Personalise my FORMA</strong> anytime from Overview, FORMA
                        AI, or Settings.
                      </p>
                    </div>

                    {proposal?.suggestedFirstCapture && onCaptureSuggested && (
                      <div className="rounded-[24px] bg-surface border border-rule-strong p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left">
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                            Optional first capture
                          </p>
                          <p className="text-sm font-medium text-ink mt-0.5">
                            {proposal.suggestedFirstCapture}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={capturedFirst ? 'outline' : 'default'}
                          disabled={capturedFirst || capturingFirst}
                          onClick={() => void handleCaptureFirst()}
                          className="shrink-0"
                        >
                          {capturedFirst
                            ? 'Captured'
                            : capturingFirst
                            ? 'Saving…'
                            : 'Capture to Inbox'}
                        </Button>
                      </div>
                    )}

                    <div className="pt-2">
                      <Button
                        size="lg"
                        className="rounded-full px-8"
                        onClick={() => {
                          if (onEnterDestination) onEnterDestination(approvedDest);
                          onClose();
                        }}
                      >
                        Enter my FORMA
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </main>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
