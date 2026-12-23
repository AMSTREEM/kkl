import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  Compass,
  Feather,
  Moon,
  Pause,
  Play,
  Sparkles,
  Sprout,
  Sun,
  Sunrise,
  Users,
} from 'lucide-react';
import {
  DepthEnergyMood,
  DepthFieldCanvas,
  MOTION_EASE,
  PointerTiltCard,
  useVisorDesktopStage,
} from './MotionPrimitives';
import {
  LandingBottleneckId,
  LandingEnergyWindowId,
  LandingPullId,
  readLandingSeed,
  writeLandingSeed,
} from '../lib/osLocalStore';
import { Button } from './ui/button';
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

type SceneId = 'opening' | 'beat_pull' | 'response' | 'beat_energy' | 'system' | 'portal';

interface SceneMeta {
  id: SceneId;
  index: string;
  label: string;
  autoAdvanceable: boolean;
}

const SCENES: readonly SceneMeta[] = [
  { id: 'opening', index: '01', label: 'Start', autoAdvanceable: true },
  { id: 'beat_pull', index: '02', label: 'Focus', autoAdvanceable: false },
  { id: 'response', index: '03', label: 'Response', autoAdvanceable: true },
  { id: 'beat_energy', index: '04', label: 'Rhythm', autoAdvanceable: false },
  { id: 'system', index: '05', label: 'System', autoAdvanceable: true },
  { id: 'portal', index: '06', label: 'Enter', autoAdvanceable: false },
];

const AUTO_ADVANCE_MS = 7800;

interface PullChoice {
  id: LandingPullId;
  bottleneck: LandingBottleneckId;
  label: string;
  shortLabel: string;
  description: string;
  responseTag: string;
  responseTitle: string;
  responseBody: string;
  portalSummary: string;
}

const PULL_CHOICES: readonly PullChoice[] = [
  {
    id: 'overwhelm',
    bottleneck: 'overwhelm',
    label: 'Mental noise & overwhelm',
    shortLabel: 'Calm 3-action cap',
    description: 'Too many open loops and long lists draining focus before I start.',
    responseTag: 'Anti-overwhelm mode',
    responseTitle: 'Only three priorities surface at once.',
    responseBody: 'Everything else stays quietly tucked in your Later queue until you ask for it.',
    portalSummary: 'Calm 3-action Overview cap with quiet Later queue',
  },
  {
    id: 'consistency',
    bottleneck: 'forgetting',
    label: 'Habit consistency',
    shortLabel: 'Gentle anchor cues',
    description: 'Good intentions slip past when nothing nudges me at the right moment.',
    responseTag: 'Zero-guilt rhythm',
    responseTitle: 'Routines anchored to real moments, not alarms.',
    responseBody: 'A quiet cue appears when it fits your day — no broken red streaks to punish you.',
    portalSummary: 'Gentle daily anchors with soft forgiveness',
  },
  {
    id: 'work_life_blur',
    bottleneck: 'shifting_schedule',
    label: 'Work-life blur',
    shortLabel: 'Flexible windows',
    description: 'Days rarely follow a rigid 9-to-5, so strict plans fall apart fast.',
    responseTag: 'Adaptive schedule',
    responseTitle: 'Flexible windows that bend with your real day.',
    responseBody: 'Shift into Light Day mode with one tap and protect quiet unplugged margin.',
    portalSummary: 'Flexible windows & one-tap Light Day toggle',
  },
  {
    id: 'restart',
    bottleneck: 'low_energy',
    label: 'Restarting after missed days',
    shortLabel: 'Quiet Fresh Start',
    description: 'Coming back feels heavy once momentum breaks for a day or two.',
    responseTag: 'Fresh Start card',
    responseTitle: 'No backlog wall waiting when you return.',
    responseBody: 'Unfinished items carry quietly — pick just one small step for today and continue.',
    portalSummary: 'Calm Fresh Start card that carries items quietly',
  },
];

interface EnergyChoice {
  id: LandingEnergyWindowId;
  label: string;
  clock: string;
  period: string;
  description: string;
  boundaries: string;
  icon: typeof Sunrise;
  moodLabel: string;
}

const ENERGY_CHOICES: readonly EnergyChoice[] = [
  {
    id: 'early_morning',
    label: 'Early morning',
    clock: '06:30',
    period: 'Dawn clarity',
    description: 'Best thinking happens before the world wakes up.',
    boundaries: 'Plan 06–11 · Reset 11–16 · Close 16+',
    icon: Sunrise,
    moodLabel: 'Warm dawn light',
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    clock: '13:30',
    period: 'Steady solar focus',
    description: 'Momentum builds once the morning settles in.',
    boundaries: 'Plan 08–12 · Reset 12–18 · Close 18+',
    icon: Sun,
    moodLabel: 'Balanced daylight',
  },
  {
    id: 'late_night',
    label: 'Late night',
    clock: '21:30',
    period: 'Quiet twilight flow',
    description: 'Still evening hours unlock my deepest work.',
    boundaries: 'Plan 10–15 · Reset 15–20 · Close 20+',
    icon: Moon,
    moodLabel: 'Calm slate twilight',
  },
];

