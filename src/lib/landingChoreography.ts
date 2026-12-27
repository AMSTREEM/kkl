import { animate, createScope, createTimeline, onScroll, stagger, svg } from 'animejs';
import type { LandingEnergyWindowId, LandingPullId } from './osLocalStore';

export type LandingScreenId = 'cover' | 'focus' | 'layers' | 'rhythm' | 'enter';

export interface FolioChapterMeta {
  index: string;
  id: LandingScreenId;
  label: string;
  coordLabel: string;
  persuasionPrinciple: string;
}

export const LANDING_CHAPTER_META: readonly FolioChapterMeta[] = [
  {
    index: '01',
    id: 'cover',
    label: 'Cover',
    coordLabel: '01 / MONOLITH · 18–30 BUILDERS',
    persuasionPrinciple:
      'Stop restarting and ship daily. Leave endless Notion templates behind with one OS for aspiring builders and solo freelancers.',
  },
  {
    index: '02',
    id: 'focus',
    label: 'Focus',
    coordLabel: '02 / BRIEFING · 1 BIG MOVE',
    persuasionPrinciple:
      'Turn stalled drafts and colliding client deadlines into a calm 3-Minute Briefing and stop restarting every Monday.',
  },
  {
    index: '03',
    id: 'layers',
    label: 'Layers',
    coordLabel: '03 / CONNECT · EXECUTE · EVOLVE',
    persuasionPrinciple:
      'Contrast FORMA ($6.49/mo) against $64/mo of Notion, Motion, and TickTick while reclaiming 5+ hours weekly.',
  },
  {
    index: '04',
    id: 'rhythm',
    label: 'Rhythm',
    coordLabel: '04 / IDENTITY LEDGER · ZERO GUILT',
    persuasionPrinciple:
      'Amateurs rely on motivation. Builders run on FORMA—one system, zero guilt, total control.',
  },
  {
    index: '05',
    id: 'enter',
    label: 'Open',
    coordLabel: '05 / COHORT · ZERO LOCK-IN',
    persuasionPrinciple:
      '7-day cardless Pro trial backed by real cohort capacity and free 1-click Markdown & CSV exports.',
  },
] as const;

export interface CompetitorContrastRow {
  capability: string;
  forma: string;
  legacyStack: string;
}

export const COMPETITOR_CONTRAST_ROWS: readonly CompetitorContrastRow[] = [
  {
    capability: 'Missed days & backlog',
    forma: 'Auto-Recalibrate + Focus Shield',
    legacyStack: 'Red overdue counters (TickTick)',
  },
  {
    capability: 'Daily planning speed',
    forma: 'AI Chief of Staff brief',
    legacyStack: 'Manual blocks & setup (Notion)',
  },
  {
    capability: 'Training + work overlap',
    forma: 'Whole-Life Collision Guard',
    legacyStack: 'Blind calendar packing (Motion)',
  },
  {
    capability: 'Monthly stack cost',
    forma: '$6.49/mo Pro ($59/yr)',
    legacyStack: '$64/mo across 4 apps',
  },
] as const;

export interface LandingBriefingPreview {
  bigMove: string;
  quickWins: [string, string];
  warning: string;
}

export function buildLandingBriefingPreview(
  pullId: LandingPullId,
  energyId: LandingEnergyWindowId,
  firstTaskText?: string
): LandingBriefingPreview {
  const topTask = firstTaskText?.trim() || 'Ship priority deliverable';
  const windowLabel =
    energyId === 'early_morning'
      ? '06:30 peak window'
      : energyId === 'afternoon'
      ? '13:30 steady block'
      : '21:30 quiet block';

  if (pullId === 'consistency') {
    return {
      bigMove: `${topTask} (${windowLabel})`,
      quickWins: ['Lock 10-min training or reading anchor', 'Confirm evening shutdown cue'],
      warning: 'Identity Ledger protects your Consistency Ratio even after an off day.',
    };
  }
  if (pullId === 'work_life_blur') {
    return {
      bigMove: `${topTask} before evening cutoff`,
      quickWins: ['Send 2-min client deliverable update', 'Protect Light Day cutoff if overloaded'],
      warning: 'Heavy gym split conflicts with 90m afternoon client block — shift 1 tap.',
    };
  }
  if (pullId === 'restart') {
    return {
      bigMove: `${topTask} (clean 10-minute start)`,
      quickWins: ['Park 6 stale backlog loops', 'Lock 1 tiny non-negotiable today'],
      warning: 'Zero overdue shame — missed tasks rebuild cleanly around current energy.',
    };
  }
  return {
    bigMove: `${topTask} (${windowLabel})`,
    quickWins: ['Cut 1 stalled draft into first step', 'Move 4 low-leverage tasks to Later'],
    warning: 'Whole-Life Guard: leave 30m recovery buffer after heavy training.',
  };
}

