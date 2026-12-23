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
  Check,
  Moon,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DepthEnergyMood,
  DepthFieldCanvas,
  FilmSubtitleLine,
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

type SceneId = 'opening' | 'beat_pull' | 'response' | 'beat_energy' | 'portal';

const SCENES: ReadonlyArray<{ id: SceneId; index: string; label: string }> = [
  { id: 'opening', index: '01', label: 'Opening' },
  { id: 'beat_pull', index: '02', label: 'Pull' },
  { id: 'response', index: '03', label: 'Response' },
  { id: 'beat_energy', index: '04', label: 'Rhythm' },
  { id: 'portal', index: '05', label: 'Portal' },
];

interface PullChoice {
  id: LandingPullId;
  bottleneck: LandingBottleneckId;
  label: string;
  shortLabel: string;
  grade: DepthEnergyMood;
  reactionLine: string;
  subtitle: string;
}

const PULL_CHOICES: readonly PullChoice[] = [
  {
    id: 'overwhelm',
    bottleneck: 'overwhelm',
    label: 'Mental noise & overwhelm',
    shortLabel: 'Calm 3-action cap',
    grade: 'slate_noise',
    reactionLine: 'Cooling the noise down. Only three priorities stay in sight.',
    subtitle: 'FORMA caps your view at three priorities and tucks everything else quietly aside.',
  },
  {
    id: 'consistency',
    bottleneck: 'forgetting',
    label: 'Habit consistency',
    shortLabel: 'Gentle anchor cues',
    grade: 'sage_rhythm',
    reactionLine: 'No red streaks, no guilt — just quiet cues at real moments.',
    subtitle: 'Daily habits attach softly to moments you already keep, so momentum sticks.',
  },
  {
    id: 'work_life_blur',
    bottleneck: 'shifting_schedule',
    label: 'Work-life blur',
    shortLabel: 'Flexible windows',
    grade: 'warm_stone',
    reactionLine: 'Letting the day breathe with flexible windows and protected margin.',
    subtitle: 'Plans bend around shifting days, with one-tap Light Day mode when life gets loud.',
  },
  {
    id: 'restart',
    bottleneck: 'low_energy',
    label: 'Restarting after missed days',
    shortLabel: 'Quiet Fresh Start',
    grade: 'dusk_pewter',
    reactionLine: 'No backlog wall waiting. Carry items quietly and pick just one.',
    subtitle: 'When you step away and return, FORMA welcomes you back without judgment.',
  },
];

interface EnergyChoice {
  id: LandingEnergyWindowId;
  label: string;
  clock: string;
  grade: DepthEnergyMood;
  moodLabel: string;
  boundaries: string;
  subtitle: string;
  icon: typeof Sunrise;
}

const ENERGY_CHOICES: readonly EnergyChoice[] = [
  {
    id: 'early_morning',
    label: 'Early morning',
    clock: '06:30',
    grade: 'early_morning',
    moodLabel: 'Warm amber-gold',
    boundaries: 'Plan 06–11 · Reset 11–16 · Close 16+',
    subtitle: 'First light brings clarity. Your morning opens calm before the noise starts.',
    icon: Sunrise,
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    clock: '13:30',
    grade: 'afternoon',
    moodLabel: 'Soft daylight neutral',
    boundaries: 'Plan 08–12 · Reset 12–18 · Close 18+',
    subtitle: 'Steady daylight rhythm. Your peak focus sits right in the middle of the day.',
    icon: Sun,
  },
  {
    id: 'late_night',
    label: 'Late night',
    clock: '21:30',
    grade: 'late_night',
    moodLabel: 'Deep indigo twilight',
    boundaries: 'Plan 10–15 · Reset 15–20 · Close 20+',
    subtitle: 'Still twilight air. Your deepest thinking unfolds when everything else slows down.',
    icon: Moon,
  },
];

