import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  MotionValue,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { cn } from '../lib/utils';

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const MOTION_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 32,
  mass: 0.72,
};

export const TACTILE_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 28,
  mass: 0.6,
};

export const CHAPTER_SPRING = {
  type: 'spring' as const,
  stiffness: 180,
  damping: 26,
  mass: 0.9,
};

export const SCROLL_SMOOTH_SPRING = {
  stiffness: 120,
  damping: 24,
  restDelta: 0.001,
};

export const BLUEPRINT_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.55,
};

interface MotionSurfaceProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function MotionSurface({ children, className = '', delay = 0 }: MotionSurfaceProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, delay, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  inverted?: boolean;
  delay?: number;
  hoverLift?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

/**
 * Rounded monochrome bento surface with pointer-tracking radial sheen
 * updated via CSS custom properties (zero React re-renders on mousemove).
 */
export function SpotlightCard({
  children,
  className = '',
  inverted = false,
  hoverLift = false,
  onClick,
  ariaLabel,
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const coarsePointerRef = useRef<boolean | null>(null);

  const isCoarsePointer = () => {
    if (coarsePointerRef.current === null && typeof window !== 'undefined') {
      coarsePointerRef.current = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    }
    return coarsePointerRef.current === true;
  };

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isCoarsePointer()) return;
    const host = ref.current;
    const spotEl = spotRef.current;
    if (!host || !spotEl) return;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    spotEl.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
    spotEl.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
    spotEl.style.setProperty('--spot-opacity', '1');
  };

  const handleLeave = () => {
    spotRef.current?.style.setProperty('--spot-opacity', '0');
  };

  const baseClasses = inverted
    ? 'bg-invert text-invert-ink border border-invert-rule'
    : 'bg-surface text-ink border border-rule';

  const spotlightColor = inverted
    ? 'var(--forma-spotlight-invert)'
    : 'var(--forma-spotlight)';

  const interactiveProps = onClick
    ? {
        role: 'button' as const,
        tabIndex: 0,
        'aria-label': ariaLabel,
        onClick,
        onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        },
      }
    : {};

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={cn(
        'relative overflow-hidden rounded-[32px] forma-card-shadow transition-[transform,colors] duration-150 [&>*:not([data-spotlight])]:relative [&>*:not([data-spotlight])]:z-[1]',
        baseClasses,
        hoverLift && 'hover:-translate-y-[3px]',
        onClick && 'cursor-pointer active:scale-[0.985]',
        className
      )}
      {...interactiveProps}
    >
      <div
        ref={spotRef}
        data-spotlight="true"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
        style={{
          opacity: 'var(--spot-opacity, 0)',
          background: `radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${spotlightColor}, transparent 68%)`,
        }}
      />
      {children}
    </div>
  );
}

interface MagneticButtonProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  ariaLabel?: string;
  strength?: number;
}

/**
 * Tactile pill button that drifts gently toward the pointer with spring return.
 */
export function MagneticButton({
  children,
  className = '',
  onClick,
  type = 'button',
  ariaLabel,
  strength = 0.22,
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 320, damping: 22, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 320, damping: 22, mass: 0.4 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    x.set((e.clientX - (rect.left + rect.width / 2)) * strength);
    y.set((e.clientY - (rect.top + rect.height / 2)) * strength);
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      aria-label={ariaLabel}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ x: sx, y: sy }}
      whileTap={{ scale: 0.95 }}
      className={className}
    >
      {children}
    </motion.button>
  );
}

interface StaggerHeadlineProps {
  words: string[];
  className?: string;
  highlightIndex?: number;
  highlightClassName?: string;
}

/**
 * Masked word-by-word kinetic reveal for monumental headings.
 */
export function StaggerHeadline({
  words,
  className = '',
  highlightIndex,
  highlightClassName = '',
}: StaggerHeadlineProps) {
  return (
    <span className={`inline-flex flex-wrap gap-x-[0.26em] gap-y-[0.06em] ${className}`}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden py-[0.04em]">
          <motion.span
            initial={{ y: '108%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{
              duration: 0.62,
              delay: 0.05 + idx * 0.065,
              ease: MOTION_EASE,
            }}
            className={`inline-block ${idx === highlightIndex ? highlightClassName : ''}`}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/**
 * Ultra-thin scroll-linked monochrome progress indicator fixed along the viewport top.
 */
export function ScrollProgressRail() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, SCROLL_SMOOTH_SPRING);

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX: smoothProgress }}
      className="fixed top-0 left-0 right-0 h-[2px] bg-accent origin-left z-50 pointer-events-none will-change-transform"
    />
  );
}

