import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Moon,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  FolioAct,
  FolioEnergyInfo,
  FolioLayerId,
  FolioPullInfo,
  FolioStage,
  FolioTaskItem,
} from './FolioStage';
import { FormaMark } from './FormaMark';
import {
  MOTION_EASE,
  playTactileClick,
  useDocumentScrollLock,
} from './MotionPrimitives';
import {
  LandingBottleneckId,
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
  runActStageEntrance,
} from '../lib/landingChoreography';
import {
  BillingInterval,
  BillingPaymentRail,
  calculateYearlySavingsPercent,
  computeFoundingCohortSnapshot,
  formatCohortDeadlineShort,
  FORMA_PLANS,
  OLD_STACK_COST_ITEMS,
  OLD_STACK_TOTAL_MONTHLY_USD,
  PaidBillingPlanId,
  PLAN_COMPARISON_ROWS,
} from '../core/billingPlans';
import type { BillingConfigResponse } from '../lib/billingClient';
import { cn } from '../lib/utils';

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

type ScreenId = 'cover' | 'focus' | 'layers' | 'rhythm' | 'enter';

const SCREENS: ReadonlyArray<{ id: ScreenId; index: string; label: string }> = [
  { id: 'cover', index: '01', label: 'Cover' },
  { id: 'focus', index: '02', label: 'Focus' },
  { id: 'layers', index: '03', label: 'Layers' },
  { id: 'rhythm', index: '04', label: 'Rhythm' },
  { id: 'enter', index: '05', label: 'Open' },
];

interface PullChoice extends FolioPullInfo {
  bottleneck: LandingBottleneckId;
  subtitle: string;
}

const PULL_CHOICES: readonly PullChoice[] = [
  {
    id: 'overwhelm',
    bottleneck: 'overwhelm',
    label: 'Ideas stuck in drafts',
    shortLabel: 'Three-action cap',
    payoffTitle: 'Ambition narrows into three real moves.',
    subtitle:
      'Keep only what moves the needle today. Everything else waits cleanly in Later.',
  },
  {
    id: 'consistency',
    bottleneck: 'forgetting',
    label: 'Restarting habits from zero',
    shortLabel: 'Identity Ledger',
    payoffTitle: 'Consistency holds without streak shame.',
    subtitle:
      'No red counters or starting over from Day 1. Anchor training and daily habits to moments you keep.',
  },
  {
    id: 'work_life_blur',
    bottleneck: 'shifting_schedule',
    label: 'Clients eating gym & sleep',
    shortLabel: 'Collision guard',
    payoffTitle: 'Projects, training, and recovery fit one day.',
    subtitle:
      'Switch on Light Day when client deadlines spike so training and sleep stay protected.',
  },
  {
    id: 'restart',
    bottleneck: 'low_energy',
    label: 'Too overwhelmed to start',
    shortLabel: 'Clean 10m start',
    payoffTitle: 'Drop the backlog and move forward today.',
    subtitle:
      'Older tasks step aside quietly. Pick one realistic starting step and rebuild momentum.',
  },
];

interface EnergyChoice extends FolioEnergyInfo {
  icon: typeof Sunrise;
}

const ENERGY_CHOICES: readonly EnergyChoice[] = [
  {
    id: 'early_morning',
    label: 'Early morning',
    clock: '06:30',
    boundaries: 'Plan 06–11 · Reset 11–16 · Close 16+',
    subtitle: 'Clear thinking while the house is still quiet.',
    angleDeg: 32,
    lampX: '28%',
    lampY: '16%',
    accentHexDark: '#3B82F6',
    accentHexLight: '#2563EB',
    icon: Sunrise,
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    clock: '13:30',
    boundaries: 'Plan 08–12 · Reset 12–18 · Close 18+',
    subtitle: 'Steady focus once the morning settles.',
    angleDeg: 90,
    lampX: '64%',
    lampY: '14%',
    accentHexDark: '#10B981',
    accentHexLight: '#059669',
    icon: Sun,
  },
  {
    id: 'late_night',
    label: 'Late night',
    clock: '21:30',
    boundaries: 'Plan 10–15 · Reset 15–20 · Close 20+',
    subtitle: 'Unhurried concentration after the day slows down.',
    angleDeg: 148,
    lampX: '76%',
    lampY: '32%',
    accentHexDark: '#60A5FA',
    accentHexLight: '#1D4ED8',
    icon: Moon,
  },
];

const CHORD_FREQUENCIES: Record<LandingEnergyWindowId, readonly [number, number]> = {
  early_morning: [174.61, 261.63],
  afternoon: [164.81, 246.94],
  late_night: [110.0, 164.81],
};

const INITIAL_TASKS: FolioTaskItem[] = [
  { id: 't1', text: 'Ship onboarding v1 release', done: false },
  { id: 't2', text: 'Upper body hypertrophy · 45 min', done: false },
  { id: 't3', text: 'Reply to early beta users', done: false },
];

const INITIAL_LATER = [
  'Refactor billing webhook logs',
  'Restock creatine & electrolytes',
  'Outline Sunday build log',
  'Review Q2 runway sheet',
];

