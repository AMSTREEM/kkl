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
  calculateYearlySavingsPercent,
  FORMA_PLANS,
  PLAN_COMPARISON_ROWS,
} from '../core/billingPlans';
import { cn } from '../lib/utils';

export interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
  onEnterOnboardingInterview?: () => void;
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
    label: 'Too much in my head',
    shortLabel: 'Three-action cap',
    payoffTitle: 'Seven open loops narrow to three.',
    subtitle:
      'Keep only what deserves attention today. Everything else rests quietly in Later.',
  },
  {
    id: 'consistency',
    bottleneck: 'forgetting',
    label: 'Keeping habits going',
    shortLabel: 'Daily anchor cues',
    payoffTitle: 'Routines hold without streak pressure.',
    subtitle:
      'No red counters or restarting from zero. Pair small habits with moments you already keep.',
  },
  {
    id: 'work_life_blur',
    bottleneck: 'shifting_schedule',
    label: 'Work spilling into life',
    shortLabel: 'Protected close',
    payoffTitle: 'Clear boundaries that bend with the day.',
    subtitle:
      'Switch on Light Day when schedules shift so the evening still stays yours.',
  },
  {
    id: 'restart',
    bottleneck: 'low_energy',
    label: 'Coming back after off days',
    shortLabel: 'Quiet fresh start',
    payoffTitle: 'Return without facing a backlog.',
    subtitle:
      'Older tasks step aside quietly. Pick one realistic starting point and move forward.',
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
    accentHexDark: '#F5F5F3',
    accentHexLight: '#0B0B0C',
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
    accentHexDark: '#DCDCD8',
    accentHexLight: '#262629',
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
    accentHexDark: '#C4C4CC',
    accentHexLight: '#343439',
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
}: PublicLandingProps) {
  useDocumentScrollLock(true);
  const reduced = Boolean(useReducedMotion());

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

  const act = screenIndex as FolioAct;
  const currentScreen = SCREENS[screenIndex];
  const activePull =
    PULL_CHOICES.find((p) => p.id === selectedPullId) ?? PULL_CHOICES[0];
  const activeEnergy =
    ENERGY_CHOICES.find((e) => e.id === selectedEnergyId) ?? ENERGY_CHOICES[2];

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
  const primaryBtnClass = isDark
    ? 'bg-[#F5F5F3] text-[#08080A] hover:bg-[#DCDCD8]'
    : 'bg-[#0B0B0C] text-[#FFFFFF] hover:bg-[#262629]';
  const secondaryBtnClass = isDark
    ? 'border-white/18 text-[#F5F5F3] hover:bg-white/8 hover:border-white/32'
    : 'border-black/18 text-[#0B0B0C] hover:bg-black/6 hover:border-black/32';
  const choiceIdleClass = isDark
    ? 'border-white/10 bg-[#111113]/85 text-[#F5F5F3] hover:border-white/24 hover:bg-[#17171A]'
    : 'border-black/10 bg-white/85 text-[#0B0B0C] hover:border-black/24 hover:bg-white';
  const choiceActiveClass = isDark
    ? 'border-[#F5F5F3]/60 bg-[#212126] text-[#F5F5F3]'
    : 'border-[#0B0B0C]/65 bg-[#FFFFFF] text-[#0B0B0C] shadow-sm';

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
        {/* Single clean studio light pool shifting gently with chosen time of day */}
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none transition-all duration-1000 ease-out"
          style={{
            background: isDark
              ? `radial-gradient(58% 54% at ${activeEnergy.lampX} ${activeEnergy.lampY}, color-mix(in srgb, ${accentHex} 12%, transparent) 0%, transparent 68%)`
              : `radial-gradient(60% 56% at ${activeEnergy.lampX} ${activeEnergy.lampY}, color-mix(in srgb, ${accentHex} 9%, transparent) 0%, transparent 72%)`,
          }}
        />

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
            <div className="lg:col-span-5 order-2 lg:order-1 min-h-[190px] sm:min-h-[260px] flex flex-col justify-center">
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
                      <h1
                        className={cn(
                          'font-display font-semibold tracking-[-0.04em] leading-[1.03] text-balance',
                          headingClass
                        )}
                        style={{ fontSize: 'clamp(2.35rem, 4.5vw, 3.85rem)' }}
                      >
                        Build your life. Don’t just manage it.
                      </h1>
                      <p className={cn('text-sm sm:text-base leading-relaxed max-w-md', bodyClass)}>
                        Turn scattered ambitions across work, business, training, and personal
                        growth into structured, consistent progress—built for young builders and
                        independent professionals.
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-3">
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
                          Build your rhythm
                        </button>
                      </div>
                    </>
                  )}

                  {currentScreen.id === 'focus' && (
                    <>
                      <h2
                        className={cn(
                          'font-display text-2xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance',
                          headingClass
                        )}
                      >
                        What weighs on your day right now?
                      </h2>
                      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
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
                      <div className="pt-1">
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
                        {activePull.shortLabel}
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
                                  ? isDark
                                    ? 'bg-[#F5F5F3] text-[#08080A]'
                                    : 'bg-[#0B0B0C] text-[#FFFFFF]'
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
                      <h2
                        className={cn(
                          'font-display text-2xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance',
                          headingClass
                        )}
                      >
                        When do you think best?
                      </h2>
                      <div className="space-y-2">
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
                      <div className="pt-1">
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
                      <p className={cn('font-mono text-[11px] uppercase tracking-[0.18em] tabular-nums', metaClass)}>
                        {activePull.shortLabel} · {activeEnergy.label} · {activeEnergy.clock}
                      </p>
                      <h2
                        className={cn(
                          'font-display font-semibold tracking-[-0.04em] leading-[1.04] text-balance',
                          headingClass
                        )}
                        style={{ fontSize: 'clamp(2.15rem, 4.2vw, 3.6rem)' }}
                      >
                        Your folio is set and ready to open.
                      </h2>
                      <p className={cn('text-sm sm:text-base leading-relaxed max-w-md', bodyClass)}>
                        Your choices carry straight into setup — nothing to repeat.
                      </p>
                      {customTaskText && (
                        <p className={cn('font-mono text-[11px] truncate max-w-md', metaClass)}>
                          First task ready: <span className={headingClass}>{customTaskText}</span>
                        </p>
                      )}
                      <div className="pt-2 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleBuildRhythm}
                          disabled={launchingCta}
                          className={cn(
                            'min-h-[48px] px-7 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                            primaryBtnClass
                          )}
                        >
                          <span>Build your rhythm</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleTryPreview}
                          className={cn(
                            'min-h-[48px] px-5 rounded-full text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap',
                            secondaryBtnClass
                          )}
                        >
                          Try live preview
                        </button>
                      </div>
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
              className={cn(
                'w-full max-w-3xl max-h-[90svh] overflow-y-auto forma-scroll rounded-[28px] border p-5 sm:p-7 shadow-2xl',
                isDark
                  ? 'bg-[#0E0E10] border-white/15 text-[#F5F5F3]'
                  : 'bg-[#F8F8F6] border-black/15 text-[#0B0B0C]'
              )}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className={cn('font-mono text-[11px] uppercase tracking-[0.16em]', metaClass)}>
                    FORMA Membership
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                    Build your life. Don’t just manage it.
                  </h2>
                  <p className={cn('mt-1.5 text-xs sm:text-sm leading-relaxed', bodyClass)}>
                    Every new account starts with a 7-day Pro trial (no payment card required), then
                    keeps full workspace tools plus limited Personal AI on Free ($0) or stays Pro
                    ($2/mo or $19.99/yr) for all 8 Intelligence Engines, Google Calendar sync, and
                    background push briefings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlansOpen(false)}
                  aria-label="Close plans"
                  className={cn(
                    'h-9 w-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer',
                    isDark ? 'hover:bg-white/10 text-white/80' : 'hover:bg-black/8 text-black/80'
                  )}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {FORMA_PLANS.map((plan) => (
                  <div
                    key={plan.id}
                    className={cn(
                      'rounded-[22px] border p-4 sm:p-5 flex flex-col justify-between',
                      plan.id === 'pro'
                        ? isDark
                          ? 'border-white/30 bg-[#151518]'
                          : 'border-black/25 bg-white'
                        : isDark
                        ? 'border-white/10 bg-[#101012]'
                        : 'border-black/10 bg-white/70'
                    )}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-lg font-semibold">{plan.name}</h3>
                          {plan.badge && (
                            <span
                              className={cn(
                                'font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border',
                                isDark ? 'border-white/20 text-white/80' : 'border-black/20 text-black/80'
                              )}
                            >
                              {plan.badge}
                            </span>
                          )}
                        </div>
                        <span className="font-display text-xl font-semibold tabular-nums">
                          {plan.monthlyPriceUsd === 0
                            ? '$0'
                            : `$${plan.monthlyPriceUsd}/mo`}
                        </span>
                      </div>
                      {plan.yearlyPriceUsd > 0 && (
                        <p className={cn('font-mono text-[11px] mt-0.5 tabular-nums', metaClass)}>
                          or ${plan.yearlyPriceUsd}/year (save{' '}
                          {calculateYearlySavingsPercent(plan.monthlyPriceUsd, plan.yearlyPriceUsd)}%)
                        </p>
                      )}
                      <p className={cn('mt-1.5 text-xs leading-relaxed', bodyClass)}>{plan.tagline}</p>
                      <ul className="mt-3 space-y-1.5">
                        {plan.features.map((feat) => (
                          <li key={feat.label} className={cn('flex items-start gap-2 text-xs', bodyClass)}>
                            <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <span>{feat.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>

              <div
                className={cn(
                  'mt-4 rounded-2xl border overflow-hidden grid grid-cols-1 md:grid-cols-2',
                  isDark ? 'border-white/10' : 'border-black/10'
                )}
              >
                {PLAN_COMPARISON_ROWS.map((row, idx) => (
                  <div
                    key={row.label}
                    className={cn(
                      'flex items-center justify-between gap-3 px-4 py-2 text-xs border-b',
                      isDark ? 'border-white/10' : 'border-black/10',
                      idx % 2 === 0 && (isDark ? 'md:border-r md:border-white/10' : 'md:border-r md:border-black/10'),
                      idx >= PLAN_COMPARISON_ROWS.length - 2 && 'md:border-b-0',
                      idx === PLAN_COMPARISON_ROWS.length - 1 && 'border-b-0'
                    )}
                  >
                    <span className={cn('truncate', bodyClass)}>{row.label}</span>
                    <span className="shrink-0 font-mono text-[11px] font-medium">
                      {row.includedInPersonal ? 'Personal' : 'Pro'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 pb-1 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPlansOpen(false)}
                  className={cn(
                    'min-h-[40px] px-4 rounded-full border text-xs font-medium cursor-pointer transition-colors',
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
                  className={cn(
                    'min-h-[40px] px-5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                    primaryBtnClass
                  )}
                >
                  <span>{isAuthenticated ? 'Open Workspace' : 'Start 14-Day Trial'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