interface ParallaxFrameProps {
  children: React.ReactNode;
  className?: string;
  offset?: number;
}

/**
 * Scroll-linked vertical drift + gentle scale for monochrome editorial imagery.
 */
export function ParallaxFrame({ children, className = '', offset = 28 }: ParallaxFrameProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const smoothProgress = useSpring(scrollYProgress, SCROLL_SMOOTH_SPRING);
  const y = useTransform(smoothProgress, [0, 1], [-offset, offset]);
  const scale = useTransform(smoothProgress, [0, 0.5, 1], [1.06, 1.01, 1.06]);

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      <motion.div style={{ y, scale }} className="w-full h-full will-change-transform">
        {children}
      </motion.div>
    </div>
  );
}

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  className?: string;
}

/**
 * Smoothly counts numbers up on mount/change using requestAnimationFrame.
 */
export function AnimatedCounter({ value, suffix = '', className = '' }: AnimatedCounterProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = value;
    const el = spanRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || value === startVal) {
      el.textContent = `${value.toLocaleString()}${suffix}`;
      return;
    }

    const diff = value - startVal;
    const duration = 380;
    const startTime = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + diff * eased);
      el.textContent = `${next.toLocaleString()}${suffix}`;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, suffix]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {value.toLocaleString()}
      {suffix}
    </span>
  );
}

/**
 * Animated route/view transition container using GPU-only CSS keyframes.
 */
export function PageTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('forma-page-enter', className)}>{children}</div>;
}

/**
 * Orchestrated stagger grid/container for dashboard bento sections.
 */
