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
  BLUEPRINT_SPRING,
  DepthEnergyMood,
  DepthFieldCanvas,
  FilmSubtitleLine,
  MOTION_EASE,
  playTactileClick,
  PointerTiltCard,
  useDocumentScrollLock,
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
  { id: 'beat_pull', index: '02', label: 'Weight' },
  { id: 'response', index: '03', label: 'Clear out' },
  { id: 'beat_energy', index: '04', label: 'Rhythm' },
  { id: 'portal', index: '05', label: 'Enter' },
];

interface PullChoice {
  id: LandingPullId;
  bottleneck: LandingBottleneckId;
  label: string;
  shortLabel: string;
  grade: DepthEnergyMood;
  payoffTitle: string;
  subtitle: string;
}

const PULL_CHOICES: readonly PullChoice[] = [
  {
    id: 'overwhelm',
    bottleneck: 'overwhelm',
    label: 'Too much in my head',
    shortLabel: 'Calm 3-action cap',
    grade: 'slate_noise',
    payoffTitle: 'Watch your day clear out.',
    subtitle: 'Seven noisy items tuck away quietly. Three clear priorities stay in sight.',
  },
  {
    id: 'consistency',
    bottleneck: 'forgetting',
    label: 'Keeping habits going',
    shortLabel: 'Gentle anchor cues',
    grade: 'sage_rhythm',
    payoffTitle: 'Stop restarting from zero.',
    subtitle: 'No red streaks or guilt. Habits rest quietly on moments you already keep.',
  },
  {
    id: 'work_life_blur',
    bottleneck: 'shifting_schedule',
    label: 'Work spilling into life',
    shortLabel: 'Flexible windows',
    grade: 'warm_stone',
    payoffTitle: 'Draw a softer boundary.',
    subtitle: 'Days shift without breaking. Turn on Light Day and protect your evening.',
  },
  {
    id: 'restart',
    bottleneck: 'low_energy',
    label: 'Coming back after off days',
    shortLabel: 'Quiet Fresh Start',
    grade: 'dusk_pewter',
    payoffTitle: 'Come back without the wall.',
    subtitle: 'Unfinished things wait quietly. Pick one small step and move forward.',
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
    subtitle: 'First light brings clarity. Your plan meets you while the room is still quiet.',
    icon: Sunrise,
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    clock: '13:30',
    grade: 'afternoon',
    moodLabel: 'Soft daylight neutral',
    boundaries: 'Plan 08–12 · Reset 12–18 · Close 18+',
    subtitle: 'Steady daylight pace. Your deepest block lands after the morning settles.',
    icon: Sun,
  },
  {
    id: 'late_night',
    label: 'Late night',
    clock: '21:30',
    grade: 'late_night',
    moodLabel: 'Deep indigo twilight',
    boundaries: 'Plan 10–15 · Reset 15–20 · Close 20+',
    subtitle: 'Still evening air. Your best thinking opens up once the noise goes down.',
    icon: Moon,
  },
];

const CHORD_FREQUENCIES: Record<DepthEnergyMood, readonly [number, number]> = {
  neutral: [146.83, 220.0],
  slate_noise: [130.81, 196.0],
  sage_rhythm: [164.81, 246.94],
  warm_stone: [155.56, 233.08],
  dusk_pewter: [138.59, 207.65],
  early_morning: [174.61, 261.63],
  afternoon: [164.81, 246.94],
  late_night: [110.0, 164.81],
};