const CHORD_FREQUENCIES: Record<DepthEnergyMood, readonly [number, number]> = {
  neutral: [146.83, 220.0], // D3 + A3
  slate_noise: [130.81, 196.0], // C3 + G3
  sage_rhythm: [164.81, 246.94], // E3 + B3
  warm_stone: [155.56, 233.08], // Eb3 + Bb3
  dusk_pewter: [138.59, 207.65], // C#3 + G#3
  early_morning: [174.61, 261.63], // F3 + C4
  afternoon: [164.81, 246.94], // E3 + B3
  late_night: [110.0, 164.81], // A2 + E3
};

const FILM_GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

const SCENE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    scale: direction >= 0 ? 0.96 : 1.04,
  }),
  center: {
    opacity: 1,
    scale: 1,
  },
  exit: (direction: number) => ({
    opacity: 0,
    scale: direction >= 0 ? 1.06 : 0.96,
  }),
};

/**
 * Full-bleed atmospheric color-grade lighting layers cross-fading strictly via opacity.
 */
function CinemaColorGrade({
  isDark,
  grade,
}: {
  isDark: boolean;
  grade: DepthEnergyMood;
}) {
  const washes: Array<{ id: DepthEnergyMood; light: string; dark: string }> = [
    {
      id: 'neutral',
      light:
        'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(28, 30, 38, 0.08), rgba(232, 232, 228, 0) 70%)',
      dark:
        'radial-gradient(ellipse 85% 75% at 50% 42%, rgba(220, 224, 236, 0.11), rgba(8, 8, 10, 0) 70%)',
    },
    {
      id: 'slate_noise',
      light:
        'radial-gradient(ellipse 90% 80% at 48% 38%, rgba(56, 98, 148, 0.24), rgba(92, 130, 174, 0.1) 48%, rgba(232, 234, 238, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 48% 38%, rgba(74, 128, 192, 0.28), rgba(32, 58, 96, 0.14) 50%, rgba(8, 10, 14, 0) 78%)',
    },
    {
      id: 'sage_rhythm',
      light:
        'radial-gradient(ellipse 90% 80% at 52% 40%, rgba(58, 126, 104, 0.22), rgba(98, 152, 134, 0.09) 48%, rgba(232, 236, 234, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 52% 40%, rgba(74, 152, 126, 0.24), rgba(30, 68, 56, 0.12) 50%, rgba(8, 10, 10, 0) 78%)',
    },
    {
      id: 'warm_stone',
      light:
        'radial-gradient(ellipse 90% 80% at 54% 40%, rgba(164, 136, 98, 0.22), rgba(196, 176, 146, 0.1) 48%, rgba(236, 234, 230, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 54% 40%, rgba(186, 158, 118, 0.22), rgba(88, 72, 52, 0.12) 50%, rgba(10, 10, 8, 0) 78%)',
    },
    {
      id: 'dusk_pewter',
      light:
        'radial-gradient(ellipse 90% 80% at 50% 44%, rgba(98, 94, 136, 0.22), rgba(132, 128, 162, 0.09) 48%, rgba(234, 234, 236, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 50% 44%, rgba(122, 116, 168, 0.26), rgba(52, 48, 82, 0.13) 50%, rgba(8, 8, 12, 0) 78%)',
    },
    {
      id: 'early_morning',
      light:
        'radial-gradient(ellipse 92% 82% at 44% 34%, rgba(236, 164, 68, 0.34), rgba(246, 206, 132, 0.14) 46%, rgba(238, 234, 224, 0) 78%)',
      dark:
        'radial-gradient(ellipse 92% 82% at 44% 34%, rgba(244, 174, 78, 0.3), rgba(146, 86, 30, 0.14) 48%, rgba(10, 8, 6, 0) 78%)',
    },
    {
      id: 'afternoon',
      light:
        'radial-gradient(ellipse 92% 82% at 56% 36%, rgba(212, 206, 192, 0.34), rgba(234, 232, 226, 0.14) 48%, rgba(236, 236, 232, 0) 78%)',
      dark:
        'radial-gradient(ellipse 92% 82% at 56% 36%, rgba(226, 222, 212, 0.2), rgba(112, 108, 98, 0.1) 50%, rgba(10, 10, 10, 0) 78%)',
    },
    {
      id: 'late_night',
      light:
        'radial-gradient(ellipse 92% 82% at 52% 46%, rgba(56, 72, 168, 0.28), rgba(74, 92, 184, 0.12) 46%, rgba(228, 230, 238, 0) 78%)',
      dark:
        'radial-gradient(ellipse 92% 82% at 52% 46%, rgba(78, 104, 218, 0.34), rgba(34, 44, 118, 0.18) 48%, rgba(6, 6, 12, 0) 78%)',
    },
  ];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {washes.map((w) => (
        <div
          key={w.id}
          style={{ background: isDark ? w.dark : w.light }}
          className={cn(
            'absolute inset-0 transition-opacity duration-1000 ease-out will-change-[opacity]',
            grade === w.id ? 'opacity-100' : 'opacity-0'
          )}
        />
      ))}
      {/* Subtle orbital horizon rings */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] sm:w-[760px] h-[520px] sm:h-[760px] opacity-55">
        <div className="absolute inset-0 rounded-full border border-rule/75 forma-orbit-slow" />
        <div className="absolute inset-16 rounded-full border border-rule/75 forma-orbit-reverse" />
      </div>
    </div>
  );
}

