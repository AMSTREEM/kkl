import { useEffect, useRef, useState, type ReactNode } from 'react';
import { animate } from 'animejs';
import { createMonthMachine, INCLUDED_HOURS, MachinePose, MAX_HOURS } from './monthMachine';

/** Scroll story: the month machine turns, fills, comes apart and becomes a drawing. */

const CHAPTERS: { title: string; body: string; pose: MachinePose }[] = [
  { title: '', body: '', pose: { tilt: 0, explode: 0, draft: 0, hours: 2, screen: 0 } },
  {
    title: 'Log it as you go.',
    body: 'Add half an hour or an hour to a client with one tap, and say what you did. The count starts fresh each month.',
    pose: { tilt: 0, explode: 0, draft: 0, hours: 9, screen: 1 },
  },
  {
    title: 'See the limit coming.',
    body: 'From 80% the client card turns amber, while there is still time to talk about it.',
    pose: { tilt: 0.45, explode: 0, draft: 0, hours: 17, screen: 2 },
  },
  {
    title: 'Proof, not arguments.',
    body: 'Ask before you carry on, and record the yes. With Pro, send a scope receipt with every entry, approval and total.',
    pose: { tilt: 0, explode: 0, draft: 0, hours: 23.5, screen: 3 },
  },
  {
    title: 'Every part has a job.',
    body: 'Your work log, client approvals, pipeline and three moves for today sit together, so nothing gets reconstructed from memory.',
    pose: { tilt: 0.85, explode: 1, draft: 1, hours: 14, screen: 4 },
  },
];

const KEYS = ['tilt', 'explode', 'draft', 'hours', 'screen'] as const;
const smooth = (t: number) => t * t * (3 - 2 * t);

export function LandingStory({ hero, reducedMotion }: { hero: ReactNode; reducedMotion: boolean }) {
  const [hours, setHours] = useState(CHAPTERS[0].pose.hours);
  const [draft, setDraft] = useState(false);
  const [failed, setFailed] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sectionsRef = useRef<(HTMLElement | null)[]>([]);
  const extraRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    let machine: ReturnType<typeof createMonthMachine>;
    try {
      machine = createMonthMachine(canvas);
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    const observer = new ResizeObserver(machine.resize);
    observer.observe(canvas);
    machine.resize();

    const intro = { reveal: reducedMotion ? 1 : 0 };
    const assembly = animate(intro, { reveal: 1, duration: reducedMotion ? 0 : 1800, ease: 'outQuad' });

    let turn = 0;
    const current: MachinePose = { ...CHAPTERS[0].pose };
    let shownHours = -1;
    let shownDraft = false;
    let lastChapter = 0;
    let frame = 0;

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const box = root.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return;

      // Position between chapters, from where each section's centre sits on screen.
      const mid = window.innerHeight * 0.62;
      const centres = sectionsRef.current.map((el) => {
        const r = el?.getBoundingClientRect();
        return r ? r.top + r.height / 2 : 0;
      });
      let i = 0;
      while (i < centres.length - 2 && centres[i + 1] < mid) i++;
      const t = smooth(Math.min(1, Math.max(0, (mid - centres[i]) / (centres[i + 1] - centres[i] || 1))));
      const from = CHAPTERS[i].pose;
      const to = CHAPTERS[i + 1].pose;
      const chapter = t > 0.5 ? i + 1 : i;
      if (chapter !== lastChapter) {
        lastChapter = chapter;
        extraRef.current = 0;
      }

      for (const key of KEYS) {
        let target = from[key] + (to[key] - from[key]) * t;
        if (key === 'hours') target = Math.min(MAX_HOURS, target + extraRef.current);
        current[key] += (target - current[key]) * (reducedMotion ? 1 : 0.1);
      }
      if (!reducedMotion) turn += (window.scrollY / 420 - turn) * 0.1;
      machine.render(current, turn, reducedMotion ? 0 : now / 1000, intro.reveal);

      const nextHours = Math.round(current.hours * 2) / 2;
      if (nextHours !== shownHours) setHours((shownHours = nextHours));
      const nextDraft = current.draft > 0.5;
      if (nextDraft !== shownDraft) setDraft((shownDraft = nextDraft));
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      assembly.pause();
      observer.disconnect();
    };
  }, [reducedMotion]);

  const over = Math.max(0, hours - INCLUDED_HOURS);

  return (
    <div
      id="chapters"
      ref={rootRef}
      className={`relative z-10 transition-colors duration-500 ${draft ? 'bg-[#ECECE8] text-[#0C0C0E]' : 'bg-[#0C0C0E] text-[#F2EFE9]'}`}
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:grid lg:grid-cols-12 lg:gap-8">
        <div
          className={`sticky top-16 z-10 h-[46svh] flex flex-col transition-colors duration-500 lg:order-2 lg:col-span-7 lg:h-[calc(100svh-4rem)] ${draft ? 'bg-[#ECECE8]' : 'bg-[#0C0C0E]'} lg:bg-transparent`}
        >
          <canvas ref={canvasRef} aria-hidden="true" className="min-h-0 w-full flex-1" />
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pb-4 text-xs">
            <p className="font-display text-xl tabular-nums" style={{ color: over > 0 ? '#E5484D' : undefined }}>
              {over > 0 ? `${over} h over scope` : `${INCLUDED_HOURS - hours} of ${INCLUDED_HOURS} h left`}
            </p>
            {!failed && (
              <button
                type="button"
                onClick={() => (extraRef.current += 1.5)}
                className="min-h-10 px-4 border border-current/25 hover:border-current/60 cursor-pointer"
              >
                Client asks for “one small change”
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 lg:order-1">
          {CHAPTERS.map((chapter, idx) => (
            <section
              key={idx}
              ref={(el) => {
                sectionsRef.current[idx] = el;
              }}
              data-step={idx}
              className="min-h-[60svh] lg:min-h-[calc(100svh-4rem)] flex flex-col justify-center py-10"
            >
              {idx === 0 ? (
                hero
              ) : (
                <div className="space-y-4 max-w-md">
                  <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-[-0.035em] leading-[1.02] text-balance">
                    {chapter.title}
                  </h2>
                  <p className="text-base sm:text-lg leading-relaxed opacity-65">{chapter.body}</p>
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