function canAnimateDom(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

export type PlaygroundPresetId = 'focus_ripple' | 'flow_wave' | 'energy_reset' | 'cohort_pulse';

export interface PlaygroundPresetMeta {
  id: PlaygroundPresetId;
  label: string;
  mechanism: string;
  outcome: string;
  metric: string;
}

export const PLAYGROUND_PRESETS: readonly PlaygroundPresetMeta[] = [
  {
    id: 'focus_ripple',
    label: 'Focus Ripple',
    mechanism: 'Concentrates energy outward from one primary priority.',
    outcome: 'Protects a 90-minute uninterrupted build block and quiets competing noise.',
    metric: '1 priority locked',
  },
  {
    id: 'flow_wave',
    label: 'Flow Wave',
    mechanism: 'Synchronizes tasks, client deliverables, and recovery buffers sequentially.',
    outcome: 'Eliminates afternoon collisions between heavy gym splits and client calls.',
    metric: '0 overlaps',
  },
  {
    id: 'energy_reset',
    label: 'Energy Reset',
    mechanism: 'Adapts backlog carryovers around live energy without overdue shame.',
    outcome: 'Defers lower-leverage tasks cleanly so you finish what matters today.',
    metric: '+5h reclaimed/wk',
  },
  {
    id: 'cohort_pulse',
    label: 'Identity Ledger',
    mechanism: 'Measures 30-day rolling consistency rather than fragile streak counts.',
    outcome: 'One missed day stays a single cell in a rolling 30-day momentum wave.',
    metric: '84% 30d ratio',
  },
] as const;

/**
 * Orchestrates the bespoke F+A architectural vector hero stage using Anime.js v5 Timeline + SVG Drawable.
 */
export function runHeroEmblemTimeline(container: HTMLElement | null): {
  replay: () => void;
  cancel: () => void;
} {
  if (!container || !canAnimateDom()) {
    return { replay: () => {}, cancel: () => {} };
  }

  let activeTimeline: ReturnType<typeof createTimeline> | null = null;

  const play = () => {
    activeTimeline?.cancel();
    const guides = Array.from(container.querySelectorAll<SVGGeometryElement>('[data-hero-guide]'));
    const strokes = Array.from(container.querySelectorAll<SVGGeometryElement>('[data-hero-stroke]'));
    const nodes = Array.from(container.querySelectorAll<HTMLElement | SVGElement>('[data-hero-node]'));
    const ticks = Array.from(container.querySelectorAll<SVGGeometryElement>('[data-hero-tick]'));

    const tl = createTimeline({
      defaults: { ease: 'outExpo' },
    });

    if (guides.length > 0) {
      try {
        tl.add(svg.createDrawable(guides), {
          draw: ['0 0', '0 1'],
          duration: 780,
          delay: stagger(70),
          ease: 'outQuart',
        });
      } catch {
        // Ignore drawable edge cases on unmeasured SVGs
      }
    }

    if (strokes.length > 0) {
      try {
        tl.add(
          svg.createDrawable(strokes),
          {
            draw: ['0 0', '0 1'],
            duration: 920,
            delay: stagger(140),
            ease: 'outExpo',
          },
          guides.length > 0 ? 180 : 0
        );
      } catch {
        // Fallback opacity pop if geometry measurement fails
      }
    }

    if (ticks.length > 0) {
      try {
        tl.add(
          svg.createDrawable(ticks),
          {
            draw: ['0 0', '0 1'],
            duration: 420,
            delay: stagger(22),
            ease: 'outQuad',
          },
          340
        );
      } catch {
        // ignore
      }
    }

    if (nodes.length > 0) {
      tl.add(
        nodes,
        {
          scale: [0.4, 1],
          opacity: [0, 1],
          duration: 540,
          delay: stagger(90),
          ease: 'outBack(1.4)',
        },
        460
      );
    }

    activeTimeline = tl;
  };

  play();
  return {
    replay: play,
    cancel: () => activeTimeline?.cancel(),
  };
}

/**
 * Triggers a responsive Anime.js v5 stagger ripple across the interactive playground grid.
 */
export function triggerPlaygroundStagger(
  gridContainer: HTMLElement | null,
  originIndex: number,
  cols: number,
  rows: number,
  preset: PlaygroundPresetId
): () => void {
  if (!gridContainer || !canAnimateDom()) return () => {};
  const cells = Array.from(gridContainer.querySelectorAll<HTMLElement>('[data-pg-cell]'));
  if (cells.length === 0) return () => {};

  const safeFrom = Math.max(0, Math.min(cells.length - 1, originIndex));

  const anim =
    preset === 'flow_wave'
      ? animate(cells, {
          scale: [
            { to: 0.72, duration: 160, ease: 'outQuad' },
            { to: 1.18, duration: 240, ease: 'outBack(1.4)' },
            { to: 1, duration: 360, ease: 'outExpo' },
          ],
          opacity: [
            { to: 1, duration: 180 },
            { to: 0.45, duration: 420 },
          ],
          delay: stagger(28, { grid: [cols, rows], from: 'first', axis: 'x' }),
        })
      : preset === 'energy_reset'
      ? animate(cells, {
          scale: [
            { to: 0.42, duration: 180, ease: 'inOutQuad' },
            { to: 1, duration: 440, ease: 'outExpo' },
          ],
          opacity: [
            { to: 0.95, duration: 200 },
            { to: 0.38, duration: 440 },
          ],
          delay: stagger(32, { grid: [cols, rows], from: safeFrom, reversed: true }),
        })
      : preset === 'cohort_pulse'
      ? animate(cells, {
          scale: [
            { to: 1.24, duration: 200, ease: 'outQuad' },
            { to: 1, duration: 460, ease: 'outElastic(1, .6)' },
          ],
          opacity: [
            { to: 1, duration: 200 },
            { to: 0.45, duration: 480 },
          ],
          delay: stagger(36, { grid: [cols, rows], from: 'center' }),
        })
      : animate(cells, {
          scale: [
            { to: 1.32, duration: 180, ease: 'outQuad' },
            { to: 0.88, duration: 180, ease: 'inOutQuad' },
            { to: 1, duration: 320, ease: 'outExpo' },
          ],
          opacity: [
            { to: 1, duration: 180 },
            { to: 0.45, duration: 420 },
          ],
          delay: stagger(34, { grid: [cols, rows], from: safeFrom }),
        });

  return () => {
    anim.cancel();
  };
}

/**
 * Registers Anime.js v5 onScroll viewport choreography across vertical sections.
 */
export function registerLandingScrollAnimations(rootEl: HTMLElement | null): () => void {
  if (!rootEl || !canAnimateDom()) return () => {};

  const scope = createScope({ root: rootEl }).add(() => {
    const blocks = Array.from(rootEl.querySelectorAll<HTMLElement>('[data-anime-scroll]'));
    for (const block of blocks) {
      animate(block, {
        opacity: [0.15, 1],
        translateY: [22, 0],
        duration: 580,
        ease: 'outExpo',
        autoplay: onScroll({
          target: block,
          enter: 'bottom-=6% top',
        }),
        onComplete: () => {
          block.style.removeProperty('opacity');
          block.style.removeProperty('transform');
        },
      });
    }
  });

  return () => {
    scope.revert();
  };
}

/**
 * Quiet Anime.js v5 chapter reveal for editorial stage copy elements.
 */
export function runActStageEntrance(container: HTMLElement | null): () => void {
  if (!container || !canAnimateDom()) return () => {};
  const targets = Array.from(container.querySelectorAll<HTMLElement>('[data-folio-stagger]')).slice(0, 12);
  if (targets.length === 0) return () => {};

  const anim = animate(targets, {
    opacity: [0, 1],
    translateY: [6, 0],
    duration: 320,
    delay: stagger(28, { start: 30 }),
    ease: 'outQuart',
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
}

/**
 * Draws the subtle 1px drafting leader hairline on transitions.
 */
export function animateDraftingHairline(el: HTMLElement | null): () => void {
  if (!el || !canAnimateDom()) return () => {};
  const anim = animate(el, {
    scaleX: [0, 1],
    opacity: [0.08, 0.36],
    duration: 420,
    ease: 'outQuart',
    onComplete: () => {
      el.style.removeProperty('transform');
    },
  });
  return () => {
    anim.cancel();
    el.style.removeProperty('transform');
  };
}

/**
 * Subtle tactile settle when changing interactive sheets.
 */
export function animateFolioSheetSettle(el: HTMLElement | null): void {
  if (!el || !canAnimateDom()) return;
  animate(el, {
    translateY: [4, 0],
    duration: 240,
    ease: 'outQuart',
    onComplete: () => {
      el.style.removeProperty('transform');
    },
  });
}