/**
 * Minimal open-frame live response visual for Beat 1 (sits directly in the widescreen frame).
 */
function OpenResponseVisual({
  pull,
  desktopTilt,
}: {
  pull: PullChoice;
  desktopTilt: boolean;
}) {
  const [showLater, setShowLater] = useState(false);
  const [anchors, setAnchors] = useState([true, false, true]);
  const [lightDay, setLightDay] = useState(false);
  const [pickedOne, setPickedOne] = useState(false);

  return (
    <PointerTiltCard maxTiltDeg={4} disabled={!desktopTilt} className="w-full max-w-xl mx-auto">
      <div className="rounded-[24px] border border-rule-strong/75 bg-surface/72 px-5 sm:px-7 py-5 sm:py-6 space-y-4 text-left forma-float-shadow">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted">
          <span>{pull.shortLabel}</span>
          <span>Live frame</span>
        </div>

        {pull.id === 'overwhelm' && (
          <div className="space-y-2.5">
            {['Outline opening essay', 'Reply to Maya', 'Walk 20 min'].map((item, idx) => (
              <div
                key={item}
                className="flex items-center justify-between gap-3 border-b border-rule/70 pb-2.5 last:border-b-0 last:pb-0 text-sm"
              >
                <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                  0{idx + 1}
                </span>
                <span className="flex-1 text-ink font-medium truncate">{item}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                  Today
                </span>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setShowLater((v) => !v)}
              className="w-full min-h-[44px] rounded-full border border-dashed border-rule-strong/80 px-4 flex items-center justify-between text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <span>
                {showLater ? '7 quiet items waiting in Later' : '7 items tucked out of sight'}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink">
                {showLater ? 'Hide' : 'Peek'}
              </span>
            </button>
          </div>
        )}

        {pull.id === 'consistency' && (
          <div className="space-y-1.5">
            {[
              { label: 'Morning walk', cue: 'After coffee' },
              { label: 'Read 20 pages', cue: 'Midday pause' },
              { label: 'Evening reset', cue: 'Before sleep' },
            ].map((item, idx) => {
              const done = anchors[idx];
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    setAnchors((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                  }
                  className="w-full min-h-[46px] flex items-center justify-between gap-3 border-b border-rule/60 last:border-b-0 text-left hover:opacity-85 transition-opacity cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'h-5 w-5 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                        done
                          ? 'bg-accent border-accent text-accent-ink'
                          : 'border-rule-strong bg-transparent'
                      )}
                    >
                      {done && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={cn(
                        'text-sm font-medium truncate',
                        done ? 'text-ink-muted line-through' : 'text-ink'
                      )}
                    >
                      {item.label}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-ink-muted shrink-0">
                    {item.cue}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {pull.id === 'work_life_blur' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { label: 'Core', val: lightDay ? '90m' : '3h' },
                { label: 'Margin', val: lightDay ? 'Protected' : 'Flexible' },
                { label: 'Off-grid', val: '18:00' },
              ].map((win) => (
                <div key={win.label} className="rounded-2xl border border-rule/80 bg-canvas/55 py-3 px-2">
                  <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
                    {win.label}
                  </p>
                  <p className="font-display text-sm sm:text-base font-semibold text-ink mt-0.5">
                    {win.val}
                  </p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLightDay((v) => !v)}
              className={cn(
                'w-full min-h-[44px] rounded-full border px-4 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer',
                lightDay
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'border-rule-strong/80 text-ink hover:bg-surface/90'
              )}
            >
              <span>{lightDay ? 'Light Day active — margin protected' : 'Toggle Light Day'}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em]">
                {lightDay ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        )}

        {pull.id === 'restart' && (
          <div className="space-y-3">
            <p className="text-sm text-ink leading-relaxed">
              {pickedOne
                ? 'One item moved to Today. Everything else waits quietly without red warnings.'
                : '3 unfinished items from earlier are carried softly. Choose just one step to begin.'}
            </p>
            <button
              type="button"
              onClick={() => setPickedOne((v) => !v)}
              className={cn(
                'min-h-[44px] px-5 rounded-full border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer',
                pickedOne
                  ? 'bg-surface border-rule-strong text-ink'
                  : 'bg-accent text-accent-ink border-accent'
              )}
            >
              {pickedOne && <Check className="w-3.5 h-3.5" />}
              {pickedOne ? 'One step chosen' : 'Pick 1 for today'}
            </button>
          </div>
        )}
      </div>
    </PointerTiltCard>
  );
}

/**
 * Minimal ambient Web Audio engine (defaults strictly muted; cleaned up completely on unmount).
 */
interface AmbientAudioHandle {
  ctx: AudioContext;
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  masterGain: GainNode;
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

  const [initialSeed] = useState(() => readLandingSeed());
  const [sceneIndex, setSceneIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedPullId, setSelectedPullId] = useState<LandingPullId>(
    initialSeed?.primaryPull ?? 'overwhelm'
  );
  const [hasPickedPull, setHasPickedPull] = useState(Boolean(initialSeed?.primaryPull));
  const [selectedEnergyId, setSelectedEnergyId] = useState<LandingEnergyWindowId | null>(
    initialSeed?.energyWindow ?? null
  );
  const [launchingPortal, setLaunchingPortal] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const portalTimerRef = useRef<number | null>(null);
  const audioRef = useRef<AmbientAudioHandle | null>(null);

  const activePull =
    PULL_CHOICES.find((c) => c.id === selectedPullId) ?? PULL_CHOICES[0];
  const activeEnergy =
    ENERGY_CHOICES.find((e) => e.id === selectedEnergyId) ?? ENERGY_CHOICES[1];
  const currentScene = SCENES[sceneIndex];

  // Dynamic color grade driven by viewer's choices (Beat 2 energy mood takes priority once chosen).
  const activeGrade: DepthEnergyMood = selectedEnergyId
    ? activeEnergy.grade
    : hasPickedPull
    ? activePull.grade
    : 'neutral';

  const teardownAudio = useCallback(() => {
    const handle = audioRef.current;
    if (!handle) return;
    audioRef.current = null;
    try {
      const now = handle.ctx.currentTime;
      handle.masterGain.gain.cancelScheduledValues(now);
      handle.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      handle.oscA.stop(now + 0.12);
      handle.oscB.stop(now + 0.12);
      window.setTimeout(() => {
        void handle.ctx.close().catch(() => {});
      }, 160);
    } catch {
      try {
        void handle.ctx.close().catch(() => {});
      } catch {
        // ignore close errors
      }
    }
  }, []);

  // Ensure no scroll-snap lingers and clean up all timers & audio nodes on unmount.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('forma-landing-snap');
    root.style.scrollSnapType = '';
    return () => {
      if (portalTimerRef.current !== null) {
        window.clearTimeout(portalTimerRef.current);
        portalTimerRef.current = null;
      }
      teardownAudio();
    };
  }, [teardownAudio]);

  // Smoothly shift ambient drone frequencies when color grade changes.
  useEffect(() => {
    const handle = audioRef.current;
    if (!handle) return;
    const [freqA, freqB] = CHORD_FREQUENCIES[activeGrade];
    const now = handle.ctx.currentTime;
    handle.oscA.frequency.setTargetAtTime(freqA, now, 0.45);
    handle.oscB.frequency.setTargetAtTime(freqB, now, 0.45);
  }, [activeGrade]);

  const toggleSound = useCallback(() => {
    if (soundEnabled) {
      setSoundEnabled(false);
      teardownAudio();
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const masterGain = ctx.createGain();
      const [freqA, freqB] = CHORD_FREQUENCIES[activeGrade];

      oscA.type = 'sine';
      oscB.type = 'triangle';
      oscA.frequency.value = freqA;
      oscB.frequency.value = freqB;

      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.7;

      masterGain.gain.value = 0.0001;
      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      oscA.start();
      oscB.start();
      const now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(0.032, now, 0.5);

      audioRef.current = { ctx, oscA, oscB, masterGain };
      setSoundEnabled(true);
    } catch {
      setSoundEnabled(false);
    }
  }, [activeGrade, soundEnabled, teardownAudio]);

  const goToScene = useCallback(
    (nextIndex: number) => {
      if (launchingPortal) return;
      const clamped = Math.max(0, Math.min(SCENES.length - 1, nextIndex));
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

  const handlePickPull = useCallback((choice: PullChoice) => {
    setSelectedPullId(choice.id);
    setHasPickedPull(true);
    writeLandingSeed({
      primaryPull: choice.id,
      bottleneck: choice.bottleneck,
    });
  }, []);

  const handlePickEnergy = useCallback((choice: EnergyChoice) => {
    setSelectedEnergyId(choice.id);
    writeLandingSeed({
      energyWindow: choice.id,
    });
  }, []);

  const handlePortalLaunch = useCallback(() => {
    writeLandingSeed({
      primaryPull: activePull.id,
      bottleneck: activePull.bottleneck,
      energyWindow: selectedEnergyId ?? undefined,
    });
    teardownAudio();
    setSoundEnabled(false);

    const enterTarget = onEnterOnboardingInterview ?? onEnterPreview;
    if (reduced) {
      enterTarget();
      return;
    }
    if (launchingPortal) return;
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
    teardownAudio,
  ]);

  const handleSkipToSignIn = useCallback(() => {
    teardownAudio();
    setSoundEnabled(false);
    if (isAuthenticated) onEnterWorkspace();
    else onOpenAuth();
  }, [isAuthenticated, onEnterWorkspace, onOpenAuth, teardownAudio]);

  // Keyboard support: ArrowRight, ArrowLeft, Enter — never auto-advances on a timer.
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

  const isPortal = currentScene.id === 'portal';

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed inset-0 h-svh w-screen overflow-hidden bg-canvas text-ink selection:bg-accent selection:text-accent-ink">
        {/* Continuous Ambient Camera Drift Layer (transform-only 18s breathing shot) */}
        <motion.div
          aria-hidden="true"
          animate={reduced ? undefined : { scale: [1, 1.055, 1] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          className="fixed inset-0 z-0 pointer-events-none origin-center will-change-transform"
        >
          <DepthFieldCanvas
            isDark={isDark}
            moodIndex={sceneIndex}
            energyMood={activeGrade}
          />
          <CinemaColorGrade isDark={isDark} grade={activeGrade} />
        </motion.div>

        {/* Subtle 35mm SVG Film-Grain Overlay (GPU-safe, zero network cost) */}
        <div
          aria-hidden="true"
          style={{ backgroundImage: FILM_GRAIN_DATA_URI, backgroundRepeat: 'repeat' }}
          className={cn(
            'pointer-events-none fixed inset-0 z-10',
            isDark ? 'opacity-[0.055]' : 'opacity-[0.032]'
          )}
        />

        {/* Soft lower-third cinema vignette for crisp subtitle legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 h-[44svh] z-10"
          style={{
            background: isDark
              ? 'linear-gradient(to top, rgba(6,6,8,0.68) 0%, rgba(6,6,8,0.22) 55%, rgba(6,6,8,0) 100%)'
              : 'linear-gradient(to top, rgba(236,236,232,0.72) 0%, rgba(236,236,232,0.24) 55%, rgba(236,236,232,0) 100%)',
          }}
        />

        {/* Top Cinema Letterbox Bar (opens slightly wider on portal via scaleY transform only) */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ scaleY: isPortal ? 0.62 : 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.9, ease: MOTION_EASE }}
          className="pointer-events-none fixed top-0 left-0 right-0 z-30 h-[clamp(74px,11svh,104px)] bg-[#070709] origin-top will-change-transform"
        />

        {/* Bottom Cinema Letterbox Bar (opens slightly wider on portal via scaleY transform only) */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ scaleY: isPortal ? 0.62 : 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.9, ease: MOTION_EASE }}
          className="pointer-events-none fixed bottom-0 left-0 right-0 z-30 h-[clamp(76px,11.5svh,108px)] bg-[#070709] origin-bottom will-change-transform"
        />

        {/* Minimal Top Corner Controls (inside top letterbox band) */}
        <header className="fixed top-0 left-0 right-0 z-40 h-[46px] sm:h-[54px] px-4 sm:px-8 flex items-center justify-between text-[#f2f1ed]">
          <button
            type="button"
            onClick={() => goToScene(0)}
            className="min-h-[44px] flex items-center gap-2.5 cursor-pointer shrink-0 hover:opacity-85 transition-opacity"
          >
            <span className="h-6 w-6 rounded-full bg-[#f2f1ed] text-[#070709] inline-flex items-center justify-center font-display text-[11px] font-semibold">
              F
            </span>
            <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.18em] whitespace-nowrap">
              FORMA
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="h-11 w-11 rounded-full text-[#d4d3ce] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        {/* Widescreen Film Frame Stage */}
        <main
          style={{ perspective: desktopTilt ? '1200px' : undefined }}
          className="relative z-20 h-full w-full flex flex-col justify-end px-4 sm:px-10 pt-[clamp(80px,12svh,114px)] pb-[clamp(82px,12.5svh,118px)] overflow-hidden"
        >
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={currentScene.id}
              custom={direction}
              variants={SCENE_VARIANTS}
              initial="enter"
              animate={
                launchingPortal && isPortal
                  ? { opacity: 0, scale: 1.16 }
                  : 'center'
              }
              exit="exit"
              transition={
                launchingPortal
                  ? { duration: 0.38, ease: MOTION_EASE }
                  : { duration: 0.48, ease: MOTION_EASE }
              }
              className="w-full max-w-4xl mx-auto h-full flex flex-col justify-between will-change-transform"
            >
              {/* SCENE 0: Opening Title Frame */}
              {currentScene.id === 'opening' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
                    <motion.p
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 0.65 }}
                      transition={{ duration: 0.7, ease: MOTION_EASE }}
                      className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.28em] text-ink-muted mb-4"
                    >
                      A personal operating environment
                    </motion.p>
                    <motion.h1
                      initial={reduced ? false : { opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.75, ease: MOTION_EASE }}
                      className="font-display text-6xl sm:text-8xl lg:text-[112px] font-semibold tracking-[0.14em] leading-none text-ink pl-[0.14em]"
                    >
                      FORMA
                    </motion.h1>
                  </div>

                  {/* Lower-third subtitle + minimal cue */}
                  <div className="pb-2 sm:pb-4 text-center space-y-5 max-w-2xl mx-auto">
                    <FilmSubtitleLine
                      text="A calmer place to think, plan, create, and grow."
                      className="font-display text-xl sm:text-2xl lg:text-[28px] font-medium tracking-[-0.025em] leading-snug text-ink"
                    />
                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleNext}
                        className="min-h-[46px] px-8 rounded-full bg-accent text-accent-ink text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Begin
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* SCENE 1: Beat 1 — What's pulling at you most right now? */}
              {currentScene.id === 'beat_pull' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={hasPickedPull ? activePull.id : 'unpicked'}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 1.02 }}
                        transition={{ duration: 0.32, ease: MOTION_EASE }}
                        className="space-y-3 max-w-xl"
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-muted">
                          Scene 02 · First choice
                        </p>
                        <p className="font-display text-2xl sm:text-4xl font-medium tracking-[-0.03em] leading-tight text-ink text-balance">
                          {hasPickedPull
                            ? activePull.reactionLine
                            : 'Every mind gets pulled in a different direction.'}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Lower-third dialogue + minimal translucent choice pills */}
                  <div className="pb-1 sm:pb-3 text-center space-y-4">
                    <FilmSubtitleLine
                      text="What's pulling at you most right now?"
                      className="font-display text-lg sm:text-2xl font-medium tracking-[-0.02em] text-ink"
                    />
                    <div className="flex flex-wrap items-center justify-center gap-2 max-w-2xl mx-auto">
                      {PULL_CHOICES.map((choice) => {
                        const active = hasPickedPull && selectedPullId === choice.id;
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            onClick={() => handlePickPull(choice)}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[44px] px-4 sm:px-5 rounded-full border text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-200 cursor-pointer active:scale-[0.98]',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface/72 border-rule-strong/75 text-ink hover:bg-surface/92'
                            )}
                          >
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            <span>{choice.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleNext}
                        className="min-h-[44px] px-7 rounded-full border border-rule-strong bg-surface/80 text-ink text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                      >
                        Continue
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* SCENE 2: Live Response Demonstration */}
              {currentScene.id === 'response' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center py-2">
                    <OpenResponseVisual pull={activePull} desktopTilt={desktopTilt} />
                  </div>

                  <div className="pb-1 sm:pb-3 text-center space-y-4 max-w-2xl mx-auto">
                    <FilmSubtitleLine
                      text={activePull.subtitle}
                      className="font-display text-lg sm:text-2xl font-medium tracking-[-0.02em] leading-snug text-ink"
                    />
                    <button
                      type="button"
                      onClick={handleNext}
                      className="min-h-[46px] px-7 rounded-full bg-accent text-accent-ink text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Continue
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* SCENE 3: Beat 2 — When does your mind actually wake up? */}
              {currentScene.id === 'beat_energy' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeEnergy.id}
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 1.04 }}
                        transition={{ duration: 0.34, ease: MOTION_EASE }}
                        className="space-y-2"
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-ink-muted">
                          {activeEnergy.moodLabel}
                        </p>
                        <p className="font-display text-6xl sm:text-8xl font-semibold tracking-[-0.04em] leading-none tabular-nums text-ink">
                          {activeEnergy.clock}
                        </p>
                        <p className="font-mono text-[11px] text-ink-secondary pt-1">
                          {activeEnergy.boundaries}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Lower-third question + translucent energy pills */}
                  <div className="pb-1 sm:pb-3 text-center space-y-4">
                    <FilmSubtitleLine
                      text="When does your mind actually wake up?"
                      className="font-display text-lg sm:text-2xl font-medium tracking-[-0.02em] text-ink"
                    />
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {ENERGY_CHOICES.map((choice) => {
                        const Icon = choice.icon;
                        const active = selectedEnergyId === choice.id;
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            onClick={() => handlePickEnergy(choice)}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[44px] px-5 rounded-full border text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-200 cursor-pointer active:scale-[0.98]',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface/72 border-rule-strong/75 text-ink hover:bg-surface/92'
                            )}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{choice.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleNext}
                        className="min-h-[44px] px-7 rounded-full border border-rule-strong bg-surface/80 text-ink text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                      >
                        Continue
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* SCENE 4: Beat 3 — Finale Portal (letterbox bars open slightly wider) */}
              {currentScene.id === 'portal' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-2 space-y-5">
                    <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.24em] text-ink-muted">
                      {activePull.shortLabel} · {activeEnergy.label} ({activeEnergy.clock})
                    </p>
                    <h2 className="font-display text-4xl sm:text-6xl lg:text-[66px] font-semibold tracking-[-0.04em] leading-[1.03] text-ink text-balance max-w-3xl">
                      Your calmer space is ready to build.
                    </h2>
                  </div>

                  <div className="pb-2 sm:pb-4 text-center space-y-5 max-w-2xl mx-auto">
                    <FilmSubtitleLine
                      text="Finish your life-area setup in under two minutes — your intro choices are already saved."
                      className="text-sm sm:text-lg text-ink-secondary leading-relaxed"
                      wordDelay={0.03}
                    />
                    <button
                      type="button"
                      onClick={handlePortalLaunch}
                      disabled={launchingPortal}
                      className="min-h-[50px] px-9 rounded-full bg-accent text-accent-ink text-sm sm:text-base font-medium inline-flex items-center gap-2.5 hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
                    >
                      Personalise &amp; Enter FORMA
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Subtle Bottom Corner Controls (inside bottom letterbox band) */}
        <footer className="fixed bottom-0 left-0 right-0 z-40 h-[46px] sm:h-[56px] px-4 sm:px-8 flex items-center justify-between gap-2 text-[#f2f1ed]">
          {/* Left corner: Back + scene dot indicator */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              disabled={sceneIndex === 0}
              aria-label="Previous scene"
              className="min-h-[44px] min-w-[44px] rounded-full text-[#d4d3ce] hover:text-white inline-flex items-center justify-center gap-1.5 text-xs transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div
              role="tablist"
              aria-label="Film scenes"
              className="flex items-center gap-1"
            >
              {SCENES.map((scene, idx) => {
                const active = idx === sceneIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Scene ${scene.index}: ${scene.label}`}
                    onClick={() => goToScene(idx)}
                    className="min-h-[44px] min-w-[20px] flex items-center justify-center cursor-pointer group"
                  >
                    <span
                      className={cn(
                        'block rounded-full transition-[transform,opacity] duration-300',
                        active
                          ? 'w-4 h-1.5 bg-[#f2f1ed] opacity-100'
                          : 'w-1.5 h-1.5 bg-[#f2f1ed] opacity-35 group-hover:opacity-75'
                      )}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right corner: Optional ambient audio toggle + Skip to sign in */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute ambient tone' : 'Enable subtle ambient tone'}
              aria-pressed={soundEnabled}
              className="min-h-[44px] min-w-[44px] rounded-full text-[#d4d3ce] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4 opacity-75" />
              )}
            </button>

            <button
              type="button"
              onClick={handleSkipToSignIn}
              className="min-h-[44px] px-2.5 sm:px-3 text-xs text-[#d4d3ce] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {isAuthenticated ? 'Skip to app' : 'Skip to sign in'}
            </button>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
