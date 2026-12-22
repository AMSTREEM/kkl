import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  Feather,
  FolderKanban,
  LayoutGrid,
  Menu,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { FormaMark } from './FormaMark';
import {
  MOTION_EASE,
  MOTION_SPRING,
  ScrollProgressRail,
  SpotlightCard,
} from './MotionPrimitives';
import { MiniRing } from './os/OsPrimitives';
import {
  EXAMPLE_FOLIOS,
  EXAMPLE_HABITS,
  EXAMPLE_PROJECTS,
  EXAMPLE_TASKS,
} from '../core/seedData';
import { cn } from '../lib/utils';

interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
}

type DestinationKey = 'overview' | 'organise' | 'knowledge' | 'create' | 'growth';
type ProfilePresetKey = 'student' | 'creator' | 'founder' | 'minimalist';
type JourneyStageKey = 'capture' | 'research' | 'plan' | 'write' | 'routine' | 'reflect';

const NAV_LINKS: Array<{ id: string; label: string }> = [
  { id: 'philosophy', label: 'Philosophy' },
  { id: 'environment', label: 'Environment' },
  { id: 'personalise', label: 'Personalise' },
  { id: 'journey', label: 'Journey' },
];

const DESTINATIONS: Array<{
  id: DestinationKey;
  label: string;
  headline: string;
  summary: string;
  capabilities: string[];
  icon: typeof LayoutGrid;
  x: number;
  y: number;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    headline: 'A clear sense of today before the day pulls at you.',
    summary:
      'See where you stand, what deserves focus right now, and what is coming next — without a wall of widgets you never asked for.',
    capabilities: ['Daily Summary', 'Focus Studio', 'Next Actions', 'Optional Balance View'],
    icon: LayoutGrid,
    x: 50,
    y: 16,
  },
  {
    id: 'organise',
    label: 'Organise',
    headline: 'Commitments, projects, and time working as one.',
    summary:
      'Turn priorities into scheduled steps. Tasks feed project progress rings, and optional Client or Finance spaces sit cleanly inside when you need them.',
    capabilities: ['Tasks & Board', 'Projects & Goals', 'Calendar', 'Clients · Finance'],
    icon: CheckSquare,
    x: 84,
    y: 44,
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    headline: 'Connected notes instead of buried folders.',
    summary:
      'Capture loose thoughts to Inbox, link ideas with [[wikilinks]], and keep optional Academics or People records alongside your reading notes.',
    capabilities: ['Markdown Vault', 'Inbox Triage', 'People', 'Academics'],
    icon: BookOpen,
    x: 72,
    y: 84,
  },
  {
    id: 'create',
    label: 'Create',
    headline: 'A dedicated studio for turning research into finished work.',
    summary:
      'Pull directly from your connected notes, write in distraction-free Markdown, spawn next actions into Organise, and ship drafts with clarity.',
    capabilities: ['Draft Studio', 'Wikilink Picker', 'Creative Pipeline', 'Publish Flow'],
    icon: Feather,
    x: 28,
    y: 84,
  },
  {
    id: 'growth',
    label: 'Growth',
    headline: 'Build steady momentum without streak guilt.',
    summary:
      'Track gentle daily habits, optional training notes, and a calm Weekly Review that helps you recalibrate without noise.',
    capabilities: ['Habits & Routines', 'Health & Training', 'Weekly Review'],
    icon: Activity,
    x: 16,
    y: 44,
  },
];

const FRAGMENTS: Array<{
  label: string;
  tag: string;
  offsetX: number;
  offsetY: number;
  rotate: number;
}> = [
  { label: 'Loose ideas', tag: 'Notes app', offsetX: -260, offsetY: -120, rotate: -6 },
  { label: 'Due Friday', tag: 'Task list', offsetX: 250, offsetY: -140, rotate: 5 },
  { label: 'Course syllabus', tag: 'PDF folder', offsetX: -290, offsetY: 15, rotate: -4 },
  { label: 'Project outline', tag: 'Docs tab', offsetX: 280, offsetY: 25, rotate: 4 },
  { label: 'Morning walk', tag: 'Habit app', offsetX: -210, offsetY: 145, rotate: 3 },
  { label: 'Meeting follow-up', tag: 'Email draft', offsetX: 220, offsetY: 135, rotate: -5 },
];

