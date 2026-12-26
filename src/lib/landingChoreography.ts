import { animate, stagger } from 'animejs';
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
 * Draws the subtle 1px drafting leader hairline on Act transitions.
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
 * Subtle tactile settle when changing interactive sheets in Act 03.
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
