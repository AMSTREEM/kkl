import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FormaMark } from './FormaMark';
import { playTactileClick, useDocumentScrollLock } from './MotionPrimitives';
import {
  LandingEnergyWindowId,
  LandingPullId,
  readHomeScreenPromptSeen,
  readLandingSeed,
  writeHomeScreenPromptSeen,
  writeLandingSeed,
} from '../lib/osLocalStore';
import { AddToHomeScreenModal } from './AddToHomeScreenModal';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  buildLandingBriefingPreview,
  triggerPlaygroundStagger,
} from '../lib/landingChoreography';
import {
  attachLaptopScrollChoreography,
  INITIAL_LAPTOP_POSE,
  LaptopChoreographyPose,
  LaptopScrollSnapshot,
} from '../lib/animeScrollEngine';
import {
  BillingInterval,
  BillingPaymentRail,
  calculateYearlySavingsPercent,
  computeFoundingCohortSnapshot,
  formatCohortDeadlineShort,
  FORMA_PLANS,
  OLD_STACK_TOTAL_MONTHLY_USD,
  PaidBillingPlanId,
  PLAN_COMPARISON_ROWS,
} from '../core/billingPlans';
import type { BillingConfigResponse } from '../lib/billingClient';
import { cn } from '../lib/utils';
import { FormaLaptop3DCanvas } from './landing/FormaLaptop3DCanvas';
import {
  FormaLaptopScreenUI,
  LAPTOP_OS_CHAPTERS,
  LaptopEnergyLevel,
} from './landing/FormaLaptopScreenUI';

export interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
  onEnterOnboardingInterview?: () => void;
  billingConfig?: BillingConfigResponse | null;
  onInstantUpgrade?: (opts: {
    planId: PaidBillingPlanId;
    interval: BillingInterval;
    rail?: BillingPaymentRail;
  }) => void;
  upgradingPlanId?: PaidBillingPlanId | null;
}

const CHORD_FREQUENCIES: Record<LandingEnergyWindowId, [number, number]> = {
  early_morning: [220, 329.63],
  afternoon: [196, 293.66],
  late_night: [174.61, 261.63],
};

interface ModularEngineItem {
  id: string;
  label: string;
  hoursSaved: number;
  replaces: string;
}

const MODULAR_COMPONENTS: readonly ModularEngineItem[] = [
  { id: 'today', label: 'Today Cockpit', hoursSaved: 1.4, replaces: 'TickTick' },
  { id: 'recalibrate', label: 'Auto-Recalibrate', hoursSaved: 1.2, replaces: 'Motion' },
  { id: 'ledger', label: '30d Identity Ledger', hoursSaved: 0.9, replaces: 'Habitica' },
  { id: 'shield', label: 'Focus Shield', hoursSaved: 1.1, replaces: 'Focus timers' },
  { id: 'pipeline', label: 'Client Pipeline', hoursSaved: 1.3, replaces: 'Notion CRM' },
  { id: 'brief', label: 'Chief of Staff Brief', hoursSaved: 1.5, replaces: 'Manual reviews' },
];

const CTA_GRID_COLS = 12;
const CTA_GRID_ROWS = 4;
const CTA_GRID_CELLS = Array.from({ length: CTA_GRID_COLS * CTA_GRID_ROWS }, (_, i) => i);

