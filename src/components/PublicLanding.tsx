import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  Moon,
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
  AnimatedCounter,
  MOTION_EASE,
  MOTION_SPRING,
  MagneticButton,
  ParallaxFrame,
  ScrollProgressRail,
  SpotlightCard,
  StaggerHeadline,
} from './MotionPrimitives';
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
import {
  computeActivitySeries,
  computeWorkspaceMetrics,
} from '../core/analytics';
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

type PreviewTab = 'overview' | 'planner' | 'growth' | 'reader' | 'map';

const HERO_IMG = '/src/assets/images/forma_hero_desk_1797878111228.jpg';
const ARCHIVE_IMG = '/src/assets/images/forma_editorial_archive_1797878113189.jpg';
const DETAIL_IMG = '/src/assets/images/forma_material_detail_1797878111471.jpg';

const MARQUEE_ITEMS = [
  'THINKING',
  'LEARNING',
  'CREATING',
  'ORGANISING',
  'DEVELOPING',
  'CALENDAR',
  'PROJECTS',
  'HABITS',
  'GOALS',
  'FOLIOS',
];

export function PublicLanding({
  isAuthenticated,
  isDark,
  onToggleTheme,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
}: PublicLandingProps) {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('overview');
  const [activeFolioId, setActiveFolioId] = useState<string>(EXAMPLE_FOLIOS[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
      setPreviewTab('reader');
    }
  };

  return (
    <div className="min-h-screen forma-dot-canvas text-ink overflow-x-clip">
      <ScrollProgressRail />

      {/* Floating Detached Glass Capsule Header */}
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
            {[
              { href: '#workbench', label: 'Studio' },
              { href: '#philosophy', label: 'Principles' },
              { href: '#structure', label: 'Gallery' },
              { href: '#architecture', label: 'Architecture' },
            ].map((item) => (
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
              className="md:hidden h-11 w-11 rounded-full bg-surface/90 backdrop-blur-md border border-rule forma-float-shadow text-ink inline-flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.97 }}
              transition={MOTION_SPRING}
              className="pointer-events-auto md:hidden mt-3 p-4 rounded-[28px] bg-surface border border-rule forma-float-shadow flex flex-col gap-1.5"
            >
              {[
                { href: '#workbench', label: 'Studio' },
                { href: '#philosophy', label: 'Principles' },
                { href: '#structure', label: 'Gallery' },
                { href: '#architecture', label: 'Architecture' },
              ].map((item) => (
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
        {/* Monumental Hero + 3-Panel Sculptural Bento Stage */}
        <section className="max-w-[1320px] mx-auto px-4 md:px-8 pt-10 md:pt-14 pb-16 md:pb-20">
          <div className="max-w-5xl">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: MOTION_EASE }}
              className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-surface border border-rule forma-card-shadow mb-6"
            >
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-secondary">
                Personal operating environment
              </span>
            </motion.div>

            <h1 className="font-display text-[clamp(2.9rem,7.2vw,6.2rem)] leading-[0.94] tracking-[-0.055em] font-semibold text-ink">
              <StaggerHeadline words={['One', 'system', 'for']} />
              <br />
              <span className="inline-flex flex-wrap items-center gap-3 mt-1">
                <StaggerHeadline words={['how', 'you']} />
                <motion.span
                  initial={{ scale: 0.85, opacity: 0, rotate: -2 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ duration: 0.55, delay: 0.34, ...MOTION_SPRING }}
                  className="inline-block px-5 md:px-7 py-0.5 md:py-1 rounded-full bg-invert text-invert-ink"
                >
                  live &amp; think.
                </motion.span>
              </span>
            </h1>
          </div>

          {/* Live 3-Panel Rounded Bento Stage right above the fold */}
          <div className="mt-10 md:mt-14 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left — Inverted Obsidian Action & Equalizer Monolith */}
            <SpotlightCard
              inverted
              delay={0.14}
              className="lg:col-span-4 p-7 md:p-8 flex flex-col justify-between min-h-[340px]"
            >
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-invert-muted">
                  Five Interconnected Pillars
                </p>
                <p className="mt-2 font-display text-5xl md:text-6xl font-semibold tracking-[-0.05em] text-invert-ink leading-none">
                  <AnimatedCounter value={EXAMPLE_PROJECTS.length + EXAMPLE_TASKS.length + EXAMPLE_FOLIOS.length} />
                </p>
                <p className="mt-2 text-xs text-invert-muted">
                  starter Folios, Projects, Courses &amp; Tasks wired together
                </p>
              </div>

              <div className="my-7 pt-5 border-t border-invert-rule">
                <CapsuleEqualizer data={activity} inverted />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <MagneticButton
                  onClick={handlePrimaryAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-invert-ink text-invert text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {isAuthenticated ? 'Open Desk' : 'Start Free'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </MagneticButton>
                <button
                  type="button"
                  onClick={onEnterPreview}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-invert-rule text-invert-ink text-xs font-medium hover:bg-invert-chip transition-colors cursor-pointer"
                >
                  Live preview
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </SpotlightCard>

            {/* Center — Sculptural Monochrome Photography */}
            <motion.figure
              initial={{ opacity: 0, y: 22, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.2, ease: MOTION_EASE }}
              className="lg:col-span-5 relative rounded-[32px] overflow-hidden border border-rule bg-surface-muted forma-card-shadow min-h-[300px] lg:min-h-[380px] group"
            >
              <img
                src={HERO_IMG}
                alt="Minimalist monochrome desk study with archival linen folio and drafting pencil"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover grayscale contrast-[1.09] transition-transform duration-700 group-hover:scale-105"
              />
              <figcaption className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                <span className="px-3.5 py-1.5 rounded-full bg-surface/90 backdrop-blur-md text-[11px] font-mono text-ink">
                  Fig. 01 · Study Desk
                </span>
                <span className="px-3 py-1.5 rounded-full bg-invert/85 backdrop-blur-md text-[11px] font-mono text-invert-ink">
                  Edition I
                </span>
              </figcaption>
            </motion.figure>

            {/* Right — Live Interactive Mini Constellation + Coverage Ring */}
            <SpotlightCard
              delay={0.26}
              className="lg:col-span-3 p-6 md:p-7 flex flex-col justify-between min-h-[300px]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    Constellation
                  </p>
                  <p className="mt-0.5 font-display text-lg font-semibold text-ink">
                    {metrics.totalEdges} threads
                  </p>
                </div>
                <RadialProgress percent={metrics.linkCoverageRate} size={56} stroke={6} />
              </div>

              <div className="my-3 flex-1 flex items-center">
                <MiniConstellation
                  folios={EXAMPLE_FOLIOS}
                  edges={index.edges}
                  activeId={activeFolioId}
                  onSelectFolio={(id) => {
                    setActiveFolioId(id);
                    setPreviewTab('map');
                    document.getElementById('workbench')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  height={210}
                />
              </div>

              <p className="text-[11px] font-mono text-ink-muted">
                Hover or click any node
              </p>
            </SpotlightCard>
          </div>
        </section>

        {/* Infinite Monochrome Kinetic Marquee Band */}
        <section
          aria-hidden="true"
          className="forma-marquee overflow-hidden border-y border-rule bg-surface py-5"
        >
          <div className="forma-marquee-track items-center gap-10 pr-10">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className="inline-flex items-center gap-10 font-display text-2xl md:text-3xl font-semibold tracking-[-0.03em] text-ink whitespace-nowrap"
              >
                <span>{word}</span>
                <span className="w-2.5 h-2.5 rounded-full bg-accent/25" />
              </span>
            ))}
          </div>
        </section>

        {/* Interactive Whole-Life Studio Showcase */}
        <section id="workbench" className="max-w-[1320px] mx-auto px-4 md:px-8 py-20 md:py-28">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                01 · Live Operating Environment
              </p>
              <h2 className="mt-2 font-display text-[clamp(2rem,4vw,3.3rem)] leading-[1.04] tracking-[-0.04em] font-semibold text-ink">
                Every dimension, connected.
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Workspace preview modes"
              className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-full bg-surface border border-rule forma-card-shadow self-start md:self-auto"
            >
              {(
                [
                  { id: 'overview', label: 'Today' },
                  { id: 'planner', label: 'Planner' },
                  { id: 'growth', label: 'Growth' },
                  { id: 'reader', label: 'Reader' },
                  { id: 'map', label: 'Map' },
                ] as { id: PreviewTab; label: string }[]
              ).map((tab) => {
                const active = previewTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPreviewTab(tab.id)}
                    className={`relative px-4 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'text-accent-ink' : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="landing-studio-tab"
                        transition={MOTION_SPRING}
                        className="absolute inset-0 rounded-full bg-accent"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <SpotlightCard className="p-4 md:p-6">
            <AnimatePresence mode="wait">
              {previewTab === 'overview' && (
                <motion.div
                  key="overview"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: MOTION_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5"
                >
                  <div className="lg:col-span-5 p-6 rounded-[26px] bg-canvas border border-rule">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-2">
                      Five-pillar life balance
                    </p>
                    <DomainRadarChart data={domainBalance} />
                  </div>

                  <div className="lg:col-span-7 p-6 rounded-[26px] bg-canvas border border-rule flex flex-col justify-between gap-4">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      130-day unified life rhythm (Folios, Habits &amp; Tasks)
                    </p>
                    <ActivityDotMatrix days={heatmapAdapter} />
                  </div>
                </motion.div>
              )}

              {previewTab === 'planner' && (
                <motion.div
                  key="planner"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: MOTION_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5"
                >
                  <div className="lg:col-span-6 p-6 rounded-[26px] bg-canvas border border-rule space-y-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      Projects &amp; courses
                    </p>
                    {EXAMPLE_PROJECTS.map((proj) => {
                      const prog = computeProjectProgress(proj.id, EXAMPLE_TASKS);
                      return (
                        <div key={proj.id} className="p-4 rounded-2xl bg-surface border border-rule">
                          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-ink-muted">
                            <span>{proj.kind}</span>
                            <span>{prog.percent}%</span>
                          </div>
                          <p className="mt-1 font-display text-base font-semibold text-ink">
                            {proj.title}
                          </p>
                          <div className="mt-3 h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${prog.percent}%` }}
                            />
                          </div>
                          <p className="mt-2 text-[11px] font-mono text-ink-muted">
                            {prog.done}/{prog.total} tasks · {proj.linkedFolioIds.length} Folios
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="lg:col-span-6 p-6 rounded-[26px] bg-canvas border border-rule space-y-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      Upcoming calendar &amp; tasks
                    </p>
                    <ul className="divide-y divide-rule">
                      {EXAMPLE_EVENTS.map((e) => (
                        <li key={e.id} className="py-3 flex items-baseline justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-ink">{e.title}</p>
                            <p className="text-[11px] font-mono text-ink-muted capitalize">
                              {e.kind} · {e.domain}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-surface border border-rule text-[10px] font-mono text-ink-secondary">
                            {formatShortDate(e.date)}
                            {e.startTime ? ` ${e.startTime}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              )}

              {previewTab === 'growth' && (
                <motion.div
                  key="growth"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: MOTION_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5"
                >
                  <div className="lg:col-span-7 p-6 rounded-[26px] bg-canvas border border-rule grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {EXAMPLE_GOALS.map((g) => {
                      const pct =
                        g.targetValue > 0
                          ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100))
                          : 0;
                      return (
                        <div key={g.id} className="p-5 rounded-2xl bg-surface border border-rule flex flex-col justify-between gap-4">
                          <div>
                            <p className="font-mono text-[10px] uppercase text-ink-muted">
                              {g.horizon} · {g.domain}
                            </p>
                            <p className="mt-1 font-display text-base font-semibold text-ink">
                              {g.title}
                            </p>
                          </div>
                          <div className="flex items-center justify-between">
                            <RadialProgress percent={pct} size={64} stroke={7} />
                            <span className="font-mono text-xs text-ink-secondary tabular-nums">
                              {g.currentValue}/{g.targetValue}
                              {g.unit}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="lg:col-span-5 p-6 rounded-[26px] bg-canvas border border-rule space-y-2.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-2">
                      Daily habits &amp; streaks
                    </p>
                    {EXAMPLE_HABITS.map((h) => (
                      <div
                        key={h.id}
                        className="p-3.5 rounded-2xl bg-surface border border-rule flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm font-medium text-ink">{h.title}</p>
                          <p className="text-[11px] font-mono text-ink-muted">{h.cue}</p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-canvas border border-rule font-mono text-[10px] text-ink tabular-nums">
                          {computeHabitStreak(h.completedDates, todayIso)}d
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {previewTab === 'map' && (
                <motion.div
                  key="map"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: MOTION_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
                >
                  <div className="lg:col-span-7 p-6 rounded-[26px] bg-canvas border border-rule flex items-center">
                    <MiniConstellation
                      folios={EXAMPLE_FOLIOS}
                      edges={index.edges}
                      activeId={activeFolioId}
                      onSelectFolio={(id) => setActiveFolioId(id)}
                      height={310}
                    />
                  </div>

                  <div className="lg:col-span-5 p-6 rounded-[26px] bg-canvas border border-rule flex flex-col justify-between">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                        Selected Node
                      </p>
                      <h3 className="mt-2 font-display text-2xl font-semibold text-ink">
                        {activeFolio.title}
                      </h3>
                      <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                        {activeFolio.excerpt}
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-3 pt-4 border-t border-rule">
                      <div>
                        <p className="font-mono text-[10px] uppercase text-ink-muted">
                          Backlinks ({backlinks.length})
                        </p>
                        <ul className="mt-1.5 space-y-1">
                          {backlinks.slice(0, 3).map((b) => (
                            <li key={b.id}>
                              <button
                                type="button"
                                onClick={() => setActiveFolioId(b.id)}
                                className="text-xs text-ink hover:underline text-left cursor-pointer"
                              >
                                {b.title}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase text-ink-muted">
                          Outgoing ({outgoing.length})
                        </p>
                        <ul className="mt-1.5 space-y-1">
                          {outgoing.slice(0, 3).map((o) => (
                            <li key={o.id}>
                              <button
                                type="button"
                                onClick={() => setActiveFolioId(o.id)}
                                className="text-xs text-ink hover:underline text-left cursor-pointer"
                              >
                                {o.title}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {previewTab === 'reader' && (
                <motion.div
                  key={`reader-${activeFolio.id}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: MOTION_EASE }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5"
                >
                  <div className="lg:col-span-4 space-y-2 p-4 rounded-[26px] bg-canvas border border-rule">
                    {EXAMPLE_FOLIOS.slice(0, 5).map((f) => {
                      const active = f.id === activeFolio.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setActiveFolioId(f.id)}
                          className={`w-full text-left px-4 py-3 rounded-2xl transition-colors cursor-pointer ${
                            active
                              ? 'bg-accent text-accent-ink'
                              : 'text-ink-secondary hover:bg-surface hover:text-ink'
                          }`}
                        >
                          <p className="text-sm font-medium truncate">{f.title}</p>
                          <p className="text-[11px] font-mono opacity-70 tabular-nums">
                            {f.wordCount} words
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="lg:col-span-8 p-6 md:p-8 rounded-[26px] bg-canvas border border-rule">
                    <div className="flex flex-wrap items-center gap-x-3 text-[11px] font-mono text-ink-muted pb-4 border-b border-rule">
                      <span>{activeFolio.status}</span>
                      <span>·</span>
                      <span>{estimateReadingMinutes(activeFolio.wordCount)} min read</span>
                    </div>
                    <h3 className="mt-5 font-display text-2xl md:text-3xl font-semibold text-ink tracking-[-0.03em]">
                      {activeFolio.title}
                    </h3>
                    <div className="mt-4">
                      <MarkdownView
                        content={activeFolio.body}
                        existingTitles={existingTitles}
                        onNavigateLink={handlePreviewLink}
                        font="sans"
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </SpotlightCard>
        </section>

        {/* Asymmetric Bento Principles */}
        <section id="philosophy" className="max-w-[1320px] mx-auto px-4 md:px-8 py-12 md:py-20">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
              02 · Principles
            </p>
            <h2 className="mt-2 font-display text-[clamp(2rem,4vw,3.2rem)] leading-[1.04] tracking-[-0.04em] font-semibold text-ink">
              Zero ornament. Maximum signal.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <SpotlightCard
              inverted
              hoverLift
              className="md:col-span-5 p-8 md:p-10 flex flex-col justify-between min-h-[280px]"
            >
              <span className="font-mono text-xs text-invert-muted">01</span>
              <div className="mt-10">
                <h3 className="font-display text-3xl font-semibold tracking-[-0.03em] text-invert-ink">
                  Five pillars, one loop.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-invert-muted">
                  Thinking, Learning, Creating, Organising, and Developing share one connected graph—so notes feed projects, projects drive tasks, and habits compound goals.
                </p>
              </div>
            </SpotlightCard>

            <SpotlightCard hoverLift className="md:col-span-7 p-8 md:p-10 flex flex-col justify-between min-h-[280px]">
              <div className="flex items-start justify-between">
                <span className="font-mono text-xs text-ink-muted">02</span>
                <RadialProgress percent={metrics.linkCoverageRate} size={68} stroke={7} />
              </div>
              <div className="mt-8">
                <h3 className="font-display text-3xl font-semibold tracking-[-0.03em] text-ink">
                  Honest, computed telemetry.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary max-w-[48ch]">
                  Every progress bar, streak count, life-balance spoke, calendar dot, and weekly review calculates live from your real workspace records.
                </p>
              </div>
            </SpotlightCard>

            <SpotlightCard hoverLift className="md:col-span-6 p-8 md:p-10 flex flex-col justify-between min-h-[220px]">
              <span className="font-mono text-xs text-ink-muted">03</span>
              <div className="mt-6">
                <h3 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink">
                  Porcelain or Void polarity.
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                  Pure monochrome surfaces invert cleanly between sunlit studio paper and matte carbon—built for long reading, planning, and reflection.
                </p>
              </div>
            </SpotlightCard>

            <SpotlightCard hoverLift className="md:col-span-6 p-8 md:p-10 flex flex-col justify-between min-h-[220px]">
              <span className="font-mono text-xs text-ink-muted">04</span>
              <div className="mt-6">
                <h3 className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink">
                  Own every byte forever.
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                  Owner-scoped Firestore isolation keeps your environment private across devices. Export clean Markdown or complete JSON archives anytime.
                </p>
              </div>
            </SpotlightCard>
          </div>
        </section>

        {/* Scroll-Linked Parallax Monochrome Gallery */}
        <section id="structure" className="max-w-[1320px] mx-auto px-4 md:px-8 py-16 md:py-24">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            <div className="md:col-span-7 relative rounded-[32px] overflow-hidden border border-rule forma-card-shadow">
              <ParallaxFrame className="aspect-[4/3] w-full" offset={22}>
                <img
                  src={ARCHIVE_IMG}
                  alt="Architectural shelving with monochrome linen archival folios"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover grayscale contrast-[1.08]"
                />
              </ParallaxFrame>
              <span className="absolute bottom-5 left-5 px-4 py-1.5 rounded-full bg-surface/90 backdrop-blur-md text-[11px] font-mono text-ink">
                Fig. 02 · Multi-Shelf Archive
              </span>
            </div>

            <div className="md:col-span-5 relative rounded-[32px] overflow-hidden border border-rule forma-card-shadow">
              <ParallaxFrame className="aspect-[4/3] md:aspect-auto md:h-full w-full" offset={32}>
                <img
                  src={DETAIL_IMG}
                  alt="Cotton archival sheets with matte black pen and steel ruler"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover grayscale contrast-[1.1]"
                />
              </ParallaxFrame>
              <span className="absolute bottom-5 left-5 px-4 py-1.5 rounded-full bg-invert/90 backdrop-blur-md text-[11px] font-mono text-invert-ink">
                Fig. 03 · Plain-Text Craft
              </span>
            </div>
          </div>
        </section>

        {/* Architecture Spec Strip */}
        <section id="architecture" className="max-w-[1320px] mx-auto px-4 md:px-8 py-10">
          <SpotlightCard className="divide-y divide-rule">
            {[
              {
                label: 'Security & Isolation',
                detail:
                  'Google Sign-In authenticates your session with owner-scoped Firestore rules enforcing server timestamps and strict field bounds across all eight collections.',
              },
              {
                label: 'Unified System Engine',
                detail:
                  'Today command center, Planner (tasks, monthly calendar, projects & courses), Growth (goals, habits, weekly review), Knowledge reader, and System Map share one live model.',
              },
              {
                label: 'Full Portability',
                detail:
                  'Save weekly reviews directly as Markdown Folios, download any note as .md, or export your entire environment as a forma-os-v2 JSON archive.',
              },
            ].map((row) => (
              <div
                key={row.label}
                className="p-7 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-3 items-baseline"
              >
                <p className="md:col-span-4 font-display text-lg font-semibold text-ink">
                  {row.label}
                </p>
                <p className="md:col-span-8 text-sm text-ink-secondary leading-relaxed">
                  {row.detail}
                </p>
              </div>
            ))}
          </SpotlightCard>
        </section>

        {/* Monumental Closing Obsidian Monolith CTA */}
        <section className="max-w-[1320px] mx-auto px-4 md:px-8 pt-12 pb-16">
          <SpotlightCard
            inverted
            className="rounded-[40px] px-8 py-16 md:px-16 md:py-24 text-center"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-invert-muted">
              FORMA · Edition I
            </p>
            <h2 className="mt-4 font-display text-[clamp(2.2rem,5.4vw,4.5rem)] leading-[0.98] tracking-[-0.045em] font-semibold text-invert-ink max-w-3xl mx-auto">
              Bring your thinking, plans, and growth under one calm roof.
            </h2>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <MagneticButton
                onClick={handlePrimaryAction}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-invert-ink text-invert text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                {isAuthenticated ? 'Return to Desk' : 'Create your workspace'}
                <ArrowRight className="w-4 h-4" />
              </MagneticButton>
              <button
                type="button"
                onClick={onEnterPreview}
                className="px-6 py-3.5 rounded-full border border-invert-rule text-invert-ink text-sm font-medium hover:bg-invert-chip transition-colors cursor-pointer"
              >
                Explore Live Preview
              </button>
            </div>
          </SpotlightCard>
        </section>
      </main>

      <footer className="max-w-[1320px] mx-auto px-6 md:px-10 pb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-muted font-mono">
        <div className="flex items-center gap-2 text-ink">
          <FormaMark className="w-3.5 h-3.5" />
          <span className="font-display font-semibold tracking-[0.06em]">FORMA</span>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <a href="#workbench" className="hover:text-ink transition-colors">Studio</a>
          <a href="#philosophy" className="hover:text-ink transition-colors">Principles</a>
          <a href="#structure" className="hover:text-ink transition-colors">Gallery</a>
          <a href="#architecture" className="hover:text-ink transition-colors">Architecture</a>
        </div>
        <p>© {new Date().getFullYear()} FORMA</p>
      </footer>
    </div>
  );
}