const PRESETS: Record<
  ProfilePresetKey,
  {
    label: string;
    prompt: string;
    summary: string;
    capabilities: string[];
    hidden: string[];
    overviewSections: string[];
  }
> = {
  student: {
    label: 'Student',
    prompt: 'I balance courses, reading notes, exam deadlines, and staying active.',
    summary:
      'Enables Academics and Health alongside Habits, surfaces Upcoming deadlines, and hides business tools so your week stays calm.',
    capabilities: ['Habits & Routines', 'Health & Training', 'Academics & Courses'],
    hidden: ['Client Pipeline', 'Personal Finance', 'People CRM'],
    overviewSections: ['Daily Summary', 'Focus Studio', 'Next Actions', 'Upcoming Schedule', 'Daily Habits'],
  },
  creator: {
    label: 'Creator',
    prompt: 'I research deeply, write essays, and ship creative projects every month.',
    summary:
      'Pairs the Create Studio and Knowledge Vault with Active Projects and Scratchpad, keeping distractions tucked away.',
    capabilities: ['Habits & Routines', 'People & Relationships'],
    hidden: ['Academics', 'Client Pipeline', 'Personal Finance'],
    overviewSections: ['Daily Summary', 'Focus Studio', 'Next Actions', 'Active Projects', 'Scratchpad'],
  },
  founder: {
    label: 'Founder',
    prompt: 'I manage clients, track cashflow, and want one calm daily command centre.',
    summary:
      'Unlocks Client Pipeline, Personal Finance, and People alongside your daily focus queue and upcoming schedule.',
    capabilities: ['Habits & Routines', 'People & Relationships', 'Client Pipeline', 'Personal Finance'],
    hidden: ['Academics', 'Health & Training'],
    overviewSections: ['Daily Summary', 'Focus Studio', 'Next Actions', 'Upcoming Schedule', 'Active Projects', 'Domain Balance'],
  },
  minimalist: {
    label: 'Minimalist',
    prompt: 'Keep everything quiet — just my priorities, calendar, and one daily habit.',
    summary:
      'Hides every extra capability while keeping your saved data intact. Only what serves today stays visible on Overview.',
    capabilities: ['Habits & Routines'],
    hidden: ['Health', 'People', 'Academics', 'Client Pipeline', 'Personal Finance'],
    overviewSections: ['Daily Summary', 'Next Actions', 'Daily Habits'],
  },
};

const JOURNEY_STAGES: Array<{
  id: JourneyStageKey;
  destination: string;
  label: string;
  title: string;
  description: string;
  artifactTitle: string;
  artifactBody: string;
  nextAction: string;
}> = [
  {
    id: 'capture',
    destination: 'Knowledge · Inbox',
    label: 'Capture Idea',
    title: 'Get the thought out of your head in two seconds.',
    description:
      'Press C from anywhere or tap Quick Capture on mobile. Drop a loose note, task, or reference straight into Inbox without deciding where it lives yet.',
    artifactTitle: 'Light & calm desks',
    artifactBody: 'Why bright matte surfaces lower reading fatigue during long afternoon sessions.',
    nextAction: 'Triage into Vault or Promote to Project',
  },
  {
    id: 'research',
    destination: 'Knowledge · Vault',
    label: 'Research & Link',
    title: 'Let ideas find each other naturally.',
    description:
      'Wrap concepts in [[wikilinks]]. FORMA tracks backlinks automatically so research stays connected across books, classes, and drafts.',
    artifactTitle: 'Daylight as Structure',
    artifactBody: 'Connects to [[Structures Over Folders]] and [[Archival Typography]] — 2 backlinks live.',
    nextAction: 'Pull note directly into Create Studio',
  },
  {
    id: 'plan',
    destination: 'Organise · Projects',
    label: 'Plan Project',
    title: 'Break ambition into calm, finishable steps.',
    description:
      'Connect notes and milestones to a real project. Checking off an action step updates its completion ring everywhere automatically.',
    artifactTitle: 'Personal Systems Monograph',
    artifactBody: 'Target in 14 days · 3 linked research notes · next step scheduled today.',
    nextAction: 'Open draft inside Create Studio',
  },
  {
    id: 'write',
    destination: 'Create · Draft Studio',
    label: 'Write & Create',
    title: 'Move from raw notes to finished work.',
    description:
      'Write in clean Markdown with live preview, insert references from Knowledge with one click, and send follow-up tasks straight to Organise.',
    artifactTitle: 'Structures Over Folders — Draft',
    artifactBody: 'Markdown split view with live reading estimate and Publish action when ready.',
    nextAction: 'Keep steady momentum via Growth',
  },
  {
    id: 'routine',
    destination: 'Growth · Habits',
    label: 'Build Routine',
    title: 'Progress grows through gentle repetition.',
    description:
      'Anchor creative and study work to simple cues. Unlogged days stay neutral — FORMA supports consistency without guilt.',
    artifactTitle: 'Write 250 Words Daily',
    artifactBody: 'Cue: After lunch desk reset · one-tap check-in on Overview or Growth.',
    nextAction: 'Close the loop in Weekly Review',
  },
  {
    id: 'reflect',
    destination: 'Growth · Weekly Review',
    label: 'Reflect',
    title: 'Reset the week with clarity, not catch-up anxiety.',
    description:
      'Review completed projects, clear loose Inbox thoughts, write a brief reflection, and begin next week intentionally.',
    artifactTitle: 'Sunday Evening Reset',
    artifactBody: 'Checklist + saved reflection tied to your real tasks, habits, and calendar.',
    nextAction: 'Start the next cycle calm & focused',
  },
];