const DESTINATIONS = [
  {
    id: 'overview',
    label: 'Overview',
    icon: Compass,
    headline: 'Know what matters before you touch a list.',
    note: '[[Daily Focus Brief]]',
    contact: 'Elena Vance · Design review Thu',
  },
  {
    id: 'organise',
    label: 'Organise',
    icon: CheckSquare,
    headline: 'Tasks, projects, and calendar in quiet alignment.',
    note: '[[Q2 Launch Plan]]',
    contact: 'Marcus Chen · Sprint handoff',
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    icon: BookOpen,
    headline: 'Capture once. Connect ideas over time.',
    note: '[[Systems Thinking Notes]]',
    contact: 'Dr. Priya Nair · Research check-in',
  },
  {
    id: 'create',
    label: 'Create',
    icon: Feather,
    headline: 'Turn research into finished writing and work.',
    note: '[[Essay: Calm Software]]',
    contact: 'Samira Ali · Editorial draft',
  },
  {
    id: 'growth',
    label: 'Growth',
    icon: Sprout,
    headline: 'Steady rhythm without streak anxiety.',
    note: '[[Sunday Reset Reflection]]',
    contact: 'Coach Dan · Mobility session',
  },
] as const;

const SCENE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    scale: direction >= 0 ? 0.96 : 1.04,
    x: direction >= 0 ? 28 : -28,
  }),
  center: {
    opacity: 1,
    scale: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    scale: direction >= 0 ? 1.06 : 0.96,
    x: direction >= 0 ? -28 : 28,
  }),
};

/**
 * Cross-fading GPU-only atmospheric color-temperature washes driven by Beat 2 energy choice.
 * Animates strictly opacity so lighting shifts run silky smooth with zero repaints.
 */
function StageAtmosphere({
  isDark,
  mood,
}: {
  isDark: boolean;
  mood: DepthEnergyMood;
}) {
  const layers: Array<{ id: DepthEnergyMood; bgLight: string; bgDark: string }> = [
    {
      id: 'neutral',
      bgLight:
        'radial-gradient(circle at 50% 44%, rgba(20, 22, 30, 0.08), rgba(236, 236, 232, 0) 68%)',
      bgDark:
        'radial-gradient(circle at 50% 44%, rgba(226, 230, 240, 0.09), rgba(8, 8, 10, 0) 68%)',
    },
    {
      id: 'early_morning',
      bgLight:
        'radial-gradient(circle at 46% 36%, rgba(228, 174, 98, 0.22), rgba(242, 224, 192, 0.08) 42%, rgba(236, 236, 232, 0) 72%)',
      bgDark:
        'radial-gradient(circle at 46% 36%, rgba(238, 184, 106, 0.16), rgba(140, 96, 52, 0.07) 44%, rgba(8, 8, 10, 0) 72%)',
    },
    {
      id: 'afternoon',
      bgLight:
        'radial-gradient(circle at 56% 42%, rgba(196, 176, 134, 0.2), rgba(226, 222, 208, 0.08) 44%, rgba(236, 236, 232, 0) 72%)',
      bgDark:
        'radial-gradient(circle at 56% 42%, rgba(214, 198, 162, 0.14), rgba(120, 108, 86, 0.06) 44%, rgba(8, 8, 10, 0) 72%)',
    },
    {
      id: 'late_night',
      bgLight:
        'radial-gradient(circle at 52% 48%, rgba(72, 98, 152, 0.18), rgba(92, 114, 164, 0.06) 44%, rgba(236, 236, 232, 0) 72%)',
      bgDark:
        'radial-gradient(circle at 52% 48%, rgba(108, 146, 224, 0.19), rgba(44, 62, 108, 0.08) 46%, rgba(8, 8, 10, 0) 74%)',
    },
  ];

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {layers.map((layer) => {
        const active = mood === layer.id;
        return (
          <div
            key={layer.id}
            style={{ background: isDark ? layer.bgDark : layer.bgLight }}
            className={cn(
              'absolute inset-0 transition-opacity duration-700 ease-out will-change-[opacity]',
              active ? 'opacity-100' : 'opacity-0'
            )}
          />
        );
      })}
      {/* Soft orbital reticle */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] sm:w-[780px] h-[540px] sm:h-[780px] opacity-65">
        <div className="absolute inset-0 rounded-full border border-rule/75 forma-orbit-slow" />
        <div className="absolute inset-16 rounded-full border border-rule/80 forma-orbit-reverse" />
      </div>
    </div>
  );
}