export function StaggerGrid({
  children,
  className = '',
  stagger = 0.025,
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: stagger } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10, scale: 0.99 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.24, ease: MOTION_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Compositor-only progress bar animated with CSS scaleX from origin-left.
 */
export function SpringProgressBar({
  percent,
  className = '',
  barClassName = '',
  heightClass = 'h-1.5',
}: {
  percent: number;
  className?: string;
  barClassName?: string;
  heightClass?: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return (
    <div className={cn('w-full rounded-full bg-surface-muted overflow-hidden', heightClass, className)}>
      <div
        style={{ transform: `scaleX(${safe / 100})` }}
        className={cn(
          'h-full w-full rounded-full bg-accent origin-left transition-transform duration-300 ease-out will-change-transform',
          barClassName
        )}
      />
    </div>
  );
}

/**
 * Tactile SVG checkmark that draws its stroke smoothly via CSS transition when toggled on.
 */
export function AnimatedCheck({
  checked,
  className = 'w-3 h-3',
}: {
  checked: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.2 8.4L6.4 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={16}
        strokeDashoffset={checked ? 0 : 16}
        style={{ opacity: checked ? 1 : 0 }}
        className="transition-[stroke-dashoffset,opacity] duration-150 ease-out"
      />
    </svg>
  );
}

export interface PillTabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number;
}

/**
 * Tactile pill segmented control using zero-reflow CSS transitions.
 */
export function SlidingPillTabs<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'md',
}: {
  options: PillTabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  layoutId?: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      className={cn(
        'inline-flex flex-wrap items-center gap-0.5 p-1 rounded-full bg-surface border border-rule',
        className
      )}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-full font-medium cursor-pointer transition-[color,background-color,box-shadow] duration-150 whitespace-nowrap',
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs',
              active
                ? 'bg-accent text-accent-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge > 0 && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full font-mono text-[9px] leading-none tabular-nums',
                  active ? 'bg-invert-chip text-accent-ink' : 'bg-surface-muted text-ink'
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Responsive capability check: enables full-viewport 1-screen-per-chapter snapping and
 * spatial tilt choreography only on desktop viewports (>=1024px wide & >=680px tall)
 * without reduced motion so mobile and short screens scroll natively with zero clipping.
 */
export function useVisorDesktopStage(): boolean {
  const reduced = Boolean(useReducedMotion());
  const [capable, setCapable] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(min-width: 1024px) and (min-height: 680px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px) and (min-height: 680px)');
    const update = () => setCapable(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return capable && !reduced;
}

interface DepthFieldStar {
  x: number;
  y: number;
  z: number;
  speed: number;
  size: number;
  alpha: number;
}

const CHAPTER_MOOD_RGB_LIGHT: ReadonlyArray<readonly [number, number, number]> = [
  [18, 18, 22],
  [36, 44, 62],
  [24, 52, 48],
  [44, 38, 28],
  [26, 42, 58],
  [30, 30, 34],
  [14, 14, 18],
];

const CHAPTER_MOOD_RGB_DARK: ReadonlyArray<readonly [number, number, number]> = [
  [240, 240, 244],
  [196, 210, 232],
  [194, 224, 216],
  [234, 224, 206],
  [196, 214, 236],
  [226, 226, 232],
  [248, 248, 250],
];

export type DepthEnergyMood =
  | 'neutral'
  | 'slate_noise'
  | 'sage_rhythm'
  | 'warm_stone'
  | 'dusk_pewter'
  | 'early_morning'
  | 'afternoon'
  | 'late_night';

const ENERGY_MOOD_RGB_LIGHT: Record<
  Exclude<DepthEnergyMood, 'neutral'>,
  readonly [number, number, number]
> = {
  slate_noise: [44, 68, 98],
  sage_rhythm: [42, 78, 66],
  warm_stone: [94, 80, 62],
  dusk_pewter: [64, 62, 82],
  early_morning: [156, 98, 36],
  afternoon: [92, 88, 78],
  late_night: [36, 48, 108],
};

const ENERGY_MOOD_RGB_DARK: Record<
  Exclude<DepthEnergyMood, 'neutral'>,
  readonly [number, number, number]
> = {
  slate_noise: [156, 190, 232],
  sage_rhythm: [164, 214, 198],
  warm_stone: [222, 206, 180],
  dusk_pewter: [192, 188, 216],
  early_morning: [248, 208, 146],
  afternoon: [228, 224, 214],
  late_night: [148, 174, 246],
};

/**
 * Lightweight, DPR-capped 2D canvas spatial depth starfield for the landing atmosphere layer.
 * Pauses cleanly when hidden or under reduced-motion and frees all listeners/rAF handles on unmount.
 */
export function DepthFieldCanvas({
  isDark,
  moodIndex = 0,
  energyMood = 'neutral',
  scrollProgress,
  className = '',
}: {
  isDark: boolean;
  moodIndex?: number;
  energyMood?: DepthEnergyMood;
  scrollProgress?: MotionValue<number>;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = Boolean(useReducedMotion());
  const isDarkRef = useRef(isDark);
  const moodIndexRef = useRef(moodIndex);
  const energyMoodRef = useRef<DepthEnergyMood>(energyMood);
  const scrollValRef = useRef(0);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isDarkRef.current = isDark;
    redrawRef.current?.();
  }, [isDark]);

  useEffect(() => {
    moodIndexRef.current = moodIndex;
    redrawRef.current?.();
  }, [moodIndex]);

  useEffect(() => {
    energyMoodRef.current = energyMood;
    redrawRef.current?.();
  }, [energyMood]);

  useEffect(() => {
    if (!scrollProgress) return;
    scrollValRef.current = scrollProgress.get();
    return scrollProgress.on('change', (v) => {
      scrollValRef.current = v;
    });
  }, [scrollProgress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const starCount = 72;
    const stars: DepthFieldStar[] = [];
    for (let i = 0; i < starCount; i++) {
      // Deterministic quasi-random distribution so initial paint has zero flicker
      const seedA = Math.sin(i * 12.9898) * 43758.5453;
      const seedB = Math.sin(i * 78.233) * 19341.213;
      const rx = seedA - Math.floor(seedA);
      const ry = seedB - Math.floor(seedB);
      const rz = ((i * 37) % 100) / 100;
      stars.push({
        x: (rx - 0.5) * 2.2,
        y: (ry - 0.5) * 2.2,
        z: 0.12 + rz * 0.88,
        speed: 0.00018 + (i % 5) * 0.00005,
        size: 0.75 + (i % 3) * 0.45,
        alpha: 0.16 + (i % 4) * 0.09,
      });
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let running = false;
    let prevScroll = scrollValRef.current;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    const drawFrame = (advance: boolean) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const palette = isDarkRef.current ? CHAPTER_MOOD_RGB_DARK : CHAPTER_MOOD_RGB_LIGHT;
      const clampedIdx = Math.max(0, Math.min(palette.length - 1, moodIndexRef.current));
      const energy = energyMoodRef.current;
      const [r, g, b] =
        energy !== 'neutral'
          ? isDarkRef.current
            ? ENERGY_MOOD_RGB_DARK[energy]
            : ENERGY_MOOD_RGB_LIGHT[energy]
          : palette[clampedIdx];

      const currentScroll = scrollValRef.current;
      const scrollDelta = Math.max(-0.025, Math.min(0.025, currentScroll - prevScroll));
      prevScroll = currentScroll;

      const cx = width * 0.5;
      const cy = height * 0.48;
      const fov = Math.min(width, height) * 0.78;

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (advance) {
          s.z -= s.speed + scrollDelta * 0.42;
          if (s.z <= 0.04) s.z += 0.96;
          if (s.z > 1.0) s.z -= 0.96;
        }
        const depth = Math.max(0.05, s.z);
        const px = cx + (s.x * fov) / depth;
        const py = cy + (s.y * fov) / depth;

        if (px < -16 || px > width + 16 || py < -16 || py > height + 16) continue;

        const proximity = 1 - depth;
        const radius = Math.max(0.6, s.size * (0.55 + proximity * 1.35));
        const alpha = Math.min(0.58, s.alpha * (0.45 + proximity * 0.95));

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = () => {
      if (!running) return;
      drawFrame(true);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (reduced || document.hidden) {
        drawFrame(false);
        return;
      }
      if (!running) {
        running = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stop = () => {
      running = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    resize();
    drawFrame(false);
    redrawRef.current = () => {
      if (!running) drawFrame(false);
    };
    start();

    const ro = new ResizeObserver(() => {
      resize();
      drawFrame(false);
    });
    ro.observe(canvas);

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      redrawRef.current = null;
      stop();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none block w-full h-full', className)}
    />
  );
}

interface PointerTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTiltDeg?: number;
  disabled?: boolean;
}

/**
 * Spring headset/visor pointer-tilt container (+-4deg rotateX/rotateY).
 * Automatically disables tilt on touch/coarse pointers or under reduced-motion.
 */
export function PointerTiltCard({
  children,
  className = '',
  maxTiltDeg = 4,
  disabled = false,
}: PointerTiltCardProps) {
  const reduced = Boolean(useReducedMotion());
  const coarseRef = useRef<boolean | null>(null);
  const rawRx = useMotionValue(0);
  const rawRy = useMotionValue(0);
  const rotateX = useSpring(rawRx, { stiffness: 180, damping: 24, mass: 0.7 });
  const rotateY = useSpring(rawRy, { stiffness: 180, damping: 24, mass: 0.7 });

  const isCoarse = () => {
    if (coarseRef.current === null && typeof window !== 'undefined' && window.matchMedia) {
      coarseRef.current = window.matchMedia('(pointer: coarse)').matches;
    }
    return coarseRef.current === true;
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || reduced || isCoarse() || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    rawRx.set(-ny * maxTiltDeg);
    rawRy.set(nx * maxTiltDeg);
  };

  const handleLeave = () => {
    rawRx.set(0);
    rawRy.set(0);
  };

  if (disabled || reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      style={{ perspective: '1200px' }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={className}
    >
      <motion.div
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="w-full h-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

interface VisorCameraStageProps {
  id: string;
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  className?: string;
  stickyClassName?: string;
  atmosphere?: React.ReactNode;
  children: (progress: MotionValue<number>) => React.ReactNode;
}

/**
 * Clean 1-screen-per-chapter 3D visor stage:
 * - Always renders a single full-viewport scene (min-h-svh, zero dead scroll distance).
 * - On desktop (>=1024px x >=680px, non-reduced-motion): locks height to lg:h-svh with
 *   lg:snap-start lg:snap-always inside a proximity scroll container.
 * - On mobile / short viewports / reduced-motion: stacks naturally with zero clipping.
 */
export function VisorCameraStage({
  id,
  scrollRef,
  desktopStage,
  className = '',
  stickyClassName = '',
  atmosphere,
  children,
}: VisorCameraStageProps) {
  const { scrollYProgress } = useScroll({
    target: scrollRef,
    offset: ['start end', 'end start'],
  });
  const smoothProgress = useSpring(scrollYProgress, SCROLL_SMOOTH_SPRING);

  return (
    <section
      id={id}
      ref={scrollRef}
      className={cn(
        'min-h-svh w-full relative overflow-x-clip flex items-center justify-center scroll-mt-0 border-t border-rule/80 first:border-t-0',
        desktopStage ? 'lg:h-svh lg:snap-start lg:snap-always pt-[70px] pb-6' : 'pt-[78px] pb-14 sm:pt-[84px] sm:pb-16',
        className
      )}
    >
      <div
        style={{ perspective: desktopStage ? '1200px' : undefined }}
        className={cn(
          'relative w-full h-full flex flex-col justify-center',
          stickyClassName
        )}
      >
        {atmosphere}
        {children(smoothProgress)}
      </div>
    </section>
  );
}

/**
 * Lower-third cinema subtitle with gentle word-by-word opacity reveal.
 * Animates strictly opacity to keep 60fps calm playback and honors reduced motion.
 */
export function FilmSubtitleLine({
  text,
  className = '',
  wordDelay = 0.045,
}: {
  text: string;
  className?: string;
  wordDelay?: number;
}) {
  const reduced = Boolean(useReducedMotion());
  const words = text.split(/\s+/).filter(Boolean);

  return (
    <p className={cn('text-balance', className)} aria-label={text}>
      {words.map((word, idx) => (
        <motion.span
          key={`${idx}-${word}`}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.42, delay: 0.06 + idx * wordDelay, ease: MOTION_EASE }
          }
          className="inline-block mr-[0.28em] last:mr-0"
        >
          {word}
        </motion.span>
      ))}
    </p>
  );
}

/**
 * Locks both documentElement and body overflow to "hidden" while active
 * (eliminating double scrollbars in full-screen cinema & configurator overlays)
 * and restores their exact previous inline styles cleanly on unmount.
 */
export function useDocumentScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [active]);
}

/**
 * Whisper-soft one-shot tactile tick synthesized via Web Audio (zero files, zero leaks).
 * Accepts an optional existing AudioContext so callers sharing ambient audio avoid extra contexts.
 */
export function playTactileClick(existingCtx?: AudioContext | null): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const ctx = existingCtx ?? (AudioCtx ? new AudioCtx() : null);
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
    if (!existingCtx) {
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 90);
    }
  } catch {
    // ignore audio unavailability
  }
}

/* ── Lean daily-workspace motion wrappers (<=200ms, --ease-standard) ── */
const STANDARD_EASE = [0.2, 0, 0, 1] as const;

export function PanelPresence({
  children,
  className = '',
  offsetY = 10,
}: {
  children: React.ReactNode;
  className?: string;
  offsetY?: number;
}) {
  const reduced = Boolean(useReducedMotion());
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: offsetY }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: Math.min(8, offsetY) }}
      transition={reduced ? { duration: 0 } : { duration: 0.2, ease: STANDARD_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ViewFade({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = Boolean(useReducedMotion());
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduced ? { duration: 0 } : { duration: 0.15, ease: STANDARD_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function TickMicro({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = Boolean(useReducedMotion());
  if (reduced) return <span className={className}>{children}</span>;
  return (
    <motion.span
      whileTap={{ scale: 0.94 }}
      transition={{ duration: 0.09, ease: STANDARD_EASE }}
      className={cn('inline-flex items-center justify-center', className)}
    >
      {children}
    </motion.span>
  );
}

export function ListReorder({
  children,
  layoutId,
  className = '',
}: {
  children: React.ReactNode;
  layoutId?: string;
  className?: string;
}) {
  const reduced = Boolean(useReducedMotion());
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      layout="position"
      layoutId={layoutId}
      transition={{ duration: 0.18, ease: STANDARD_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}



