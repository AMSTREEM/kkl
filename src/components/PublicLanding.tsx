import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  Compass,
  FolderKanban,
  Inbox,
  Layers,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { FormaMark } from './FormaMark';
import { MarkdownView } from './MarkdownView';
import {
  ActivityDotMatrix,
  CapsuleEqualizer,
  DomainRadarChart,
  MiniConstellation,
  RadialProgress,
} from './workspace/AnalyticsCharts';
import {
  MOTION_EASE,
  MOTION_SPRING,
  MagneticButton,
  ScrollProgressRail,
  SpotlightCard,
  StaggerHeadline,
} from './MotionPrimitives';
import { MiniRing } from './os/OsPrimitives';
import {
  EXAMPLE_EVENTS,
  EXAMPLE_FOLIOS,
  EXAMPLE_GOALS,
  EXAMPLE_HABITS,
  EXAMPLE_PROJECTS,
  EXAMPLE_SHELVES,
  EXAMPLE_TASKS,
} from '../core/seedData';
import {
  buildKnowledgeIndex,
  estimateReadingMinutes,
  normalizeTitleKey,
} from '../core/knowledge';
import { computeActivitySeries, computeWorkspaceMetrics } from '../core/analytics';
import {
  computeDomainBalance,
  computeHabitStreak,
  computeProjectProgress,
  computeUnifiedRhythm,
  formatShortDate,
  toIsoDate,
} from '../core/landingMetrics';

interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
}

type PillarKey = 'thinking' | 'learning' | 'creating' | 'organising' | 'developing';
type WorkflowStepKey = 'thought' | 'capture' | 'organise' | 'schedule' | 'focus' | 'review';
type ModePreview = 'simple' | 'full';

const PILLAR_META: Array<{
  id: PillarKey;
  label: string;
  headline: string;
  summary: string;
}> = [
  {
    id: 'thinking',
    label: 'Thinking',
    headline: 'Connected notes instead of buried folders.',
    summary:
      'Write in plain Markdown with [[wikilinks]]. Ideas belong to multiple shelves and surface automatically through backlinks and a live constellation map.',
  },
  {
    id: 'learning',
    label: 'Learning',
    headline: 'Reading notes that stay linked to your work.',
    summary:
      'Track courses, synthesize reading marginalia in your own words, and see your real writing cadence across the past two weeks.',
  },
  {
    id: 'creating',
    label: 'Creating',
    headline: 'Projects and goals driven by finished steps.',
    summary:
      'Progress is computed directly from linked tasks and milestones. When you finish an action, the project ring moves with it.',
  },
  {
    id: 'organising',
    label: 'Organising',
    headline: 'Commitments next to the time you actually have.',
    summary:
      'Prioritise concrete next actions and place deep-work blocks and deadlines straight onto a calm, uncluttered calendar.',
  },
  {
    id: 'developing',
    label: 'Developing',
    headline: 'Steady rhythm without streak guilt.',
    summary:
      'Track daily habits, inspect your 130-day activity matrix, and review balance across all five pillars during a quiet weekly reset.',
  },
];

const WORKFLOW_STEPS: Array<{
  id: WorkflowStepKey;
  step: string;
  label: string;
  surface: string;
  title: string;
  artifact: string;
  body: string;
}> = [
  {
    id: 'thought',
    step: '01',
    label: 'Thought',
    surface: 'Anywhere',
    title: 'An unfinished idea crosses your mind.',
    artifact: '“Compare archival typography notes with the monograph outline”',
    body: 'Instead of trusting memory or scattering sticky notes across apps, you give the thought a single place to land.',
  },
  {
    id: 'capture',
    step: '02',
    label: 'Capture',
    surface: 'Inbox · Quick Capture (C)',
    title: 'Drop it into Inbox in seconds.',
    artifact: 'Inbox · To review · “Tighten monograph section two transitions”',
    body: 'Capture without deciding folders, tags, or dates yet. Clear your head first; structure comes second.',
  },
  {
    id: 'organise',
    step: '03',
    label: 'Task / Project',
    surface: 'Work · Tasks & Projects',
    title: 'Promote it when it matters.',
    artifact: 'Task · High · Linked to Personal Systems Monograph',
    body: 'One click turns an inbox item into a tracked task, a multi-step project, or a permanent note in your Vault.',
  },
  {
    id: 'schedule',
    step: '04',
    label: 'Schedule',
    surface: 'Work · Calendar',
    title: 'Give the work a place in time.',
    artifact: 'Today · 09:30–11:30 · Deep Writing Block — Monograph',
    body: 'Place focused sessions beside existing commitments and deadlines so your day reflects real capacity.',
  },
  {
    id: 'focus',
    step: '05',
    label: 'Focus',
    surface: 'Overview · Focus Studio',
    title: 'Work calmly on one linked task.',
    artifact: '25:00 Focus · Linked: Revise section two of Structures Over Folders',
    body: 'Start a quiet countdown linked directly to the task in front of you. Mark it done when the session ends.',
  },
  {
    id: 'review',
    step: '06',
    label: 'Review',
    surface: 'Weekly Review',
    title: 'Reflect, adjust, and begin clean.',
    artifact: 'Weekly Reset · Momentum reviewed · Next week trimmed to 3 priorities',
    body: 'Close each week by seeing what moved, pruning stale commitments, and starting Monday without backlog noise.',
  },
];