const NOISE_TASKS = [
  'Finish slide deck draft',
  'Reply to Maya about Thursday',
  'Walk 20 min before sunset',
  'Sort cloud storage folders',
  'Book dentist follow-up',
  'Audit recurring subscriptions',
  'Skim article saved last week',
];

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
 * Full-bleed atmospheric color-grade washes cross-fading strictly via opacity.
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
        'radial-gradient(ellipse 90% 80% at 48% 38%, rgba(56, 98, 148, 0.25), rgba(92, 130, 174, 0.1) 48%, rgba(232, 234, 238, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 48% 38%, rgba(74, 128, 192, 0.3), rgba(32, 58, 96, 0.14) 50%, rgba(8, 10, 14, 0) 78%)',
    },
    {
      id: 'sage_rhythm',
      light:
        'radial-gradient(ellipse 90% 80% at 52% 40%, rgba(58, 126, 104, 0.24), rgba(98, 152, 134, 0.09) 48%, rgba(232, 236, 234, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 52% 40%, rgba(74, 152, 126, 0.26), rgba(30, 68, 56, 0.12) 50%, rgba(8, 10, 10, 0) 78%)',
    },
    {
      id: 'warm_stone',
      light:
        'radial-gradient(ellipse 90% 80% at 54% 40%, rgba(164, 136, 98, 0.24), rgba(196, 176, 146, 0.1) 48%, rgba(236, 234, 230, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 54% 40%, rgba(186, 158, 118, 0.24), rgba(88, 72, 52, 0.12) 50%, rgba(10, 10, 8, 0) 78%)',
    },
    {
      id: 'dusk_pewter',
      light:
        'radial-gradient(ellipse 90% 80% at 50% 44%, rgba(98, 94, 136, 0.24), rgba(132, 128, 162, 0.09) 48%, rgba(234, 234, 236, 0) 78%)',
      dark:
        'radial-gradient(ellipse 90% 80% at 50% 44%, rgba(122, 116, 168, 0.28), rgba(52, 48, 82, 0.13) 50%, rgba(8, 8, 12, 0) 78%)',
    },
    {
      id: 'early_morning',
      light:
        'radial-gradient(ellipse 92% 82% at 44% 34%, rgba(236, 164, 68, 0.36), rgba(246, 206, 132, 0.14) 46%, rgba(238, 234, 224, 0) 78%)',
      dark:
        'radial-gradient(ellipse 92% 82% at 44% 34%, rgba(244, 174, 78, 0.32), rgba(146, 86, 30, 0.14) 48%, rgba(10, 8, 6, 0) 78%)',
    },
    {
      id: 'afternoon',
      light:
        'radial-gradient(ellipse 92% 82% at 56% 36%, rgba(212, 206, 192, 0.34), rgba(234, 232, 226, 0.14) 48%, rgba(236, 236, 232, 0) 78%)',
      dark:
        'radial-gradient(ellipse 92% 82% at 56% 36%, rgba(226, 222, 212, 0.22), rgba(112, 108, 98, 0.1) 50%, rgba(10, 10, 10, 0) 78%)',
    },
    {
      id: 'late_night',
      light:
        'radial-gradient(ellipse 92% 82% at 52% 46%, rgba(56, 72, 168, 0.3), rgba(74, 92, 184, 0.12) 46%, rgba(228, 230, 238, 0) 78%)',
      dark:
        'radial-gradient(ellipse 92% 82% at 52% 46%, rgba(78, 104, 218, 0.36), rgba(34, 44, 118, 0.18) 48%, rgba(6, 6, 12, 0) 78%)',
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
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] sm:w-[740px] h-[500px] sm:h-[740px] opacity-50">
        <div className="absolute inset-0 rounded-full border border-rule/75 forma-orbit-slow" />
        <div className="absolute inset-16 rounded-full border border-rule/75 forma-orbit-reverse" />
      </div>
    </div>
  );
}

/**
 * Live reactive miniature of FORMA's actual Overview workspace right inside the widescreen frame.
 * Visibly clears noise, aligns anchors, shifts rhythm windows, and updates clock immediately on input.
 */
