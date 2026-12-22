import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionValue,
  useInView,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  CheckSquare,
  Compass,
  Feather,
  FolderKanban,
  Moon,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Sun,
} from 'lucide-react';
import { MOTION_EASE, MOTION_SPRING } from './MotionPrimitives';
import { Button } from './ui/button';
import { cn } from '../lib/utils';

interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
}

const SECTIONS = [
  { id: 'hero', label: 'Start' },
  { id: 'convergence', label: 'Clarity' },
  { id: 'philosophy', label: 'Philosophy' },
  { id: 'system', label: 'One Environment' },
  { id: 'adapt', label: 'Built Around You' },
  { id: 'journey', label: 'Journey' },
  { id: 'invitation', label: 'Begin' },
] as const;

const DEPTH_PLANES = [
  {
    id: 'overview',
    cue: 'Commitments',
    label: 'Overview',
    role: 'Daily orientation & priorities',
    icon: Compass,
    spreadY: -96,
    spreadX: -28,
    scaleStart: 0.92,
    depthOpacity: 0.56,
  },
  {
    id: 'organise',
    cue: 'Plans',
    label: 'Organise',
    role: 'Tasks, projects & schedule',
    icon: CheckSquare,
    spreadY: -48,
    spreadX: 22,
    scaleStart: 0.95,
    depthOpacity: 0.68,
  },
  {
    id: 'knowledge',
    cue: 'Notes',
    label: 'Knowledge',
    role: 'Inbox & linked memory',
    icon: BookOpen,
    spreadY: 0,
    spreadX: -18,
    scaleStart: 0.98,
    depthOpacity: 0.82,
  },
  {
    id: 'create',
    cue: 'Thoughts',
    label: 'Create',
    role: 'Focused writing & studio drafts',
    icon: Feather,
    spreadY: 48,
    spreadX: 20,
    scaleStart: 0.95,
    depthOpacity: 0.68,
  },
  {
    id: 'growth',
    cue: 'Rhythms',
    label: 'Growth',
    role: 'Habits, health & weekly reset',
    icon: Sprout,
    spreadY: 96,
    spreadX: -24,
    scaleStart: 0.92,
    depthOpacity: 0.56,
  },
] as const;

const COMPASS_DESTINATIONS = [
  {
    id: 'overview',
    label: 'Overview',
    icon: Compass,
    angle: 0,
    headline: 'Know what matters before you touch a list.',
    body: 'A calm daily orientation layer bringing priorities, schedule, active momentum, and quick capture together without noise.',
  },
  {
    id: 'organise',
    label: 'Organise',
    icon: CheckSquare,
    angle: 72,
    headline: 'Tasks, projects, and calendar in quiet alignment.',
    body: 'Break goals into concrete next actions, schedule realistic time blocks, and keep optional client or finance views neatly tucked in.',
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    icon: BookOpen,
    angle: 144,
    headline: 'Capture once. Connect ideas over time.',
    body: 'An uncluttered inbox and linked notes vault using [[wikilinks]], with optional spaces for academics and important relationships.',
  },
  {
    id: 'create',
    label: 'Create',
    icon: Feather,
    angle: 216,
    headline: 'Turn research into finished writing and work.',
    body: 'A focused studio where notes flow directly into outlines, essays, briefs, and creative projects with clear milestones.',
  },
  {
    id: 'growth',
    label: 'Growth',
    icon: Sprout,
    angle: 288,
    headline: 'Steady rhythm without streak anxiety.',
    body: 'Track habits, energy, workouts, and a thoughtful weekly reset designed for real human weeks.',
  },
] as const;

type PresetId = 'student' | 'creator' | 'founder' | 'minimal';

const ADAPT_PRESETS: Record<
  PresetId,
  {
    label: string;
    pace: string;
    summary: string;
    capabilities: string[];
    hidden: string[];
    tiles: Array<{ id: string; title: string; span: string }>;
  }