/**
 * Interactive response scene adapting immediately to the visitor's Beat 1 selection.
 */
function LiveResponseCard({
  pull,
  desktopTilt,
}: {
  pull: PullChoice;
  desktopTilt: boolean;
}) {
  const [calmSwap, setCalmSwap] = useState(false);
  const [anchors, setAnchors] = useState([true, false, true]);
  const [lightDay, setLightDay] = useState(false);
  const [pickedOne, setPickedOne] = useState(false);

  return (
    <PointerTiltCard maxTiltDeg={4} disabled={!desktopTilt} className="w-full max-w-2xl mx-auto">
      <div className="rounded-[28px] bg-surface/96 border border-rule-strong p-5 sm:p-7 space-y-5 forma-float-shadow text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
            {pull.responseTag}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-secondary px-2.5 py-1 rounded-full bg-canvas border border-rule">
            Live preview
          </span>
        </div>

        <div className="space-y-1">
          <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-ink">
            {pull.responseTitle}
          </h3>
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
            {pull.responseBody}
          </p>
        </div>

        {pull.id === 'overwhelm' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {['Outline essay hook', 'Reply to Maya', 'Walk 20 min'].map((item, idx) => (
                <div
                  key={item}
                  className="rounded-2xl bg-canvas border border-rule px-3.5 py-3 flex items-center gap-2"
                >
                  <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                    0{idx + 1}
                  </span>
                  <span className="text-xs font-medium text-ink truncate">{item}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCalmSwap((v) => !v)}
              className="w-full min-h-[44px] rounded-2xl border border-dashed border-rule-strong bg-canvas/60 px-4 flex items-center justify-between gap-3 text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <span>{calmSwap ? 'Showing 7 quiet items in Later' : '7 lower-priority items tucked away'}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink shrink-0">
                {calmSwap ? 'Hide' : 'Peek'}
              </span>
            </button>
          </div>
        )}

        {pull.id === 'consistency' && (
          <div className="space-y-2">
            {[
              { label: 'Morning walk', cue: 'After coffee' },
              { label: 'Read 20 pages', cue: 'Midday pause' },
              { label: 'Evening reset', cue: 'Before sleep' },
            ].map((habit, idx) => {
              const done = anchors[idx];
              return (
                <button
                  key={habit.label}
                  type="button"
                  onClick={() =>
                    setAnchors((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                  }
                  className="w-full min-h-[48px] rounded-2xl bg-canvas border border-rule px-4 flex items-center justify-between gap-3 text-left hover:border-rule-strong transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'h-5 w-5 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                        done
                          ? 'bg-accent border-accent text-accent-ink'
                          : 'border-rule-strong bg-surface'
                      )}
                    >
                      {done && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={cn(
                        'text-xs sm:text-sm font-medium truncate',
                        done ? 'text-ink-muted line-through' : 'text-ink'
                      )}
                    >
                      {habit.label}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-ink-muted shrink-0">
                    {habit.cue}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {pull.id === 'work_life_blur' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Core block', span: lightDay ? '90m light' : '3h focused' },
                { label: 'Open margin', span: lightDay ? 'Protected' : 'Flexible' },
                { label: 'Off-grid', span: 'After 18:00' },
              ].map((win) => (
                <div
                  key={win.label}
                  className="rounded-2xl bg-canvas border border-rule px-3 py-3 space-y-1"
                >
                  <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted">
                    {win.label}
                  </p>
                  <p className="text-xs font-semibold text-ink">{win.span}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLightDay((v) => !v)}
              className={cn(
                'w-full min-h-[44px] rounded-2xl border px-4 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer',
                lightDay
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-canvas text-ink border-rule hover:border-rule-strong'
              )}
            >
              <span>{lightDay ? 'Light Day active — margin protected' : 'Try Light Day mode'}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em]">
                {lightDay ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        )}

        {pull.id === 'restart' && (
          <div className="rounded-2xl bg-canvas border border-rule p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                From yesterday &amp; earlier
              </p>
              <p className="text-sm font-medium text-ink">
                {pickedOne
                  ? 'Send design notes moved to Today — everything else waits calmly.'
                  : '3 unfinished items carried quietly. Pick just one for today.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPickedOne((v) => !v)}
              className={cn(
                'min-h-[44px] px-4 rounded-full text-xs font-medium shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                pickedOne
                  ? 'bg-surface border border-rule-strong text-ink'
                  : 'bg-accent text-accent-ink'
              )}
            >
              {pickedOne && <Check className="w-3.5 h-3.5" />}
              {pickedOne ? 'Ready for today' : 'Pick 1 for today'}
            </button>
          </div>
        )}
      </div>
    </PointerTiltCard>
  );
}

export function PublicLanding({
  isAuthenticated,
  isDark,
  onToggleTheme,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
  onEnterOnboardingInterview,
}: PublicLandingProps) {
  const reduced = Boolean(useReducedMotion());
  const desktopTilt = useVisorDesktopStage();

  // Initialize from any saved landingSeed so returning visitors keep their choices.
  const [initialSeed] = useState(() => readLandingSeed());
  const [sceneIndex, setSceneIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [autoAdvance, setAutoAdvance] = useState(!reduced);
  const [selectedPullId, setSelectedPullId] = useState<LandingPullId>(
    initialSeed?.primaryPull ?? 'overwhelm'
  );
  const [hasPickedPull, setHasPickedPull] = useState(Boolean(initialSeed?.primaryPull));
  const [selectedEnergyId, setSelectedEnergyId] = useState<LandingEnergyWindowId | null>(
    initialSeed?.energyWindow ?? null
  );
  const [focusRunning, setFocusRunning] = useState(false);
  const [destIdx, setDestIdx] = useState(0);
  const [launchingPortal, setLaunchingPortal] = useState(false);
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );

  const beatTimerRef = useRef<number | null>(null);
  const portalTimerRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (beatTimerRef.current !== null) {
      window.clearTimeout(beatTimerRef.current);
      beatTimerRef.current = null;
    }
    if (portalTimerRef.current !== null) {
      window.clearTimeout(portalTimerRef.current);
      portalTimerRef.current = null;
    }
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  // Ensure no scroll-snap class remains on documentElement while the cinema stage is mounted.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('forma-landing-snap');
    root.style.scrollSnapType = '';
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  // Pause auto-advance cleanly when tab loses visibility.
  useEffect(() => {
    const onVis = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const currentScene = SCENES[sceneIndex];
  const effectiveAutoAdvance = autoAdvance && !reduced;
  const activePull =
    PULL_CHOICES.find((c) => c.id === selectedPullId) ?? PULL_CHOICES[0];
  const activeEnergy =
    ENERGY_CHOICES.find((e) => e.id === selectedEnergyId) ?? ENERGY_CHOICES[1];
  const energyMood: DepthEnergyMood = selectedEnergyId ?? 'neutral';

  const goToScene = useCallback(
    (nextIndex: number) => {
      if (launchingPortal) return;
      const clamped = Math.max(0, Math.min(SCENES.length - 1, nextIndex));
      if (beatTimerRef.current !== null) {
        window.clearTimeout(beatTimerRef.current);
        beatTimerRef.current = null;
      }
      if (clamped === sceneIndex) return;
      setDirection(clamped > sceneIndex ? 1 : -1);
      setSceneIndex(clamped);
    },
    [sceneIndex, launchingPortal]
  );

  const handleNext = useCallback(() => {
    goToScene(sceneIndex + 1);
  }, [goToScene, sceneIndex]);

  const handleBack = useCallback(() => {
    goToScene(sceneIndex - 1);
  }, [goToScene, sceneIndex]);

  const handlePickPull = useCallback(
    (choice: PullChoice) => {
      setSelectedPullId(choice.id);
      setHasPickedPull(true);
      writeLandingSeed({
        primaryPull: choice.id,
        bottleneck: choice.bottleneck,
      });
      if (beatTimerRef.current !== null) {
        window.clearTimeout(beatTimerRef.current);
      }
      beatTimerRef.current = window.setTimeout(() => {
        beatTimerRef.current = null;
        setDirection(1);
        setSceneIndex(2);
      }, reduced ? 120 : 480);
    },
    [reduced]
  );

  const handlePickEnergy = useCallback((choice: EnergyChoice) => {
    setSelectedEnergyId(choice.id);
    writeLandingSeed({ energyWindow: choice.id });
  }, []);

  const handlePortalLaunch = useCallback(() => {
    // Persist effective defaults so EnvironmentArchitectFullScreen always receives a clean seed.
    writeLandingSeed({
      primaryPull: activePull.id,
      bottleneck: activePull.bottleneck,
      energyWindow: selectedEnergyId ?? undefined,
    });
    const enterTarget = onEnterOnboardingInterview ?? onEnterPreview;
    if (reduced) {
      enterTarget();
      return;
    }
    if (launchingPortal) return;
    setAutoAdvance(false);
    setLaunchingPortal(true);
    portalTimerRef.current = window.setTimeout(() => {
      portalTimerRef.current = null;
      setLaunchingPortal(false);
      enterTarget();
    }, 390);
  }, [
    activePull.bottleneck,
    activePull.id,
    launchingPortal,
    onEnterOnboardingInterview,
    onEnterPreview,
    reduced,
    selectedEnergyId,
  ]);

  const handleSkipToSignIn = useCallback(() => {
    setAutoAdvance(false);
    if (isAuthenticated) onEnterWorkspace();
    else onOpenAuth();
  }, [isAuthenticated, onEnterWorkspace, onOpenAuth]);

  // Auto-advance showcase scenes when enabled and tab is visible.
  useEffect(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (
      !effectiveAutoAdvance ||
      pageHidden ||
      launchingPortal ||
      !currentScene.autoAdvanceable ||
      sceneIndex >= SCENES.length - 1
    ) {
      return;
    }
    autoTimerRef.current = window.setTimeout(() => {
      autoTimerRef.current = null;
      setDirection(1);
      setSceneIndex((prev) => Math.min(SCENES.length - 1, prev + 1));
    }, AUTO_ADVANCE_MS);

    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [currentScene.autoAdvanceable, effectiveAutoAdvance, launchingPortal, pageHidden, sceneIndex]);

  // Full keyboard support: ArrowRight, ArrowLeft, and Enter (outside interactive targets).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (launchingPortal) return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        if (
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target.isContentEditable ||
          target.closest('[role="dialog"], [role="menu"], [role="listbox"]')
        ) {
          return;
        }
        if (e.key === 'Enter' && (tag === 'button' || tag === 'a')) {
          return;
        }
      }

      if (e.key === 'ArrowRight' && sceneIndex < SCENES.length - 1) {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' && sceneIndex > 0) {
        e.preventDefault();
        handleBack();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (sceneIndex < SCENES.length - 1) handleNext();
        else handlePortalLaunch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBack, handleNext, handlePortalLaunch, launchingPortal, sceneIndex]);

  const activeDest = DESTINATIONS[destIdx];
  const progressRunning =
    effectiveAutoAdvance && !pageHidden && !launchingPortal && currentScene.autoAdvanceable;

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed inset-0 h-svh w-screen overflow-hidden bg-canvas text-ink flex flex-col justify-between selection:bg-accent selection:text-accent-ink">
        {/* Atmosphere Layer 1: GPU-friendly canvas depth field + cross-fading color-temperature washes */}
        <div className="fixed inset-0 z-0 pointer-events-none">
          <DepthFieldCanvas
            isDark={isDark}
            moodIndex={sceneIndex}
            energyMood={energyMood}
          />
        </div>
        <StageAtmosphere isDark={isDark} mood={energyMood} />

        {/* Minimal Floating Top Chrome */}
        <header className="relative z-20 shrink-0 h-[62px] sm:h-[68px] px-4 sm:px-8 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => goToScene(0)}
            className="min-h-[44px] flex items-center gap-2.5 cursor-pointer shrink-0"
          >
            <span className="h-7 w-7 rounded-full bg-accent text-accent-ink inline-flex items-center justify-center font-display text-xs font-semibold">
              F
            </span>
            <span className="font-display text-sm font-semibold tracking-[0.14em] whitespace-nowrap">
              FORMA
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted mr-2">
              {currentScene.index} / 0{SCENES.length} · {currentScene.label}
            </span>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="h-11 w-11 rounded-full border border-rule bg-surface/90 text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleSkipToSignIn}
              className="min-h-[44px] px-4 rounded-full border border-rule bg-surface/90 text-xs font-medium text-ink hover:border-rule-strong transition-colors cursor-pointer whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Workspace' : 'Sign in'}
            </button>
          </div>
        </header>

        {/* Center Interactive Cinema Stage */}
        <main
          style={{ perspective: desktopTilt ? '1200px' : undefined }}
          className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-4 sm:px-8 overflow-y-auto overscroll-contain"
        >
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={currentScene.id}
              custom={direction}
              variants={SCENE_VARIANTS}
              initial="enter"
              animate={
                launchingPortal && currentScene.id === 'portal'
                  ? { opacity: 0, scale: 1.18, x: 0 }
                  : 'center'
              }
              exit="exit"
              transition={
                launchingPortal
                  ? { duration: 0.38, ease: MOTION_EASE }
                  : { duration: 0.42, ease: MOTION_EASE }
              }
              className="w-full max-w-5xl py-3 will-change-transform"
            >
              {/* SCENE 0: Opening Title Frame */}
              {currentScene.id === 'opening' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
                  <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
                    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                      01 · Personal Operating Environment
                    </p>
                    <h1 className="font-display text-4xl sm:text-5xl xl:text-[60px] font-semibold tracking-[-0.04em] leading-[1.03] text-ink text-balance">
                      A calmer place to think, plan, create, and grow.
                    </h1>
                    <p className="mx-auto lg:mx-0 max-w-lg text-sm sm:text-base text-ink-secondary leading-relaxed">
                      Answer two quick questions and watch FORMA shape itself around how your mind
                      actually works.
                    </p>
                    <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                      <Button
                        size="lg"
                        onClick={handleNext}
                        className="w-full sm:w-auto min-h-[48px] rounded-full px-8 whitespace-nowrap"
                      >
                        Begin
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                      <Button
                        size="lg"
                        variant="outline"
                        onClick={onEnterPreview}
                        className="w-full sm:w-auto min-h-[48px] rounded-full px-7 bg-surface/95 whitespace-nowrap"
                      >
                        Explore live preview
                      </Button>
                    </div>
                  </div>

                  <div className="lg:col-span-5 hidden sm:block">
                    <PointerTiltCard maxTiltDeg={4} disabled={!desktopTilt}>
                      <div className="rounded-[28px] bg-invert text-invert-ink p-6 space-y-5 border border-invert-rule forma-float-shadow">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                              Live Preview · Overview
                            </p>
                            <p className="font-display text-2xl font-semibold tracking-[-0.03em] mt-1">
                              Today.
                            </p>
                          </div>
                          <span className="font-mono text-xs tabular-nums px-2.5 py-1 rounded-full bg-invert-chip">
                            68% flow
                          </span>
                        </div>

                        <div className="rounded-2xl bg-invert-chip border border-invert-rule p-4 flex items-center justify-between gap-4">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-invert-muted">
                              Focus Studio
                            </p>
                            <p className="font-display text-2xl font-semibold tabular-nums mt-0.5">
                              {focusRunning ? '24:48' : '25:00'}
                            </p>
                            <p className="text-xs text-invert-muted mt-0.5">
                              Outline quarterly essay
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setFocusRunning((v) => !v)}
                            aria-label={
                              focusRunning
                                ? 'Pause preview focus session'
                                : 'Start preview focus session'
                            }
                            className="min-h-[44px] px-4 rounded-full bg-surface text-ink text-xs font-medium inline-flex items-center gap-1.5 hover:bg-canvas transition-colors cursor-pointer shrink-0"
                          >
                            {focusRunning ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            {focusRunning ? 'In flow' : 'Focus'}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-left">
                          <div className="rounded-xl bg-invert-chip px-3 py-2.5">
                            <p className="font-mono text-[9px] uppercase text-invert-muted">
                              Actions
                            </p>
                            <p className="font-display text-sm font-semibold tabular-nums mt-0.5">
                              3 open
                            </p>
                          </div>
                          <div className="rounded-xl bg-invert-chip px-3 py-2.5">
                            <p className="font-mono text-[9px] uppercase text-invert-muted">
                              Habits
                            </p>
                            <p className="font-display text-sm font-semibold tabular-nums mt-0.5">
                              2 / 3
                            </p>
                          </div>
                          <div className="rounded-xl bg-invert-chip px-3 py-2.5">
                            <p className="font-mono text-[9px] uppercase text-invert-muted">
                              Inbox
                            </p>
                            <p className="font-display text-sm font-semibold tabular-nums mt-0.5">
                              1 note
                            </p>
                          </div>
                        </div>
                      </div>
                    </PointerTiltCard>
                  </div>
                </div>
              )}

              {/* SCENE 1: Beat 1 — What's pulling at you most right now? */}
              {currentScene.id === 'beat_pull' && (
                <div className="max-w-3xl mx-auto space-y-6 text-center">
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                      02 · First question
                    </p>
                    <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
                      What&apos;s pulling at you most right now?
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                    {PULL_CHOICES.map((choice) => {
                      const active = hasPickedPull && selectedPullId === choice.id;
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          onClick={() => handlePickPull(choice)}
                          className={cn(
                            'min-h-[88px] rounded-[24px] border p-5 flex flex-col justify-between gap-2 transition-[transform,background-color,border-color,color] duration-200 cursor-pointer active:scale-[0.985]',
                            active
                              ? 'bg-invert text-invert-ink border-invert forma-float-shadow'
                              : 'bg-surface/95 text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span className="font-display text-lg font-semibold tracking-[-0.02em]">
                              {choice.label}
                            </span>
                            <span
                              className={cn(
                                'h-5 w-5 rounded-full border inline-flex items-center justify-center shrink-0 mt-0.5',
                                active
                                  ? 'bg-surface text-ink border-surface'
                                  : 'border-rule-strong'
                              )}
                            >
                              {active && <Check className="w-3 h-3" />}
                            </span>
                          </div>
                          <p
                            className={cn(
                              'text-xs sm:text-[13px] leading-relaxed',
                              active ? 'text-invert-muted' : 'text-ink-secondary'
                            )}
                          >
                            {choice.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SCENE 2: Live Response to Beat 1 */}
              {currentScene.id === 'response' && (
                <div className="max-w-3xl mx-auto space-y-6 text-center">
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                      03 · Tailored to {activePull.label.toLowerCase()}
                    </p>
                    <h2 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
                      Here&apos;s how FORMA meets you there.
                    </h2>
                  </div>

                  <LiveResponseCard pull={activePull} desktopTilt={desktopTilt} />

                  <div className="pt-1">
                    <Button
                      size="lg"
                      onClick={handleNext}
                      className="min-h-[46px] rounded-full px-7 whitespace-nowrap"
                    >
                      Set your energy rhythm
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* SCENE 3: Beat 2 — When does your mind actually wake up? */}
              {currentScene.id === 'beat_energy' && (
                <div className="max-w-3xl mx-auto space-y-6 text-center">
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                      04 · Second question
                    </p>
                    <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
                      When does your mind actually wake up?
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-secondary">
                      Watch the room lighting and daily clock shift with your answer.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                    {ENERGY_CHOICES.map((choice) => {
                      const Icon = choice.icon;
                      const active = selectedEnergyId === choice.id;
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          onClick={() => handlePickEnergy(choice)}
                          className={cn(
                            'min-h-[132px] rounded-[24px] border p-5 flex flex-col justify-between gap-4 transition-[transform,background-color,border-color,color] duration-200 cursor-pointer active:scale-[0.985]',
                            active
                              ? 'bg-invert text-invert-ink border-invert forma-float-shadow'
                              : 'bg-surface/95 text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Icon className="w-5 h-5" />
                            <span
                              className={cn(
                                'font-mono text-xs tabular-nums',
                                active ? 'text-invert-muted' : 'text-ink-muted'
                              )}
                            >
                              {choice.clock}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <p className="font-display text-lg font-semibold tracking-[-0.02em]">
                              {choice.label}
                            </p>
                            <p
                              className={cn(
                                'text-xs leading-relaxed',
                                active ? 'text-invert-muted' : 'text-ink-secondary'
                              )}
                            >
                              {choice.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live clock & rhythm boundary preview */}
                  <div className="rounded-[24px] bg-surface/95 border border-rule px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3">
                      <span className="font-display text-2xl sm:text-3xl font-semibold tabular-nums text-ink">
                        {activeEnergy.clock}
                      </span>
                      <div className="text-left">
                        <p className="text-xs font-semibold text-ink">{activeEnergy.period}</p>
                        <p className="font-mono text-[10px] text-ink-muted">
                          {activeEnergy.boundaries}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={handleNext}
                      className="min-h-[44px] rounded-full px-5 whitespace-nowrap w-full sm:w-auto"
                    >
                      Continue
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {/* SCENE 4: Five Connected Destinations */}
              {currentScene.id === 'system' && (
                <div className="max-w-3xl mx-auto space-y-6 text-center">
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                      05 · Five quiet destinations
                    </p>
                    <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
                      Everything lives where you expect it.
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {DESTINATIONS.map((dest, idx) => (
                      <button
                        key={dest.id}
                        type="button"
                        onClick={() => setDestIdx(idx)}
                        className={cn(
                          'min-h-[44px] px-4 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                          destIdx === idx
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-surface/95 border-rule text-ink-secondary hover:text-ink hover:border-rule-strong'
                        )}
                      >
                        {dest.label}
                      </button>
                    ))}
                  </div>

                  <PointerTiltCard maxTiltDeg={4} disabled={!desktopTilt}>
                    <div className="rounded-[28px] bg-surface/96 border border-rule-strong p-6 sm:p-8 text-left space-y-4 forma-float-shadow">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeDest.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.22, ease: MOTION_EASE }}
                          className="space-y-4"
                        >
                          <div className="flex items-center gap-2.5 text-ink-muted">
                            <activeDest.icon className="w-4 h-4" />
                            <span className="font-mono text-[11px] uppercase tracking-[0.14em]">
                              {activeDest.label}
                            </span>
                          </div>
                          <h3 className="font-display text-xl sm:text-3xl font-semibold tracking-[-0.03em] text-ink">
                            {activeDest.headline}
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div className="rounded-2xl bg-canvas border border-rule px-4 py-3 text-xs font-mono text-ink truncate">
                              {activeDest.note}
                            </div>
                            <div className="rounded-2xl bg-canvas border border-rule px-4 py-3 flex items-center gap-2 text-xs text-ink-secondary truncate">
                              <Users className="w-3.5 h-3.5 shrink-0 text-ink-muted" />
                              <span className="truncate">{activeDest.contact}</span>
                            </div>
                          </div>
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </PointerTiltCard>
                </div>
              )}

              {/* SCENE 5: Beat 3 — Finale Portal shaped by BOTH answers */}
              {currentScene.id === 'portal' && (
                <PointerTiltCard
                  maxTiltDeg={4}
                  disabled={!desktopTilt || launchingPortal}
                  className="max-w-3xl mx-auto"
                >
                  <div className="rounded-[34px] bg-invert text-invert-ink border border-invert-rule p-7 sm:p-11 text-center space-y-6 forma-float-shadow">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-invert-muted">
                      <Sparkles className="w-3.5 h-3.5" />
                      06 · Your starting environment is ready
                    </span>

                    <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.04em] leading-[1.04] text-balance">
                      Step inside a calmer version of your day.
                    </h2>

                    {/* Live personalized preview summary driven by both Beat 1 & Beat 2 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-xl mx-auto">
                      <div className="rounded-2xl bg-invert-chip border border-invert-rule p-4 space-y-1">
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-invert-muted">
                          Daily setup
                        </p>
                        <p className="font-display text-base font-semibold text-invert-ink">
                          {activePull.shortLabel}
                        </p>
                        <p className="text-xs text-invert-muted leading-snug">
                          {activePull.portalSummary}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-invert-chip border border-invert-rule p-4 space-y-1">
                        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-invert-muted">
                          Peak rhythm
                        </p>
                        <p className="font-display text-base font-semibold text-invert-ink tabular-nums">
                          {activeEnergy.label} · {activeEnergy.clock}
                        </p>
                        <p className="text-xs text-invert-muted leading-snug">
                          {activeEnergy.moodLabel} · {activeEnergy.boundaries}
                        </p>
                      </div>
                    </div>

                    <div className="pt-1">
                      <Button
                        size="lg"
                        onClick={handlePortalLaunch}
                        disabled={launchingPortal}
                        className="w-full sm:w-auto min-h-[50px] rounded-full px-9 bg-surface text-ink hover:bg-canvas whitespace-nowrap"
                      >
                        Personalise &amp; Enter FORMA
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </PointerTiltCard>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Minimal Bottom Reel Bar (all 44px+ hit targets) */}
        <footer className="relative z-20 shrink-0 border-t border-rule/80 bg-canvas/92 px-4 sm:px-8 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-5xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-4">
            {/* Chapter Progress Segments */}
            <div
              role="tablist"
              aria-label="Cinema scenes"
              className="flex items-center gap-1.5 w-full sm:flex-1 sm:max-w-[260px]"
            >
              {SCENES.map((scene, idx) => {
                const isActive = idx === sceneIndex;
                const isDone = idx < sceneIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Scene ${scene.index}: ${scene.label}`}
                    onClick={() => goToScene(idx)}
                    className="flex-1 min-h-[44px] flex items-center cursor-pointer group"
                  >
                    <span className="relative block w-full h-[3px] rounded-full bg-rule overflow-hidden">
                      {isDone && <span className="absolute inset-0 bg-ink" />}
                      {isActive && (
                        <motion.span
                          key={`${scene.id}-${progressRunning ? 'play' : 'pause'}`}
                          initial={{ scaleX: progressRunning ? 0 : 1 }}
                          animate={{ scaleX: 1 }}
                          transition={
                            progressRunning
                              ? { duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }
                              : { duration: 0.2 }
                          }
                          className="absolute inset-0 bg-ink origin-left will-change-transform"
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Playback & Navigation Controls */}
            <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={sceneIndex === 0}
                  aria-label="Previous scene"
                  className="min-h-[44px] min-w-[44px] px-2.5 rounded-full border border-rule bg-surface/90 text-ink inline-flex items-center justify-center gap-1 text-xs font-medium hover:border-rule-strong transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden md:inline">Back</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoAdvance((v) => !v)}
                  disabled={reduced}
                  aria-label={effectiveAutoAdvance ? 'Pause auto-advance' : 'Resume auto-advance'}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-full border border-rule bg-surface/90 text-ink inline-flex items-center justify-center gap-1.5 text-xs font-medium hover:border-rule-strong transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                >
                  {effectiveAutoAdvance ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">{effectiveAutoAdvance ? 'Pause' : 'Play'}</span>
                </button>

                {sceneIndex < SCENES.length - 1 && (
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next scene"
                    className="min-h-[44px] min-w-[44px] rounded-full border border-rule bg-surface/90 text-ink inline-flex items-center justify-center hover:border-rule-strong transition-colors cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleSkipToSignIn}
                className="min-h-[44px] px-3 text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
              >
                {isAuthenticated ? 'Skip to app' : 'Skip to sign in'}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