function WorkspaceMiniature({
  pull,
  hasPickedPull,
  energy,
  interactive,
  desktopTilt,
  onClickSound,
}: {
  pull: PullChoice;
  hasPickedPull: boolean;
  energy: EnergyChoice;
  interactive: boolean;
  desktopTilt: boolean;
  onClickSound: () => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const [peekLater, setPeekLater] = useState(false);
  const [anchors, setAnchors] = useState([true, false, true]);
  const [lightDay, setLightDay] = useState(false);
  const [pickedOne, setPickedOne] = useState(false);

  const visibleTasks = hasPickedPull && pull.id === 'overwhelm' ? NOISE_TASKS.slice(0, 3) : NOISE_TASKS.slice(0, 5);
  const modeLabel = hasPickedPull ? pull.shortLabel : 'Unfiltered day';

  return (
    <PointerTiltCard
      maxTiltDeg={4}
      disabled={!desktopTilt}
      className="w-full max-w-[540px] mx-auto"
    >
      <div className="rounded-[24px] border border-rule-strong/80 bg-surface/82 overflow-hidden forma-float-shadow text-left">
        {/* Mini OS Top Strip */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-rule/80 bg-canvas/55">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-accent shrink-0" />
            <span className="font-display text-xs sm:text-sm font-semibold tracking-[-0.02em] text-ink">
              Today.
            </span>
            <span className="font-mono text-[10px] text-ink-muted truncate hidden sm:inline">
              · {modeLabel}
            </span>
          </div>
          <span className="font-mono text-[10px] sm:text-[11px] tabular-nums text-ink-secondary shrink-0">
            {energy.clock}
          </span>
        </div>

        {/* Mini OS Reactive Body */}
        <div className="p-4 sm:p-5 space-y-3">
          {(!hasPickedPull || pull.id === 'overwhelm') && (
            <div className="space-y-1.5">
              <AnimatePresence initial={false}>
                {visibleTasks.map((task, idx) => (
                  <motion.div
                    key={task}
                    initial={reduced ? false : { opacity: 0, y: -4 }}
                    animate={{
                      opacity: !hasPickedPull && idx >= 3 ? 0.42 : 1,
                      y: 0,
                    }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
                    transition={reduced ? { duration: 0 } : BLUEPRINT_SPRING}
                    className="flex items-center justify-between gap-3 rounded-xl border border-rule/75 bg-canvas/60 px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                      0{idx + 1}
                    </span>
                    <span className="flex-1 text-ink font-medium truncate">{task}</span>
                    {idx < 3 && (
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted shrink-0">
                        {hasPickedPull ? 'Focus' : 'Open'}
                      </span>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>

              {hasPickedPull && interactive && (
                <button
                  type="button"
                  onClick={() => {
                    onClickSound();
                    setPeekLater((v) => !v);
                  }}
                  className="w-full min-h-[44px] rounded-full border border-dashed border-rule-strong/80 px-4 flex items-center justify-between text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  <span>
                    {peekLater
                      ? '4 quiet items tucked in Later'
                      : '4 lower-priority items cleared out'}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink">
                    {peekLater ? 'Hide' : 'Peek'}
                  </span>
                </button>
              )}
            </div>
          )}

          {hasPickedPull && pull.id === 'consistency' && (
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
                    onClick={() => {
                      if (!interactive) return;
                      onClickSound();
                      setAnchors((prev) => prev.map((v, i) => (i === idx ? !v : v)));
                    }}
                    className={cn(
                      'w-full min-h-[44px] rounded-xl border border-rule/75 bg-canvas/60 px-3.5 flex items-center justify-between gap-3 text-left transition-colors',
                      interactive ? 'cursor-pointer hover:border-rule-strong' : 'cursor-default'
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          'h-4 w-4 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                          done
                            ? 'bg-accent border-accent text-accent-ink'
                            : 'border-rule-strong bg-transparent'
                        )}
                      >
                        {done && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span
                        className={cn(
                          'text-xs font-medium truncate',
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

          {hasPickedPull && pull.id === 'work_life_blur' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Core', val: lightDay ? '90m' : '3h' },
                  { label: 'Margin', val: lightDay ? 'Protected' : 'Flexible' },
                  { label: 'Off-grid', val: '18:00' },
                ].map((win) => (
                  <div
                    key={win.label}
                    className="rounded-xl border border-rule/80 bg-canvas/60 py-2.5 px-2"
                  >
                    <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-muted">
                      {win.label}
                    </p>
                    <p className="font-display text-sm font-semibold text-ink mt-0.5 tabular-nums">
                      {win.val}
                    </p>
                  </div>
                ))}
              </div>
              {interactive && (
                <button
                  type="button"
                  onClick={() => {
                    onClickSound();
                    setLightDay((v) => !v);
                  }}
                  className={cn(
                    'w-full min-h-[44px] rounded-full border px-4 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer',
                    lightDay
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'border-rule-strong/80 text-ink hover:bg-surface'
                  )}
                >
                  <span>{lightDay ? 'Light Day active' : 'Toggle Light Day'}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em]">
                    {lightDay ? 'On' : 'Off'}
                  </span>
                </button>
              )}
            </div>
          )}

          {hasPickedPull && pull.id === 'restart' && (
            <div className="rounded-xl border border-rule/80 bg-canvas/60 p-3.5 space-y-2.5">
              <p className="text-xs text-ink leading-relaxed">
                {pickedOne
                  ? 'One item moved to Today. Everything else waits quietly without red warnings.'
                  : '3 unfinished items carried softly. Pick just one step to start.'}
              </p>
              {interactive && (
                <button
                  type="button"
                  onClick={() => {
                    onClickSound();
                    setPickedOne((v) => !v);
                  }}
                  className={cn(
                    'min-h-[44px] px-4 rounded-full border text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer',
                    pickedOne
                      ? 'bg-surface border-rule-strong text-ink'
                      : 'bg-accent text-accent-ink border-accent'
                  )}
                >
                  {pickedOne && <Check className="w-3.5 h-3.5" />}
                  {pickedOne ? 'One step chosen' : 'Pick 1 for today'}
                </button>
              )}
            </div>
          )}

          {/* Rhythm arc footer inside miniature */}
          <div className="pt-2 border-t border-rule/60 flex items-center justify-between text-[10px] font-mono text-ink-muted">
            <span className="truncate">{energy.boundaries}</span>
            <span className="uppercase tracking-[0.1em] shrink-0 ml-2">{energy.label}</span>
          </div>
        </div>
      </div>
    </PointerTiltCard>
  );
}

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

  // Eliminate double scrollbars completely while the film is mounted.
  useDocumentScrollLock(true);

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

  const activeGrade: DepthEnergyMood = selectedEnergyId
    ? activeEnergy.grade
    : hasPickedPull
    ? activePull.grade
    : 'neutral';

  const triggerClickSound = useCallback(() => {
    if (!soundEnabled) return;
    playTactileClick(audioRef.current?.ctx ?? null);
  }, [soundEnabled]);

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
      masterGain.gain.setTargetAtTime(0.03, now, 0.5);

      audioRef.current = { ctx, oscA, oscB, masterGain };
      setSoundEnabled(true);
      playTactileClick(ctx);
    } catch {
      setSoundEnabled(false);
    }
  }, [activeGrade, soundEnabled, teardownAudio]);

  const goToScene = useCallback(
    (nextIndex: number) => {
      if (launchingPortal) return;
      const clamped = Math.max(0, Math.min(SCENES.length - 1, nextIndex));
      if (clamped === sceneIndex) return;
      triggerClickSound();
      setDirection(clamped > sceneIndex ? 1 : -1);
      setSceneIndex(clamped);
    },
    [sceneIndex, launchingPortal, triggerClickSound]
  );

  const handleNext = useCallback(() => {
    goToScene(sceneIndex + 1);
  }, [goToScene, sceneIndex]);

  const handleBack = useCallback(() => {
    goToScene(sceneIndex - 1);
  }, [goToScene, sceneIndex]);

  const handlePickPull = useCallback(
    (choice: PullChoice) => {
      triggerClickSound();
      setSelectedPullId(choice.id);
      setHasPickedPull(true);
      writeLandingSeed({
        primaryPull: choice.id,
        bottleneck: choice.bottleneck,
      });
    },
    [triggerClickSound]
  );

  const handlePickEnergy = useCallback(
    (choice: EnergyChoice) => {
      triggerClickSound();
      setSelectedEnergyId(choice.id);
      writeLandingSeed({
        energyWindow: choice.id,
      });
    },
    [triggerClickSound]
  );

  const handlePortalLaunch = useCallback(() => {
    triggerClickSound();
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
    }, 360);
  }, [
    activePull.bottleneck,
    activePull.id,
    launchingPortal,
    onEnterOnboardingInterview,
    onEnterPreview,
    reduced,
    selectedEnergyId,
    teardownAudio,
    triggerClickSound,
  ]);

  const handleSkipToSignIn = useCallback(() => {
    teardownAudio();
    setSoundEnabled(false);
    if (isAuthenticated) onEnterWorkspace();
    else onOpenAuth();
  }, [isAuthenticated, onEnterWorkspace, onOpenAuth, teardownAudio]);

  // Keyboard support: ArrowRight, ArrowLeft, Enter — zero auto-advance timers.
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
        {/* Continuous Ambient Camera Push-in & Subtle Parallax Layer (transform-only) */}
        <motion.div
          aria-hidden="true"
          animate={
            reduced
              ? undefined
              : { scale: [1, 1.055, 1], x: [-6, 6, -6], y: [-3, 3, -3] }
          }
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

        {/* Anamorphic Vignette */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 76% 68% at 50% 50%, rgba(0,0,0,0) 45%, rgba(4,4,6,0.68) 100%)'
              : 'radial-gradient(ellipse 80% 72% at 50% 50%, rgba(0,0,0,0) 54%, rgba(20,20,24,0.16) 100%)',
          }}
        />

        {/* Subtle 35mm SVG Film-Grain Overlay */}
        <div
          aria-hidden="true"
          style={{ backgroundImage: FILM_GRAIN_DATA_URI, backgroundRepeat: 'repeat' }}
          className={cn(
            'pointer-events-none fixed inset-0 z-10',
            isDark ? 'opacity-[0.055]' : 'opacity-[0.032]'
          )}
        />

        {/* Matte Cinema Letterbox Bars (open slightly wider on portal via scaleY transform only) */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ scaleY: isPortal ? 0.62 : 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.9, ease: MOTION_EASE }}
          className="pointer-events-none fixed top-0 left-0 right-0 z-30 h-[clamp(74px,11svh,104px)] bg-[#070709] origin-top will-change-transform"
        />
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ scaleY: isPortal ? 0.62 : 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.9, ease: MOTION_EASE }}
          className="pointer-events-none fixed bottom-0 left-0 right-0 z-30 h-[clamp(76px,11.5svh,108px)] bg-[#070709] origin-bottom will-change-transform"
        />

        {/* Top Corner Controls (inside top letterbox band) */}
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
            onClick={() => {
              triggerClickSound();
              onToggleTheme();
            }}
            aria-label="Toggle theme"
            className="h-11 w-11 rounded-full text-[#d4d3ce] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        {/* Widescreen Film Frame Stage (strictly zero scrollbar) */}
        <main
          style={{ perspective: desktopTilt ? '1200px' : undefined }}
          className="relative z-20 h-full w-full flex flex-col justify-between px-4 sm:px-10 pt-[clamp(80px,12svh,114px)] pb-[clamp(82px,12.5svh,118px)] overflow-hidden"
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
                  ? { duration: 0.36, ease: MOTION_EASE }
                  : { duration: 0.45, ease: MOTION_EASE }
              }
              className="w-full max-w-4xl mx-auto h-full flex flex-col justify-between will-change-transform"
            >
              {/* SCENE 01: High-retention human hook */}
              {currentScene.id === 'opening' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-2 gap-4">
                    <motion.p
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 0.65 }}
                      transition={{ duration: 0.6, ease: MOTION_EASE }}
                      className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.26em] text-ink-muted tabular-nums"
                    >
                      01 / 05
                    </motion.p>
                    <motion.h1
                      initial={reduced ? false : { opacity: 0, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.7, ease: MOTION_EASE }}
                      className="font-display text-3xl sm:text-5xl lg:text-[62px] font-semibold tracking-[-0.038em] leading-[1.05] text-ink text-balance max-w-3xl"
                    >
                      Your brain wasn&apos;t built to hold forty open tabs at once.
                    </motion.h1>
                  </div>

                  <div className="pb-1 sm:pb-3 text-center space-y-4 max-w-2xl mx-auto">
                    <FilmSubtitleLine
                      text="Meet a quiet space that puts everything back where it belongs."
                      className="font-display text-lg sm:text-2xl font-medium tracking-[-0.02em] leading-snug text-ink-secondary"
                    />
                    <button
                      type="button"
                      onClick={handleNext}
                      className="min-h-[48px] px-8 rounded-full bg-accent text-accent-ink text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      Begin
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* SCENE 02: Beat 1 — Instant live reactive miniature */}
              {currentScene.id === 'beat_pull' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center py-1 min-h-0">
                    <WorkspaceMiniature
                      pull={activePull}
                      hasPickedPull={hasPickedPull}
                      energy={activeEnergy}
                      interactive={false}
                      desktopTilt={desktopTilt}
                      onClickSound={triggerClickSound}
                    />
                  </div>

                  <div className="pt-2 pb-1 text-center space-y-3">
                    <FilmSubtitleLine
                      text="What's weighing on you most today?"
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
                              'min-h-[44px] px-4 sm:px-5 rounded-full border text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer active:scale-[0.98]',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface/76 border-rule-strong/75 text-ink hover:bg-surface/96'
                            )}
                          >
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            <span>{choice.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="min-h-[44px] px-7 rounded-full border border-rule-strong bg-surface/85 text-ink text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                    >
                      Continue
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* SCENE 03: Immediate personal payoff ("Watch your day clear out.") */}
              {currentScene.id === 'response' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center gap-4 min-h-0">
                    <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-ink text-center">
                      {activePull.payoffTitle}
                    </h2>
                    <WorkspaceMiniature
                      pull={activePull}
                      hasPickedPull
                      energy={activeEnergy}
                      interactive
                      desktopTilt={desktopTilt}
                      onClickSound={triggerClickSound}
                    />
                  </div>

                  <div className="pt-2 pb-1 text-center space-y-3 max-w-2xl mx-auto">
                    <FilmSubtitleLine
                      text={activePull.subtitle}
                      className="text-sm sm:text-lg text-ink-secondary leading-snug"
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

              {/* SCENE 04: Beat 2 — Time-of-day lighting shift + live clock */}
              {currentScene.id === 'beat_energy' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 min-h-0">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeEnergy.id}
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 1.04 }}
                        transition={{ duration: 0.3, ease: MOTION_EASE }}
                        className="space-y-1.5"
                      >
                        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-muted">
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

                  <div className="pt-2 pb-1 text-center space-y-3">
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
                              'min-h-[44px] px-5 rounded-full border text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-150 cursor-pointer active:scale-[0.98]',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-surface/76 border-rule-strong/75 text-ink hover:bg-surface/96'
                            )}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{choice.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="min-h-[44px] px-7 rounded-full border border-rule-strong bg-surface/85 text-ink text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                    >
                      Continue
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* SCENE 05: Finale Portal — letterbox bars open slightly wider */}
              {currentScene.id === 'portal' && (
                <>
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-2 space-y-5">
                    <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-ink-muted tabular-nums">
                      {activePull.shortLabel} · {activeEnergy.label} ({activeEnergy.clock})
                    </p>
                    <h2 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.04em] leading-[1.03] text-ink text-balance max-w-3xl">
                      Your calmer space is ready to build.
                    </h2>
                  </div>

                  <div className="pb-2 sm:pb-4 text-center space-y-5 max-w-xl mx-auto">
                    <FilmSubtitleLine
                      text="Your answers carry forward — no repeated questions."
                      className="text-sm sm:text-lg text-ink-secondary"
                      wordDelay={0.035}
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

        {/* Bottom Corner Controls (inside bottom letterbox band) */}
        <footer className="fixed bottom-0 left-0 right-0 z-40 h-[46px] sm:h-[56px] px-4 sm:px-8 flex items-center justify-between gap-2 text-[#f2f1ed]">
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

            <div role="tablist" aria-label="Film scenes" className="flex items-center gap-1">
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
                        'block rounded-full transition-[transform,opacity] duration-250',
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

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute sound' : 'Enable ambient & click sound'}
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
