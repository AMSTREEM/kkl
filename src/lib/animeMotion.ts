import { useCallback, useEffect, useRef, type DependencyList, type RefObject } from 'react';
import { animate, stagger, svg } from 'animejs';

export const ANIME_EASE = {
  outExpo: 'outExpo',
  outQuart: 'outQuart',
  outQuint: 'outQuint',
  outBack: 'outBack(1.35)',
  inOutQuad: 'inOutQuad',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly animates a numeric readout inside an HTML element without triggering React re-renders.
 */
export function animateCounterText(
  el: HTMLElement | null,
  from: number,
  to: number,
  options?: {
    duration?: number;
    suffix?: string;
    prefix?: string;
    decimals?: number;
  }
): () => void {
  if (!el) return () => {};
  const suffix = options?.suffix ?? '';
  const prefix = options?.prefix ?? '';
  const decimals = options?.decimals ?? 0;

  const format = (n: number) => {
    const rounded = decimals > 0 ? Number(n.toFixed(decimals)) : Math.round(n);
    return `${prefix}${rounded.toLocaleString()}${suffix}`;
  };

  if (prefersReducedMotion() || from === to || !Number.isFinite(from) || !Number.isFinite(to)) {
    el.textContent = format(to);
    return () => {};
  }

  const state = { value: from };
  const anim = animate(state, {
    value: to,
    duration: options?.duration ?? 520,
    ease: ANIME_EASE.outExpo,
    onUpdate: () => {
      el.textContent = format(state.value);
    },
    onComplete: () => {
      el.textContent = format(to);
    },
  });

  return () => {
    anim.cancel();
  };
}

/**
 * Draws SVG stroke geometry using anime.js createDrawable for crisp path/line reveals.
 */
export function useAnimeSvgDraw<T extends SVGElement>(
  ref: RefObject<T | null>,
  deps: DependencyList,
  options?: {
    duration?: number;
    delay?: number;
    ease?: string;
    selector?: string;
    staggerMs?: number;
  }
): void {
  const duration = options?.duration ?? 580;
  const delay = options?.delay ?? 40;
  const ease = options?.ease ?? ANIME_EASE.outQuart;
  const selector = options?.selector;
  const staggerMs = options?.staggerMs ?? 0;

  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;

    const rawTargets = selector
      ? Array.from(root.querySelectorAll<SVGGeometryElement>(selector))
      : root;

    if (Array.isArray(rawTargets) && rawTargets.length === 0) return;

    let drawables: ReturnType<typeof svg.createDrawable>;
    try {
      drawables = svg.createDrawable(rawTargets);
    } catch {
      return;
    }
    if (!drawables.length) return;

    const anim = animate(drawables, {
      draw: ['0 0', '0 1'],
      duration,
      delay: staggerMs > 0 ? stagger(staggerMs, { start: delay }) : delay,
      ease,
    });

    return () => {
      anim.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Applies a restrained staggered entrance animation to matching child elements inside a container.
 */
export function useAnimeStagger<T extends HTMLElement>(
  ref: RefObject<T | null>,
  selector: string,
  deps: DependencyList,
  options?: {
    y?: number;
    scale?: number;
    duration?: number;
    step?: number;
    startDelay?: number;
    ease?: string;
  }
): void {
  const y = options?.y ?? 8;
  const scale = options?.scale ?? 1;
  const duration = options?.duration ?? 360;
  const step = options?.step ?? 26;
  const startDelay = options?.startDelay ?? 0;
  const ease = options?.ease ?? ANIME_EASE.outQuart;

  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>(selector)).slice(0, 48);
    if (!targets.length) return;

    const anim = animate(targets, {
      opacity: [0, 1],
      translateY: [y, 0],
      ...(scale !== 1 ? { scale: [scale, 1] } : {}),
      duration,
      delay: stagger(step, { start: startDelay }),
      ease,
      onComplete: () => {
        for (const el of targets) {
          el.style.removeProperty('opacity');
          el.style.removeProperty('transform');
        }
      },
    });

    return () => {
      anim.cancel();
      for (const el of targets) {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Triggers a crisp GPU-only confirmation pulse on any element.
 */
export function triggerAnimePulse(
  el: Element | null,
  options?: { scale?: number; duration?: number }
): void {
  if (!el || prefersReducedMotion()) return;
  const peak = options?.scale ?? 1.08;
  const duration = options?.duration ?? 320;
  animate(el, {
    scale: [1, peak, 1],
    duration,
    ease: ANIME_EASE.outQuart,
    onComplete: () => {
      if (el instanceof HTMLElement || el instanceof SVGElement) {
        el.style.removeProperty('transform');
      }
    },
  });
}

/**
 * Hook returning a ref and a fire-and-forget pulse trigger for tactile completion feedback.
 */
export function useAnimePulse<T extends HTMLElement | SVGElement>(options?: {
  scale?: number;
  duration?: number;
}) {
  const ref = useRef<T | null>(null);
  const scale = options?.scale ?? 1.08;
  const duration = options?.duration ?? 320;

  const pulse = useCallback(() => {
    triggerAnimePulse(ref.current, { scale, duration });
  }, [scale, duration]);

  return { ref, pulse };
}