> = {
  student: {
    label: 'Student',
    pace: 'Balanced',
    summary: 'Courses, GPA, exam dates, study notes, and training stay visible. Client and finance clutter stay out of sight.',
    capabilities: ['Academics', 'Habits', 'Health'],
    hidden: ['Agency', 'Finance'],
    tiles: [
      { id: 'today', title: 'Today & Deadlines', span: 'col-span-2' },
      { id: 'academics', title: 'Active Courses', span: 'col-span-1' },
      { id: 'priorities', title: 'Study Actions', span: 'col-span-1' },
      { id: 'habits', title: 'Daily Rhythm', span: 'col-span-2' },
    ],
  },
  creator: {
    label: 'Creator',
    pace: 'Focused Studio',
    summary: 'Linked notes, draft outlines, project milestones, and a calm focus timer take center stage.',
    capabilities: ['Habits', 'People'],
    hidden: ['Academics', 'Agency', 'Finance'],
    tiles: [
      { id: 'focus', title: 'Focus Studio', span: 'col-span-2' },
      { id: 'projects', title: 'Draft Milestones', span: 'col-span-2' },
      { id: 'scratchpad', title: 'Scratchpad', span: 'col-span-1' },
      { id: 'upcoming', title: 'Publishing Dates', span: 'col-span-1' },
    ],
  },
  founder: {
    label: 'Founder',
    pace: 'Full Environment',
    summary: 'Active client retainers, cashflow snapshots, key relationships, and weekly priorities sit cleanly under five destinations.',
    capabilities: ['Agency', 'Finance', 'People', 'Habits'],
    hidden: ['Academics'],
    tiles: [
      { id: 'today', title: 'Executive Today', span: 'col-span-2' },
      { id: 'priorities', title: 'Client Follow-ups', span: 'col-span-1' },
      { id: 'projects', title: 'Active Retainers', span: 'col-span-1' },
      { id: 'lifeBalance', title: 'Domain Balance', span: 'col-span-2' },
    ],
  },
  minimal: {
    label: 'Minimalist',
    pace: 'Calm & Focused',
    summary: 'Just Today, Next Actions, Calendar, and Notes. Nothing extra until your life actually asks for it.',
    capabilities: ['Habits'],
    hidden: ['Academics', 'Agency', 'Finance', 'Health', 'People'],
    tiles: [
      { id: 'today', title: 'Quiet Summary', span: 'col-span-2' },
      { id: 'priorities', title: 'Three Next Actions', span: 'col-span-2' },
    ],
  },
};

const JOURNEY_STEPS = [
  { step: 'Capture', desc: 'Unload loose thoughts into Inbox in two seconds.' },
  { step: 'Research', desc: 'Connect ideas with [[wikilinks]] inside Knowledge.' },
  { step: 'Plan', desc: 'Shape realistic tasks, milestones, and time blocks.' },
  { step: 'Create', desc: 'Move directly from linked notes into focused drafts.' },
  { step: 'Routine', desc: 'Keep gentle daily habits and training steady.' },
  { step: 'Reflect', desc: 'Close each week calmly and step into the next clear.' },
];

function DepthPlaneRow({
  plane,
  index,
  progress,
  reduced,
  onSelect,
}: {
  plane: (typeof DEPTH_PLANES)[number];
  index: number;
  progress: MotionValue<number>;
  reduced: boolean;
  onSelect: (index: number) => void;
}) {
  const Icon = plane.icon;
  const x = useTransform(progress, [0.06, 0.72], [plane.spreadX, 0]);
  const y = useTransform(progress, [0.06, 0.72], [plane.spreadY * 0.42, 0]);
  const scale = useTransform(progress, [0.06, 0.72], [plane.scaleStart, 1]);
  const planeOpacity = useTransform(progress, [0, 0.25, 0.72], [plane.depthOpacity, 0.92, 1]);
  const cueOpacity = useTransform(progress, [0.08, 0.55], [0.95, 0.45]);
  const roleOpacity = useTransform(progress, [0.38, 0.76], [0.25, 1]);

  if (reduced) {
    return (
      <button
        type="button"
        onClick={() => onSelect(index)}
        className="w-full min-h-[56px] flex items-center justify-between gap-4 border-b border-rule/80 last:border-b-0 py-3.5 px-4 sm:px-5 text-left hover:bg-surface-muted/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className="w-4 h-4 text-ink-secondary shrink-0" strokeWidth={1.7} />
          <div className="min-w-0">
            <p className="font-display text-base font-medium text-ink">{plane.label}</p>
            <p className="text-xs text-ink-secondary truncate">{plane.role}</p>
          </div>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted shrink-0">
          {plane.cue}
        </span>
      </button>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={() => onSelect(index)}
      style={{ x, y, scale, opacity: planeOpacity }}
      className="group w-full min-h-[58px] flex items-center justify-between gap-3 sm:gap-5 rounded-xl border border-rule/90 bg-surface/96 px-4 sm:px-6 py-3 text-left transition-colors hover:border-rule-strong hover:bg-surface will-change-transform cursor-pointer"
    >
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <span className="font-mono text-[10px] tabular-nums text-ink-muted w-4 shrink-0">
          0{index + 1}
        </span>
        <Icon
          className="w-4 h-4 text-ink-secondary group-hover:text-ink transition-colors shrink-0"
          strokeWidth={1.65}
          aria-hidden="true"
        />
        <div className="min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:gap-3">
          <span className="font-display text-base sm:text-lg font-medium tracking-[-0.015em] text-ink whitespace-nowrap">
            {plane.label}
          </span>
          <motion.span
            style={{ opacity: roleOpacity }}
            className="text-xs sm:text-[13px] text-ink-secondary truncate"
          >
            {plane.role}
          </motion.span>
        </div>
      </div>

      <motion.span
        style={{ opacity: cueOpacity }}
        className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted shrink-0"
      >
        {plane.cue}
      </motion.span>
    </motion.button>
  );
}

function MaskedHeadline({ text, className }: { text: string; className?: string }) {
  const reduced = Boolean(useReducedMotion());
  const words = text.split(' ');
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.26em] last:mr-0">
          <motion.span
            className="inline-block"
            initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: '105%' }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.65,
              delay: 0.08 + idx * 0.065,
              ease: MOTION_EASE,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </h1>
  );
}

