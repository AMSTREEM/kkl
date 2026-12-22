import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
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
  delay = 0,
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
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={hoverLift ? { y: -3, scale: 1.004 } : undefined}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      transition={{ duration: 0.26, delay, ease: MOTION_EASE }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative overflow-hidden rounded-[32px] forma-card-shadow transition-colors [&>*:not([data-spotlight])]:relative [&>*:not([data-spotlight])]:z-[1] ${baseClasses} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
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
    </motion.div>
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
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 34,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[2.5px] bg-accent origin-left z-50 pointer-events-none"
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
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1.06, 1.01, 1.06]);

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
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const startVal = prevRef.current;
    prevRef.current = value;
    if (prefersReduced || value === startVal) {
      const id = requestAnimationFrame(() => setDisplay(value));
      return () => cancelAnimationFrame(id);
    }

    const diff = value - startVal;
    const duration = 520;
    const startTime = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}

/**
 * Animated route/view transition container.
 */
export function PageTransition({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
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
 * Compositor-only progress bar animated with spring scaleX from origin-left.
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
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: safe / 100 }}
        transition={{ type: 'spring', stiffness: 280, damping: 30, mass: 0.7 }}
        className={cn('h-full w-full rounded-full bg-accent origin-left will-change-transform', barClassName)}
      />
    </div>
  );
}

/**
 * Tactile SVG checkmark that draws its stroke when toggled on.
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
      <motion.path
        d="M3.2 8.4L6.4 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{
          pathLength: checked ? 1 : 0,
          opacity: checked ? 1 : 0,
        }}
        transition={{ duration: 0.22, ease: MOTION_EASE }}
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
 * Shared-element layoutId segmented control with smooth spring pill sliding.
 */
export function SlidingPillTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className = '',
  size = 'md',
}: {
  options: PillTabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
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
              'relative inline-flex items-center gap-1.5 rounded-full font-medium cursor-pointer transition-colors whitespace-nowrap',
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs',
              active ? 'text-accent-ink' : 'text-ink-secondary hover:text-ink'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={TACTILE_SPRING}
                className="absolute inset-0 rounded-full bg-accent shadow-xs"
              />
            )}
            {Icon && <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />}
            <span className="relative z-10">{opt.label}</span>
            {opt.badge !== undefined && opt.badge > 0 && (
              <span
                className={cn(
                  'relative z-10 px-1.5 py-0.5 rounded-full font-mono text-[9px] leading-none tabular-nums',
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

