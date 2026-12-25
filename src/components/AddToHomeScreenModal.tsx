import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  X,
} from 'lucide-react';
import { FormaMark } from './FormaMark';
import { MOTION_EASE, useDocumentScrollLock } from './MotionPrimitives';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { cn } from '../lib/utils';

type WalkthroughStep = 0 | 1 | 2;

const STEP_DURATION_MS = 2800;

interface HomeScreenInstallAnimationProps {
  step: WalkthroughStep;
  isIOS: boolean;
  isDark: boolean;
  compact?: boolean;
}

/**
 * Monochrome 3-beat architectural phone walkthrough showing how to pin FORMA
 * to the device home screen. Beat 0: tap Share / menu. Beat 1: tap Add to Home
 * Screen. Beat 2: FORMA icon lands on the home screen grid.
 */
export function HomeScreenInstallAnimation({
  step,
  isIOS,
  isDark,
  compact = false,
}: HomeScreenInstallAnimationProps) {
  const reduced = Boolean(useReducedMotion());

  const frameClass = isDark
    ? 'bg-[#0C0C0E] border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.55)]'
    : 'bg-[#F8F8F5] border-black/14 shadow-[0_20px_50px_rgba(11,11,12,0.12)]';
  const screenBg = isDark ? 'bg-[#060607]' : 'bg-[#ECECE8]';
  const surfaceClass = isDark ? 'bg-[#151518] border-white/10' : 'bg-white border-black/10';
  const inkClass = isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]';
  const mutedClass = isDark ? 'text-[#8F8F99]' : 'text-[#66666E]';
  const barClass = isDark
    ? 'bg-[#111114]/95 border-white/10'
    : 'bg-white/95 border-black/10';
  const tileIdle = isDark ? 'bg-white/[0.08]' : 'bg-black/[0.07]';
  const formaIconBg = isDark ? 'bg-[#F5F5F3] text-[#08080A]' : 'bg-[#0B0B0C] text-[#FFFFFF]';
  const ringBorder = isDark ? 'border-[#F5F5F3]/80' : 'border-[#0B0B0C]/80';
  const pulseBg = isDark ? 'bg-white/18' : 'bg-black/14';

  const pulseTransition = reduced
    ? { duration: 0.01 }
    : { duration: 1.35, repeat: Infinity, ease: 'easeOut' as const };

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative mx-auto rounded-[28px] border p-2 select-none',
        compact ? 'w-[186px] h-[256px]' : 'w-[208px] sm:w-[222px] h-[296px] sm:h-[314px]',
        frameClass
      )}
    >
      {/* Subtle top speaker notch */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 h-1.5 w-12 rounded-full bg-current opacity-15" />

      {/* Phone viewport */}
      <div
        className={cn(
          'relative w-full h-full rounded-[20px] overflow-hidden border',
          isDark ? 'border-white/8' : 'border-black/8',
          screenBg
        )}
      >
        <AnimatePresence mode="wait">
          {step < 2 ? (
            <motion.div
              key="browser-stage"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.28, ease: MOTION_EASE }}
              className="absolute inset-0 flex flex-col justify-between"
            >
              {/* Simulated minimal FORMA page inside browser */}
              <div className="px-3.5 pt-7 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <FormaMark className={cn('w-3 h-3', inkClass)} />
                  <span className={cn('font-display text-[9px] font-semibold tracking-[0.2em]', inkClass)}>
                    FORMA
                  </span>
                </div>
                <div className={cn('rounded-xl border p-2.5 space-y-1.5', surfaceClass)}>
                  <div className={cn('h-1.5 w-14 rounded-full', isDark ? 'bg-white/60' : 'bg-black/60')} />
                  <div className={cn('h-1.5 w-24 rounded-full', isDark ? 'bg-white/18' : 'bg-black/14')} />
                  <div className={cn('h-1.5 w-20 rounded-full', isDark ? 'bg-white/12' : 'bg-black/10')} />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className={cn('h-10 rounded-lg border', surfaceClass)} />
                  <div className={cn('h-10 rounded-lg border', surfaceClass)} />
                </div>
              </div>

              {/* Animated Share / Install Sheet sliding up on Beat 1 */}
              <AnimatePresence>
                {step === 1 && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className={cn(
                        'absolute inset-0 z-10',
                        isDark ? 'bg-black/50' : 'bg-black/20'
                      )}
                    />
                    <motion.div
                      initial={reduced ? false : { y: '100%' }}
                      animate={{ y: 0 }}
                      exit={reduced ? { opacity: 0 } : { y: '100%' }}
                      transition={
                        reduced
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 320, damping: 30 }
                      }
                      className={cn(
                        'relative z-20 mx-2 mb-2 rounded-2xl border p-2.5 space-y-2 shadow-xl',
                        isDark ? 'bg-[#17171B] border-white/14' : 'bg-white border-black/12'
                      )}
                    >
                      <div className="flex items-center justify-center">
                        <span className={cn('h-1 w-7 rounded-full', tileIdle)} />
                      </div>

                      <div className="flex items-center gap-2 px-1 pb-1.5 border-b border-current/10">
                        <div className={cn('w-6 h-6 rounded-md flex items-center justify-center shrink-0', formaIconBg)}>
                          <FormaMark className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className={cn('text-[10px] font-semibold leading-tight', inkClass)}>
                            FORMA
                          </p>
                          <p className={cn('text-[8px] font-mono leading-tight', mutedClass)}>
                            forma.amstreem.com
                          </p>
                        </div>
                      </div>

                      {/* Highlighted "Add to Home Screen" row with animated tap ripple */}
                      <div
                        className={cn(
                          'relative rounded-xl border px-2 py-2 flex items-center justify-between gap-1.5',
                          isDark
                            ? 'bg-white/[0.08] border-white/25'
                            : 'bg-black/[0.05] border-black/22'
                        )}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <PlusSquare className={cn('w-3 h-3 shrink-0', inkClass)} />
                          <span className={cn('font-semibold whitespace-nowrap', compact ? 'text-[7.5px]' : 'text-[8.5px]', inkClass)}>
                            Add to Home Screen
                          </span>
                        </div>
                        <span className="relative flex h-3.5 w-3.5 items-center justify-center shrink-0">
                          <motion.span
                            initial={{ scale: 0.7, opacity: 0.9 }}
                            animate={reduced ? { scale: 1, opacity: 0.5 } : { scale: 2.1, opacity: 0 }}
                            transition={pulseTransition}
                            className={cn('absolute inset-0 rounded-full', pulseBg)}
                          />
                          <span className={cn('relative h-2.5 w-2.5 rounded-full border-[1.5px]', ringBorder)} />
                        </span>
                      </div>

                      <div className="px-2.5 py-1 flex items-center gap-2 opacity-40">
                        <span className={cn('h-2.5 w-2.5 rounded-sm', tileIdle)} />
                        <span className={cn('h-1.5 w-16 rounded-full', tileIdle)} />
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>

              {/* Browser bottom toolbar (Beat 0 highlights Share or Menu icon) */}
              {step === 0 && (
                <div
                  className={cn(
                    'relative z-20 h-11 px-4 border-t flex items-center justify-between',
                    barClass
                  )}
                >
                  <span className={cn('font-mono text-[8px] tracking-wider uppercase', mutedClass)}>
                    forma.amstreem
                  </span>

                  <div className="relative flex items-center justify-center">
                    <motion.span
                      initial={{ scale: 0.8, opacity: 0.9 }}
                      animate={reduced ? { scale: 1, opacity: 0.4 } : { scale: 2.1, opacity: 0 }}
                      transition={pulseTransition}
                      className={cn('absolute w-7 h-7 rounded-full', pulseBg)}
                    />
                    <motion.div
                      animate={reduced ? undefined : { scale: [1, 1.12, 1] }}
                      transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
                      className={cn(
                        'relative w-7 h-7 rounded-full border-[1.5px] flex items-center justify-center',
                        ringBorder,
                        isDark ? 'bg-[#1D1D22]' : 'bg-white'
                      )}
                    >
                      {isIOS ? (
                        <Share className={cn('w-3.5 h-3.5', inkClass)} />
                      ) : (
                        <MoreVertical className={cn('w-3.5 h-3.5', inkClass)} />
                      )}
                    </motion.div>
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            /* Beat 2: Minimalist Home Screen showing FORMA pinned icon */
            <motion.div
              key="homescreen-stage"
              initial={reduced ? false : { opacity: 0, scale: 1.03 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: MOTION_EASE }}
              className="absolute inset-0 px-4 pt-9 pb-5 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="text-center space-y-0.5">
                  <p className={cn('font-display text-lg font-semibold tracking-tight tabular-nums leading-none', inkClass)}>
                    08:30
                  </p>
                  <p className={cn('font-mono text-[8px] uppercase tracking-[0.16em]', mutedClass)}>
                    Home Screen
                  </p>
                </div>

                {/* Minimalist 3x2 icon grid with FORMA dropping cleanly into slot */}
                <div className="grid grid-cols-3 gap-x-3 gap-y-4 pt-2 justify-items-center">
                  <div className={cn('w-10 h-10 rounded-[11px]', tileIdle)} />
                  <div className={cn('w-10 h-10 rounded-[11px]', tileIdle)} />
                  <div className={cn('w-10 h-10 rounded-[11px]', tileIdle)} />
                  <div className={cn('w-10 h-10 rounded-[11px]', tileIdle)} />

                  <div className="relative flex flex-col items-center gap-1">
                    <motion.span
                      initial={reduced ? false : { scale: 0.85, opacity: 0.85 }}
                      animate={reduced ? { scale: 1, opacity: 0 } : { scale: 1.65, opacity: 0 }}
                      transition={pulseTransition}
                      className={cn(
                        'absolute top-0 w-10 h-10 rounded-[11px] border-[1.5px]',
                        ringBorder
                      )}
                    />
                    <motion.div
                      initial={reduced ? false : { scale: 0.45, y: -18, opacity: 0 }}
                      animate={{ scale: 1, y: 0, opacity: 1 }}
                      transition={
                        reduced
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 360, damping: 22 }
                      }
                      className={cn(
                        'relative w-10 h-10 rounded-[11px] flex items-center justify-center shadow-lg',
                        formaIconBg
                      )}
                    >
                      <FormaMark className="w-5 h-5" />
                    </motion.div>
                    <motion.span
                      initial={reduced ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.16, duration: 0.25 }}
                      className={cn('text-[8.5px] font-semibold tracking-wide', inkClass)}
                    >
                      FORMA
                    </motion.span>
                  </div>

                  <div className={cn('w-10 h-10 rounded-[11px]', tileIdle)} />
                </div>
              </div>

              {/* Quiet dock */}
              <div
                className={cn(
                  'mx-auto w-full max-w-[152px] h-11 rounded-2xl border px-3 flex items-center justify-between',
                  isDark ? 'bg-white/[0.06] border-white/10' : 'bg-black/[0.04] border-black/8'
                )}
              >
                <span className={cn('w-6 h-6 rounded-lg', tileIdle)} />
                <span className={cn('w-6 h-6 rounded-lg', tileIdle)} />
                <span className={cn('w-6 h-6 rounded-lg', tileIdle)} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

interface AddToHomeScreenModalProps {
  open: boolean;
  isDark: boolean;
  onContinue: () => void;
}

/**
 * Calm, skippable post-landing modal demonstrating how to add FORMA to the
 * home screen. Uses the native beforeinstallprompt dialog when available on
 * Chromium/Android and falls back to the animated 3-step visual guide on iOS
 * and desktop browsers without an active install event.
 */
export function AddToHomeScreenModal({
  open,
  isDark,
  onContinue,
}: AddToHomeScreenModalProps) {
  useDocumentScrollLock(open);
  const reduced = Boolean(useReducedMotion());
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [step, setStep] = useState<WalkthroughStep>(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [installing, setInstalling] = useState(false);

  // Auto-cycle the 3 beats unless user picks a step or prefers reduced motion
  useEffect(() => {
    if (!open || !autoPlay || reduced) return;
    const id = window.setInterval(() => {
      setStep((prev) => (((prev + 1) % 3) as WalkthroughStep));
    }, STEP_DURATION_MS);
    return () => window.clearInterval(id);
  }, [open, autoPlay, reduced]);

  // Escape closes and continues cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onContinue]);

  const handleInstallNow = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      await install();
    } finally {
      setInstalling(false);
      onContinue();
    }
  };

  const steps: ReadonlyArray<{ title: string; detail: string }> = isIOS
    ? [
        {
          title: 'Tap Share in Safari',
          detail: 'Find the Share icon in the bottom toolbar.',
        },
        {
          title: 'Choose Add to Home Screen',
          detail: 'Scroll the sheet and tap Add to Home Screen.',
        },
        {
          title: 'Open FORMA in one tap',
          detail: 'Launch full-screen with instant offline access.',
        },
      ]
    : [
        {
          title: isInstallable ? 'Tap Install below' : 'Open your browser menu',
          detail: isInstallable
            ? 'Accept the quick prompt to pin FORMA.'
            : 'Tap the menu icon in Chrome, Edge, or Safari.',
        },
        {
          title: 'Add to Home Screen',
          detail: 'Select Install app or Add to Home Screen.',
        },
        {
          title: 'Open FORMA in one tap',
          detail: 'Launch full-screen with instant offline access.',
        },
      ];

  const cardClass = isDark
    ? 'bg-[#0E0E11] border-white/14 text-[#F5F5F3]'
    : 'bg-[#F8F8F5] border-black/12 text-[#0B0B0C]';
  const mutedClass = isDark ? 'text-[#9A9AA4]' : 'text-[#5A5A62]';
  const primaryBtn = isDark
    ? 'bg-[#F5F5F3] text-[#08080A] hover:bg-[#DCDCD8]'
    : 'bg-[#0B0B0C] text-[#FFFFFF] hover:bg-[#262629]';
  const secondaryBtn = isDark
    ? 'border-white/16 text-[#F5F5F3] hover:bg-white/8'
    : 'border-black/14 text-[#0B0B0C] hover:bg-black/6';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forma-a2hs-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: MOTION_EASE }}
          className={cn(
            'fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto backdrop-blur-md',
            isDark ? 'bg-[#050506]/82' : 'bg-[#ECECE8]/85'
          )}
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.34, ease: MOTION_EASE }}
            className={cn(
              'relative w-full max-w-2xl rounded-[28px] border p-5 sm:p-8 shadow-2xl my-auto',
              cardClass
            )}
          >
            <button
              type="button"
              onClick={onContinue}
              aria-label="Skip and continue to FORMA"
              className={cn(
                'absolute top-4 right-4 h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer',
                isDark ? 'text-white/65 hover:text-white hover:bg-white/10' : 'text-black/60 hover:text-black hover:bg-black/8'
              )}
            >
              <X className="w-4 h-4" />
            </button>

            <div className="grid sm:grid-cols-12 gap-6 sm:gap-8 items-center">
              {/* Animated phone preview */}
              <div className="sm:col-span-5 flex flex-col items-center gap-3">
                <HomeScreenInstallAnimation step={step} isIOS={isIOS} isDark={isDark} />
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Install animation steps">
                  {[0, 1, 2].map((idx) => {
                    const active = step === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`Step ${idx + 1}: ${steps[idx].title}`}
                        onClick={() => {
                          setAutoPlay(false);
                          setStep(idx as WalkthroughStep);
                        }}
                        className="h-6 px-1 flex items-center cursor-pointer"
                      >
                        <span
                          className={cn(
                            'block h-1.5 rounded-full transition-all duration-300',
                            active
                              ? isDark
                                ? 'w-6 bg-[#F5F5F3]'
                                : 'w-6 bg-[#0B0B0C]'
                              : isDark
                              ? 'w-1.5 bg-white/25 hover:bg-white/50'
                              : 'w-1.5 bg-black/22 hover:bg-black/48'
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Copy, clickable step list & actions */}
              <div className="sm:col-span-7 space-y-5">
                <div className="space-y-2 pr-6">
                  <p className={cn('font-mono text-[10px] uppercase tracking-[0.18em]', mutedClass)}>
                    Quick access
                  </p>
                  <h2
                    id="forma-a2hs-title"
                    className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.035em] leading-[1.08]"
                  >
                    Keep FORMA one tap away.
                  </h2>
                  <p className={cn('text-xs sm:text-sm leading-relaxed', mutedClass)}>
                    Add it to your home screen for full-screen focus and faster daily access—even offline.
                  </p>
                </div>

                <div className="space-y-2">
                  {steps.map((item, idx) => {
                    const active = step === idx;
                    const done = step > idx;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => {
                          setAutoPlay(false);
                          setStep(idx as WalkthroughStep);
                        }}
                        className={cn(
                          'w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors flex items-start gap-3 cursor-pointer',
                          active
                            ? isDark
                              ? 'border-white/35 bg-white/[0.07]'
                              : 'border-black/32 bg-white shadow-xs'
                            : isDark
                            ? 'border-white/10 bg-transparent hover:border-white/20'
                            : 'border-black/9 bg-transparent hover:border-black/18'
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 w-5 h-5 rounded-full font-mono text-[9.5px] inline-flex items-center justify-center shrink-0 tabular-nums border',
                            active
                              ? isDark
                                ? 'bg-[#F5F5F3] text-[#08080A] border-[#F5F5F3]'
                                : 'bg-[#0B0B0C] text-[#FFFFFF] border-[#0B0B0C]'
                              : done
                              ? isDark
                                ? 'border-white/30 text-white/80'
                                : 'border-black/28 text-black/80'
                              : isDark
                              ? 'border-white/14 text-white/50'
                              : 'border-black/14 text-black/50'
                          )}
                        >
                          {done ? <Check className="w-3 h-3" /> : `0${idx + 1}`}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-display text-xs sm:text-[13px] font-medium leading-snug">
                            {item.title}
                          </span>
                          <span className={cn('block text-[11px] leading-snug mt-0.5', mutedClass)}>
                            {item.detail}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                  {isInstallable && !isInstalled ? (
                    <button
                      type="button"
                      onClick={() => void handleInstallNow()}
                      disabled={installing}
                      className={cn(
                        'min-h-[44px] px-5 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap',
                        primaryBtn
                      )}
                    >
                      <Download className="w-4 h-4" />
                      <span>Install FORMA now</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onContinue}
                      className={cn(
                        'min-h-[44px] px-5 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
                        primaryBtn
                      )}
                    >
                      <span>Continue to FORMA</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onContinue}
                    className={cn(
                      'min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap',
                      secondaryBtn
                    )}
                  >
                    {isInstallable && !isInstalled ? 'Skip for now' : 'Maybe later'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