function FragmentCard({
  frag,
  convergeFactor,
}: {
  frag: (typeof FRAGMENTS)[number];
  convergeFactor: MotionValue<number>;
}) {
  const x = useTransform(convergeFactor, (v) => frag.offsetX * v);
  const y = useTransform(convergeFactor, (v) => frag.offsetY * v);
  const rotate = useTransform(convergeFactor, (v) => frag.rotate * v);
  const opacity = useTransform(convergeFactor, [0, 0.25, 1], [0.22, 0.72, 1]);

  return (
    <motion.div
      style={{ x, y, rotate, opacity }}
      className="hidden sm:block absolute rounded-2xl border border-invert-rule bg-invert-chip px-4 py-2.5 text-left"
    >
      <p className="text-xs font-medium text-invert-ink">{frag.label}</p>
      <p className="font-mono text-[10px] uppercase text-invert-muted">{frag.tag}</p>
    </motion.div>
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
  const prefersReduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<string>('');
  const [activeDest, setActiveDest] = useState<DestinationKey>('overview');
  const [activePreset, setActivePreset] = useState<ProfilePresetKey>('creator');
  const [activeStage, setActiveStage] = useState<JourneyStageKey>('capture');

  // Interactive Scene 04 cross-destination demo state (backed by real EXAMPLE_* data)
  const demoProject = EXAMPLE_PROJECTS[0];
  const initialDemoTasks = useMemo(
    () =>
      EXAMPLE_TASKS.filter((t) => t.projectId === demoProject.id).slice(0, 3).map((t, idx) => ({
        id: t.id,
        title: t.title,
        done: idx === 0,
      })),
    [demoProject.id]
  );
  const [demoTasks, setDemoTasks] = useState(initialDemoTasks);
  const [demoHabits, setDemoHabits] = useState(() =>
    EXAMPLE_HABITS.slice(0, 3).map((h, idx) => ({
      id: h.id,
      title: h.title,
      cue: h.cue,
      doneToday: idx === 0,
    }))
  );
  const [selectedFolioId, setSelectedFolioId] = useState(EXAMPLE_FOLIOS[0]?.id || '');

  const selectedFolio =
    EXAMPLE_FOLIOS.find((f) => f.id === selectedFolioId) ?? EXAMPLE_FOLIOS[0];
  const demoPercent =
    demoTasks.length > 0
      ? Math.round((demoTasks.filter((t) => t.done).length / demoTasks.length) * 100)
      : 0;

  // Scroll-linked refs for atmospheric Scene 01 parallax & Scene 02 convergence
  const heroRef = useRef<HTMLElement>(null);
  const problemRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const { scrollYProgress: problemScroll } = useScroll({
    target: problemRef,
    offset: ['start end', 'center center'],
  });

  const gridY = useTransform(heroScroll, [0, 1], [0, prefersReduced ? 0 : 80]);
  const convergeFactor = useTransform(problemScroll, [0.1, 0.9], [prefersReduced ? 0 : 1, 0]);
  const anchorScale = useTransform(problemScroll, [0.2, 0.9], [prefersReduced ? 1 : 0.9, 1]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Highlight active header nav section via IntersectionObserver
  useEffect(() => {
    const sections = NAV_LINKS.map((l) => document.getElementById(l.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActiveNav(visible.target.id);
      },
      { threshold: [0.25, 0.55] }
    );
    sections.forEach((s) => obs.observe(s));
    return () => obs.disconnect();
  }, []);

  const primaryAction = () => {
    if (isAuthenticated) onEnterWorkspace();
    else onOpenAuth();
  };
  const primaryLabel = isAuthenticated ? 'Open workspace' : 'Start with FORMA';

  const currentDest = DESTINATIONS.find((d) => d.id === activeDest) ?? DESTINATIONS[0];
  const currentPreset = PRESETS[activePreset];
  const currentStage =
    JOURNEY_STAGES.find((s) => s.id === activeStage) ?? JOURNEY_STAGES[0];
  const currentStageIdx = JOURNEY_STAGES.findIndex((s) => s.id === activeStage);

  return (
    <div className="min-h-screen bg-canvas text-ink overflow-x-clip">
      <ScrollProgressRail />

      {/* Integrated minimal navigation */}
      <header className="fixed top-0 inset-x-0 z-40 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pointer-events-none">
        <div className="max-w-[1280px] mx-auto pointer-events-auto flex items-center justify-between gap-2 rounded-full border border-rule bg-surface/90 backdrop-blur-md px-3.5 sm:px-5 h-14 shadow-sm">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-ink font-display font-semibold tracking-[0.06em] text-sm shrink-0"
          >
            <FormaMark className="w-5 h-5" />
            <span>FORMA</span>
          </a>

          <nav className="hidden md:flex items-center gap-1" aria-label="Landing sections">
            {NAV_LINKS.map((link) => {
              const active = activeNav === link.id;
              return (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  className={cn(
                    'px-3.5 py-2 rounded-full text-xs font-medium transition-colors',
                    active
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                  )}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="w-9 h-9 rounded-full border border-rule bg-canvas flex items-center justify-center text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden sm:inline-flex items-center px-3 py-2 rounded-full text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={primaryAction}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-accent text-accent-ink text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              {primaryLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden w-9 h-9 rounded-full border border-rule bg-canvas flex items-center justify-center text-ink cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-50 bg-black/55 md:hidden"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ y: '-100%' }}
              animate={{ y: 0 }}
              exit={{ y: '-100%' }}
              transition={MOTION_SPRING}
              className="fixed top-0 inset-x-0 z-50 bg-surface border-b border-rule-strong rounded-b-[28px] p-6 pt-[max(1.5rem,env(safe-area-inset-top))] shadow-2xl md:hidden space-y-5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-display text-sm font-semibold tracking-[0.06em]">
                  <FormaMark className="w-5 h-5" />
                  FORMA
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-10 h-10 rounded-full border border-rule flex items-center justify-center text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex flex-col gap-1">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.id}
                    href={`#${link.id}`}
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl text-sm font-medium text-ink hover:bg-canvas transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
              <div className="flex flex-col gap-2 pt-3 border-t border-rule">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    primaryAction();
                  }}
                  className="h-11 rounded-full bg-accent text-accent-ink text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
                >
                  {primaryLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEnterPreview();
                  }}
                  className="h-11 rounded-full border border-rule bg-canvas text-ink text-sm font-medium cursor-pointer"
                >
                  Try local preview
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* SCENE 01 — The Introduction */}
      <section
        id="top"
        ref={heroRef}
        className="relative min-h-[100svh] flex flex-col justify-center px-5 sm:px-8 pt-24 pb-16 overflow-hidden"
      >
        <motion.svg
          style={{ y: gridY }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.45]"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <pattern id="forma-arch-grid" width="120" height="120" patternUnits="userSpaceOnUse">
              <path
                d="M 120 0 L 0 0 0 120"
                fill="none"
                stroke="var(--forma-rule)"
                strokeWidth="0.8"
              />
            </pattern>
          </defs>
          <rect width="1440" height="900" fill="url(#forma-arch-grid)" />
          <circle
            cx="720"
            cy="450"
            r="340"
            fill="none"
            stroke="var(--forma-rule-strong)"
            strokeWidth="0.7"
          />
          <circle
            cx="720"
            cy="450"
            r="490"
            fill="none"
            stroke="var(--forma-rule)"
            strokeWidth="0.7"
          />
        </motion.svg>

        <div className="relative z-10 max-w-[1040px] mx-auto w-full text-center space-y-7">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: MOTION_EASE }}
            className="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-muted"
          >
            Personal Operating Environment
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.08, ease: MOTION_EASE }}
            className="font-display text-[clamp(2.9rem,8.5vw,6.8rem)] font-semibold tracking-[-0.055em] leading-[0.94] text-ink"
          >
            Your life.
            <br />
            In formation.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.16, ease: MOTION_EASE }}
            className="max-w-[52ch] mx-auto text-sm sm:text-base text-ink-secondary leading-relaxed"
          >
            One calm, adaptable environment to think clearly, organise commitments, create finished work, and grow with intention — shaped around how you actually live.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.24, ease: MOTION_EASE }}
            className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2"
          >
            <button
              type="button"
              onClick={primaryAction}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 px-7 rounded-full bg-accent text-accent-ink text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              {primaryLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onEnterPreview}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 px-7 rounded-full border border-rule-strong bg-surface text-ink text-sm font-medium hover:border-ink transition-colors cursor-pointer"
            >
              Try preview
            </button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="pt-10 flex flex-wrap items-center justify-center gap-2"
          >
            {DESTINATIONS.map((d) => (
              <a
                key={d.id}
                href="#philosophy"
                onClick={() => setActiveDest(d.id)}
                className="px-3.5 py-1.5 rounded-full border border-rule bg-surface/80 text-[11px] font-mono uppercase tracking-[0.1em] text-ink-secondary hover:text-ink hover:border-rule-strong transition-colors"
              >
                {d.label}
              </a>
            ))}
          </motion.div>
        </div>
      </section>

      {/* SCENE 02 — The Problem (Inverted Obsidian Convergence) */}
      <section
        ref={problemRef}
        className="relative min-h-[100svh] bg-invert text-invert-ink flex flex-col justify-center px-5 sm:px-8 py-24 overflow-hidden"
      >
        <div className="max-w-[1160px] mx-auto w-full space-y-12">
          <div className="max-w-2xl mx-auto text-center space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-invert-muted">
              Clarity begins with structure
            </p>
            <h2 className="font-display text-[clamp(2rem,5vw,3.75rem)] font-semibold tracking-[-0.04em] leading-[1.03]">
              Good minds don’t struggle with effort. They struggle with fragmentation.
            </h2>
            <p className="text-sm sm:text-base text-invert-muted leading-relaxed">
              Ideas in one app, tasks in another, deadlines buried in tabs, habits forgotten by Wednesday. FORMA brings every part back into quiet alignment.
            </p>
          </div>

          <div className="relative h-[340px] sm:h-[380px] flex items-center justify-center">
            {FRAGMENTS.map((frag) => (
              <FragmentCard key={frag.label} frag={frag} convergeFactor={convergeFactor} />
            ))}

            <motion.div
              style={{ scale: anchorScale }}
              className="relative z-10 w-full max-w-md rounded-[30px] border border-invert-rule bg-invert-chip/90 backdrop-blur-sm p-7 sm:p-8 text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-invert-ink text-invert flex items-center justify-center mx-auto">
                <FormaMark className="w-6 h-6" />
              </div>
              <p className="font-display text-2xl font-semibold tracking-[-0.03em]">
                One calm environment
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {FRAGMENTS.map((f) => (
                  <span
                    key={f.label}
                    className="px-2.5 py-1 rounded-full border border-invert-rule text-[10px] font-mono text-invert-muted"
                  >
                    {f.label}
                  </span>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SCENE 03 — The Philosophy (Interactive 5-Destination Compass) */}
      <section
        id="philosophy"
        className="min-h-[100svh] flex flex-col justify-center px-5 sm:px-8 py-24 bg-canvas"
      >
        <div className="max-w-[1200px] mx-auto w-full space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
              Five primary destinations
            </p>
            <h2 className="font-display text-[clamp(2rem,4.8vw,3.5rem)] font-semibold tracking-[-0.04em] leading-[1.05]">
              Simple on the surface. Connected underneath.
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
              Every part of your life fits cleanly into five calm spaces. Select any destination to see what belongs inside and how it connects.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Interactive Compass */}
            <div className="lg:col-span-6">
              <div className="relative aspect-square max-w-[440px] mx-auto rounded-[32px] border border-rule bg-surface p-4 overflow-hidden">
                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  <circle cx="50" cy="50" r="35" fill="none" stroke="var(--forma-rule)" strokeWidth="0.4" />
                  {DESTINATIONS.filter((d) => d.id !== currentDest.id).map((d) => (
                    <motion.line
                      key={`${currentDest.id}-${d.id}`}
                      x1={currentDest.x}
                      y1={currentDest.y}
                      x2={d.x}
                      y2={d.y}
                      stroke="var(--forma-ink)"
                      strokeWidth="0.45"
                      strokeOpacity="0.28"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.45, ease: MOTION_EASE }}
                    />
                  ))}
                </svg>

                {DESTINATIONS.map((dest) => {
                  const Icon = dest.icon;
                  const active = dest.id === activeDest;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => setActiveDest(dest.id)}
                      style={{ left: `${dest.x}%`, top: `${dest.y}%` }}
                      className={cn(
                        'absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 cursor-pointer transition-transform hover:scale-105',
                        active ? 'z-20' : 'z-10'
                      )}
                    >
                      <span
                        className={cn(
                          'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center transition-colors shadow-sm',
                          active
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule-strong'
                        )}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span
                        className={cn(
                          'text-[11px] font-medium px-2 py-0.5 rounded-full',
                          active ? 'bg-accent text-accent-ink' : 'bg-surface/90 text-ink-secondary'
                        )}
                      >
                        {dest.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Pillar Details */}
            <div className="lg:col-span-6">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={currentDest.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25, ease: MOTION_EASE }}
                  className="rounded-[30px] border border-rule bg-surface p-7 sm:p-9 space-y-5"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
                    Destination · {currentDest.label}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] leading-tight text-ink">
                    {currentDest.headline}
                  </h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {currentDest.summary}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {currentDest.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="px-3.5 py-1.5 rounded-full border border-rule bg-canvas text-xs font-medium text-ink"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* SCENE 04 — One Environment (Live Interactive Cross-Destination Demo) */}
      <section
        id="environment"
        className="min-h-[100svh] flex flex-col justify-center px-5 sm:px-8 py-24 bg-surface border-y border-rule"
      >
        <div className="max-w-[1200px] mx-auto w-full space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-xl space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                Live interactive preview
              </p>
              <h2 className="font-display text-[clamp(2rem,4.6vw,3.4rem)] font-semibold tracking-[-0.04em] leading-[1.05]">
                Touch one area. Everything stays in sync.
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-ink-secondary max-w-xs">
              Try checking a task below — watch the linked project ring update right away.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Organise: Project + Linked Tasks */}
            <SpotlightCard className="lg:col-span-5 p-6 space-y-5 bg-canvas">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5" />
                    Organise
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-ink">
                    {demoProject.title}
                  </h3>
                </div>
                <MiniRing percent={demoPercent} size={58} stroke={5} />
              </div>

              <div className="space-y-2">
                {demoTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setDemoTasks((prev) =>
                        prev.map((item) =>
                          item.id === t.id ? { ...item, done: !item.done } : item
                        )
                      )
                    }
                    className={cn(
                      'w-full flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-xs font-medium transition-colors cursor-pointer min-h-[48px]',
                      t.done
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink border-rule hover:border-rule-strong'
                    )}
                  >
                    <span
                      className={cn(
                        'w-5 h-5 rounded-full border flex items-center justify-center shrink-0',
                        t.done ? 'border-accent-ink/50 bg-accent-ink/15' : 'border-rule-strong'
                      )}
                    >
                      {t.done && <Check className="w-3 h-3" />}
                    </span>
                    <span className={cn('leading-snug', t.done && 'line-through opacity-85')}>
                      {t.title}
                    </span>
                  </button>
                ))}
              </div>
            </SpotlightCard>

            {/* Knowledge -> Create link */}
            <SpotlightCard className="lg:col-span-4 p-6 space-y-4 bg-canvas flex flex-col">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  Knowledge → Create
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_FOLIOS.slice(0, 3).map((folio) => (
                  <button
                    key={folio.id}
                    type="button"
                    onClick={() => setSelectedFolioId(folio.id)}
                    className={cn(
                      'px-3 py-1.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer',
                      selectedFolio.id === folio.id
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                    )}
                  >
                    {folio.title}
                  </button>
                ))}
              </div>
              <div className="flex-1 rounded-2xl border border-rule bg-surface p-4 space-y-2.5">
                <p className="font-display text-base font-semibold text-ink">
                  {selectedFolio.title}
                </p>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {selectedFolio.excerpt}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-rule">
                  {selectedFolio.outgoingTitles.slice(0, 3).map((link) => (
                    <span
                      key={link}
                      className="px-2 py-0.5 rounded-full bg-canvas border border-rule font-mono text-[10px] text-ink-muted"
                    >
                      [[{link}]]
                    </span>
                  ))}
                </div>
              </div>
            </SpotlightCard>

            {/* Growth Habits */}
            <SpotlightCard className="lg:col-span-3 p-6 space-y-4 bg-canvas">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                Growth
              </p>
              <p className="text-xs text-ink-secondary">
                {demoHabits.filter((h) => h.doneToday).length} of {demoHabits.length} checked in today.
              </p>
              <div className="space-y-2">
                {demoHabits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() =>
                      setDemoHabits((prev) =>
                        prev.map((item) =>
                          item.id === h.id ? { ...item, doneToday: !item.doneToday } : item
                        )
                      )
                    }
                    className={cn(
                      'w-full rounded-2xl border px-3.5 py-3 text-left transition-colors cursor-pointer min-h-[54px]',
                      h.doneToday
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink border-rule hover:border-rule-strong'
                    )}
                  >
                    <p className="text-xs font-medium">{h.title}</p>
                    <p className={cn('text-[10px] mt-0.5', h.doneToday ? 'opacity-80' : 'text-ink-muted')}>
                      {h.cue}
                    </p>
                  </button>
                ))}
              </div>
            </SpotlightCard>
          </div>
        </div>
      </section>

      {/* SCENE 05 — Built Around You (AI Personal Environment Architect Showcase) */}
      <section
        id="personalise"
        className="min-h-[100svh] bg-invert text-invert-ink flex flex-col justify-center px-5 sm:px-8 py-24"
      >
        <div className="max-w-[1200px] mx-auto w-full space-y-10">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-invert-muted flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              AI Personal Environment Architect
            </p>
            <h2 className="font-display text-[clamp(2rem,4.8vw,3.6rem)] font-semibold tracking-[-0.04em] leading-[1.04]">
              Built around you — never the other way around.
            </h2>
            <p className="text-sm sm:text-base text-invert-muted leading-relaxed">
              Describe how you live in plain language. FORMA proposes which capabilities and Overview sections to show — and you confirm every change before it applies.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(Object.keys(PRESETS) as ProfilePresetKey[]).map((key) => {
              const active = key === activePreset;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivePreset(key)}
                  className={cn(
                    'relative px-4 py-2.5 min-h-[42px] rounded-full text-xs font-medium transition-colors cursor-pointer border',
                    active
                      ? 'bg-invert-ink text-invert border-invert-ink'
                      : 'bg-transparent text-invert-muted border-invert-rule hover:text-invert-ink'
                  )}
                >
                  {PRESETS[key].label}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activePreset}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: MOTION_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <div className="lg:col-span-5 rounded-[28px] border border-invert-rule bg-invert-chip p-6 sm:p-7 space-y-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-invert-muted">
                  Example prompt
                </p>
                <p className="font-display text-xl sm:text-2xl font-medium leading-snug text-invert-ink">
                  “{currentPreset.prompt}”
                </p>
                <p className="text-xs sm:text-sm text-invert-muted leading-relaxed pt-2 border-t border-invert-rule">
                  {currentPreset.summary}
                </p>
              </div>

              <div className="lg:col-span-7 rounded-[28px] border border-invert-rule bg-invert-chip p-6 sm:p-7 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-invert-muted">
                      Active capabilities
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {currentPreset.capabilities.map((cap) => (
                        <span
                          key={cap}
                          className="px-3 py-1.5 rounded-full bg-invert-ink text-invert text-xs font-medium"
                        >
                          {cap}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-invert-muted">
                      Hidden (data preserved)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {currentPreset.hidden.map((h) => (
                        <span
                          key={h}
                          className="px-3 py-1.5 rounded-full border border-invert-rule text-invert-muted text-xs"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-invert-rule space-y-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-invert-muted">
                    Tailored Overview layout
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {currentPreset.overviewSections.map((sec) => (
                      <span
                        key={sec}
                        className="px-3 py-1 rounded-full border border-invert-rule text-[11px] font-mono text-invert-ink"
                      >
                        {sec}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* SCENE 06 — Think. Learn. Create. Grow. */}
      <section
        id="journey"
        className="min-h-[100svh] flex flex-col justify-center px-5 sm:px-8 py-24 bg-canvas"
      >
        <div className="max-w-[1200px] mx-auto w-full space-y-10">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
              One continuous rhythm
            </p>
            <h2 className="font-display text-[clamp(2rem,4.8vw,3.5rem)] font-semibold tracking-[-0.04em] leading-[1.05]">
              Think. Learn. Create. Grow.
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
              Follow how a single passing thought moves naturally across FORMA into finished work and lasting habits.
            </p>
          </div>

          <div className="-mx-5 px-5 sm:mx-0 sm:px-0 overflow-x-auto forma-scroll">
            <div className="inline-flex items-center gap-1.5 p-1.5 rounded-full border border-rule bg-surface min-w-max">
              {JOURNEY_STAGES.map((stage, i) => {
                const active = stage.id === activeStage;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setActiveStage(stage.id)}
                    className={cn(
                      'px-4 py-2 min-h-[38px] rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
                      active
                        ? 'bg-accent text-accent-ink'
                        : 'text-ink-secondary hover:text-ink'
                    )}
                  >
                    {i + 1}. {stage.label}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentStage.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: MOTION_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
            >
              <div className="lg:col-span-7 rounded-[30px] border border-rule bg-surface p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
                    {currentStage.destination}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-ink leading-tight">
                    {currentStage.title}
                  </h3>
                  <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                    {currentStage.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-rule">
                  <span className="text-xs font-mono text-ink-muted">
                    Next: {currentStage.nextAction}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = JOURNEY_STAGES[(currentStageIdx + 1) % JOURNEY_STAGES.length];
                      setActiveStage(next.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-rule-strong bg-canvas text-xs font-medium text-ink hover:border-ink transition-colors cursor-pointer"
                  >
                    Next stage
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-[30px] border border-rule bg-surface-elevated p-7 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-canvas border border-rule font-mono text-[10px] uppercase text-ink-muted">
                    <Calendar className="w-3 h-3" />
                    Stage {currentStageIdx + 1} of {JOURNEY_STAGES.length}
                  </div>
                  <h4 className="font-display text-xl font-semibold text-ink">
                    {currentStage.artifactTitle}
                  </h4>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {currentStage.artifactBody}
                  </p>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {JOURNEY_STAGES.map((s, idx) => (
                    <span
                      key={s.id}
                      className={cn(
                        'h-1.5 rounded-full transition-colors',
                        idx <= currentStageIdx ? 'bg-accent' : 'bg-rule-strong'
                      )}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* SCENE 07 — The Invitation */}
      <section className="min-h-[100svh] bg-invert text-invert-ink flex flex-col justify-between px-5 sm:px-8 pt-28 pb-10">
        <div className="max-w-[960px] mx-auto w-full text-center space-y-8 my-auto">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-invert-muted">
            Ready when you are
          </p>
          <h2 className="font-display text-[clamp(2.4rem,6.5vw,5.4rem)] font-semibold tracking-[-0.048em] leading-[0.98]">
            Power underneath.
            <br />
            Calm on the surface.
          </h2>
          <p className="max-w-[48ch] mx-auto text-sm sm:text-base text-invert-muted leading-relaxed">
            Begin with a quiet workspace tailored to you — synced privately when you sign in, or explore locally right now.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={primaryAction}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 px-8 rounded-full bg-invert-ink text-invert text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              {primaryLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onEnterPreview}
              className="w-full sm:w-auto inline-flex items-center justify-center h-12 px-8 rounded-full border border-invert-rule text-invert-ink text-sm font-medium hover:bg-invert-chip transition-colors cursor-pointer"
            >
              Explore preview
            </button>
          </div>
        </div>

        <footer className="max-w-[1200px] mx-auto w-full pt-12 border-t border-invert-rule flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-invert-muted">
          <div className="inline-flex items-center gap-2 font-display text-invert-ink tracking-[0.06em]">
            <FormaMark className="w-4 h-4" />
            <span>FORMA</span>
          </div>
          <div className="flex flex-wrap justify-center gap-4">
            {NAV_LINKS.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                className="hover:text-invert-ink transition-colors"
              >
                {link.label}
              </a>
            ))}
          </div>
          <p className="font-mono text-[11px]">© 2026 FORMA</p>
        </footer>
      </section>
    </div>
  );
}