export function PublicLanding({
  isAuthenticated,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
  onEnterOnboardingInterview,
  billingConfig,
  onInstantUpgrade,
  upgradingPlanId,
}: PublicLandingProps) {
  const reduced = Boolean(useReducedMotion());

  const cohort = billingConfig?.cohort ?? computeFoundingCohortSnapshot();
  const cohortDeadlineLabel = formatCohortDeadlineShort(cohort.deadlineIso);
  const cohortStatusLine = cohort.isOpen
    ? `${cohort.batchLabel} · ${cohort.remainingSeats}/${cohort.maxSeats} seats left${
        cohortDeadlineLabel ? ` · ends ${cohortDeadlineLabel}` : ''
      } · $${cohort.activeProMonthlyUsd}/mo locked`
    : `${cohort.batchLabel} closed · Standard Pro $${cohort.activeProMonthlyUsd}/mo`;

  const initialSeed = useMemo(() => readLandingSeed(), []);
  const [selectedPullId, setSelectedPullId] = useState<LandingPullId>(
    initialSeed?.primaryPull ?? 'overwhelm'
  );
  const [selectedEnergyId, setSelectedEnergyId] = useState<LandingEnergyWindowId>(
    initialSeed?.energyWindow ?? 'early_morning'
  );
  const [customTaskText, setCustomTaskText] = useState<string>(
    () => initialSeed?.customTaskText ?? ''
  );
  const [energyLevel, setEnergyLevel] = useState<LaptopEnergyLevel>('peak');
  const [trackMode, setTrackMode] = useState<'builder' | 'solopreneur'>('builder');
  const [shieldRunning, setShieldRunning] = useState(false);
  const [shieldSeconds, setShieldSeconds] = useState(25 * 60);
  const [enabledModuleIds, setEnabledModuleIds] = useState<string[]>(() =>
    MODULAR_COMPONENTS.map((m) => m.id)
  );
  const [scrollSnap, setScrollSnap] = useState<LaptopScrollSnapshot>({
    phase: 'closed_hero',
    chapterIndex: 0,
    progress: 0,
  });
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const [plansOpen, setPlansOpen] = useState(false);
  const [plansInterval, setPlansInterval] = useState<BillingInterval>('yearly');
  const [pendingAction, setPendingAction] = useState<'build' | 'preview' | null>(null);
  const [launchingCta, setLaunchingCta] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const { isInstalled } = usePWAInstall();
  useDocumentScrollLock(plansOpen || pendingAction !== null);

  const scrollTrackRef = useRef<HTMLDivElement | null>(null);
  const screenOverlayRef = useRef<HTMLDivElement | null>(null);
  const ctaGridRef = useRef<HTMLDivElement | null>(null);
  const ctaGridCancelRef = useRef<(() => void) | null>(null);

  const poseRef = useRef<LaptopChoreographyPose>({ ...INITIAL_LAPTOP_POSE });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const droneGainRef = useRef<GainNode | null>(null);
  const oscARef = useRef<OscillatorNode | null>(null);
  const oscBRef = useRef<OscillatorNode | null>(null);

  const liveBriefing = useMemo(
    () => buildLandingBriefingPreview(selectedPullId, selectedEnergyId, customTaskText),
    [selectedPullId, selectedEnergyId, customTaskText]
  );

  const activeModulesSummary = useMemo(() => {
    const active = MODULAR_COMPONENTS.filter((m) => enabledModuleIds.includes(m.id));
    const hours = active.reduce((sum, item) => sum + item.hoursSaved, 0);
    return {
      count: active.length,
      hoursSaved: hours.toFixed(1),
    };
  }, [enabledModuleIds]);

  const comparisonRows = useMemo(
    () => [
      {
        capability: 'Missed days & backlog',
        forma: 'Auto-Recalibrate + Focus Shield',
        legacyStack: 'Red overdue counters (TickTick)',
      },
      {
        capability: 'Morning planning speed',
        forma: '3-minute Chief of Staff brief',
        legacyStack: 'Manual blocks & setup (Notion)',
      },
      {
        capability: 'Training + client overlap',
        forma: 'Whole-Life Collision Guard',
        legacyStack: 'Blind time-blocking (Motion)',
      },
      {
        capability: 'Monthly stack commitment',
        forma: `$${cohort.activeProMonthlyUsd}/mo Pro ($${cohort.activeProYearlyUsd}/yr)`,
        legacyStack: `$${OLD_STACK_TOTAL_MONTHLY_USD}/mo across 4 apps`,
      },
    ],
    [cohort.activeProMonthlyUsd, cohort.activeProYearlyUsd]
  );

  useEffect(() => {
    if (!shieldRunning) return;
    const id = window.setInterval(() => {
      setShieldSeconds((prev) => (prev > 0 ? prev - 1 : 25 * 60));
    }, 1000);
    return () => window.clearInterval(id);
  }, [shieldRunning]);

  useEffect(() => {
    const cleanup = attachLaptopScrollChoreography({
      scrollTrackEl: scrollTrackRef.current,
      poseRef,
      onSnapshotChange: (snap) => setScrollSnap(snap),
      reducedMotion: reduced,
    });
    return () => {
      cleanup();
      ctaGridCancelRef.current?.();
    };
  }, [reduced]);

  useEffect(() => {
    if (!plansOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPlansOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [plansOpen]);

  const triggerClick = useCallback(() => {
    if (soundEnabled) playTactileClick();
  }, [soundEnabled]);

  const toggleSound = useCallback(() => {
    if (!soundEnabled) {
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        const ctx = audioCtxRef.current ?? new AudioCtor();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') void ctx.resume();
        if (!droneGainRef.current) {
          const master = ctx.createGain();
          master.gain.value = 0.0;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 340;
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          oscA.type = 'sine';
          oscB.type = 'triangle';
          const [fA, fB] = CHORD_FREQUENCIES[selectedEnergyId];
          oscA.frequency.value = fA;
          oscB.frequency.value = fB;
          const subGainB = ctx.createGain();
          subGainB.gain.value = 0.22;
          oscA.connect(filter);
          oscB.connect(subGainB);
          subGainB.connect(filter);
          filter.connect(master);
          master.connect(ctx.destination);
          oscA.start();
          oscB.start();
          droneGainRef.current = master;
          oscARef.current = oscA;
          oscBRef.current = oscB;
        }
        droneGainRef.current.gain.setTargetAtTime(0.024, ctx.currentTime, 0.35);
        setSoundEnabled(true);
        playTactileClick();
      } catch {
        setSoundEnabled(false);
      }
    } else {
      if (audioCtxRef.current && droneGainRef.current) {
        droneGainRef.current.gain.setTargetAtTime(0.0, audioCtxRef.current.currentTime, 0.25);
      }
      setSoundEnabled(false);
    }
  }, [soundEnabled, selectedEnergyId]);

  useEffect(() => {
    if (!soundEnabled || !audioCtxRef.current || !oscARef.current || !oscBRef.current) return;
    const [fA, fB] = CHORD_FREQUENCIES[selectedEnergyId];
    const now = audioCtxRef.current.currentTime;
    oscARef.current.frequency.setTargetAtTime(fA, now, 0.55);
    oscBRef.current.frequency.setTargetAtTime(fB, now, 0.55);
  }, [selectedEnergyId, soundEnabled]);

  useEffect(() => {
    return () => {
      try {
        oscARef.current?.stop();
        oscBRef.current?.stop();
        void audioCtxRef.current?.close();
      } catch {
        // Ignore teardown issues
      }
    };
  }, []);

  const persistCurrentSeed = useCallback(() => {
    const bottleneckMap: Record<
      LandingPullId,
      'overwhelm' | 'forgetting' | 'shifting_schedule' | 'low_energy'
    > = {
      overwhelm: 'overwhelm',
      consistency: 'forgetting',
      work_life_blur: 'shifting_schedule',
      restart: 'low_energy',
    };
    writeLandingSeed({
      primaryPull: selectedPullId,
      bottleneck: bottleneckMap[selectedPullId],
      energyWindow: selectedEnergyId,
      ...(customTaskText.trim() ? { customTaskText: customTaskText.trim() } : {}),
    });
  }, [selectedPullId, selectedEnergyId, customTaskText]);

  const proceedToDestination = useCallback(
    (action: 'build' | 'preview') => {
      if (launchingCta) return;
      setLaunchingCta(true);
      if (action === 'preview') {
        onEnterPreview();
      } else if (isAuthenticated) {
        onEnterWorkspace();
      } else if (onEnterOnboardingInterview) {
        onEnterOnboardingInterview();
      } else {
        onEnterPreview();
      }
    },
    [launchingCta, isAuthenticated, onEnterWorkspace, onEnterOnboardingInterview, onEnterPreview]
  );

  const requestExitWithInstallGuide = useCallback(
    (action: 'build' | 'preview') => {
      if (launchingCta || pendingAction) return;
      triggerClick();
      persistCurrentSeed();
      if (!isInstalled && !readHomeScreenPromptSeen()) {
        setPendingAction(action);
        return;
      }
      proceedToDestination(action);
    },
    [launchingCta, pendingAction, triggerClick, persistCurrentSeed, isInstalled, proceedToDestination]
  );

  const handleBuildRhythm = useCallback(() => {
    requestExitWithInstallGuide('build');
  }, [requestExitWithInstallGuide]);

  const handleTryPreview = useCallback(() => {
    requestExitWithInstallGuide('preview');
  }, [requestExitWithInstallGuide]);

  const handleCompleteInstallGuide = useCallback(() => {
    const nextAction = pendingAction ?? 'build';
    writeHomeScreenPromptSeen();
    setPendingAction(null);
    proceedToDestination(nextAction);
  }, [pendingAction, proceedToDestination]);

  const scrollToSection = useCallback(
    (id: string) => {
      triggerClick();
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [triggerClick]
  );

  const scrollToChapter = useCallback(
    (idx: number) => {
      triggerClick();
      const track = scrollTrackRef.current;
      if (!track) return;
      const trackTop = track.getBoundingClientRect().top + window.scrollY;
      const totalScrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const clampedIdx = Math.max(0, Math.min(4, idx));
      // 0.30..0.88 showcase range -> midpoint of each chapter slot
      const targetNorm = 0.30 + (clampedIdx + 0.5) * 0.116;
      window.scrollTo({
        top: trackTop + totalScrollable * targetNorm,
        behavior: 'smooth',
      });
    },
    [triggerClick]
  );

  const triggerCtaWave = useCallback(
    (idx: number) => {
      if (reduced) return;
      ctaGridCancelRef.current?.();
      ctaGridCancelRef.current = triggerPlaygroundStagger(
        ctaGridRef.current,
        idx,
        CTA_GRID_COLS,
        CTA_GRID_ROWS,
        'focus_ripple'
      );
    },
    [reduced]
  );

  const proSavingsPct = calculateYearlySavingsPercent(
    cohort.activeProMonthlyUsd,
    cohort.activeProYearlyUsd
  );

  const activeChapterMeta =
    LAPTOP_OS_CHAPTERS[scrollSnap.chapterIndex] ?? LAPTOP_OS_CHAPTERS[0];
  const showChapterRail =
    scrollSnap.phase === 'waking_open' || scrollSnap.phase === 'os_showcase';

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        className="relative min-h-screen w-full overflow-x-clip bg-[#0C0C0E] text-[#F2EFE9] selection:bg-[#3B82F6]/30 selection:text-white"
      >
        {/* Calibrated Obsidian Studio Spotlight (Static compositor gradient) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(56% 48% at 62% 38%, rgba(255, 255, 255, 0.045) 0%, rgba(12, 12, 14, 0) 72%), radial-gradient(42% 36% at 24% 72%, rgba(59, 130, 246, 0.03) 0%, transparent 72%)',
          }}
        />

        {/* Strict 3-Zone Top Bar (Opaque dark matte — zero backdrop-blur over WebGL) */}
        <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0C0C0E]/[0.96]">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
            >
              <FormaMark variant="chrome" isDark className="w-5 h-5" />
              <span className="font-display text-sm font-medium tracking-[0.16em] text-[#F2EFE9]">
                FORMA
              </span>
            </a>

            <nav
              aria-label="Landing sections"
              className="hidden md:flex items-center gap-7 text-xs font-medium text-[#8A8882]"
            >
              {[
                { id: 'chapters', label: 'Inside OS' },
                { id: 'modules', label: 'Modules' },
                { id: 'comparison', label: 'Comparison' },
                { id: 'plans', label: 'Plans' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="hover:text-[#F2EFE9] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                onClick={handleBuildRhythm}
                disabled={launchingCta}
                className="h-9 px-4 bg-[#F2EFE9] text-[#0C0C0E] hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
              >
                <span>{isAuthenticated ? 'Open OS' : 'Start Cardless Trial'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* PINNED THREE.JS MACHINED CHASSIS + PIXEL-LOCKED FORMA OS SCREEN */}
        {!webglUnavailable && (
          <>
            <FormaLaptop3DCanvas
              poseRef={poseRef}
              phase={scrollSnap.phase}
              screenOverlayRef={screenOverlayRef}
              reducedMotion={reduced}
              onClosedLidClick={() => scrollToChapter(0)}
              onContextLostFallback={() => setWebglUnavailable(true)}
            />
            <FormaLaptopScreenUI
              overlayRef={screenOverlayRef}
              activeChapterIdx={scrollSnap.chapterIndex}
              onSelectChapter={scrollToChapter}
              energyLevel={energyLevel}
              onChangeEnergyLevel={setEnergyLevel}
              selectedEnergyId={selectedEnergyId}
              onChangeEnergyWindow={setSelectedEnergyId}
              selectedPullId={selectedPullId}
              onChangePullId={setSelectedPullId}
              trackMode={trackMode}
              onChangeTrackMode={setTrackMode}
              customTaskText={customTaskText}
              onChangeCustomTaskText={setCustomTaskText}
              liveBriefing={liveBriefing}
              shieldRunning={shieldRunning}
              onToggleShieldRunning={() => setShieldRunning((r) => !r)}
              onResetShield={() => {
                setShieldRunning(false);
                setShieldSeconds(25 * 60);
              }}
              shieldSeconds={shieldSeconds}
              reducedMotion={reduced}
              onEnterFullOs={handleTryPreview}
              onPlayClick={triggerClick}
            />
          </>
        )}

        {/* MINIMAL LEFT CHAPTER RAIL (Desktop 1024px+ — cleanly clear of the open Three.js bezel) */}
        <aside
          aria-label="Workspace chapters"
          className={cn(
            'hidden lg:flex fixed left-8 top-1/2 -translate-y-1/2 z-30 w-[196px] flex-col gap-5 transition-opacity duration-200',
            showChapterRail
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          )}
        >
          <div className="border-l border-white/12 pl-3.5 space-y-1">
            {LAPTOP_OS_CHAPTERS.map((ch, idx) => {
              const active = idx === scrollSnap.chapterIndex;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => scrollToChapter(idx)}
                  className={cn(
                    'relative w-full text-left py-1.5 text-xs transition-colors cursor-pointer flex items-center gap-2.5 whitespace-nowrap',
                    active ? 'text-[#F2EFE9] font-medium' : 'text-[#6D6B66] hover:text-[#B5B2AB]'
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-[15px] top-1/2 -translate-y-1/2 w-[2px] h-4 bg-[#3B82F6]"
                    />
                  )}
                  <span
                    className={cn(
                      'font-mono text-[10px] tabular-nums',
                      active ? 'text-[#60A5FA]' : 'opacity-60'
                    )}
                  >
                    {ch.index}
                  </span>
                  <span className="truncate">{ch.label}</span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] leading-relaxed text-[#7E7C76] pl-3.5">
            {activeChapterMeta.subtitle}
          </p>
        </aside>

        {/* CONTINUOUS SCROLL TRACK DRIVING CLOSED LID -> BEAM WAKE -> LIFT -> 5 OS CHAPTERS */}
        <div ref={scrollTrackRef} className="relative z-20 pointer-events-none">
          {/* 1) HERO STAGE: Minimal typography left; closed CNC laptop on right */}
          <section className="mx-auto max-w-7xl px-5 sm:px-8 pt-10 sm:pt-14 min-h-[100vh] grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 space-y-6 pointer-events-auto">
              <p className="font-mono text-xs text-[#8A8882] tabular-nums">
                {cohortStatusLine}
              </p>

              <h1 className="font-display text-[clamp(2.7rem,5.2vw,4.5rem)] font-medium tracking-[-0.04em] leading-[0.95] text-[#F2EFE9] text-balance">
                Executive OS
                <br />
                for builders.
              </h1>

              <p className="text-base sm:text-lg text-[#9B9992] leading-relaxed max-w-md">
                Replace Notion clutter, rigid Motion blocks, and overdue TickTick guilt with one calm execution workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleBuildRhythm}
                  disabled={launchingCta}
                  className="min-h-[46px] px-6 bg-[#3B82F6] hover:bg-[#2563EB] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <span>Start 7-Day Cardless Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToChapter(0)}
                  className="min-h-[46px] px-5 border border-white/18 bg-transparent hover:border-white/40 text-[#F2EFE9] text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span>Open Machine</span>
                </button>

                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerClick();
                      onOpenAuth();
                    }}
                    className="text-xs font-medium text-[#8A8882] hover:text-[#F2EFE9] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap px-1"
                  >
                    Sign in
                  </button>
                )}
              </div>

              <div className="pt-6 border-t border-white/12 grid grid-cols-3 gap-6 max-w-md font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[11px] text-[#7A7872]">Old stack</div>
                  <div className="text-[#8A8882] line-through mt-1">
                    ${OLD_STACK_TOTAL_MONTHLY_USD}/mo
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7A7872]">Founding Pro</div>
                  <div className="text-[#F2EFE9] font-medium mt-1">
                    ${cohort.activeProMonthlyUsd}/mo
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#7A7872]">Saved weekly</div>
                  <div className="text-[#60A5FA] font-medium mt-1">5.4 hrs</div>
                </div>
              </div>

              {/* Clean air gap below hero CTAs on viewports < 1024px where closed laptop sits lower */}
              <div className="h-[240px] lg:hidden" aria-hidden="true" />
            </div>

            <div className="hidden lg:block lg:col-span-7" aria-hidden="true" />
          </section>

          {/* 2) BEAM WAKE & HYDRAULIC OPENING CORRIDOR */}
          <div className="h-[52vh]" aria-hidden="true" />

          {/* 3) PINNED FULL-VIEWPORT OS STAGE (Minimal mobile chapter bar + WebGL-loss static fallback) */}
          <section id="chapters" className="relative min-h-[260vh]">
            {/* Slim mobile/tablet chapter strip (<15% sticky height budget) */}
            <div
              className={cn(
                'lg:hidden sticky top-16 z-30 border-b border-white/10 bg-[#0C0C0E]/[0.96] transition-opacity duration-200',
                showChapterRail
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none'
              )}
            >
              <div className="px-4 h-10 flex items-center gap-1.5 overflow-x-auto forma-scroll">
                {LAPTOP_OS_CHAPTERS.map((ch, idx) => {
                  const active = idx === scrollSnap.chapterIndex;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => scrollToChapter(idx)}
                      className={cn(
                        'px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                        active ? 'bg-[#3B82F6] text-white' : 'text-[#8A8882] hover:text-[#F2EFE9]'
                      )}
                    >
                      {ch.index} · {ch.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Static Architectural Fallback Screen if WebGL context is unavailable */}
            {webglUnavailable && (
              <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 pointer-events-auto">
                <FormaLaptopScreenUI
                  staticFallback
                  overlayRef={screenOverlayRef}
                  activeChapterIdx={scrollSnap.chapterIndex}
                  onSelectChapter={scrollToChapter}
                  energyLevel={energyLevel}
                  onChangeEnergyLevel={setEnergyLevel}
                  selectedEnergyId={selectedEnergyId}
                  onChangeEnergyWindow={setSelectedEnergyId}
                  selectedPullId={selectedPullId}
                  onChangePullId={setSelectedPullId}
                  trackMode={trackMode}
                  onChangeTrackMode={setTrackMode}
                  customTaskText={customTaskText}
                  onChangeCustomTaskText={setCustomTaskText}
                  liveBriefing={liveBriefing}
                  shieldRunning={shieldRunning}
                  onToggleShieldRunning={() => setShieldRunning((r) => !r)}
                  onResetShield={() => {
                    setShieldRunning(false);
                    setShieldSeconds(25 * 60);
                  }}
                  shieldSeconds={shieldSeconds}
                  reducedMotion={reduced}
                  onEnterFullOs={handleTryPreview}
                  onPlayClick={triggerClick}
                />
              </div>
            )}
          </section>

          {/* 4) CLOSING RECEDE CORRIDOR */}
          <div className="h-[36vh]" aria-hidden="true" />
        </div>

        {/* POST-HARDWARE SECTIONS: MODULES, COMPARISON & PLANS */}
        <section className="relative z-30 border-t border-white/10 bg-[#0C0C0E] py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 space-y-24">
            {/* Modules & Stack Comparison 2-Column Balance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
              {/* Modular Footprint */}
              <div id="modules" className="lg:col-span-6 space-y-6">
                <div className="space-y-3">
                  <p className="font-mono text-xs text-[#60A5FA]">02 · Lightweight &amp; Modular</p>
                  <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.035em] text-[#F2EFE9] leading-[1.05]">
                    Enable only what moves your week.
                  </h2>
                  <p className="text-sm text-[#9B9992] leading-relaxed max-w-lg">
                    Keep your executive cockpit stripped to essentials. Toggle workspace layers below to calculate hours reclaimed weekly.
                  </p>
                </div>

                <div className="border border-white/12 bg-[#111114] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3 text-xs font-mono tabular-nums">
                    <span className="text-[#8A8882]">
                      Active OS modules ({activeModulesSummary.count}/{MODULAR_COMPONENTS.length})
                    </span>
                    <span className="text-[#60A5FA] font-medium">
                      {activeModulesSummary.hoursSaved} hrs/wk reclaimed
                    </span>
                  </div>

                  <div className="divide-y divide-white/8">
                    {MODULAR_COMPONENTS.map((mod) => {
                      const checked = enabledModuleIds.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => {
                            triggerClick();
                            setEnabledModuleIds((prev) =>
                              prev.includes(mod.id)
                                ? prev.length > 1
                                  ? prev.filter((id) => id !== mod.id)
                                  : prev
                                : [...prev, mod.id]
                            );
                          }}
                          className={cn(
                            'w-full flex items-center justify-between py-2.5 text-xs transition-colors cursor-pointer',
                            checked ? 'text-[#F2EFE9]' : 'text-[#6A6863] hover:text-[#9B9992]'
                          )}
                        >
                          <span className="inline-flex items-center gap-2.5 font-medium">
                            <span
                              className={cn(
                                'w-3.5 h-3.5 border inline-flex items-center justify-center transition-colors',
                                checked ? 'border-[#3B82F6] bg-[#3B82F6]' : 'border-white/25'
                              )}
                            >
                              {checked && <Check className="w-2.5 h-2.5 text-white" />}
                            </span>
                            <span>{mod.label}</span>
                          </span>
                          <span className="font-mono text-[11px] text-[#7A7872] tabular-nums">
                            Replaces {mod.replaces} · {mod.hoursSaved.toFixed(1)}h
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Stack Comparison Ledger */}
              <div id="comparison" className="lg:col-span-6 space-y-6">
                <div className="space-y-3">
                  <p className="font-mono text-xs text-[#E5484D]">03 · Why Builders Switch</p>
                  <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.035em] text-[#F2EFE9] leading-[1.05]">
                    Built to win on calm execution.
                  </h2>
                  <p className="text-sm text-[#9B9992] leading-relaxed max-w-lg">
                    Compare FORMA directly against juggling Notion, Motion, and TickTick every week.
                  </p>
                </div>

                <div className="border border-white/12 bg-[#111114] divide-y divide-white/10">
                  <div className="grid grid-cols-12 items-center gap-3 px-5 py-3 text-[11px] font-mono text-[#7A7872]">
                    <span className="col-span-4">Workflow</span>
                    <span className="col-span-4 text-[#F2EFE9]">FORMA OS</span>
                    <span className="col-span-4">Old 4-app stack</span>
                  </div>
                  {comparisonRows.map((row) => (
                    <div
                      key={row.capability}
                      className="grid grid-cols-12 items-center gap-3 px-5 py-3.5 text-xs"
                    >
                      <span className="col-span-4 text-[#8A8882]">{row.capability}</span>
                      <span className="col-span-4 font-medium text-[#F2EFE9] tabular-nums">
                        {row.forma}
                      </span>
                      <span className="col-span-4 text-[#6A6863] line-through tabular-nums">
                        {row.legacyStack}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pricing Ledger */}
            <div id="plans" className="space-y-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
                <div className="space-y-2 max-w-2xl">
                  <p className="font-mono text-xs text-[#60A5FA] tabular-nums">
                    04 · {cohortStatusLine}
                  </p>
                  <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.035em] text-[#F2EFE9] text-balance">
                    Lock founding pricing forever. Start cardless today.
                  </h2>
                </div>

                <div
                  className="inline-grid grid-cols-2 border border-white/15 bg-[#121215] p-1 self-start shrink-0"
                  role="tablist"
                  aria-label="Pricing billing interval"
                >
                  {(['monthly', 'yearly'] as const).map((opt) => {
                    const active = plansInterval === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          triggerClick();
                          setPlansInterval(opt);
                        }}
                        className={cn(
                          'px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums',
                          active ? 'bg-[#3B82F6] text-white' : 'text-[#8A8882] hover:text-[#F2EFE9]'
                        )}
                      >
                        {opt === 'monthly' ? 'Monthly' : `Annual · Save ${proSavingsPct}%`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                {FORMA_PLANS.map((plan) => {
                  const isFree = plan.id === 'free';
                  const isPro = plan.id === 'pro';
                  const isOperator = plan.id === 'operator';
                  const monthlyUsd = isFree
                    ? 0
                    : isPro
                    ? cohort.activeProMonthlyUsd
                    : plan.monthlyPriceUsd;
                  const yearlyUsd = isFree
                    ? 0
                    : isPro
                    ? cohort.activeProYearlyUsd
                    : plan.yearlyPriceUsd;
                  const activeUsd = plansInterval === 'yearly' ? yearlyUsd : monthlyUsd;
                  const effectiveMonthly =
                    isFree ? 0 : plansInterval === 'yearly' ? yearlyUsd / 12 : monthlyUsd;
                  const dailyCents = Math.max(1, Math.round((effectiveMonthly / 30) * 100));
                  const dailyLabel = `$${(dailyCents / 100).toFixed(2)}/day`;

                  return (
                    <div
                      key={plan.id}
                      className={cn(
                        'border p-6 sm:p-8 flex flex-col justify-between gap-6 bg-[#111114]',
                        isPro ? 'border-[#3B82F6]' : 'border-white/12'
                      )}
                    >
                      <div className="space-y-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-2xl font-medium text-[#F2EFE9]">
                            FORMA {plan.name}
                          </h3>
                          {plan.badge && (
                            <span
                              className="font-mono text-[11px] font-medium"
                              style={{ color: isPro ? '#60A5FA' : '#8A8882' }}
                            >
                              {plan.badge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-white/10">
                          <div className="flex items-baseline gap-1">
                            <span className="font-display text-4xl font-medium tabular-nums leading-none text-[#F2EFE9]">
                              {isFree ? '$0' : `$${activeUsd}`}
                            </span>
                            {!isFree && (
                              <span className="text-xs text-[#8A8882]">
                                /{plansInterval === 'yearly' ? 'yr' : 'mo'}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-[#8A8882] tabular-nums">
                            {isFree ? 'Forever free' : dailyLabel}
                          </span>
                        </div>

                        <p className="text-sm text-[#9B9992]">{plan.tagline}</p>

                        <ul className="space-y-2.5 pt-2">
                          {plan.features.map((feat) => (
                            <li
                              key={feat.label}
                              className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#9B9992] leading-snug"
                            >
                              <Check
                                className="w-4 h-4 mt-0.5 shrink-0"
                                style={{ color: isPro ? '#3B82F6' : '#7A7872' }}
                              />
                              <span className={feat.highlight ? 'text-[#F2EFE9] font-medium' : undefined}>
                                {feat.label}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-4 border-t border-white/10">
                        {isFree ? (
                          <button
                            type="button"
                            onClick={handleBuildRhythm}
                            className="w-full min-h-[42px] px-4 border border-white/18 bg-transparent text-[#F2EFE9] hover:border-white/40 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Start on Free ($0)</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={upgradingPlanId !== null && upgradingPlanId !== undefined}
                            onClick={() => {
                              triggerClick();
                              if (onInstantUpgrade) {
                                onInstantUpgrade({
                                  planId: isOperator ? 'operator' : 'pro',
                                  interval: plansInterval,
                                });
                              } else {
                                onOpenAuth();
                              }
                            }}
                            className={cn(
                              'w-full min-h-[42px] px-4 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                              isPro
                                ? 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                                : 'bg-[#F2EFE9] text-[#0C0C0E] hover:bg-white'
                            )}
                          >
                            <span>
                              {upgradingPlanId === plan.id
                                ? 'Opening checkout...'
                                : `Choose ${plan.name} · $${activeUsd}${
                                    plansInterval === 'yearly' ? '/yr' : '/mo'
                                  }`}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#8A8882]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#60A5FA]" />
                  7-day cardless Pro trial · Zero auto-charges · Full JSON, CSV &amp; Markdown export anytime
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerClick();
                    setPlansOpen(true);
                  }}
                  className="font-medium text-[#F2EFE9] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Inspect capability matrix
                </button>
              </div>
            </div>

            {/* Final Kinetic Staggered Tile CTA */}
            <div className="border-t border-white/12 pt-12 space-y-10">
              <div
                ref={ctaGridRef}
                className="grid grid-cols-12 gap-2 opacity-45"
                aria-hidden="true"
              >
                {CTA_GRID_CELLS.map((idx) => (
                  <div
                    key={idx}
                    data-pg-cell=""
                    onMouseEnter={() => triggerCtaWave(idx)}
                    className="h-8 sm:h-10 border border-white/12 bg-white/[0.02] hover:border-[#3B82F6] transition-colors"
                  />
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="space-y-3 max-w-xl">
                  <FormaMark variant="chrome" isDark className="w-6 h-6" />
                  <h2 className="font-display text-4xl sm:text-6xl font-medium tracking-[-0.04em] text-[#F2EFE9]">
                    Start executing.
                  </h2>
                  <p className="text-sm text-[#9B9992]">
                    Your morning briefing, 30-day continuity ledger, and client pipeline live in one calm system.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleTryPreview}
                    className="min-h-[44px] px-5 border border-white/18 bg-transparent text-[#F2EFE9] hover:border-white/40 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Open Live Preview
                  </button>
                  <button
                    type="button"
                    onClick={handleBuildRhythm}
                    className="min-h-[44px] px-6 bg-[#F2EFE9] text-[#0C0C0E] hover:bg-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>Start 7-Day Cardless Trial</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Architectural Footer */}
        <footer className="relative z-30 border-t border-white/10 bg-[#0C0C0E]">
          <div className="mx-auto max-w-7xl px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8A8882]">
            <div className="flex items-center gap-2.5">
              <FormaMark variant="chrome" isDark className="w-4 h-4" />
              <span className="font-display font-medium text-[#F2EFE9] tracking-[0.14em]">FORMA</span>
              <span aria-hidden="true">·</span>
              <span>Built by Amstreem</span>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute soundscape' : 'Enable calibration soundscape'}
                className="inline-flex items-center gap-1.5 hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{soundEnabled ? 'Audio On' : 'Audio Off'}</span>
              </button>
              <button
                type="button"
                onClick={handleTryPreview}
                className="hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                Preview OS
              </button>
              <button
                type="button"
                onClick={() => setPlansOpen(true)}
                className="hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                Capability Matrix
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? onEnterWorkspace : onOpenAuth}
                className="hover:text-[#F2EFE9] transition-colors whitespace-nowrap cursor-pointer"
              >
                {isAuthenticated ? 'Workspace' : 'Sign in'}
              </button>
            </div>
          </div>
        </footer>

        <AddToHomeScreenModal
          open={pendingAction !== null}
          isDark
          onContinue={handleCompleteInstallGuide}
        />

        {plansOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="FORMA Plans and Pricing"
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-black/80"
            onClick={() => setPlansOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[92svh] overflow-y-auto forma-scroll border border-white/15 bg-[#111114] text-[#F2EFE9] p-6 sm:p-8 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-[#60A5FA] tabular-nums">
                    {cohortStatusLine}
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-medium tracking-tight">
                    Four apps replaced. One calm command center.
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-[#9B9992] leading-relaxed">
                    Replace ${OLD_STACK_TOTAL_MONTHLY_USD}/mo of scattered apps for $
                    {cohort.activeProMonthlyUsd}/mo on Pro (${cohort.activeProYearlyUsd}/yr).
                    {cohort.isOpen
                      ? ` Founding rate locks forever before shifting to $${cohort.postCohortProMonthlyUsd}/mo${
                          cohortDeadlineLabel ? ` on ${cohortDeadlineLabel}` : ''
                        }.`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlansOpen(false)}
                  aria-label="Close plans"
                  className="h-9 w-9 border border-white/15 inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-white/[0.04]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-5 border border-white/12 overflow-hidden">
                {PLAN_COMPARISON_ROWS.map((row, idx) => {
                  const tierLabel = row.includedInFree
                    ? 'Free · Pro · Operator'
                    : row.includedInPro
                    ? 'Pro · Operator'
                    : 'Operator';
                  return (
                    <div
                      key={row.label}
                      className={cn(
                        'flex items-center justify-between gap-3 px-4 py-2.5 text-xs',
                        idx !== PLAN_COMPARISON_ROWS.length - 1 && 'border-b border-white/10'
                      )}
                    >
                      <span className="truncate text-[#C4C4CC]">{row.label}</span>
                      <span className="shrink-0 font-mono text-[11px] font-medium text-[#8A8882]">
                        {tierLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 pb-1 flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xs text-[#8A8882]">
                  7-day cardless Pro trial · Zero auto-charges · Cancel anytime · Full data export forever
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPlansOpen(false)}
                    className="min-h-[40px] px-4 border border-white/18 text-xs font-medium text-[#F2EFE9] cursor-pointer hover:border-white/40 transition-colors whitespace-nowrap"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlansOpen(false);
                      if (isAuthenticated) {
                        onEnterWorkspace();
                      } else {
                        onOpenAuth();
                      }
                    }}
                    className="min-h-[40px] px-5 bg-[#3B82F6] text-white hover:bg-[#2563EB] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>{isAuthenticated ? 'Open Workspace' : 'Start 7-Day Free Trial'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