const LAYER_META: ReadonlyArray<{ id: FolioLayerId; label: string; caption: string }> = [
  { id: 'today', label: 'Today', caption: 'Check off items or add your own task directly on the page.' },
  { id: 'rhythm', label: 'Rhythm', caption: 'Start a live 25-minute focus block without switching apps.' },
  { id: 'later', label: 'Later', caption: 'Click any parked item to promote it straight into Today.' },
  {
    id: 'compare',
    label: 'Compare',
    caption: 'FORMA Pro ($6.49/mo) replaces $64/mo of Notion, Motion, and TickTick.',
  },
];

const COPY_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    y: direction >= 0 ? 18 : -18,
  }),
  center: {
    opacity: 1,
    y: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    y: direction >= 0 ? -14 : 14,
  }),
};

export function PublicLanding({
  isAuthenticated,
  isDark,
  onToggleTheme,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
  onEnterOnboardingInterview,
  billingConfig,
  onInstantUpgrade,
  upgradingPlanId,
}: PublicLandingProps) {
  useDocumentScrollLock(true);
  const reduced = Boolean(useReducedMotion());

  const cohort = billingConfig?.cohort ?? computeFoundingCohortSnapshot();
  const cohortDeadlineLabel = formatCohortDeadlineShort(cohort.deadlineIso);
  const cohortStatusLine = cohort.isOpen
    ? `${cohort.batchLabel} · ${cohort.remainingSeats}/${cohort.maxSeats} seats left${cohortDeadlineLabel ? ` · ends ${cohortDeadlineLabel}` : ''} · $${cohort.activeProMonthlyUsd}/mo locked`
    : `${cohort.batchLabel} closed · Standard Pro $${cohort.activeProMonthlyUsd}/mo`;

  const initialSeed = useMemo(() => readLandingSeed(), []);
  const [selectedPullId, setSelectedPullId] = useState<LandingPullId>(
    initialSeed?.primaryPull ?? 'overwhelm'
  );
  const [selectedEnergyId, setSelectedEnergyId] = useState<LandingEnergyWindowId>(
    initialSeed?.energyWindow ?? 'late_night'
  );
  const [screenIndex, setScreenIndex] = useState<number>(0);
  const [direction, setDirection] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [launchingCta, setLaunchingCta] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [plansInterval, setPlansInterval] = useState<BillingInterval>('yearly');
  const [pendingAction, setPendingAction] = useState<'build' | 'preview' | null>(null);
  const { isInstalled } = usePWAInstall();
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });
  const [activeLayer, setActiveLayer] = useState<FolioLayerId>('today');
  const [customTaskText, setCustomTaskText] = useState<string>(
    () => initialSeed?.customTaskText ?? ''
  );
  const [tasks, setTasks] = useState<FolioTaskItem[]>(() =>
    initialSeed?.customTaskText
      ? [
          { id: 'custom-seed', text: initialSeed.customTaskText, done: false },
          ...INITIAL_TASKS.slice(0, 2),
        ]
      : INITIAL_TASKS
  );
  const [laterItems, setLaterItems] = useState<string[]>(INITIAL_LATER);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const droneGainRef = useRef<GainNode | null>(null);
  const oscARef = useRef<OscillatorNode | null>(null);
  const oscBRef = useRef<OscillatorNode | null>(null);
  const wheelLockRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const editorialStageRef = useRef<HTMLDivElement | null>(null);

  const act = screenIndex as FolioAct;
  const currentScreen = SCREENS[screenIndex];
  const activePull =
    PULL_CHOICES.find((p) => p.id === selectedPullId) ?? PULL_CHOICES[0];
  const activeEnergy =
    ENERGY_CHOICES.find((e) => e.id === selectedEnergyId) ?? ENERGY_CHOICES[2];
  const liveBriefing = useMemo(
    () => buildLandingBriefingPreview(activePull.id, activeEnergy.id, tasks[0]?.text),
    [activePull.id, activeEnergy.id, tasks]
  );

  useEffect(() => {
    if (reduced || screenIndex < 0) return;
    return runActStageEntrance(editorialStageRef.current);
  }, [screenIndex, reduced]);

  // Tactile subtle pointer tilt on the 3D folio
  useEffect(() => {
    if (reduced) return;
    let rafId: number | null = null;
    const onMove = (e: PointerEvent) => {
      if (window.innerWidth === 0 || window.innerHeight === 0) return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setPointerOffset({ x: nx, y: ny });
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [reduced]);

  const triggerClick = useCallback(() => {
    if (soundEnabled) playTactileClick();
  }, [soundEnabled]);

  // Subtle synthesized paper-rustle foley played gently when flipping the folio (sound on only)
  const triggerPageFlip = useCallback(() => {
    if (!soundEnabled) return;
    try {
      const ctx = audioCtxRef.current;
      if (!ctx || ctx.state !== 'running') {
        playTactileClick();
        return;
      }
      const duration = 0.095;
      const sampleCount = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        const env = Math.sin((i / sampleCount) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.22;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(620, ctx.currentTime + duration);
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.value = 0.085;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      playTactileClick();
    }
  }, [soundEnabled]);

  const goToScreen = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(SCREENS.length - 1, nextIndex));
      if (clamped === screenIndex) return;
      triggerPageFlip();
      setDirection(clamped > screenIndex ? 1 : -1);
      setScreenIndex(clamped);
    },
    [screenIndex, triggerPageFlip]
  );

  const handleNext = useCallback(() => {
    goToScreen(screenIndex + 1);
  }, [goToScreen, screenIndex]);

  const handleBack = useCallback(() => {
    goToScreen(screenIndex - 1);
  }, [goToScreen, screenIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && plansOpen) {
        e.preventDefault();
        setPlansOpen(false);
        return;
      }
      if (plansOpen || pendingAction !== null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInteractive = tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA';

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        goToScreen(screenIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        goToScreen(screenIndex - 1);
      } else if (e.key === ' ' && !isInteractive) {
        e.preventDefault();
        goToScreen(screenIndex + 1);
      } else if (screenIndex === 1 && ['1', '2', '3', '4'].includes(e.key)) {
        const picked = PULL_CHOICES[Number(e.key) - 1];
        if (picked) {
          triggerClick();
          setSelectedPullId(picked.id);
          writeLandingSeed({ primaryPull: picked.id, bottleneck: picked.bottleneck });
        }
      } else if (screenIndex === 3 && ['1', '2', '3'].includes(e.key)) {
        const picked = ENERGY_CHOICES[Number(e.key) - 1];
        if (picked) {
          triggerClick();
          setSelectedEnergyId(picked.id);
          writeLandingSeed({ energyWindow: picked.id });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenIndex, goToScreen, triggerClick, plansOpen, pendingAction]);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (plansOpen || pendingAction !== null) return;
      const now = Date.now();
      if (now < wheelLockRef.current) return;
      const dominant = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(dominant) < 26) return;
      wheelLockRef.current = now + 460;
      if (dominant > 0) {
        goToScreen(screenIndex + 1);
      } else {
        goToScreen(screenIndex - 1);
      }
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
  }, [screenIndex, goToScreen, plansOpen, pendingAction]);

  const toggleSound = useCallback(() => {
    if (!soundEnabled) {
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        const ctx = audioCtxRef.current ?? new AudioCtor();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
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
        droneGainRef.current.gain.setTargetAtTime(0.025, ctx.currentTime, 0.35);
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
        // Ignore audio teardown edge cases.
      }
    };
  }, []);

  const handleSelectPull = useCallback(
    (choice: PullChoice) => {
      triggerClick();
      setSelectedPullId(choice.id);
      writeLandingSeed({
        primaryPull: choice.id,
        bottleneck: choice.bottleneck,
      });
    },
    [triggerClick]
  );

  const handleSelectEnergy = useCallback(
    (choice: EnergyChoice) => {
      triggerClick();
      setSelectedEnergyId(choice.id);
      writeLandingSeed({ energyWindow: choice.id });
    },
    [triggerClick]
  );

  const handleSelectEnergyId = useCallback(
    (id: LandingEnergyWindowId) => {
      setSelectedEnergyId(id);
      writeLandingSeed({ energyWindow: id });
    },
    []
  );

  const handleToggleTask = useCallback((id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }, []);

  const handleAddTask = useCallback((text: string) => {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    setCustomTaskText(clean);
    writeLandingSeed({ customTaskText: clean });
    setTasks((prev) => [
      { id: `custom-${Date.now()}`, text: clean, done: false },
      ...prev.filter((t) => t.text !== clean).slice(0, 2),
    ]);
  }, []);

  const handlePromoteLater = useCallback((item: string) => {
    setLaterItems((prev) => prev.filter((x) => x !== item));
    setTasks((prev) => [
      { id: `promoted-${Date.now()}`, text: item, done: false },
      ...prev.slice(0, 2),
    ]);
    setActiveLayer('today');
  }, []);

  const persistCurrentSeed = useCallback(() => {
    writeLandingSeed({
      primaryPull: activePull.id,
      bottleneck: activePull.bottleneck,
      energyWindow: activeEnergy.id,
      ...(customTaskText ? { customTaskText } : {}),
    });
  }, [activePull, activeEnergy, customTaskText]);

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
    [
      launchingCta,
      isAuthenticated,
      onEnterWorkspace,
      onEnterOnboardingInterview,
      onEnterPreview,
    ]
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

  const handleSkip = useCallback(() => {
    triggerClick();
    if (isAuthenticated) {
      onEnterWorkspace();
    } else {
      onOpenAuth();
    }
  }, [triggerClick, isAuthenticated, onEnterWorkspace, onOpenAuth]);

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  }, []);

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      const t = e.changedTouches[0];
      if (!start || !t) return;
      const dx = start.x - t.clientX;
      const dy = start.y - t.clientY;
      const dominant = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      if (Math.abs(dominant) < 48) return;
      if (dominant > 0) {
        goToScreen(screenIndex + 1);
      } else {
        goToScreen(screenIndex - 1);
      }
    },
    [goToScreen, screenIndex]
  );

  const progressPct = ((screenIndex + 1) / SCREENS.length) * 100;
  const accentHex = isDark ? activeEnergy.accentHexDark : activeEnergy.accentHexLight;

  // Dual-theme architectural neutrals synchronized with workspace tokens
  const stageBg = isDark ? 'bg-[#060607] text-[#F5F5F3]' : 'bg-[#ECECE8] text-[#0B0B0C]';
  const railClass = isDark
    ? 'border-white/10 bg-[#060607]/75 text-[#F5F5F3]'
    : 'border-black/9 bg-[#ECECE8]/78 text-[#0B0B0C]';
  const headingClass = isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]';
  const bodyClass = isDark ? 'text-[#C4C4CC]' : 'text-[#343439]';
  const metaClass = isDark ? 'text-[#92929D]' : 'text-[#595960]';
  const primaryBtnClass =
    'bg-accent text-accent-ink hover:bg-accent-hover forma-cta-glow';
  const secondaryBtnClass = isDark
    ? 'border-white/18 text-[#F5F5F3] hover:bg-white/8 hover:border-white/32'
    : 'border-black/18 text-[#0B0B0C] hover:bg-black/6 hover:border-black/32';
  const choiceIdleClass = isDark
    ? 'border-white/10 bg-[#111113]/85 text-[#F5F5F3] hover:border-white/24 hover:bg-[#17171A]'
    : 'border-black/10 bg-white/85 text-[#0B0B0C] hover:border-black/24 hover:bg-white';
  const choiceActiveClass =
    'border-[var(--forma-cobalt-border)] bg-[var(--forma-chart-cobalt-soft)] text-ink';

  return (
    <MotionConfig reducedMotion="user">
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className={cn(
          'fixed inset-0 overflow-hidden flex flex-col transition-colors duration-500',
          stageBg
        )}
      >
        {/* Ambient drifting cobalt & emerald fields matching Membership & Today */}
        <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <div
            className="absolute -top-[18%] -left-[10%] w-[52vw] h-[52vw] max-w-[740px] max-h-[740px] rounded-full blur-[110px] forma-stage-drift-a"
            style={{
              background:
                'radial-gradient(circle, var(--forma-chart-cobalt-halo) 0%, transparent 68%)',
            }}
          />
          <div
            className="absolute -bottom-[20%] -right-[10%] w-[50vw] h-[50vw] max-w-[720px] max-h-[720px] rounded-full blur-[115px] forma-stage-drift-b"
            style={{
              background:
                'radial-gradient(circle, var(--forma-chart-emerald-halo) 0%, transparent 68%)',
            }}
          />
          <div
            className="absolute inset-0 transition-all duration-1000 ease-out"
            style={{
              background: isDark
                ? `radial-gradient(58% 54% at ${activeEnergy.lampX} ${activeEnergy.lampY}, color-mix(in srgb, ${accentHex} 14%, transparent) 0%, transparent 68%)`
                : `radial-gradient(60% 56% at ${activeEnergy.lampX} ${activeEnergy.lampY}, color-mix(in srgb, ${accentHex} 10%, transparent) 0%, transparent 72%)`,
            }}
          />
        </div>

        {/* Hairline slide progress indicator */}
        <div
          aria-hidden="true"
          className={cn(
            'fixed top-0 left-0 right-0 h-[2px] z-50 pointer-events-none',
            isDark ? 'bg-white/8' : 'bg-black/8'
          )}
        >
          <motion.div
            className="h-full origin-left"
            style={{ backgroundColor: accentHex }}
            initial={false}
            animate={{ scaleX: progressPct / 100 }}
            transition={{ duration: 0.45, ease: MOTION_EASE }}
          />
        </div>

        {/* Minimalist single-row architectural header rail */}
        <header
          className={cn(
            'relative z-40 h-16 px-5 sm:px-8 lg:px-10 shrink-0 flex items-center justify-between gap-4 border-b backdrop-blur-md transition-colors duration-300',
            railClass
          )}
        >
          <button
            type="button"
            onClick={() => goToScreen(0)}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-offset-4"
          >
            <FormaMark className="w-[18px] h-[18px]" />
            <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.22em]">
              FORMA
            </span>
            <span className={cn('hidden sm:inline font-mono text-[10px] tracking-[0.12em] uppercase opacity-70', metaClass)}>
              by Amstreem
            </span>
          </button>

          <div className={cn('hidden sm:flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] tabular-nums', metaClass)}>
            <span className={cn('font-medium', headingClass)}>{currentScreen.index}</span>
            <span aria-hidden="true">/</span>
            <span>0{SCREENS.length}</span>
            <span aria-hidden="true" className="mx-1 opacity-40">
              ·
            </span>
            <span>{currentScreen.label}</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerClick();
                setPlansOpen(true);
              }}
              className={cn(
                'h-9 px-3 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                isDark
                  ? 'text-white/80 hover:text-white hover:bg-white/10'
                  : 'text-black/80 hover:text-black hover:bg-black/8'
              )}
            >
              Plans
            </button>
            <button
              type="button"
              onClick={() => {
                triggerClick();
                onToggleTheme();
              }}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className={cn(
                'h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer',
                isDark
                  ? 'text-white/75 hover:text-white hover:bg-white/10'
                  : 'text-black/75 hover:text-black hover:bg-black/8'
              )}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className={cn(
                'h-9 px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer',
                isDark
                  ? 'text-white/85 hover:bg-white/10'
                  : 'text-black/85 hover:bg-black/8'
              )}
            >
              {isAuthenticated ? 'Workspace' : 'Sign in'}
            </button>
          </div>
        </header>

        {/* Continuous 2-zone stage: Editorial copy left + persistent animated 3D Folio right */}
        <main className="relative z-10 flex-1 min-h-0 flex items-center px-5 sm:px-8 lg:px-14 py-3 sm:py-4 overflow-y-auto lg:overflow-hidden forma-scroll">
          <div className="w-full max-w-6xl mx-auto grid lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-10 items-center my-auto">
            {/* Editorial Copy & Controls */}
            <div ref={editorialStageRef} className="lg:col-span-5 order-2 lg:order-1 min-h-[190px] sm:min-h-[260px] flex flex-col justify-center">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={currentScreen.id}
                  custom={direction}
                  variants={COPY_VARIANTS}
                  initial={reduced ? false : 'enter'}
                  animate="center"
                  exit={reduced ? { opacity: 0 } : 'exit'}
                  transition={reduced ? { duration: 0.01 } : { duration: 0.36, ease: MOTION_EASE }}
                  className="space-y-5"
                >
                  {currentScreen.id === 'cover' && (
                    <>
                      <p
                        data-folio-stagger=""
                        className={cn('font-mono text-[11px] uppercase tracking-[0.16em] tabular-nums', metaClass)}
                      >
                        {cohortStatusLine}
                      </p>
                      <h1
                        data-folio-stagger=""
                        className={cn(
                          'font-display font-semibold tracking-[-0.04em] leading-[1.04] text-balance',
                          headingClass
                        )}
                        style={{ fontSize: 'clamp(1.95rem, 3.7vw, 3.2rem)' }}
                      >
                        Stop restarting and ship daily.
                      </h1>
                      <p data-folio-stagger="" className={cn('text-sm sm:text-base leading-relaxed max-w-md', bodyClass)}>
                        1 Big Move in 3 minutes. Zero-guilt recovery. Live 30-day Consistency Ratio.
                        Built for aspiring builders and solo freelancers tired of managing Notion templates instead of finishing work.
                      </p>
                      <div data-folio-stagger="" className="pt-1 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleNext}
                          className={cn(
                            'min-h-[46px] px-6 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
                            primaryBtnClass
                          )}
                        >
                          <span>Open the folio</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleBuildRhythm}
                          disabled={launchingCta}
                          className={cn(
                            'min-h-[46px] px-5 rounded-full text-sm font-medium border transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                            secondaryBtnClass
                          )}
                        >
                          Start 7-day free trial
                        </button>
                        {onInstantUpgrade && (
                          <button
                            type="button"
                            disabled={upgradingPlanId !== null && upgradingPlanId !== undefined}
                            onClick={() => {
                              triggerClick();
                              onInstantUpgrade({ planId: 'pro', interval: 'monthly' });
                            }}
                            className={cn(
                              'text-xs font-mono underline underline-offset-4 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap',
                              metaClass,
                              isDark ? 'hover:text-white' : 'hover:text-black'
                            )}
                          >
                            {upgradingPlanId === 'pro'
                              ? 'Opening checkout...'
                              : `Instant Pro · $${cohort.activeProMonthlyUsd}/mo`}
                          </button>
                        )}
                      </div>
                      <p data-folio-stagger="" className={cn('font-mono text-[10px] tracking-[0.04em]', metaClass)}>
                        7-Day Cardless Pro Trial · Zero Auto-Charges · Replaces ${OLD_STACK_TOTAL_MONTHLY_USD}/mo across Notion, Motion, TickTick &amp; CRM
                      </p>
                    </>
                  )}

                  {currentScreen.id === 'focus' && (
                    <>
                      <p data-folio-stagger="" className={cn('font-mono text-[11px] uppercase tracking-[0.18em]', metaClass)}>
                        Aspiring builders &amp; freelancers
                      </p>
                      <h2
                        data-folio-stagger=""
                        className={cn(
                          'font-display text-2xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance',
                          headingClass
                        )}
                      >
                        What keeps pulling you off track right now?
                      </h2>
                      <div data-folio-stagger="" className="grid grid-cols-2 gap-2 sm:gap-2.5">
                        {PULL_CHOICES.map((choice, idx) => {
                          const active = choice.id === selectedPullId;
                          return (
                            <button
                              key={choice.id}
                              type="button"
                              onClick={() => handleSelectPull(choice)}
                              aria-pressed={active}
                              className={cn(
                                'rounded-xl p-3 sm:p-3.5 border text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[72px] sm:min-h-[82px]',
                                active ? choiceActiveClass : choiceIdleClass
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className={cn('font-mono text-[10px] tabular-nums', metaClass)}>
                                  0{idx + 1}
                                </span>
                                {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentHex }} />}
                              </div>
                              <p className="font-display text-sm font-medium tracking-[-0.015em] mt-2 leading-snug">
                                {choice.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                      <p data-folio-stagger="" className={cn('text-xs leading-relaxed max-w-md', bodyClass)}>
                        Built for two modes: starting your first build with steady daily execution, or running clients, cashflow &amp; life solo—without restarting every Monday.
                      </p>
                      <p data-folio-stagger="" className={cn('font-mono text-[11px] truncate', metaClass)}>
                        Morning Briefing: <span className={headingClass}>{liveBriefing.bigMove}</span>
                      </p>
                      <div data-folio-stagger="" className="pt-1">
                        <button
                          type="button"
                          onClick={handleNext}
                          className={cn(
                            'min-h-[46px] px-6 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
                            primaryBtnClass
                          )}
                        >
                          <span>Lift the layers</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}

                  {currentScreen.id === 'layers' && (
                    <>
                      <p className={cn('font-mono text-[11px] uppercase tracking-[0.18em]', metaClass)}>
                        Connect. Execute. Evolve. · {activePull.shortLabel}
                      </p>
                      <h2
                        className={cn(
                          'font-display text-2xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance',
                          headingClass
                        )}
                      >
                        {activePull.payoffTitle}
                      </h2>
                      <p className={cn('text-sm sm:text-base leading-relaxed max-w-md', bodyClass)}>
                        {LAYER_META.find((l) => l.id === activeLayer)?.caption ?? activePull.subtitle}
                      </p>
                      {/* Clean interactive layer selector syncing directly with the 3D folio stack */}
                      <div
                        className={cn(
                          'inline-flex items-center gap-1 p-1 rounded-full border',
                          isDark ? 'border-white/12 bg-white/[0.03]' : 'border-black/12 bg-black/[0.03]'
                        )}
                      >
                        {LAYER_META.map((layer) => {
                          const active = activeLayer === layer.id;
                          return (
                            <button
                              key={layer.id}
                              type="button"
                              onClick={() => {
                                triggerClick();
                                setActiveLayer(layer.id);
                              }}
                              className={cn(
                                'px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                                active
                                  ? 'bg-accent text-accent-ink forma-cta-glow'
                                  : isDark
                                  ? 'text-white/65 hover:text-white'
                                  : 'text-black/65 hover:text-black'
                              )}
                            >
                              {layer.label}
                            </button>
                          );
                        })}
                      </div>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={handleNext}
                          className={cn(
                            'min-h-[46px] px-6 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
                            primaryBtnClass
                          )}
                        >
                          <span>Set your daylight</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}

                  {currentScreen.id === 'rhythm' && (
                    <>
                      <p data-folio-stagger="" className={cn('font-mono text-[11px] uppercase tracking-[0.18em]', metaClass)}>
                        One system. Zero guilt. Total control.
                      </p>
                      <h2
                        data-folio-stagger=""
                        className={cn(
                          'font-display text-2xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance',
                          headingClass
                        )}
                      >
                        When do you execute at your best?
                      </h2>
                      <div data-folio-stagger="" className="space-y-2">
                        {ENERGY_CHOICES.map((choice) => {
                          const Icon = choice.icon;
                          const active = choice.id === selectedEnergyId;
                          return (
                            <button
                              key={choice.id}
                              type="button"
                              onClick={() => handleSelectEnergy(choice)}
                              aria-pressed={active}
                              className={cn(
                                'w-full rounded-xl px-4 py-3 border text-left transition-colors cursor-pointer flex items-center justify-between gap-3',
                                active ? choiceActiveClass : choiceIdleClass
                              )}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <Icon className="w-4 h-4 shrink-0" style={active ? { color: accentHex } : undefined} />
                                <div className="min-w-0">
                                  <p className="font-display text-sm font-medium truncate">
                                    {choice.label}
                                  </p>
                                  <p className={cn('text-xs truncate', metaClass)}>
                                    {choice.subtitle}
                                  </p>
                                </div>
                              </div>
                              <span className={cn('font-mono text-xs tabular-nums shrink-0', metaClass)}>
                                {choice.clock}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p data-folio-stagger="" className={cn('font-mono text-[11px] leading-relaxed', metaClass)}>
                        Amateurs rely on motivation. Builders run on FORMA. Consistency Ratio protects long-term discipline even after an off day.
                      </p>
                      <div data-folio-stagger="" className="pt-1">
                        <button
                          type="button"
                          onClick={handleNext}
                          className={cn(
                            'min-h-[46px] px-6 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
                            primaryBtnClass
                          )}
                        >
                          <span>Continue</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}

                  {currentScreen.id === 'enter' && (
                    <>
                      <p data-folio-stagger="" className={cn('font-mono text-[11px] uppercase tracking-[0.18em] tabular-nums', metaClass)}>
                        {activePull.shortLabel} · {activeEnergy.label} · {cohort.isOpen ? `${cohort.remainingSeats} cohort seats left` : `Pro $${cohort.activeProMonthlyUsd}/mo`}
                      </p>
                      <h2
                        data-folio-stagger=""
                        className={cn(
                          'font-display font-semibold tracking-[-0.04em] leading-[1.04] text-balance',
                          headingClass
                        )}
                        style={{ fontSize: 'clamp(1.95rem, 3.8vw, 3.25rem)' }}
                      >
                        Amateurs rely on motivation. Builders run on FORMA.
                      </h2>
                      <p data-folio-stagger="" className={cn('text-sm sm:text-base leading-relaxed max-w-md', bodyClass)}>
                        Replace $64/mo of fragmented apps. Free forever, $6.49/mo Pro, or $14.09/mo Operator—with Auto-Recalibrate, Focus Shield, AI Chief of Staff, and 90-day forecasts.
                      </p>
                      {customTaskText && (
                        <p data-folio-stagger="" className={cn('font-mono text-[11px] truncate max-w-md', metaClass)}>
                          First move ready: <span className={headingClass}>{customTaskText}</span>
                        </p>
                      )}
                      <div data-folio-stagger="" className="pt-2 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleBuildRhythm}
                          disabled={launchingCta}
                          className={cn(
                            'min-h-[48px] px-7 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                            primaryBtnClass
                          )}
                        >
                          <span>Start 7-day free trial</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        {onInstantUpgrade && (
                          <button
                            type="button"
                            disabled={upgradingPlanId !== null && upgradingPlanId !== undefined}
                            onClick={() => {
                              triggerClick();
                              onInstantUpgrade({ planId: 'pro', interval: 'monthly' });
                            }}
                            className={cn(
                              'min-h-[48px] px-5 rounded-full text-sm font-medium border transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                              secondaryBtnClass
                            )}
                          >
                            {upgradingPlanId === 'pro'
                              ? 'Opening checkout...'
                              : `Instant Pro · $${cohort.activeProMonthlyUsd}/mo`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleTryPreview}
                          className={cn(
                            'text-xs font-mono underline underline-offset-4 cursor-pointer transition-colors whitespace-nowrap',
                            metaClass,
                            isDark ? 'hover:text-white' : 'hover:text-black'
                          )}
                        >
                          Try live preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerClick();
                            setPlansOpen(true);
                          }}
                          className={cn(
                            'text-xs font-mono underline underline-offset-4 cursor-pointer transition-colors whitespace-nowrap',
                            metaClass,
                            isDark ? 'hover:text-white' : 'hover:text-black'
                          )}
                        >
                          Compare Free · Pro · Operator
                        </button>
                      </div>
                      <p data-folio-stagger="" className={cn('font-mono text-[10px] tracking-[0.03em]', metaClass)}>
                        7-Day Cardless Pro Trial · Zero Auto-Charges · 30-Day Money-Back Guarantee on Annual Plans.
                      </p>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Persistent Animated 3D Folio Hero Stage */}
            <div className="lg:col-span-7 order-1 lg:order-2 flex items-center justify-center">
              <FolioStage
                act={act}
                isDark={isDark}
                pull={activePull}
                energy={activeEnergy}
                activeLayer={activeLayer}
                onSelectLayer={setActiveLayer}
                onSelectEnergyId={handleSelectEnergyId}
                tasks={tasks}
                onToggleTask={handleToggleTask}
                onAddTask={handleAddTask}
                laterItems={laterItems}
                onPromoteLater={handlePromoteLater}
                pointerOffset={pointerOffset}
                onClickSound={triggerClick}
                onAdvance={act === 0 ? handleNext : undefined}
                proMonthlyUsd={cohort.activeProMonthlyUsd}
              />
            </div>
          </div>
        </main>

        {/* Minimalist bottom navigation rail */}
        <footer
          className={cn(
            'relative z-40 h-14 sm:h-16 px-4 sm:px-8 lg:px-10 pb-[env(safe-area-inset-bottom)] shrink-0 flex items-center justify-between gap-3 border-t backdrop-blur-md transition-colors duration-300',
            railClass
          )}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              disabled={screenIndex === 0}
              aria-label="Previous screen"
              className={cn(
                'min-h-[40px] px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer',
                isDark ? 'text-white/80 hover:text-white' : 'text-black/80 hover:text-black'
              )}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div role="tablist" aria-label="Landing screens" className="flex items-center gap-1.5">
              {SCREENS.map((screen, idx) => {
                const active = idx === screenIndex;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Screen ${screen.index}: ${screen.label}`}
                    onClick={() => goToScreen(idx)}
                    className="h-9 px-1 flex items-center justify-center cursor-pointer group"
                  >
                    <span
                      className={cn(
                        'block h-1.5 rounded-full transition-all duration-300 ease-out',
                        active
                          ? 'w-7'
                          : isDark
                          ? 'w-1.5 bg-white/28 group-hover:bg-white/60'
                          : 'w-1.5 bg-black/26 group-hover:bg-black/58'
                      )}
                      style={active ? { backgroundColor: accentHex } : undefined}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute ambient sound' : 'Enable ambient sound'}
              aria-pressed={soundEnabled}
              className={cn(
                'h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer',
                isDark
                  ? 'text-white/75 hover:text-white hover:bg-white/10'
                  : 'text-black/75 hover:text-black hover:bg-black/8'
              )}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {screenIndex < SCREENS.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className={cn(
                  'min-h-[38px] px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                  primaryBtnClass
                )}
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBuildRhythm}
                disabled={launchingCta}
                className={cn(
                  'min-h-[38px] px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                  primaryBtnClass
                )}
              >
                <span>Enter</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </footer>

        <AddToHomeScreenModal
          open={pendingAction !== null}
          isDark={isDark}
          onContinue={handleCompleteInstallGuide}
        />

        {plansOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="FORMA Plans and Pricing"
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-black/55 backdrop-blur-sm"
            onClick={() => setPlansOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[92svh] overflow-y-auto forma-scroll rounded-[28px] border border-rule-strong bg-surface text-ink p-5 sm:p-8 shadow-2xl"
              style={{ backgroundImage: 'var(--forma-hero-ambient)' }}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className={cn('font-mono text-[11px] uppercase tracking-[0.16em] tabular-nums', metaClass)}>
                    {cohortStatusLine}
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                    Four apps replaced. One calm command center.
                  </h2>
                  <p className={cn('mt-1.5 text-xs sm:text-sm leading-relaxed', bodyClass)}>
                    Replace ${OLD_STACK_TOTAL_MONTHLY_USD}/mo of scattered apps for ${cohort.activeProMonthlyUsd}/mo on Pro (${cohort.activeProYearlyUsd}/yr).
                    {cohort.isOpen
                      ? ` Founding rate locks forever before shifting to $${cohort.postCohortProMonthlyUsd}/mo${cohortDeadlineLabel ? ` on ${cohortDeadlineLabel}` : ''}.`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlansOpen(false)}
                  aria-label="Close plans"
                  className={cn(
                    'h-9 w-9 rounded-lg border border-rule inline-flex items-center justify-center shrink-0 cursor-pointer',
                    isDark ? 'hover:bg-white/10 text-white/80' : 'hover:bg-black/8 text-black/80'
                  )}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Interval Switcher + Legacy Stack Contrast */}
              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rule bg-canvas/85 px-4 py-3 text-xs">
                <div className="inline-grid grid-cols-2 rounded-xl border border-rule bg-surface p-1 self-start sm:self-auto shrink-0">
                  {(['monthly', 'yearly'] as const).map((opt) => {
                    const active = plansInterval === opt;
                    const proSave = calculateYearlySavingsPercent(
                      cohort.activeProMonthlyUsd,
                      cohort.activeProYearlyUsd
                    );
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          triggerClick();
                          setPlansInterval(opt);
                        }}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums',
                          active ? 'bg-accent text-accent-ink forma-cta-glow' : 'text-ink-muted hover:text-ink'
                        )}
                      >
                        {opt === 'monthly' ? 'Monthly' : `Annual · Save ${proSave}%`}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  {OLD_STACK_COST_ITEMS.map((item) => (
                    <span key={item.tool} className="font-mono text-[11px] line-through opacity-70 text-ink-secondary">
                      {item.tool} ${item.monthlyUsd}
                    </span>
                  ))}
                  <span
                    className="font-mono text-[11px] font-semibold tabular-nums"
                    style={{ color: 'var(--forma-chart-emerald)' }}
                  >
                    ${OLD_STACK_TOTAL_MONTHLY_USD}/mo → ${cohort.activeProMonthlyUsd}/mo
                  </span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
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
                        'rounded-2xl border p-5 flex flex-col justify-between gap-4 bg-canvas/75',
                        isPro
                          ? 'border-[var(--forma-cobalt-border)]'
                          : isOperator
                          ? 'border-[var(--forma-emerald-border)]'
                          : 'border-rule'
                      )}
                      style={
                        isPro
                          ? { boxShadow: '0 0 28px -14px var(--forma-chart-cobalt-halo)' }
                          : isOperator
                          ? { boxShadow: '0 0 28px -14px var(--forma-chart-emerald-halo)' }
                          : undefined
                      }
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-lg font-semibold">{plan.name}</h3>
                          {plan.badge && (
                            <span
                              className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold shrink-0"
                              style={{
                                color: isOperator
                                  ? 'var(--forma-chart-emerald)'
                                  : 'var(--forma-chart-cobalt)',
                              }}
                            >
                              {plan.badge}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-baseline justify-between gap-2">
                          <span
                            className="font-display text-3xl font-semibold tabular-nums leading-none"
                            style={
                              isPro
                                ? { color: 'var(--forma-chart-cobalt)' }
                                : isOperator
                                ? { color: 'var(--forma-chart-emerald)' }
                                : undefined
                            }
                          >
                            {isFree
                              ? '$0'
                              : `$${activeUsd}/${plansInterval === 'yearly' ? 'yr' : 'mo'}`}
                          </span>
                          {!isFree && (
                            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                              {dailyLabel}
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{plan.tagline}</p>
                        <ul className="mt-3 space-y-1.5 pt-3 border-t border-rule">
                          {plan.features.map((feat) => (
                            <li key={feat.label} className="flex items-start gap-2 text-xs text-ink-secondary">
                              <Check
                                className="w-3.5 h-3.5 mt-0.5 shrink-0"
                                style={{
                                  color: isOperator
                                    ? 'var(--forma-chart-emerald)'
                                    : 'var(--forma-chart-cobalt)',
                                }}
                              />
                              <span>{feat.label}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2">
                        {isFree ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPlansOpen(false);
                              handleBuildRhythm();
                            }}
                            className={cn(
                              'w-full min-h-[40px] px-4 rounded-xl border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap',
                              secondaryBtnClass
                            )}
                          >
                            Start on Free ($0)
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
                                setPlansOpen(false);
                                onOpenAuth();
                              }
                            }}
                            className={cn(
                              'w-full min-h-[40px] px-4 rounded-xl text-xs font-medium cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap',
                              isPro
                                ? 'bg-accent text-accent-ink forma-cta-glow hover:bg-accent-hover'
                                : cn(secondaryBtnClass, 'border border-[var(--forma-emerald-border)]')
                            )}
                          >
                            {upgradingPlanId === plan.id
                              ? 'Opening checkout...'
                              : `Choose ${plan.name} · $${activeUsd}${plansInterval === 'yearly' ? '/yr' : '/mo'}`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 rounded-2xl border border-rule overflow-hidden">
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
                        'flex items-center justify-between gap-3 px-4 py-2 text-xs',
                        idx !== PLAN_COMPARISON_ROWS.length - 1 && 'border-b border-rule'
                      )}
                    >
                      <span className={cn('truncate', bodyClass)}>{row.label}</span>
                      <span className={cn('shrink-0 font-mono text-[10px] font-medium', metaClass)}>
                        {tierLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 pb-1 flex flex-wrap items-center justify-between gap-2.5">
                <p className={cn('font-mono text-[11px]', metaClass)}>
                  7-day cardless Pro trial · Zero auto-charges · Cancel anytime · Full data export forever
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPlansOpen(false)}
                    className={cn(
                      'min-h-[40px] px-4 rounded-xl border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap',
                      secondaryBtnClass
                    )}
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
                    className="min-h-[40px] px-5 rounded-xl bg-accent text-accent-ink forma-cta-glow hover:bg-accent-hover text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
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