export function PublicLanding({
  isAuthenticated,
  isDark,
  onToggleTheme,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
}: PublicLandingProps) {
  const reduced = Boolean(useReducedMotion());
  const [activeSection, setActiveSection] = useState<string>('hero');
  const [showTopBtn, setShowTopBtn] = useState(false);

  // Interactive scene states
  const [compassIdx, setCompassIdx] = useState(0);
  const [preset, setPreset] = useState<PresetId>('student');
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [demoTick, setDemoTick] = useState(0);

  const heroRef = useRef<HTMLElement | null>(null);
  const convergenceRef = useRef<HTMLElement | null>(null);
  const systemRef = useRef<HTMLElement | null>(null);
  const journeyRef = useRef<HTMLElement | null>(null);
  const systemInView = useInView(systemRef, { amount: 0.1 });

  const { scrollYProgress: pageProgress } = useScroll();
  const smoothPage = useSpring(pageProgress, { stiffness: 220, damping: 32, restDelta: 0.001 });

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroGridY = useTransform(heroScroll, [0, 1], [0, 84]);
  const heroRingScale = useTransform(heroScroll, [0, 1], [1, 1.18]);

  const { scrollYProgress: convergeProgress } = useScroll({
    target: convergenceRef,
    offset: ['start end', 'end end'],
  });
  const convergeHeadlineOpacity = useTransform(convergeProgress, [0.58, 0.88], [0, 1]);
  const convergeHeadlineY = useTransform(convergeProgress, [0.58, 0.88], [14, 0]);
  const planeGlowOpacity = useTransform(convergeProgress, [0.25, 0.82], [0.04, 0.14]);

  const { scrollYProgress: journeyProgress } = useScroll({
    target: journeyRef,
    offset: ['start 75%', 'end 65%'],
  });
  const spineScaleY = useSpring(journeyProgress, { stiffness: 180, damping: 28 });

  useMotionValueEvent(pageProgress, 'change', (latest) => {
    const shouldShow = latest > 0.1;
    setShowTopBtn((prev) => (prev === shouldShow ? prev : shouldShow));
  });

  // Enable gentle proximity scroll snapping exclusively while landing page is mounted.
  useEffect(() => {
    document.documentElement.classList.add('forma-landing-snap');
    return () => {
      document.documentElement.classList.remove('forma-landing-snap');
    };
  }, []);

  // Track active section cleanly via IntersectionObserver.
  useEffect(() => {
    const elements = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (elements.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { threshold: [0.22, 0.45, 0.7], rootMargin: '-12% 0px -28% 0px' }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Live representative system demo loop (runs only while #system is visible)
  useEffect(() => {
    if (!demoPlaying || reduced || !systemInView) return;
    const id = window.setInterval(() => {
      setDemoTick((t) => (t + 1) % 4);
    }, 2400);
    return () => window.clearInterval(id);
  }, [demoPlaying, reduced, systemInView]);

  const jumpToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  const primaryCta = isAuthenticated ? onEnterWorkspace : onOpenAuth;
  const primaryLabel = isAuthenticated ? 'Open Workspace' : 'Start Free';

  const activeCompass = COMPASS_DESTINATIONS[compassIdx];
  const activePreset = ADAPT_PRESETS[preset];

  const completedDemoTasks = demoTick === 0 ? 1 : demoTick === 1 ? 2 : demoTick === 2 ? 3 : 2;
  const projectPercent = Math.round((completedDemoTasks / 3) * 100);
  const ringCircumference = 2 * Math.PI * 24;
  const topBtnRadius = 19;

  return (
    <div className="min-h-screen bg-canvas text-ink selection:bg-accent selection:text-accent-ink">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 h-[64px] sm:h-[72px] border-b border-rule/80 bg-canvas/96">
        <div className="mx-auto max-w-6xl h-full px-4 sm:px-8 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={scrollToTop}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <span className="h-7 w-7 rounded-full bg-accent text-accent-ink inline-flex items-center justify-center font-display text-xs font-semibold">
              F
            </span>
            <span className="font-display text-sm font-semibold tracking-[0.14em] whitespace-nowrap">
              FORMA
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-xs text-ink-secondary">
            {SECTIONS.slice(1, 6).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => jumpToSection(s.id)}
                className={cn(
                  'transition-colors cursor-pointer relative py-1 whitespace-nowrap shrink-0',
                  activeSection === s.id ? 'text-ink font-medium' : 'hover:text-ink'
                )}
              >
                {s.label}
                {activeSection === s.id && (
                  <motion.span
                    layoutId="landing-top-nav"
                    transition={MOTION_SPRING}
                    className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-ink rounded-full"
                  />
                )}
              </button>
            ))}
          </nav>

          {/* Compact mobile section label */}
          <span className="md:hidden font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted truncate">
            {SECTIONS.find((s) => s.id === activeSection)?.label || 'FORMA'}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Button size="sm" onClick={primaryCta} className="min-h-[40px] sm:min-h-[36px] rounded-full px-4 whitespace-nowrap shrink-0">
              {primaryLabel}
            </Button>
          </div>
        </div>

        {/* Continuous hairline scroll progress */}
        <motion.div
          style={{ scaleX: smoothPage }}
          className="h-[1.5px] bg-ink origin-left"
          aria-hidden="true"
        />
      </header>

      {/* Desktop Vertical Section Navigation Rail */}
      <nav
        aria-label="Section navigation"
        className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col gap-3"
      >
        {SECTIONS.map((sec) => {
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => jumpToSection(sec.id)}
              aria-label={`Jump to ${sec.label}`}
              aria-current={isActive ? 'location' : undefined}
              className="group relative flex items-center justify-end gap-2.5 h-5 cursor-pointer"
            >
              <span
                className={cn(
                  'px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.12em] transition-[opacity,transform,color] whitespace-nowrap',
                  isActive
                    ? 'text-ink opacity-100 translate-x-0'
                    : 'text-ink-secondary opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 pointer-events-none'
                )}
              >
                {sec.label}
              </span>
              <span className="relative flex items-center justify-center w-3.5 h-3.5">
                {isActive && (
                  <motion.span
                    layoutId="landing-rail-ring"
                    transition={MOTION_SPRING}
                    className="absolute inset-0 rounded-full border border-ink"
                  />
                )}
                <span
                  className={cn(
                    'rounded-full transition-colors',
                    isActive
                      ? 'w-1.5 h-1.5 bg-ink'
                      : 'w-1.5 h-1.5 bg-rule-strong group-hover:bg-ink-secondary'
                  )}
                />
              </span>
            </button>
          );
        })}
      </nav>

      {/* Floating Circular Back-to-Top Button with Scroll Progress Ring */}
      <AnimatePresence>
        {showTopBtn && (
          <motion.button
            type="button"
            onClick={scrollToTop}
            aria-label="Back to top"
            initial={{ opacity: 0, scale: 0.85, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 10 }}
            whileHover={reduced ? undefined : { y: -2 }}
            whileTap={reduced ? undefined : { scale: 0.94 }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className="fixed right-4 bottom-4 sm:right-6 sm:bottom-6 z-30 h-11 w-11 rounded-full bg-surface/96 border border-rule-strong text-ink inline-flex items-center justify-center forma-float-shadow hover:bg-canvas transition-colors cursor-pointer"
          >
            <svg
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
              viewBox="0 0 44 44"
              aria-hidden="true"
            >
              <circle
                cx="22"
                cy="22"
                r={topBtnRadius}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="1.5"
              />
              <motion.circle
                cx="22"
                cy="22"
                r={topBtnRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                style={{ pathLength: smoothPage }}
              />
            </svg>
            <ArrowUp className="w-4 h-4 relative z-10" />
          </motion.button>
        )}
      </AnimatePresence>

      <main>
        {/* SCENE 01 — HERO (Word-by-word masked reveal + orbital geometry + parallax) */}
        <section
          id="hero"
          ref={heroRef}
          className="forma-snap-section relative overflow-hidden py-16 sm:py-24 lg:py-32 px-4 sm:px-8"
        >
          {/* Parallax dot surface */}
          <motion.div
            aria-hidden="true"
            style={reduced ? undefined : { y: heroGridY }}
            className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(var(--color-rule-strong)_1px,transparent_1px)] [background-size:28px_28px]"
          />

          {/* Orbital watch-grade geometry */}
          <motion.div
            aria-hidden="true"
            style={reduced ? undefined : { scale: heroRingScale }}
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] sm:w-[760px] h-[520px] sm:h-[760px]"
          >
            <div className="absolute inset-0 rounded-full border border-rule/80 forma-orbit-slow" />
            <div className="absolute inset-16 rounded-full border border-rule forma-orbit-reverse" />
            <div className="absolute inset-36 rounded-full border border-rule/60 forma-orbit-slow" />
          </motion.div>

          <div className="relative z-10 mx-auto max-w-4xl text-center space-y-7">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: MOTION_EASE }}
              className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-muted"
            >
              Personal Operating Environment
            </motion.p>

            <MaskedHeadline
              text="A calmer place to think, plan, create, and grow."
              className="font-display text-4xl sm:text-6xl lg:text-[68px] font-semibold tracking-[-0.04em] leading-[1.03] text-ink text-balance"
            />

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.36, ease: MOTION_EASE }}
              className="mx-auto max-w-2xl text-sm sm:text-lg text-ink-secondary leading-relaxed"
            >
              FORMA replaces scattered notes, anxious task apps, and rigid dashboards with one
              thoughtful environment that adapts to the way you actually live.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.48, ease: MOTION_EASE }}
              className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2"
            >
              <Button size="lg" onClick={primaryCta} className="w-full sm:w-auto min-h-[46px] rounded-full px-8">
                {primaryLabel}
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={onEnterPreview}
                className="w-full sm:w-auto min-h-[46px] rounded-full px-7 bg-surface/80"
              >
                Explore live preview
              </Button>
            </motion.div>

            {/* Restrained typographic index for the five destinations */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.62 }}
              className="pt-8 flex flex-wrap items-center justify-center gap-y-2 text-xs text-ink-secondary"
            >
              {COMPASS_DESTINATIONS.map((dest, idx) => (
                <span key={dest.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setCompassIdx(idx);
                      jumpToSection('philosophy');
                    }}
                    className="px-2 py-1 min-h-[36px] font-medium hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {dest.label}
                  </button>
                  {idx < COMPASS_DESTINATIONS.length - 1 && (
                    <span aria-hidden="true" className="text-rule-strong select-none">
                      ·
                    </span>
                  )}
                </span>
              ))}
            </motion.div>
          </div>
        </section>

        {/* SCENE 02 — LAYERED DEPTH PLANES RESOLVING INTO FIVE DESTINATIONS */}
        <section
          id="convergence"
          ref={convergenceRef}
          className={cn(
            'forma-snap-section relative px-4 sm:px-8 border-t border-rule overflow-x-clip',
            reduced ? 'py-20' : 'h-[115vh] sm:h-[125vh]'
          )}
        >
          <div
            className={cn(
              'mx-auto max-w-4xl',
              reduced
                ? 'space-y-8'
                : 'sticky top-[64px] sm:top-[72px] h-[calc(100svh-64px)] sm:h-[calc(100svh-72px)] flex flex-col items-center justify-center'
            )}
          >
            {/* Subtle atmospheric plane wash behind the aligning layers */}
            {!reduced && (
              <motion.div
                aria-hidden="true"
                style={{
                  opacity: planeGlowOpacity,
                  background: 'radial-gradient(closest-side, var(--forma-accent), transparent 72%)',
                }}
                className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[360px]"
              />
            )}

            <div className="relative z-10 text-center space-y-2.5 mb-6 sm:mb-9 max-w-2xl mx-auto">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                Five layers, one quiet surface
              </p>
              <h2 className="font-display text-2xl sm:text-4xl lg:text-[44px] font-semibold tracking-[-0.035em] leading-[1.1] text-balance">
                Every thought, plan, and rhythm resolves into its natural place.
              </h2>
            </div>

            {reduced ? (
              <div className="relative z-10 w-full rounded-2xl border border-rule bg-surface/85 divide-y divide-rule/80 overflow-hidden">
                {DEPTH_PLANES.map((plane, idx) => (
                  <DepthPlaneRow
                    key={plane.id}
                    plane={plane}
                    index={idx}
                    progress={convergeProgress}
                    reduced
                    onSelect={(i) => {
                      setCompassIdx(i);
                      jumpToSection('philosophy');
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="relative z-10 w-full max-w-3xl flex flex-col gap-2 sm:gap-2.5">
                {DEPTH_PLANES.map((plane, idx) => (
                  <DepthPlaneRow
                    key={plane.id}
                    plane={plane}
                    index={idx}
                    progress={convergeProgress}
                    reduced={false}
                    onSelect={(i) => {
                      setCompassIdx(i);
                      jumpToSection('philosophy');
                    }}
                  />
                ))}
              </div>
            )}

            <motion.p
              style={
                reduced
                  ? undefined
                  : { opacity: convergeHeadlineOpacity, y: convergeHeadlineY }
              }
              className="relative z-10 mt-6 sm:mt-8 text-center text-sm sm:text-base text-ink-secondary max-w-xl"
            >
              Connected beneath the surface, calm on top — learn five places once and let the rest adapt to you.
            </motion.p>
          </div>
        </section>

        {/* SCENE 03 — PHILOSOPHY COMPASS */}
        <section
          id="philosophy"
          className="forma-snap-section py-20 sm:py-28 px-4 sm:px-8 border-t border-rule bg-surface/40"
        >
          <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="relative w-[270px] h-[270px] sm:w-[320px] sm:h-[320px]">
                <svg viewBox="0 0 320 320" className="w-full h-full" aria-hidden="true">
                  <motion.circle
                    cx="160"
                    cy="160"
                    r="128"
                    fill="none"
                    stroke="var(--color-rule-strong)"
                    strokeWidth="1"
                    initial={reduced ? undefined : { pathLength: 0 }}
                    whileInView={{ pathLength: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 1.1, ease: MOTION_EASE }}
                  />
                  <line
                    x1="160"
                    y1="20"
                    x2="160"
                    y2="300"
                    stroke="var(--color-rule)"
                    strokeWidth="1"
                  />
                  <line
                    x1="20"
                    y1="160"
                    x2="300"
                    y2="160"
                    stroke="var(--color-rule)"
                    strokeWidth="1"
                  />
                </svg>

                {/* Rotating compass pointer */}
                <motion.div
                  animate={{ rotate: activeCompass.angle }}
                  transition={MOTION_SPRING}
                  className="pointer-events-none absolute inset-0 flex items-start justify-center pt-5"
                >
                  <span className="h-3 w-3 rounded-full bg-accent border-2 border-surface shadow-sm" />
                </motion.div>

                {/* Center active icon */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeCompass.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.22 }}
                      className="h-24 w-24 rounded-full bg-invert text-invert-ink flex flex-col items-center justify-center gap-1"
                    >
                      <activeCompass.icon className="w-5 h-5" />
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em]">
                        {activeCompass.label}
                      </span>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  Five fixed destinations
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08]">
                  Calm architecture you learn once and keep forever.
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {COMPASS_DESTINATIONS.map((dest, idx) => (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => setCompassIdx(idx)}
                    className={cn(
                      'px-4 py-2 rounded-full border text-xs font-medium transition-colors cursor-pointer',
                      compassIdx === idx
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-canvas border-rule text-ink-secondary hover:text-ink hover:border-rule-strong'
                    )}
                  >
                    {dest.label}
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCompass.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: MOTION_EASE }}
                  className="rounded-[28px] bg-canvas border border-rule p-6 sm:p-8 space-y-2"
                >
                  <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em]">
                    {activeCompass.headline}
                  </h3>
                  <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                    {activeCompass.body}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* SCENE 04 — ONE ENVIRONMENT (Live active animated demos) */}
        <section id="system" ref={systemRef} className="forma-snap-section py-20 sm:py-28 px-4 sm:px-8 border-t border-rule">
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  One connected environment
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08]">
                  Watch work, ideas, and rhythm move together.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDemoPlaying((v) => !v)}
                className="self-start sm:self-auto h-9 px-4 rounded-full bg-surface border border-rule text-xs font-medium text-ink inline-flex items-center gap-2 hover:border-rule-strong transition-colors cursor-pointer"
              >
                {demoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {demoPlaying ? 'Pause preview' : 'Play preview'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Demo Card 1: Tasks -> Project Ring */}
              <div className="rounded-[28px] bg-surface border border-rule p-6 space-y-5 flex flex-col justify-between">
                <div className="space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5" />
                    Organise
                  </p>
                  <p className="font-display text-lg font-semibold">Tasks feed project progress</p>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-2xl bg-canvas border border-rule p-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    {['Outline key argument', 'Draft section two', 'Review final notes'].map(
                      (task, idx) => {
                        const done = idx < completedDemoTasks;
                        return (
                          <div key={task} className="flex items-center gap-2 text-xs">
                            <span className="relative h-4 w-4 rounded-full border border-rule-strong flex items-center justify-center text-accent-ink shrink-0 overflow-hidden">
                              <motion.span
                                aria-hidden="true"
                                initial={false}
                                animate={{ scale: done ? 1 : 0, opacity: done ? 1 : 0 }}
                                transition={reduced ? { duration: 0 } : { duration: 0.22, ease: MOTION_EASE }}
                                className="absolute inset-0 rounded-full bg-accent"
                              />
                              {done && <Check className="w-2.5 h-2.5 relative z-10" />}
                            </span>
                            <span
                              className={cn(
                                'truncate',
                                done ? 'line-through text-ink-muted' : 'text-ink'
                              )}
                            >
                              {task}
                            </span>
                          </div>
                        );
                      }
                    )}
                  </div>
                  <div className="relative h-14 w-14 shrink-0 flex items-center justify-center">
                    <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="28"
                        cy="28"
                        r="24"
                        fill="none"
                        stroke="var(--color-rule)"
                        strokeWidth="4"
                      />
                      <motion.circle
                        cx="28"
                        cy="28"
                        r="24"
                        fill="none"
                        stroke="var(--color-ink)"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        animate={{
                          strokeDashoffset: ringCircumference * (1 - projectPercent / 100),
                        }}
                        transition={{ duration: 0.45, ease: MOTION_EASE }}
                      />
                    </svg>
                    <span className="absolute font-mono text-[11px] font-semibold tabular-nums">
                      {projectPercent}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Demo Card 2: Knowledge [[wikilink]] -> Create */}
              <div className="rounded-[28px] bg-surface border border-rule p-6 space-y-5 flex flex-col justify-between">
                <div className="space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted flex items-center gap-1.5">
                    <Feather className="w-3.5 h-3.5" />
                    Knowledge → Create
                  </p>
                  <p className="font-display text-lg font-semibold">Research flows into drafts</p>
                </div>

                <div className="rounded-2xl bg-canvas border border-rule p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-surface border border-rule font-mono text-[10px]">
                      [[Systems Note]]
                    </span>
                    <motion.div
                      animate={demoTick % 2 === 1 ? { x: [0, 6, 0], opacity: [0.5, 1, 0.5] } : undefined}
                      transition={{ duration: 1.2, repeat: demoPlaying ? Infinity : 0 }}
                      className="h-px flex-1 bg-rule-strong relative"
                    >
                      <span className="absolute right-0 -top-1 h-2 w-2 rounded-full bg-ink" />
                    </motion.div>
                    <span className="px-2.5 py-1 rounded-full bg-invert text-invert-ink font-mono text-[10px]">
                      Draft
                    </span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <div className="h-2.5 w-3/4 rounded-full bg-ink/80" />
                    <motion.div
                      initial={false}
                      animate={{ scaleX: demoTick >= 2 ? 1 : 0.587 }}
                      transition={{ duration: 0.45, ease: MOTION_EASE }}
                      className="h-2 w-[92%] rounded-full bg-rule-strong origin-left will-change-transform"
                    />
                    <motion.div
                      initial={false}
                      animate={{ scaleX: demoTick >= 3 ? 1 : 0.487 }}
                      transition={{ duration: 0.45, ease: MOTION_EASE }}
                      className="h-2 w-[78%] rounded-full bg-rule origin-left will-change-transform"
                    />
                  </div>
                </div>
              </div>

              {/* Demo Card 3: Growth habits */}
              <div className="rounded-[28px] bg-surface border border-rule p-6 space-y-5 flex flex-col justify-between">
                <div className="space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted flex items-center gap-1.5">
                    <Sprout className="w-3.5 h-3.5" />
                    Growth
                  </p>
                  <p className="font-display text-lg font-semibold">Gentle daily consistency</p>
                </div>

                <div className="rounded-2xl bg-canvas border border-rule p-4 space-y-2.5">
                  {['Morning walk', 'Read 20 pages', 'Evening reset'].map((habit, idx) => {
                    const checked = (demoTick + idx) % 3 !== 0;
                    return (
                      <div
                        key={habit}
                        className="flex items-center justify-between gap-2 text-xs py-1 border-b border-rule/60 last:border-b-0"
                      >
                        <span className="text-ink font-medium">{habit}</span>
                        <motion.span
                          animate={{ opacity: checked ? 1 : 0.45 }}
                          className={cn(
                            'font-mono text-[10px] uppercase tracking-[0.1em]',
                            checked ? 'text-ink font-medium' : 'text-ink-muted'
                          )}
                        >
                          {checked ? 'Done' : 'Open'}
                        </motion.span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-[11px] font-mono text-ink-muted">
              Representative interactive preview — real workspaces start clean and adapt to your own data.
            </p>
          </div>
        </section>

        {/* SCENE 05 — BUILT AROUND YOU (Adaptive morphing wireframe) */}
        <section
          id="adapt"
          className="forma-snap-section py-20 sm:py-28 px-4 sm:px-8 border-t border-rule bg-surface/40"
        >
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="space-y-3 max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Personalise my FORMA
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08]">
                FORMA adapts to you — not the other way around.
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Start with a quiet two-minute conversation. FORMA configures your Overview order,
                default starting screen, and optional capabilities — and hides what you don’t need
                without ever deleting records.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(['student', 'creator', 'founder', 'minimal'] as PresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreset(id)}
                  className={cn(
                    'px-4 py-2 rounded-full border text-xs font-medium transition-colors cursor-pointer',
                    preset === id
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-canvas border-rule text-ink-secondary hover:text-ink hover:border-rule-strong'
                  )}
                >
                  {ADAPT_PRESETS[id].label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Rationale panel */}
              <div className="lg:col-span-5 rounded-[28px] bg-invert text-invert-ink p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                    Pace · {activePreset.pace}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em] leading-snug">
                    {activePreset.summary}
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-invert-rule text-xs">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-invert-muted mb-1.5">
                      Enabled
                    </p>
                    <p className="text-invert-ink font-medium">
                      {activePreset.capabilities.join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-invert-muted mb-1.5">
                      Kept hidden
                    </p>
                    <p className="text-invert-muted">{activePreset.hidden.join(' · ')}</p>
                  </div>
                </div>
              </div>

              {/* Morphing mini Overview wireframe */}
              <div className="lg:col-span-7 rounded-[28px] bg-canvas border border-rule-strong p-6 sm:p-8 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.12em] text-ink-muted">
                  <span>Live Overview Layout</span>
                  <span>{activePreset.label} Configuration</span>
                </div>
                <div className="grid grid-cols-2 gap-3 flex-1">
                  <AnimatePresence mode="popLayout">
                    {activePreset.tiles.map((tile) => (
                      <motion.div
                        key={`${preset}-${tile.id}`}
                        layout
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.94 }}
                        transition={MOTION_SPRING}
                        className={cn(
                          tile.span,
                          'rounded-2xl bg-surface border border-rule p-4 flex flex-col justify-between min-h-[96px]'
                        )}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                          Section
                        </span>
                        <span className="font-display text-sm sm:text-base font-semibold text-ink">
                          {tile.title}
                        </span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCENE 06 — CONTINUOUS JOURNEY SPINE */}
        <section
          id="journey"
          ref={journeyRef}
          className="forma-snap-section py-20 sm:py-28 px-4 sm:px-8 border-t border-rule"
        >
          <div className="mx-auto max-w-4xl space-y-12">
            <div className="text-center space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                Continuous flow
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em]">
                One rhythm from first thought to finished week.
              </h2>
            </div>

            <div className="relative pl-8 sm:pl-12">
              {/* Background rail */}
              <span
                aria-hidden="true"
                className="absolute left-3 sm:left-4 top-2 bottom-2 w-[2px] bg-rule rounded-full"
              />
              {/* Scroll-linked animated progress spine */}
              <motion.span
                aria-hidden="true"
                style={reduced ? undefined : { scaleY: spineScaleY }}
                className="absolute left-3 sm:left-4 top-2 bottom-2 w-[2px] bg-ink rounded-full origin-top"
              />

              <div className="space-y-8">
                {JOURNEY_STEPS.map((item, idx) => (
                  <motion.div
                    key={item.step}
                    initial={reduced ? undefined : { opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.5 }}
                    transition={{ duration: 0.45, delay: idx * 0.04, ease: MOTION_EASE }}
                    className="relative"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -left-[27px] sm:-left-[39px] top-1.5 h-3.5 w-3.5 rounded-full bg-surface border-2 border-ink"
                    />
                    <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.02em]">
                      {item.step}
                    </h3>
                    <p className="text-sm sm:text-base text-ink-secondary mt-1">{item.desc}</p>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SCENE 07 — CLOSING INVITATION */}
        <section
          id="invitation"
          className="forma-snap-section relative overflow-hidden py-24 sm:py-32 px-4 sm:px-8 border-t border-rule bg-invert text-invert-ink"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[620px] h-[620px] rounded-full border border-invert-rule/60 forma-orbit-slow"
          />

          <motion.div
            initial={reduced ? undefined : { opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.55, ease: MOTION_EASE }}
            className="relative z-10 mx-auto max-w-3xl text-center space-y-7"
          >
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-invert-muted">
              <Sparkles className="w-3.5 h-3.5" />
              Ready when you are
            </span>
            <h2 className="font-display text-4xl sm:text-6xl font-semibold tracking-[-0.04em] leading-[1.04]">
              Shape an environment that feels like yours.
            </h2>
            <p className="text-sm sm:text-base text-invert-muted max-w-xl mx-auto leading-relaxed">
              Start clean with Google sign-in, or open the live local preview first and experience
              Personalise my FORMA right away.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                size="lg"
                onClick={primaryCta}
                className="w-full sm:w-auto rounded-full px-8 bg-surface text-ink hover:bg-canvas"
              >
                {primaryLabel}
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={onEnterPreview}
                className="w-full sm:w-auto rounded-full px-7 border-invert-rule text-invert-ink hover:bg-invert-chip bg-transparent"
              >
                Try live preview
              </Button>
            </div>
          </motion.div>
        </section>
      </main>

      <footer className="border-t border-rule bg-canvas px-4 sm:px-8 py-8">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <p className="font-display font-semibold tracking-[0.12em] text-ink">FORMA</p>
          <p>A calm personal operating environment for thinking, creating, and growing.</p>
          <button
            type="button"
            onClick={scrollToTop}
            className="text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            Back to top
          </button>
        </div>
      </footer>
    </div>
  );
}
