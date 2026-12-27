import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate, stagger } from 'animejs';

/**
 * Scroll story around one instrument: a 20-hour retainer drawn as a dial.
 * Each tick is half an hour. Ticks past the limit sit on an outer ring.
 */

const INCLUDED = 20;
const PER_HOUR = 2;
const LIMIT_TICKS = INCLUDED * PER_HOUR;
const EXTRA_TICKS = 10;
const TICKS = Array.from({ length: LIMIT_TICKS + EXTRA_TICKS }, (_, i) => i);

const BLUE = '#3B82F6';
const AMBER = '#F5A524';
const RED = '#E5484D';
const DIM = '#2A2A31';

const STEPS = [
  { hours: 2, title: '', body: '' },
  {
    hours: 9,
    title: 'Log it as you go.',
    body: 'Add half an hour or an hour to a client with one tap. The count starts fresh each month.',
  },
  {
    hours: 17,
    title: 'See the limit coming.',
    body: 'From 80% the client card turns amber, while there is still time to talk about it.',
  },
  {
    hours: 23.5,
    title: 'Proof, not arguments.',
    body: 'Ask before you carry on, and record the yes. With Pro, send a scope receipt: every entry, approval and total for the month.',
  },
] as const;

export function LandingStory({ hero, reducedMotion }: { hero: ReactNode; reducedMotion: boolean }) {
  const [step, setStep] = useState(0);
  const [hours, setHours] = useState<number>(STEPS[0].hours);
  const dialRef = useRef<SVGGElement | null>(null);
  const sectionsRef = useRef<(HTMLElement | null)[]>([]);
  const shownRef = useRef(0);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const next = Number((entry.target as HTMLElement).dataset.step);
          setStep(next);
          setHours(STEPS[next].hours);
        }
      },
      { rootMargin: '-60% 0px -35% 0px' }
    );
    sectionsRef.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const over = Math.max(0, hours - INCLUDED);
  const tone = over > 0 ? RED : hours >= INCLUDED * 0.8 ? AMBER : BLUE;

  useEffect(() => {
    const lines = dialRef.current?.querySelectorAll('line');
    if (!lines) return;
    const lit = Math.round(hours * PER_HOUR);
    const from = shownRef.current;
    shownRef.current = lit;
    const animation = animate(Array.from(lines), {
      stroke: (_t: unknown, i = 0) => (i < lit ? (i >= LIMIT_TICKS ? RED : tone) : DIM),
      opacity: (_t: unknown, i = 0) => (i >= LIMIT_TICKS && i >= lit ? 0 : 1),
      duration: reducedMotion ? 0 : 420,
      delay: reducedMotion ? 0 : stagger(16, { from: lit >= from ? 'first' : 'last' }),
      ease: 'outQuad',
    });
    return () => {
      animation.pause();
    };
  }, [hours, tone, reducedMotion]);

  return (
    <div id="chapters" className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:grid lg:grid-cols-12 lg:gap-12">
      <div className="sticky top-16 z-10 h-[44svh] flex flex-col items-center justify-center gap-3 bg-[#0C0C0E] lg:order-2 lg:col-span-6 lg:h-[calc(100svh-4rem)] lg:bg-transparent">
        <svg
          viewBox="0 0 400 400"
          className="h-[78%] w-full max-h-[560px]"
          role="img"
          aria-label={`Example retainer: ${hours} of ${INCLUDED} hours used`}
        >
          <g ref={dialRef}>
            {TICKS.map((i) => {
              const extra = i >= LIMIT_TICKS;
              const angle = ((extra ? i - LIMIT_TICKS : i) / LIMIT_TICKS) * 360;
              return (
                <line
                  key={i}
                  x1="200"
                  x2="200"
                  y1={extra ? 8 : 36}
                  y2={extra ? 26 : i % 10 === 0 ? 84 : 72}
                  strokeWidth="6"
                  strokeLinecap="round"
                  stroke={DIM}
                  opacity={extra ? 0 : 1}
                  transform={`rotate(${angle} 200 200)`}
                />
              );
            })}
          </g>
          <text x="200" y="204" textAnchor="middle" className="font-display tabular-nums" fontSize="68" fontWeight="500" fill={over > 0 ? RED : '#F2EFE9'}>
            {over > 0 ? `+${over}` : INCLUDED - hours}
          </text>
          <text x="200" y="236" textAnchor="middle" fontSize="16" fill="#9B9992">
            {over > 0 ? 'hours over scope' : `of ${INCLUDED} hours left`}
          </text>
        </svg>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setHours((h) => Math.min(INCLUDED + EXTRA_TICKS / PER_HOUR, h + 1.5))}
            className="min-h-10 px-4 border border-white/18 hover:border-white/40 cursor-pointer"
          >
            Client asks for “one small change”
          </button>
          <button
            type="button"
            onClick={() => setHours(STEPS[step].hours)}
            className="min-h-10 px-3 text-[#8A8882] hover:text-[#F2EFE9] cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      <div className="lg:col-span-6 lg:order-1">
        {STEPS.map((s, idx) => (
          <section
            key={idx}
            data-step={idx}
            ref={(el) => {
              sectionsRef.current[idx] = el;
            }}
            className="min-h-[56svh] lg:min-h-[calc(100svh-4rem)] flex flex-col justify-center py-10"
          >
            {idx === 0 ? (
              hero
            ) : (
              <div className="space-y-4 max-w-md">
                <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-[-0.035em] leading-[1.02] text-balance">
                  {s.title}
                </h2>
                <p className="text-base sm:text-lg text-[#9B9992] leading-relaxed">{s.body}</p>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