const SIMPLE_NAV_ITEMS = [
  { label: 'Overview', detail: 'Today ring, Focus Studio & priorities' },
  { label: 'Work', detail: 'Projects, Tasks & Calendar' },
  { label: 'Habits', detail: 'Daily consistency matrix' },
  { label: 'Review', detail: 'Quiet weekly reset & reflection' },
  { label: 'Settings', detail: 'Theme, export & walkthrough replay' },
];

const FULL_NAV_EXTRAS = [
  { label: 'Inbox', detail: 'Rapid capture & triage queue' },
  { label: 'Vault', detail: 'Markdown notes, [[wikilinks]] & backlinks' },
  { label: 'Contacts', detail: 'People & relationship notes' },
  { label: 'Health', detail: 'Workouts, sleep & energy logs' },
  { label: 'Optional Modules', detail: 'Academics, Agency & Finance on demand' },
];

const NAV_LINKS = [
  { href: '#system', label: 'System' },
  { href: '#pillars', label: 'Pillars' },
  { href: '#workflow', label: 'Workflow' },
  { href: '#inside', label: 'Inside' },
];

export function PublicLanding({
  isAuthenticated,
  isDark,
  onToggleTheme,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
}: PublicLandingProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePillar, setActivePillar] = useState<PillarKey>('thinking');
  const [activeFolioId, setActiveFolioId] = useState<string>(EXAMPLE_FOLIOS[0].id);
  const [workflowStep, setWorkflowStep] = useState<WorkflowStepKey>('thought');
  const [modePreview, setModePreview] = useState<ModePreview>('simple');

  // Local-only interactive state for the miniature hero Desk & Pillar demos
  // (completely isolated from real user accounts and Firestore).
  const [demoDoneTaskIds, setDemoDoneTaskIds] = useState<string[]>(() =>
    EXAMPLE_TASKS.filter((t) => t.status === 'done').map((t) => t.id)
  );
  const [demoHabitDoneIds, setDemoHabitDoneIds] = useState<string[]>(() => [
    EXAMPLE_HABITS[0].id,
    EXAMPLE_HABITS[1].id,
  ]);
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [learningChecks, setLearningChecks] = useState<string[]>(['ch4', 'critique']);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusSeconds((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const todayIso = toIsoDate();
  const index = useMemo(() => buildKnowledgeIndex(EXAMPLE_FOLIOS), []);
  const metrics = useMemo(
    () => computeWorkspaceMetrics(EXAMPLE_FOLIOS, EXAMPLE_SHELVES, index.edges),
    [index.edges]
  );
  const activity = useMemo(() => computeActivitySeries(EXAMPLE_FOLIOS, 14), []);
  const domainBalance = useMemo(
    () =>
      computeDomainBalance({
        folios: EXAMPLE_FOLIOS,
        projects: EXAMPLE_PROJECTS,
        goals: EXAMPLE_GOALS,
        tasks: EXAMPLE_TASKS,
        habits: EXAMPLE_HABITS,
        events: EXAMPLE_EVENTS,
      }),
    []
  );
  const rhythm = useMemo(
    () => computeUnifiedRhythm(EXAMPLE_FOLIOS, EXAMPLE_HABITS, EXAMPLE_TASKS, 130, todayIso),
    [todayIso]
  );
  const heatmapAdapter = useMemo(
    () =>
      rhythm.map((d) => ({
        isoDate: d.isoDate,
        label: d.label,
        words: d.count,
        folios: d.count,
        level: d.level,
      })),
    [rhythm]
  );
  const existingTitles = useMemo(
    () => new Set(EXAMPLE_FOLIOS.map((f) => normalizeTitleKey(f.title))),
    []
  );
  const activeFolio =
    EXAMPLE_FOLIOS.find((f) => f.id === activeFolioId) ?? EXAMPLE_FOLIOS[0];
  const backlinks = index.backlinks.get(activeFolio.id) ?? [];
  const outgoing = index.outgoing.get(activeFolio.id) ?? [];

  const heroTasks = EXAMPLE_TASKS.slice(0, 4);
  const heroHabits = EXAMPLE_HABITS.slice(0, 3);
  const completedCount =
    heroTasks.filter((t) => demoDoneTaskIds.includes(t.id)).length +
    heroHabits.filter((h) => demoHabitDoneIds.includes(h.id)).length;
  const totalCount = heroTasks.length + heroHabits.length;
  const heroPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const focusMm = String(Math.floor(focusSeconds / 60)).padStart(2, '0');
  const focusSs = String(focusSeconds % 60).padStart(2, '0');
  const focusRingProgress = ((25 * 60 - focusSeconds) / (25 * 60)) * 100;

  const activePillarMeta = PILLAR_META.find((p) => p.id === activePillar) ?? PILLAR_META[0];
  const activeWorkflow = WORKFLOW_STEPS.find((w) => w.id === workflowStep) ?? WORKFLOW_STEPS[0];

  const handlePrimaryAction = () => {
    if (isAuthenticated) onEnterWorkspace();
    else onOpenAuth();
  };

  const handlePreviewLink = (title: string) => {
    const found = EXAMPLE_FOLIOS.find(
      (f) => normalizeTitleKey(f.title) === normalizeTitleKey(title)
    );
    if (found) {
      setActiveFolioId(found.id);
      setActivePillar('thinking');
    }
  };

  const toggleDemoTask = (id: string) => {
    setDemoDoneTaskIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleDemoHabit = (id: string) => {
    setDemoHabitDoneIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleLearningCheck = (id: string) => {
    setLearningChecks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="min-h-screen forma-dot-canvas text-ink overflow-x-clip">
      <ScrollProgressRail />

      {/* Clean 3-Zone Floating Header */}
      <header className="sticky top-0 z-30 px-4 md:px-8 pt-3 md:pt-4 pointer-events-none">
        <div className="max-w-[1320px] mx-auto flex items-center justify-between gap-4">
          <a
            href="#top"
            className="pointer-events-auto h-11 px-4 rounded-full bg-surface/90 backdrop-blur-md border border-rule forma-float-shadow flex items-center gap-2 text-ink whitespace-nowrap shrink-0"
          >
            <FormaMark className="w-4 h-4 text-ink" />
            <span className="font-display text-sm font-semibold tracking-[0.07em]">
              FORMA
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="pointer-events-auto hidden md:flex items-center gap-1 p-1.5 rounded-full bg-surface/90 backdrop-blur-md border border-rule forma-float-shadow text-xs font-medium text-ink-secondary"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="px-4 py-1.5 rounded-full hover:text-ink hover:bg-canvas transition-colors whitespace-nowrap"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-11 w-11 rounded-full bg-surface/90 backdrop-blur-md border border-rule forma-float-shadow text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <MagneticButton
              onClick={handlePrimaryAction}
              className="hidden sm:inline-flex items-center gap-1.5 h-11 px-5 text-xs font-medium bg-accent text-accent-ink rounded-full forma-float-shadow hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
            >
              {isAuthenticated ? 'Go to Desk' : 'Enter FORMA'}
              <ArrowRight className="w-3.5 h-3.5" />
            </MagneticButton>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden h-11 w-11 rounded-full bg-surface/90 backdrop-blur-md border border-rule forma-float-shadow text-ink inline-flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.97 }}
              transition={MOTION_SPRING}
              className="pointer-events-auto md:hidden mt-3 p-4 rounded-[28px] bg-surface border border-rule forma-float-shadow flex flex-col gap-1.5"
            >
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-4 py-2.5 rounded-full text-sm text-ink-secondary hover:text-ink hover:bg-canvas"
                >
                  {item.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handlePrimaryAction();
                }}
                className="mt-2 py-3 rounded-full bg-accent text-accent-ink text-sm font-medium cursor-pointer"
              >
                {isAuthenticated ? 'Go to Desk' : 'Enter FORMA'}
              </button>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main id="top">
        {/* SECTION 1 — OPENING: Clear Value Proposition + Interactive Mini FORMA Desk */}
        <section className="max-w-[1320px] mx-auto px-4 md:px-8 pt-10 md:pt-16 pb-16 md:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-6 pt-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                Personal Operating Environment
              </p>

              <StaggerHeadline
                words={['One', 'calm', 'place', 'to', 'think,', 'plan,', 'and', 'follow', 'through.']}
                className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-[-0.045em] leading-[1.03] text-ink"
              />

              <p className="text-base text-ink-secondary leading-relaxed max-w-[46ch]">
                FORMA connects your notes, tasks, projects, calendar, and habits inside one quiet
                workspace. Start with what matters today and open deeper tools as your plans grow.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <MagneticButton
                  onClick={handlePrimaryAction}
                  className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-accent text-accent-ink text-sm font-medium hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  {isAuthenticated ? 'Open your Desk' : 'Start with FORMA'}
                  <ArrowRight className="w-4 h-4" />
                </MagneticButton>
                <button
                  type="button"
                  onClick={onEnterPreview}
                  className="text-sm font-medium text-ink-secondary hover:text-ink underline underline-offset-4 decoration-rule-strong hover:decoration-ink transition-colors cursor-pointer"
                >
                  Try local preview
                </button>
              </div>

              <p className="font-mono text-[11px] text-ink-muted pt-2">
                Simple Focus or Full OS · Local preview or cloud sync · Light &amp; dark monochrome
              </p>
            </div>

            {/* Interactive Miniature FORMA Desk Preview */}
            <div className="lg:col-span-7">
              <SpotlightCard className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="flex items-center gap-2">
                    <FormaMark className="w-3.5 h-3.5 text-ink" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      Interactive Preview · Try checking items below
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                    {completedCount}/{totalCount} complete
                  </span>
                </div>

                {/* Inverted Today Card */}
                <div className="rounded-[24px] bg-invert text-invert-ink p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                      {formatShortDate(todayIso)} · Overview
                    </p>
                    <p className="font-display text-3xl font-semibold tracking-[-0.04em] leading-none">
                      Today.
                    </p>
                    <p className="text-xs text-invert-muted pt-1">
                      Daily progress updates live as you interact with tasks and habits.
                    </p>
                  </div>
                  <MiniRing percent={heroPercent} size={74} stroke={6} inverted />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                  {/* Live checkable Next Actions */}
                  <div className="md:col-span-7 rounded-2xl bg-canvas border border-rule p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="font-display text-sm font-semibold text-ink">Next Actions</p>
                      <span className="font-mono text-[10px] uppercase text-ink-muted">Tasks</span>
                    </div>
                    <ul className="space-y-1.5">
                      {heroTasks.map((t) => {
                        const done = demoDoneTaskIds.includes(t.id);
                        return (
                          <li key={t.id}>
                            <button
                              type="button"
                              onClick={() => toggleDemoTask(t.id)}
                              className={`w-full flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                                done
                                  ? 'bg-surface-muted border-rule text-ink-muted'
                                  : 'bg-surface border-rule text-ink hover:border-rule-strong'
                              }`}
                            >
                              <span
                                className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                  done
                                    ? 'bg-accent border-accent text-accent-ink'
                                    : 'border-rule-strong'
                                }`}
                              >
                                {done && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span
                                  className={`block text-xs font-medium truncate ${
                                    done ? 'line-through' : ''
                                  }`}
                                >
                                  {t.title}
                                </span>
                                <span className="block font-mono text-[10px] text-ink-muted uppercase">
                                  {t.domain} · {t.priority}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Interactive Focus Snippet + Habits */}
                  <div className="md:col-span-5 flex flex-col gap-3.5">
                    <div className="rounded-2xl bg-canvas border border-rule p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="font-display text-sm font-semibold text-ink">Focus Studio</p>
                        <span className="font-mono text-[10px] uppercase text-ink-muted">
                          {focusRunning ? 'Running' : focusSeconds === 0 ? 'Done' : '25m'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="font-display text-2xl font-semibold tracking-[-0.03em] tabular-nums text-ink">
                            {focusMm}:{focusSs}
                          </p>
                          <p className="text-[11px] text-ink-muted">Single-task session</p>
                        </div>
                        <MiniRing percent={focusRingProgress} size={46} stroke={4} />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFocusRunning((v) => !v)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 rounded-full bg-accent text-accent-ink text-xs font-medium hover:bg-accent-hover transition-colors cursor-pointer"
                        >
                          {focusRunning ? (
                            <Pause className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          {focusRunning ? 'Pause' : 'Start'}
                        </button>
                        <button
                          type="button"
                          aria-label="Reset demo focus timer"
                          onClick={() => {
                            setFocusRunning(false);
                            setFocusSeconds(25 * 60);
                          }}
                          className="h-8 w-8 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink inline-flex items-center justify-center cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-canvas border border-rule p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-display text-sm font-semibold text-ink">Habits</p>
                        <span className="font-mono text-[10px] uppercase text-ink-muted">Today</span>
                      </div>
                      <div className="space-y-1.5">
                        {heroHabits.map((h) => {
                          const done = demoHabitDoneIds.includes(h.id);
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => toggleDemoHabit(h.id)}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                done
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-surface text-ink border-rule hover:border-rule-strong'
                              }`}
                            >
                              <span className="truncate font-medium">{h.title}</span>
                              {done && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </div>
          </div>
        </section>

        {/* SECTION 2 — THE PROBLEM: Editorial Typography Contrast (Zero Photography) */}
        <section
          id="system"
          className="border-y border-rule bg-surface/60 py-20 md:py-28 px-4 md:px-8"
        >
          <div className="max-w-[1180px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                The Problem
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.04em] leading-[1.08] text-ink">
                Your work is connected.
                <br />
                Most tools split it apart.
              </h2>
            </div>

            <div className="lg:col-span-7 space-y-8">
              <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-[60ch]">
                Ideas sit in one note app. Deadlines hide on a separate calendar. Reading notes
                disappear into folders you never reopen, and habits live detached from the goals
                they serve. The friction is rarely effort — it is fragmentation.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-rule">
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Scattered capture
                  </p>
                  <p className="text-sm text-ink leading-relaxed">
                    Thoughts written in transit get lost before they become real decisions or plans.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Disconnected goals
                  </p>
                  <p className="text-sm text-ink leading-relaxed">
                    Long-term outcomes drift away from what you actually schedule and do this week.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Setup fatigue
                  </p>
                  <p className="text-sm text-ink leading-relaxed">
                    Overbuilt dashboards ask you to maintain the tool instead of doing your work.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3 — THE IDEA: Start Simple, Grow Without Switching Tools */}
        <section className="max-w-[1180px] mx-auto px-4 md:px-8 py-20 md:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                The Idea
              </p>
              <h2 className="font-display text-3xl sm:text-4xl md:text-[2.8rem] font-semibold tracking-[-0.04em] leading-[1.06] text-ink text-balance">
                Start with today&apos;s commitments. Reveal the rest only when you need it.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                FORMA begins quiet: your tasks, calendar, habits, and focus timer. Whenever your
                life calls for linked notes, inbox triage, or optional Academics, Agency, and
                Finance views, they are already built in and connected to the same workspace.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 4 — THE FIVE PILLARS: Live Interactive Product Demonstrations */}
        <section id="pillars" className="max-w-[1320px] mx-auto px-4 md:px-8 pb-20 md:pb-28">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                Five Interconnected Pillars
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.04em] text-ink">
                Every part of the system works together.
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="FORMA pillars"
              className="flex flex-wrap items-center gap-1 p-1.5 rounded-full bg-surface border border-rule"
            >
              {PILLAR_META.map((pillar) => {
                const selected = activePillar === pillar.id;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActivePillar(pillar.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-accent text-accent-ink'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {pillar.label}
                  </button>
                );
              })}
            </div>
          </div>

          <SpotlightCard className="p-6 sm:p-8 lg:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-4 space-y-4">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  {activePillarMeta.label}
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.035em] leading-[1.12] text-ink">
                  {activePillarMeta.headline}
                </h3>
                <p className="text-sm text-ink-secondary leading-relaxed">
                  {activePillarMeta.summary}
                </p>
                <div className="pt-2 space-y-1.5 font-mono text-[11px] text-ink-muted">
                  {activePillar === 'thinking' && (
                    <p>
                      {metrics.totalFolios} sample folios · {metrics.totalEdges} wikilink connections
                    </p>
                  )}
                  {activePillar === 'learning' && (
                    <p>
                      {EXAMPLE_SHELVES.length} shelves · 14-day writing cadence
                    </p>
                  )}
                  {activePillar === 'creating' && (
                    <p>
                      {EXAMPLE_PROJECTS.length} active tracks · computed progress rings
                    </p>
                  )}
                  {activePillar === 'organising' && (
                    <p>
                      {EXAMPLE_TASKS.length} tasks · {EXAMPLE_EVENTS.length} scheduled blocks
                    </p>
                  )}
                  {activePillar === 'developing' && (
                    <p>
                      {EXAMPLE_HABITS.length} habits · 130-day rhythm matrix
                    </p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-8 min-w-0">
                <AnimatePresence mode="wait">
                  {activePillar === 'thinking' && (
                    <motion.div
                      key="pillar-thinking"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: MOTION_EASE }}
                      className="grid grid-cols-1 xl:grid-cols-12 gap-4"
                    >
                      <div className="xl:col-span-7 rounded-2xl bg-canvas border border-rule p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-rule">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                              Vault Reader · {estimateReadingMinutes(activeFolio.wordCount)} min read
                            </p>
                            <p className="font-display text-lg font-semibold text-ink">
                              {activeFolio.title}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {EXAMPLE_FOLIOS.slice(0, 3).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setActiveFolioId(f.id)}
                                className={`px-2.5 py-1 rounded-full text-[11px] transition-colors cursor-pointer ${
                                  activeFolioId === f.id
                                    ? 'bg-accent text-accent-ink'
                                    : 'bg-surface border border-rule text-ink-secondary hover:text-ink'
                                }`}
                              >
                                {f.title.split(' ')[0]}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="max-h-[260px] overflow-y-auto forma-scroll pr-2 text-sm">
                          <MarkdownView
                            content={activeFolio.body}
                            existingTitles={existingTitles}
                            onNavigateLink={handlePreviewLink}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 border-t border-rule font-mono text-[10px] text-ink-muted">
                          <span>Outgoing: {outgoing.length}</span>
                          <span>Backlinks: {backlinks.length}</span>
                          <span>Click any node or link to navigate</span>
                        </div>
                      </div>

                      <div className="xl:col-span-5 rounded-2xl bg-canvas border border-rule p-4 flex flex-col justify-between gap-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          Live Knowledge Constellation
                        </p>
                        <MiniConstellation
                          folios={EXAMPLE_FOLIOS}
                          edges={index.edges}
                          activeId={activeFolio.id}
                          onSelectFolio={(id) => setActiveFolioId(id)}
                          height={240}
                        />
                      </div>
                    </motion.div>
                  )}

                  {activePillar === 'learning' && (
                    <motion.div
                      key="pillar-learning"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: MOTION_EASE }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    >
                      <div className="rounded-2xl bg-canvas border border-rule p-5 space-y-4">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Course &amp; Reading Track
                          </p>
                          <p className="mt-1 font-display text-lg font-semibold text-ink">
                            Information Architecture Course
                          </p>
                          <p className="mt-1 text-xs text-ink-secondary">
                            Reading synthesis linked directly to coursework and notes.
                          </p>
                        </div>

                        <ul className="space-y-2">
                          {[
                            { id: 'ch4', label: 'Synthesize chapter 4 reading marginalia' },
                            { id: 'critique', label: 'Outline Module 6 typography critique' },
                            { id: 'links', label: 'Cross-link progressive summarization note' },
                          ].map((item) => {
                            const done = learningChecks.includes(item.id);
                            return (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() => toggleLearningCheck(item.id)}
                                  className={`w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                                    done
                                      ? 'bg-surface-muted border-rule text-ink-muted'
                                      : 'bg-surface border-rule text-ink hover:border-rule-strong'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                      done
                                        ? 'bg-accent border-accent text-accent-ink'
                                        : 'border-rule-strong'
                                    }`}
                                  >
                                    {done && <Check className="w-2.5 h-2.5" />}
                                  </span>
                                  <span className={done ? 'line-through' : 'font-medium'}>
                                    {item.label}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      <div className="rounded-2xl bg-invert text-invert-ink p-5 flex flex-col justify-between gap-5">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                            14-Day Writing &amp; Study Cadence
                          </p>
                          <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em]">
                            {metrics.totalWords.toLocaleString()} words
                          </p>
                          <p className="text-xs text-invert-muted mt-0.5">
                            Hover any bar to inspect daily output.
                          </p>
                        </div>
                        <CapsuleEqualizer data={activity} inverted />
                      </div>
                    </motion.div>
                  )}

                  {activePillar === 'creating' && (
                    <motion.div
                      key="pillar-creating"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: MOTION_EASE }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    >
                      {EXAMPLE_PROJECTS.map((proj) => {
                        const pct = computeProjectProgress(proj.id, EXAMPLE_TASKS);
                        const linked = EXAMPLE_TASKS.filter((t) => t.projectId === proj.id);
                        return (
                          <div
                            key={proj.id}
                            className="rounded-2xl bg-canvas border border-rule p-5 flex flex-col justify-between gap-4"
                          >
                            <div className="space-y-1.5">
                              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                                {proj.kind} · {proj.domain} · Due {formatShortDate(proj.targetDate)}
                              </p>
                              <p className="font-display text-lg font-semibold text-ink">
                                {proj.title}
                              </p>
                              <p className="text-xs text-ink-secondary leading-relaxed">
                                {proj.description}
                              </p>
                            </div>
                            <RadialProgress
                              percent={pct.percent}
                              size={74}
                              stroke={7}
                              label={`${linked.filter((t) => t.status === 'done').length}/${linked.length} tasks finished`}
                              subtitle={`${proj.linkedFolioIds.length} linked note${proj.linkedFolioIds.length === 1 ? '' : 's'}`}
                            />
                          </div>
                        );
                      })}
                    </motion.div>
                  )}

                  {activePillar === 'organising' && (
                    <motion.div
                      key="pillar-organising"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: MOTION_EASE }}
                      className="grid grid-cols-1 md:grid-cols-12 gap-4"
                    >
                      <div className="md:col-span-7 rounded-2xl bg-canvas border border-rule p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Interactive Task Queue
                          </p>
                          <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                            {demoDoneTaskIds.length}/{EXAMPLE_TASKS.length} done
                          </span>
                        </div>
                        <ul className="space-y-2">
                          {EXAMPLE_TASKS.slice(0, 5).map((t) => {
                            const done = demoDoneTaskIds.includes(t.id);
                            return (
                              <li key={t.id}>
                                <button
                                  type="button"
                                  onClick={() => toggleDemoTask(t.id)}
                                  className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                    done
                                      ? 'bg-surface-muted border-rule text-ink-muted'
                                      : 'bg-surface border-rule text-ink hover:border-rule-strong'
                                  }`}
                                >
                                  <span className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                        done
                                          ? 'bg-accent border-accent text-accent-ink'
                                          : 'border-rule-strong'
                                      }`}
                                    >
                                      {done && <Check className="w-2.5 h-2.5" />}
                                    </span>
                                    <span className={`text-xs font-medium truncate ${done ? 'line-through' : ''}`}>
                                      {t.title}
                                    </span>
                                  </span>
                                  <span className="font-mono text-[10px] text-ink-muted uppercase shrink-0">
                                    {t.dueTime || formatShortDate(t.dueDate)}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      <div className="md:col-span-5 rounded-2xl bg-canvas border border-rule p-5 space-y-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                          Upcoming Schedule
                        </p>
                        <ul className="space-y-2">
                          {EXAMPLE_EVENTS.map((evt) => (
                            <li
                              key={evt.id}
                              className="rounded-xl bg-surface border border-rule px-3.5 py-2.5 flex items-start gap-2.5"
                            >
                              <Calendar className="w-3.5 h-3.5 text-ink-muted mt-0.5 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-ink truncate">{evt.title}</p>
                                <p className="font-mono text-[10px] text-ink-muted uppercase">
                                  {formatShortDate(evt.date)} · {evt.startTime}
                                  {evt.endTime ? `–${evt.endTime}` : ''}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.div>
                  )}

                  {activePillar === 'developing' && (
                    <motion.div
                      key="pillar-developing"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.22, ease: MOTION_EASE }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-6 rounded-2xl bg-canvas border border-rule p-5 space-y-2.5">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                            Daily Habits
                          </p>
                          {EXAMPLE_HABITS.map((h) => {
                            const done = demoHabitDoneIds.includes(h.id);
                            const streak = computeHabitStreak(h.completedDates, todayIso);
                            return (
                              <button
                                key={h.id}
                                type="button"
                                onClick={() => toggleDemoHabit(h.id)}
                                className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                  done
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-surface text-ink border-rule hover:border-rule-strong'
                                }`}
                              >
                                <span className="min-w-0">
                                  <span className="block text-xs font-medium truncate">
                                    {h.title}
                                  </span>
                                  <span
                                    className={`block text-[10px] ${
                                      done ? 'opacity-80' : 'text-ink-muted'
                                    }`}
                                  >
                                    {h.cue}
                                  </span>
                                </span>
                                <span
                                  className={`font-mono text-[10px] shrink-0 tabular-nums ${
                                    done ? 'opacity-90' : 'text-ink-muted'
                                  }`}
                                >
                                  {streak}d
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="md:col-span-6 rounded-2xl bg-canvas border border-rule p-5">
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-2">
                            Five-Pillar Balance
                          </p>
                          <DomainRadarChart data={domainBalance} />
                        </div>
                      </div>

                      <div className="rounded-2xl bg-canvas border border-rule p-5">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-3">
                          130-Day Activity Rhythm
                        </p>
                        <ActivityDotMatrix days={heatmapAdapter} unitLabel="actions" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </SpotlightCard>
        </section>

        {/* SECTION 5 — SYSTEM IN ACTION: Interactive 6-Step Connected Workflow */}
        <section
          id="workflow"
          className="border-y border-rule bg-surface/60 py-20 md:py-28 px-4 md:px-8"
        >
          <div className="max-w-[1220px] mx-auto space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                System in Action
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.04em] leading-[1.08] text-ink">
                Follow one thought from capture to weekly review.
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Select any stage below to see how FORMA moves real work forward without copying the
                same note into three different apps.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {WORKFLOW_STEPS.map((s) => {
                const active = s.id === workflowStep;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setWorkflowStep(s.id)}
                    className={`rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-invert text-invert-ink border-invert'
                        : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                    }`}
                  >
                    <p
                      className={`font-mono text-[10px] tracking-[0.12em] ${
                        active ? 'text-invert-muted' : 'text-ink-muted'
                      }`}
                    >
                      {s.step}
                    </p>
                    <p className="mt-1.5 font-display text-sm font-semibold">{s.label}</p>
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeWorkflow.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: MOTION_EASE }}
                className="rounded-[28px] bg-surface border border-rule p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
              >
                <div className="lg:col-span-6 space-y-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Stage {activeWorkflow.step} · {activeWorkflow.surface}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.035em] text-ink">
                    {activeWorkflow.title}
                  </h3>
                  <p className="text-sm text-ink-secondary leading-relaxed max-w-[54ch]">
                    {activeWorkflow.body}
                  </p>
                </div>

                <div className="lg:col-span-6 rounded-2xl bg-canvas border border-rule p-5 space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Inside FORMA
                  </p>
                  <p className="font-mono text-xs sm:text-sm text-ink leading-relaxed">
                    {activeWorkflow.artifact}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* SECTION 6 — THE EXPERIENCE: Simple Focus vs Full OS + Architecture Specs */}
        <section id="inside" className="max-w-[1220px] mx-auto px-4 md:px-8 py-20 md:py-28 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                Progressive Depth
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.04em] text-ink">
                Quiet when you start. Capable when you expand.
              </h2>
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-surface border border-rule self-start">
              <button
                type="button"
                onClick={() => setModePreview('simple')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  modePreview === 'simple'
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Simple Focus
              </button>
              <button
                type="button"
                onClick={() => setModePreview('full')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  modePreview === 'full'
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Full OS
              </button>
            </div>
          </div>

          <SpotlightCard className="p-6 sm:p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Core Navigation {modePreview === 'simple' ? '· Active by default' : '· Always present'}
                </p>
                <ul className="divide-y divide-rule border-t border-rule">
                  {SIMPLE_NAV_ITEMS.map((item) => (
                    <li key={item.label} className="py-3 flex items-center justify-between gap-4">
                      <span className="text-sm font-medium text-ink">{item.label}</span>
                      <span className="text-xs text-ink-muted text-right">{item.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  Expanded Modules{' '}
                  {modePreview === 'simple' ? '· Hidden until enabled' : '· Unlocked in Full OS'}
                </p>
                <ul className="divide-y divide-rule border-t border-rule">
                  {FULL_NAV_EXTRAS.map((item) => (
                    <li
                      key={item.label}
                      className={`py-3 flex items-center justify-between gap-4 transition-opacity ${
                        modePreview === 'simple' ? 'opacity-45' : 'opacity-100'
                      }`}
                    >
                      <span className="text-sm font-medium text-ink flex items-center gap-2">
                        {item.label === 'Inbox' && <Inbox className="w-3.5 h-3.5 text-ink-muted" />}
                        {item.label === 'Vault' && <BookOpen className="w-3.5 h-3.5 text-ink-muted" />}
                        {item.label === 'Contacts' && <Compass className="w-3.5 h-3.5 text-ink-muted" />}
                        {item.label === 'Health' && <Sparkles className="w-3.5 h-3.5 text-ink-muted" />}
                        {item.label === 'Optional Modules' && <Layers className="w-3.5 h-3.5 text-ink-muted" />}
                        {item.label}
                      </span>
                      <span className="text-xs text-ink-muted text-right">{item.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </SpotlightCard>

          {/* Honest Real Architecture Specs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-rule">
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                <FolderKanban className="w-3.5 h-3.5" />
                Account Isolation
              </p>
              <p className="text-sm text-ink-secondary leading-relaxed">
                Your data is stored privately under your account with owner-only database rules and
                email verification checks on writes.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                Portable Export
              </p>
              <p className="text-sm text-ink-secondary leading-relaxed">
                Export your entire workspace as plain JSON or Markdown anytime so your notes and
                commitments remain yours.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                Guided Onboarding
              </p>
              <p className="text-sm text-ink-secondary leading-relaxed">
                Start with a short hands-on walkthrough that teaches real actions — and replay or
                explore the full OS tour whenever you like.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 7 — CALM CLOSING INVITATION */}
        <section className="max-w-[1220px] mx-auto px-4 md:px-8 pb-20">
          <div className="rounded-[36px] bg-invert text-invert-ink p-8 sm:p-12 md:p-16 text-center space-y-6">
            <div className="flex justify-center">
              <FormaMark className="w-7 h-7 text-invert-ink" />
            </div>
            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-semibold tracking-[-0.045em] leading-[1.05] max-w-2xl mx-auto text-balance">
              Give the things that matter a quiet place to live.
            </h2>
            <p className="text-sm sm:text-base text-invert-muted max-w-lg mx-auto leading-relaxed">
              Begin in Simple Focus with zero sample clutter, or try the local preview right away.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <MagneticButton
                onClick={handlePrimaryAction}
                className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-invert-ink text-invert text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                {isAuthenticated ? 'Go to Desk' : 'Enter FORMA'}
                <ArrowRight className="w-4 h-4" />
              </MagneticButton>
              <button
                type="button"
                onClick={onEnterPreview}
                className="text-sm font-medium text-invert-muted hover:text-invert-ink underline underline-offset-4 transition-colors cursor-pointer"
              >
                Open local preview
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule px-4 md:px-8 py-8">
        <div className="max-w-[1220px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex items-center gap-2">
            <FormaMark className="w-3.5 h-3.5 text-ink" />
            <span className="font-display font-semibold tracking-[0.06em] text-ink">FORMA</span>
            <span>·</span>
            <span>© 2026 FORMA</span>
          </div>
          <div className="flex items-center gap-5">
            {NAV_LINKS.map((item) => (
              <a key={item.href} href={item.href} className="hover:text-ink transition-colors">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
