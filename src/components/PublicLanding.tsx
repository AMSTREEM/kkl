import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionConfig,
  MotionValue,
  useInView,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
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
  Users,
} from 'lucide-react';
import {
  DepthFieldCanvas,
  MOTION_EASE,
  MOTION_SPRING,
  PointerTiltCard,
  useVisorDesktopStage,
  VisorCameraStage,
} from './MotionPrimitives';
import { Button } from './ui/button';
import { cn } from '../lib/utils';

export interface PublicLandingProps {
  isAuthenticated: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
  onEnterWorkspace: () => void;
  onEnterOnboardingInterview?: () => void;
}

const CHAPTERS = [
  { id: 'hero', index: '01', label: 'Start', mood: 'Origin' },
  { id: 'convergence', index: '02', label: 'Clarity', mood: 'Spatial layers' },
  { id: 'philosophy', index: '03', label: 'Philosophy', mood: 'Knowledge & people' },
  { id: 'system', index: '04', label: 'Studio', mood: 'Work & rhythm' },
  { id: 'adapt', index: '05', label: 'Personalise', mood: 'AI & layout' },
  { id: 'journey', index: '06', label: 'Journey', mood: 'Continuous flow' },
  { id: 'invitation', index: '07', label: 'Portal', mood: 'Enter workspace' },
] as const;

const DEPTH_PLANES = [
  {
    id: 'overview',
    cue: 'Commitments',
    label: 'Overview',
    role: 'Daily orientation & focus timer',
    icon: Compass,
    spreadY: -76,
    spreadX: -28,
    depthOpacity: 0.62,
  },
  {
    id: 'organise',
    cue: 'Plans',
    label: 'Organise',
    role: 'Tasks, projects & schedule',
    icon: CheckSquare,
    spreadY: -38,
    spreadX: 22,
    depthOpacity: 0.74,
  },
  {
    id: 'knowledge',
    cue: 'Memory',
    label: 'Knowledge',
    role: 'Inbox, [[wikilinks]] & people',
    icon: BookOpen,
    spreadY: 0,
    spreadX: -16,
    depthOpacity: 0.88,
  },
  {
    id: 'create',
    cue: 'Output',
    label: 'Create',
    role: 'Focused writing & studio drafts',
    icon: Feather,
    spreadY: 38,
    spreadX: 20,
    depthOpacity: 0.74,
  },
  {
    id: 'growth',
    cue: 'Rhythms',
    label: 'Growth',
    role: 'Habits, health & weekly reset',
    icon: Sprout,
    spreadY: 76,
    spreadX: -24,
    depthOpacity: 0.62,
  },
] as const;

const COMPASS_DESTINATIONS = [
  {
    id: 'overview',
    label: 'Overview',
    icon: Compass,
    angle: 0,
    headline: 'Know what matters before you touch a list.',
    body: 'A calm daily orientation layer bringing priorities, schedule, focus flow, and quick capture together without noise.',
    sampleNoteTitle: '[[Weekly Focus Brief]]',
    sampleContact: 'Elena Vance · Design review Thu',
  },
  {
    id: 'organise',
    label: 'Organise',
    icon: CheckSquare,
    angle: 72,
    headline: 'Tasks, projects, and calendar in quiet alignment.',
    body: 'Break goals into concrete next actions, schedule realistic time blocks, and keep optional client or finance views neatly tucked in.',
    sampleNoteTitle: '[[Q2 Launch Plan]]',
    sampleContact: 'Marcus Chen · Sprint handoff',
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    icon: BookOpen,
    angle: 144,
    headline: 'Capture once. Connect ideas over time.',
    body: 'An uncluttered inbox and linked notes vault using [[wikilinks]], with optional spaces for academics and important relationships.',
    sampleNoteTitle: '[[Systems Thinking Notes]]',
    sampleContact: 'Dr. Priya Nair · Research check-in',
  },
  {
    id: 'create',
    label: 'Create',
    icon: Feather,
    angle: 216,
    headline: 'Turn research into finished writing and work.',
    body: 'A focused studio where notes flow directly into outlines, essays, briefs, and creative projects with clear milestones.',
    sampleNoteTitle: '[[Essay: Calm Software]]',
    sampleContact: 'Samira Ali · Editorial draft',
  },
  {
    id: 'growth',
    label: 'Growth',
    icon: Sprout,
    angle: 288,
    headline: 'Steady rhythm without streak anxiety.',
    body: 'Track habits, energy, workouts, and a thoughtful weekly reset designed for real human weeks.',
    sampleNoteTitle: '[[Sunday Reset Reflection]]',
    sampleContact: 'Coach Dan · Mobility session',
  },
] as const;

type PresetId = 'student' | 'creator' | 'founder' | 'minimal';

const ADAPT_PRESETS: Record<
  PresetId,
  {
    label: string;
    pace: string;
    summary: string;
    aiProposal: string;
    aiAction: string;
    capabilities: string[];
    hidden: string[];
    tiles: Array<{ id: string; title: string; detail: string; span: string }>;
  }
> = {
  student: {
    label: 'Student',
    pace: 'Balanced',
    summary:
      'Courses, GPA, exam dates, study notes, and training stay visible. Client and finance clutter stay out of sight.',
    aiProposal: 'Prioritised CS-301 exam prep and moved Finance out of Overview.',
    aiAction: 'Enable Academics + Calm Overview',
    capabilities: ['Academics', 'Habits', 'Health'],
    hidden: ['Agency', 'Finance'],
    tiles: [
      { id: 'today', title: 'Today & Deadlines', detail: '2 deadlines this week', span: 'col-span-2' },
      { id: 'academics', title: 'Active Courses', detail: 'GPA 3.84 · 4 courses', span: 'col-span-1' },
      { id: 'priorities', title: 'Study Actions', detail: 'Review Seminar Ch. 4', span: 'col-span-1' },
      { id: 'habits', title: 'Daily Rhythm', detail: 'Morning run · Read 20m', span: 'col-span-2' },
    ],
  },
  creator: {
    label: 'Creator',
    pace: 'Focused Studio',
    summary:
      'Linked notes, draft outlines, project milestones, and a calm focus timer take center stage.',
    aiProposal: 'Linked [[Essay Notes]] straight to Create and pinned Focus Studio.',
    aiAction: 'Pin Create + Focus Studio',
    capabilities: ['Habits', 'People'],
    hidden: ['Academics', 'Agency', 'Finance'],
    tiles: [
      { id: 'focus', title: 'Focus Studio', detail: '25:00 deep draft block', span: 'col-span-2' },
      { id: 'projects', title: 'Draft Milestones', detail: '3/4 chapters outlined', span: 'col-span-2' },
      { id: 'scratchpad', title: 'Scratchpad', detail: 'Opening hook ideas…', span: 'col-span-1' },
      { id: 'upcoming', title: 'Publishing', detail: 'Issue #14 · Friday', span: 'col-span-1' },
    ],
  },
  founder: {
    label: 'Founder',
    pace: 'Full Environment',
    summary:
      'Active client retainers, cashflow snapshots, key relationships, and weekly priorities sit cleanly under five destinations.',
    aiProposal: 'Surfaced active retainers and queued 2 follow-ups in People.',
    aiAction: 'Activate Executive Cockpit',
    capabilities: ['Agency', 'Finance', 'People', 'Habits'],
    hidden: ['Academics'],
    tiles: [
      { id: 'today', title: 'Executive Today', detail: '4 priority commitments', span: 'col-span-2' },
      { id: 'priorities', title: 'Follow-ups', detail: '2 client check-ins', span: 'col-span-1' },
      { id: 'projects', title: 'Retainers', detail: '$14.2k active MRR', span: 'col-span-1' },
      { id: 'lifeBalance', title: 'Domain Balance', detail: 'Work · Health · Mind', span: 'col-span-2' },
    ],
  },
  minimal: {
    label: 'Minimalist',
    pace: 'Calm & Focused',
    summary:
      'Just Today, Next Actions, Calendar, and Notes. Nothing extra until your life actually asks for it.',
    aiProposal: 'Cleared optional modules — keeping only Today and Next Actions.',
    aiAction: 'Keep Calm Core Only',
    capabilities: ['Habits'],
    hidden: ['Academics', 'Agency', 'Finance', 'Health', 'People'],
    tiles: [
      { id: 'today', title: 'Quiet Summary', detail: '1 main focus today', span: 'col-span-2' },
      { id: 'priorities', title: 'Three Next Actions', detail: 'Uncluttered queue', span: 'col-span-2' },
    ],
  },
};

const JOURNEY_STEPS = [
  { step: 'Capture', dest: 'Inbox', desc: 'Unload loose thoughts in two seconds before they scatter.' },
  { step: 'Research', dest: 'Knowledge', desc: 'Connect ideas with [[wikilinks]] and people notes.' },
  { step: 'Plan', dest: 'Organise', desc: 'Shape realistic tasks, milestones, and time blocks.' },
  { step: 'Create', dest: 'Studio', desc: 'Move directly from linked notes into focused drafts.' },
  { step: 'Routine', dest: 'Growth', desc: 'Keep gentle daily habits and physical energy steady.' },
  { step: 'Reflect', dest: 'Reset', desc: 'Close each week calmly and step into the next clear.' },
];

/**
 * Scroll-linked spatial ambient glow per chapter using opacity + transform only (GPU-composited).
 */
function ChapterAtmosphere({
  chapterIndex,
  isDark,
  accentAlign = 'center',
}: {
  chapterIndex: number;
  isDark: boolean;
  accentAlign?: 'center' | 'left' | 'right';
}) {
  // Subtle distinct monochrome-tinted atmospheric gradients per chapter
  const gradientsLight = [
    'radial-gradient(circle at 50% 44%, rgba(18, 22, 32, 0.08), rgba(236, 236, 232, 0) 66%)',
    'radial-gradient(circle at 52% 48%, rgba(34, 48, 72, 0.09), rgba(236, 236, 232, 0) 66%)',
    'radial-gradient(circle at 38% 50%, rgba(28, 62, 54, 0.08), rgba(236, 236, 232, 0) 66%)',
    'radial-gradient(circle at 60% 46%, rgba(62, 48, 30, 0.07), rgba(236, 236, 232, 0) 66%)',
    'radial-gradient(circle at 46% 52%, rgba(30, 44, 68, 0.08), rgba(236, 236, 232, 0) 66%)',
    'radial-gradient(circle at 50% 45%, rgba(20, 20, 24, 0.08), rgba(236, 236, 232, 0) 66%)',
    'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.08), rgba(11, 11, 12, 0) 68%)',
  ];

  const gradientsDark = [
    'radial-gradient(circle at 50% 44%, rgba(230, 234, 244, 0.09), rgba(6, 6, 7, 0) 66%)',
    'radial-gradient(circle at 52% 48%, rgba(186, 206, 236, 0.1), rgba(6, 6, 7, 0) 66%)',
    'radial-gradient(circle at 38% 50%, rgba(184, 224, 212, 0.09), rgba(6, 6, 7, 0) 66%)',
    'radial-gradient(circle at 60% 46%, rgba(234, 220, 196, 0.085), rgba(6, 6, 7, 0) 66%)',
    'radial-gradient(circle at 46% 52%, rgba(190, 212, 240, 0.095), rgba(6, 6, 7, 0) 66%)',
    'radial-gradient(circle at 50% 45%, rgba(226, 226, 232, 0.08), rgba(6, 6, 7, 0) 66%)',
    'radial-gradient(circle at 50% 50%, rgba(10, 10, 12, 0.08), rgba(244, 244, 240, 0) 68%)',
  ];

  const list = isDark ? gradientsDark : gradientsLight;
  const bg = list[chapterIndex % list.length];
  const posClass =
    accentAlign === 'left'
      ? '-left-24 top-1/2 -translate-y-1/2'
      : accentAlign === 'right'
      ? '-right-24 top-1/2 -translate-y-1/2'
      : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute w-[760px] max-w-[110vw] h-[540px] rounded-full opacity-90 will-change-transform',
        posClass
      )}
      style={{ background: bg }}
    />
  );
}

function DepthPlaneRow({
  plane,
  index,
  progress,
  desktopStage,
  onSelect,
}: {
  plane: (typeof DEPTH_PLANES)[number];
  index: number;
  progress: MotionValue<number>;
  desktopStage: boolean;
  onSelect: (index: number) => void;
}) {
  const Icon = plane.icon;
  const x = useTransform(progress, [0.12, 0.48, 0.82], [plane.spreadX, 0, -plane.spreadX * 0.35]);
  const y = useTransform(progress, [0.12, 0.48, 0.82], [plane.spreadY * 0.36, 0, -plane.spreadY * 0.2]);
  const rowScale = useTransform(progress, [0.1, 0.48, 0.85], [0.92, 1, 1.04]);
  const planeOpacity = useTransform(progress, [0.05, 0.3, 0.72, 0.94], [plane.depthOpacity, 1, 1, 0.25]);

  if (!desktopStage) {
    return (
      <button
        type="button"
        onClick={() => onSelect(index)}
        className="w-full min-h-[56px] flex items-center justify-between gap-4 rounded-xl border border-rule bg-surface/96 px-4 py-3 text-left hover:border-rule-strong transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-[10px] tabular-nums text-ink-muted w-4 shrink-0">
            0{index + 1}
          </span>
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
      style={{ x, y, scale: rowScale, opacity: planeOpacity }}
      className="group w-full min-h-[58px] flex items-center justify-between gap-4 rounded-2xl border border-rule bg-surface/96 px-5 py-3 text-left transition-colors hover:border-rule-strong hover:bg-surface will-change-transform cursor-pointer forma-card-shadow"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="font-mono text-[10px] tabular-nums text-ink-muted w-4 shrink-0">
          0{index + 1}
        </span>
        <Icon
          className="w-4 h-4 text-ink-secondary group-hover:text-ink transition-colors shrink-0"
          strokeWidth={1.65}
          aria-hidden="true"
        />
        <div className="min-w-0 flex flex-row items-baseline gap-3">
          <span className="font-display text-lg font-medium tracking-[-0.015em] text-ink whitespace-nowrap">
            {plane.label}
          </span>
          <span className="text-xs sm:text-[13px] text-ink-secondary truncate">{plane.role}</span>
        </div>
      </div>

      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted shrink-0 inline-flex items-center gap-1.5">
        {plane.cue}
        <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
      </span>
    </motion.button>
  );
}

function MaskedHeadline({ text, className }: { text: string; className?: string }) {
  const reduced = Boolean(useReducedMotion());
  const words = text.split(' ');
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden align-bottom mr-[0.26em] last:mr-0"
        >
          <motion.span
            className="inline-block"
            initial={reduced ? false : { opacity: 0.25, y: '34%' }}
            animate={{ opacity: 1, y: '0%' }}
            transition={{
              duration: 0.44,
              delay: idx * 0.032,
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

const LandingNavChrome = memo(function LandingNavChrome({
  isDark,
  onToggleTheme,
  primaryCta,
  primaryLabel,
  reduced,
  activeChapter,
  onJumpToSection,
  onScrollToTop,
}: {
  isDark: boolean;
  onToggleTheme: () => void;
  primaryCta: () => void;
  primaryLabel: string;
  reduced: boolean;
  activeChapter: string;
  onJumpToSection: (id: string) => void;
  onScrollToTop: () => void;
}) {
  const [showTopBtn, setShowTopBtn] = useState(false);
  const { scrollYProgress: pageProgress } = useScroll();

  useMotionValueEvent(pageProgress, 'change', (latest) => {
    const shouldShow = latest > 0.08;
    setShowTopBtn((prev) => (prev === shouldShow ? prev : shouldShow));
  });

  const activeIndex = CHAPTERS.findIndex((s) => s.id === activeChapter);
  const nextSection =
    activeIndex >= 0 && activeIndex < CHAPTERS.length - 1 ? CHAPTERS[activeIndex + 1] : null;
  const prevSection = activeIndex > 0 ? CHAPTERS[activeIndex - 1] : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) {
          return;
        }
      }
      if (e.altKey && e.key === 'ArrowDown' && nextSection) {
        e.preventDefault();
        onJumpToSection(nextSection.id);
      } else if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        if (prevSection) onJumpToSection(prevSection.id);
        else onScrollToTop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextSection, prevSection, onJumpToSection, onScrollToTop]);

  const currentMeta = CHAPTERS[activeIndex] || CHAPTERS[0];

  return (
    <>
      {/* Clean 3-Zone Header (strictly <= 72px desktop / 64px mobile, zero stacked backdrop-blur) */}
      <header className="sticky top-0 z-40 h-[64px] sm:h-[70px] border-b border-rule/80 bg-canvas/96">
        <div className="mx-auto max-w-6xl h-full px-4 sm:px-8 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onScrollToTop}
            className="flex items-center gap-2.5 shrink-0 min-h-[44px] cursor-pointer"
          >
            <span className="h-7 w-7 rounded-full bg-accent text-accent-ink inline-flex items-center justify-center font-display text-xs font-semibold">
              F
            </span>
            <span className="font-display text-sm font-semibold tracking-[0.14em] whitespace-nowrap">
              FORMA
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-5 text-xs text-ink-secondary">
            {CHAPTERS.slice(1, 6).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onJumpToSection(s.id)}
                className={cn(
                  'transition-colors cursor-pointer relative py-2 whitespace-nowrap shrink-0 border-b-[1.5px]',
                  activeChapter === s.id
                    ? 'text-ink font-medium border-ink'
                    : 'border-transparent hover:text-ink'
                )}
              >
                {s.label}
              </button>
            ))}
          </nav>

          {/* Compact mobile chapter label */}
          <span className="md:hidden font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted truncate">
            {currentMeta.index} · {currentMeta.label}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="h-11 w-11 sm:h-9 sm:w-9 rounded-full border border-rule bg-surface text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Button
              size="sm"
              onClick={primaryCta}
              className="min-h-[44px] sm:min-h-[36px] rounded-full px-4 whitespace-nowrap shrink-0"
            >
              {primaryLabel}
            </Button>
          </div>
        </div>

        {/* Continuous hairline scroll progress */}
        <motion.div
          style={{ scaleX: pageProgress }}
          className="h-[1.5px] bg-ink origin-left will-change-transform"
          aria-hidden="true"
        />
      </header>

      {/* Slim Chapter Progress Rail along Right Edge (Desktop) */}
      <nav
        aria-label="Film chapter navigation"
        className="hidden xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5"
      >
        <div className="w-[2px] h-16 bg-rule rounded-full overflow-hidden mr-[6px] mb-1">
          <motion.div
            style={{ scaleY: pageProgress }}
            className="w-full h-full bg-ink origin-top will-change-transform"
          />
        </div>
        {CHAPTERS.map((sec, idx) => {
          const isActive = activeChapter === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => onJumpToSection(sec.id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && idx < CHAPTERS.length - 1) {
                  e.preventDefault();
                  onJumpToSection(CHAPTERS[idx + 1].id);
                } else if (e.key === 'ArrowUp' && idx > 0) {
                  e.preventDefault();
                  onJumpToSection(CHAPTERS[idx - 1].id);
                }
              }}
              aria-label={`Jump to chapter ${sec.index}: ${sec.label}`}
              aria-current={isActive ? 'location' : undefined}
              className="group relative flex items-center justify-end gap-2.5 h-6 cursor-pointer"
            >
              <span
                className={cn(
                  'px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.12em] transition-[opacity,transform,color] whitespace-nowrap rounded-full bg-surface/96 border border-rule/80',
                  isActive
                    ? 'text-ink opacity-100 translate-x-0 border-rule-strong'
                    : 'text-ink-secondary opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 pointer-events-none'
                )}
              >
                {sec.index} · {sec.label}
              </span>
              <span className="relative flex items-center justify-center w-3.5 h-3.5">
                {isActive && <span className="absolute inset-0 rounded-full border border-ink" />}
                <span
                  className={cn(
                    'rounded-full transition-transform',
                    isActive
                      ? 'w-1.5 h-1.5 bg-ink scale-110'
                      : 'w-1.5 h-1.5 bg-rule-strong group-hover:bg-ink-secondary'
                  )}
                />
              </span>
            </button>
          );
        })}
      </nav>

      {/* Floating Chapter Stepper & Back-to-Top Controls */}
      <div className="fixed right-4 bottom-4 sm:right-6 sm:bottom-6 z-30 flex items-center gap-2 pointer-events-none">
        {nextSection && (
          <button
            type="button"
            onClick={() => onJumpToSection(nextSection.id)}
            aria-label={`Next chapter: ${nextSection.label}`}
            className={cn(
              'pointer-events-auto h-11 px-3.5 rounded-full bg-surface/96 border border-rule-strong text-ink inline-flex items-center gap-1.5 forma-float-shadow hover:bg-canvas transition-[opacity,transform,colors] duration-200 cursor-pointer text-xs font-medium',
              !reduced && 'active:scale-[0.95]'
            )}
          >
            <span className="hidden sm:inline text-ink-secondary">
              {nextSection.index} · {nextSection.label}
            </span>
            <ChevronDown className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onScrollToTop}
          aria-label="Back to top"
          aria-hidden={!showTopBtn}
          tabIndex={showTopBtn ? 0 : -1}
          className={cn(
            'h-11 w-11 rounded-full bg-surface/96 border border-rule-strong text-ink inline-flex items-center justify-center forma-float-shadow hover:bg-canvas transition-[opacity,transform,colors] duration-200 cursor-pointer',
            showTopBtn
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-2 pointer-events-none',
            !reduced && 'active:scale-[0.94]'
          )}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      </div>
    </>
  );
});

const LiveStudioStageCard = memo(function LiveStudioStageCard({
  reduced,
}: {
  reduced: boolean;
}) {
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [manualTasks, setManualTasks] = useState<boolean[]>([true, true, false]);
  const [manualHabits, setManualHabits] = useState<boolean[]>([true, true, false]);
  const [activeDraftMode, setActiveDraftMode] = useState<'research' | 'draft'>('research');
  const cardRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(cardRef, { amount: 0.15 });

  useEffect(() => {
    if (!demoPlaying || reduced || !inView) return;
    const id = window.setInterval(() => {
      setManualTasks((prev) => {
        const doneCount = prev.filter(Boolean).length;
        const nextCount = doneCount >= 3 ? 1 : doneCount + 1;
        return [nextCount >= 1, nextCount >= 2, nextCount >= 3];
      });
      setActiveDraftMode((m) => (m === 'research' ? 'draft' : 'research'));
    }, 2600);
    return () => window.clearInterval(id);
  }, [demoPlaying, reduced, inView]);

  const completedDemoTasks = manualTasks.filter(Boolean).length;
  const projectPercent = Math.round((completedDemoTasks / 3) * 100);
  const ringCircumference = 2 * Math.PI * 24;

  const toggleTask = (idx: number) => {
    setDemoPlaying(false);
    setManualTasks((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const toggleHabit = (idx: number) => {
    setDemoPlaying(false);
    setManualHabits((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  return (
    <div ref={cardRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] font-mono text-ink-muted">
          Click any task, draft stage, or habit below — or pause auto-preview.
        </p>
        <button
          type="button"
          onClick={() => setDemoPlaying((v) => !v)}
          className="h-9 px-3.5 rounded-full bg-surface border border-rule text-xs font-medium text-ink inline-flex items-center gap-2 hover:border-rule-strong transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {demoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {demoPlaying ? 'Pause preview' : 'Play preview'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* Card 1: Organise Tasks -> Project Ring */}
        <div className="rounded-[26px] bg-surface border border-rule p-5 space-y-4 flex flex-col justify-between forma-card-shadow">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5" />
              Organise
            </p>
            <p className="font-display text-lg font-semibold">Tasks feed project progress</p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas border border-rule p-3.5">
            <div className="space-y-1.5 flex-1 min-w-0">
              {['Outline key argument', 'Draft section two', 'Review final notes'].map(
                (task, idx) => {
                  const done = manualTasks[idx];
                  return (
                    <button
                      key={task}
                      type="button"
                      onClick={() => toggleTask(idx)}
                      className="w-full flex items-center gap-2 text-xs text-left py-0.5 cursor-pointer group"
                    >
                      <span className="relative h-4 w-4 rounded-full border border-rule-strong flex items-center justify-center text-accent-ink shrink-0 overflow-hidden">
                        <motion.span
                          aria-hidden="true"
                          initial={false}
                          animate={{ scale: done ? 1 : 0, opacity: done ? 1 : 0 }}
                          transition={
                            reduced ? { duration: 0 } : { duration: 0.22, ease: MOTION_EASE }
                          }
                          className="absolute inset-0 rounded-full bg-accent"
                        />
                        {done && <Check className="w-2.5 h-2.5 relative z-10" />}
                      </span>
                      <span
                        className={cn(
                          'truncate transition-colors',
                          done ? 'line-through text-ink-muted' : 'text-ink group-hover:underline'
                        )}
                      >
                        {task}
                      </span>
                    </button>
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
                  transition={{ duration: 0.4, ease: MOTION_EASE }}
                />
              </svg>
              <span className="absolute font-mono text-[11px] font-semibold tabular-nums">
                {projectPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Knowledge [[wikilink]] -> Create Output */}
        <div className="rounded-[26px] bg-surface border border-rule p-5 space-y-4 flex flex-col justify-between forma-card-shadow">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted flex items-center gap-1.5">
              <Feather className="w-3.5 h-3.5" />
              Knowledge → Create
            </p>
            <p className="font-display text-lg font-semibold">Research flows into drafts</p>
          </div>

          <div className="rounded-2xl bg-canvas border border-rule p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setDemoPlaying(false);
                  setActiveDraftMode('research');
                }}
                className={cn(
                  'px-2.5 py-1 rounded-full border font-mono text-[10px] cursor-pointer transition-colors',
                  activeDraftMode === 'research'
                    ? 'bg-invert text-invert-ink border-invert'
                    : 'bg-surface border-rule text-ink-secondary hover:text-ink'
                )}
              >
                [[Systems Note]]
              </button>
              <div className="h-px flex-1 bg-rule-strong relative">
                <span className="absolute right-0 -top-1 h-2 w-2 rounded-full bg-ink" />
              </div>
              <button
                type="button"
                onClick={() => {
                  setDemoPlaying(false);
                  setActiveDraftMode('draft');
                }}
                className={cn(
                  'px-2.5 py-1 rounded-full border font-mono text-[10px] cursor-pointer transition-colors',
                  activeDraftMode === 'draft'
                    ? 'bg-invert text-invert-ink border-invert'
                    : 'bg-surface border-rule text-ink-secondary hover:text-ink'
                )}
              >
                Draft Essay
              </button>
            </div>
            <div className="space-y-1.5 pt-1 text-xs text-ink-secondary">
              {activeDraftMode === 'research' ? (
                <p className="text-[11px] leading-relaxed">
                  Linked citation pulled into section two — clean synthesis without tab switching.
                </p>
              ) : (
                <p className="text-[11px] leading-relaxed text-ink font-medium">
                  “Clarity isn’t doing less; it’s knowing where every thought lives.”
                </p>
              )}
              <motion.div
                initial={false}
                animate={{ scaleX: activeDraftMode === 'draft' ? 1 : 0.62 }}
                transition={{ duration: 0.4, ease: MOTION_EASE }}
                className="h-1.5 w-[94%] rounded-full bg-ink/80 origin-left will-change-transform"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Growth Habits */}
        <div className="rounded-[26px] bg-surface border border-rule p-5 space-y-4 flex flex-col justify-between forma-card-shadow">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted flex items-center gap-1.5">
              <Sprout className="w-3.5 h-3.5" />
              Growth
            </p>
            <p className="font-display text-lg font-semibold">Gentle daily consistency</p>
          </div>

          <div className="rounded-2xl bg-canvas border border-rule p-3.5 space-y-1.5">
            {['Morning walk', 'Read 20 pages', 'Evening reset'].map((habit, idx) => {
              const checked = manualHabits[idx];
              return (
                <button
                  key={habit}
                  type="button"
                  onClick={() => toggleHabit(idx)}
                  className="w-full flex items-center justify-between gap-2 text-xs py-1.5 border-b border-rule/60 last:border-b-0 cursor-pointer hover:opacity-85 transition-opacity text-left"
                >
                  <span className="text-ink font-medium">{habit}</span>
                  <span
                    className={cn(
                      'font-mono text-[10px] uppercase tracking-[0.1em]',
                      checked ? 'text-ink font-semibold' : 'text-ink-muted'
                    )}
                  >
                    {checked ? 'Done' : 'Open'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});

/**
 * Chapter Stage Wrappers with explicit 3-layer VR depth animation hooks:
 * Layer 1 (Atmosphere): DepthFieldCanvas (viewport backdrop) + chapter radial lighting
 * Layer 2 (Mid-ground): 3D perspective stage card sweeping scale 0.82 -> 1.0 -> 1.12 & subtle rotateX/Y
 * Layer 3 (Foreground): crisp typography locking mid-chapter and dissolving cleanly before handover
 */
function HeroChapter({
  heroRef,
  desktopStage,
  isDark,
  primaryCta,
  primaryLabel,
  onEnterPreview,
  onSelectCompass,
  focusRunning,
  onToggleFocus,
}: {
  heroRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
  primaryCta: () => void;
  primaryLabel: string;
  onEnterPreview: () => void;
  onSelectCompass: (idx: number) => void;
  focusRunning: boolean;
  onToggleFocus: () => void;
}) {
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  // Hero starts crisp at y=0 (1.0) and smoothly glides forward (1.12) while receding opacity on exit
  const stageScale = useTransform(scrollYProgress, [0, 0.72, 1], [1, 1.05, 1.12]);
  const stageRotateX = useTransform(scrollYProgress, [0, 0.85], [0, -5]);
  const stageOpacity = useTransform(scrollYProgress, [0, 0.62, 0.96], [1, 1, 0.08]);
  const ringScale = useTransform(scrollYProgress, [0, 1], [1, 1.24]);
  const fgY = useTransform(scrollYProgress, [0, 0.82], [0, -36]);
  const fgOpacity = useTransform(scrollYProgress, [0, 0.56, 0.9], [1, 1, 0]);

  return (
    <section
      id="hero"
      ref={heroRef}
      className={cn(
        'forma-snap-section relative',
        desktopStage ? 'h-[175svh]' : 'min-h-svh py-12 sm:py-16 flex flex-col justify-center'
      )}
    >
      <div
        style={{ perspective: desktopStage ? '1200px' : undefined }}
        className={cn(
          'w-full px-4 sm:px-8',
          desktopStage
            ? 'sticky top-0 h-svh overflow-hidden flex flex-col items-center justify-center'
            : 'relative flex flex-col items-center justify-center'
        )}
      >
        <ChapterAtmosphere chapterIndex={0} isDark={isDark} />

        {/* Orbital watch-grade geometry (Deep atmosphere reticle) */}
        <motion.div
          aria-hidden="true"
          style={desktopStage ? { scale: ringScale } : undefined}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] sm:w-[780px] h-[500px] sm:h-[780px] will-change-transform"
        >
          <div className="absolute inset-0 rounded-full border border-rule/75 forma-orbit-slow" />
          <div className="absolute inset-16 rounded-full border border-rule/90 forma-orbit-reverse" />
          <div className="absolute inset-36 rounded-full border border-rule/55 forma-orbit-slow" />
        </motion.div>

        <div className="relative z-10 mx-auto max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Layer 3 — Foreground Story */}
          <motion.div
            style={desktopStage ? { y: fgY, opacity: fgOpacity } : undefined}
            className="lg:col-span-7 space-y-6 text-center lg:text-left will-change-transform"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-muted">
              01 · Personal Operating Environment
            </p>

            <MaskedHeadline
              text="A calmer place to think, plan, create, and grow."
              className="font-display text-4xl sm:text-5xl xl:text-[64px] font-semibold tracking-[-0.04em] leading-[1.03] text-ink text-balance"
            />

            <p className="mx-auto lg:mx-0 max-w-xl text-sm sm:text-lg text-ink-secondary leading-relaxed">
              FORMA replaces scattered notes, anxious task lists, and rigid dashboards with one
              spatial environment shaped around your actual life.
            </p>

            <div className="flex flex-col sm:flex-row items-center lg:justify-start justify-center gap-3 pt-1">
              <Button
                size="lg"
                onClick={primaryCta}
                className="w-full sm:w-auto min-h-[46px] rounded-full px-8 whitespace-nowrap"
              >
                {primaryLabel}
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={onEnterPreview}
                className="w-full sm:w-auto min-h-[46px] rounded-full px-7 bg-surface/96 whitespace-nowrap"
              >
                Explore live preview
              </Button>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-y-1 text-xs text-ink-secondary">
              {COMPASS_DESTINATIONS.map((dest, idx) => (
                <span key={dest.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => onSelectCompass(idx)}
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
            </div>
          </motion.div>

          {/* Layer 2 — Mid-ground Interactive Visor Preview (Daily Focus + Today Cockpit) */}
          <motion.div
            style={
              desktopStage
                ? { scale: stageScale, rotateX: stageRotateX, opacity: stageOpacity }
                : undefined
            }
            className="lg:col-span-5 will-change-transform"
          >
            <PointerTiltCard maxTiltDeg={4}>
              <div className="rounded-[30px] bg-invert text-invert-ink p-6 space-y-5 border border-invert-rule forma-float-shadow">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted">
                      Live Workspace · Overview
                    </p>
                    <p className="font-display text-2xl font-semibold tracking-[-0.03em] mt-1">
                      Today.
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums px-2.5 py-1 rounded-full bg-invert-chip">
                    68% flow
                  </span>
                </div>

                {/* Live Focus Timer Micro-Studio */}
                <div className="rounded-2xl bg-invert-chip border border-invert-rule p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-invert-muted">
                      Focus Studio
                    </p>
                    <p className="font-display text-2xl font-semibold tabular-nums mt-0.5">
                      {focusRunning ? '24:48' : '25:00'}
                    </p>
                    <p className="text-xs text-invert-muted mt-0.5">Outline quarterly essay</p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleFocus}
                    aria-label={focusRunning ? 'Pause preview focus session' : 'Start preview focus session'}
                    className="h-10 px-4 rounded-full bg-surface text-ink text-xs font-medium inline-flex items-center gap-1.5 hover:bg-canvas transition-colors cursor-pointer shrink-0"
                  >
                    {focusRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {focusRunning ? 'In flow' : 'Focus'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-left">
                  <div className="rounded-xl bg-invert-chip px-3 py-2.5">
                    <p className="font-mono text-[9px] uppercase text-invert-muted">Actions</p>
                    <p className="font-display text-base font-semibold tabular-nums mt-0.5">3 open</p>
                  </div>
                  <div className="rounded-xl bg-invert-chip px-3 py-2.5">
                    <p className="font-mono text-[9px] uppercase text-invert-muted">Habits</p>
                    <p className="font-display text-base font-semibold tabular-nums mt-0.5">2 / 3</p>
                  </div>
                  <div className="rounded-xl bg-invert-chip px-3 py-2.5">
                    <p className="font-mono text-[9px] uppercase text-invert-muted">Inbox</p>
                    <p className="font-display text-base font-semibold tabular-nums mt-0.5">1 note</p>
                  </div>
                </div>
              </div>
            </PointerTiltCard>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function ConvergenceChapter({
  scrollRef,
  desktopStage,
  isDark,
  onSelectCompass,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
  onSelectCompass: (idx: number) => void;
}) {
  return (
    <VisorCameraStage
      id="convergence"
      scrollRef={scrollRef}
      desktopStage={desktopStage}
      atmosphere={<ChapterAtmosphere chapterIndex={1} isDark={isDark} />}
    >
      {(progress) => <ConvergenceInner progress={progress} desktopStage={desktopStage} onSelectCompass={onSelectCompass} />}
    </VisorCameraStage>
  );
}

function ConvergenceInner({
  progress,
  desktopStage,
  onSelectCompass,
}: {
  progress: MotionValue<number>;
  desktopStage: boolean;
  onSelectCompass: (idx: number) => void;
}) {
  const fgOpacity = useTransform(progress, [0.06, 0.28, 0.68, 0.9], [0.25, 1, 1, 0]);
  const fgY = useTransform(progress, [0.06, 0.3, 0.72, 0.94], [24, 0, 0, -28]);
  const midScale = useTransform(progress, [0.05, 0.45, 0.92], [0.82, 1.0, 1.12]);
  const midRotateX = useTransform(progress, [0.05, 0.48, 0.92], [6, 0, -5]);

  return (
    <div className="relative z-10 mx-auto max-w-4xl w-full px-4 sm:px-8 space-y-6">
      {/* Layer 3 — Foreground Copy */}
      <motion.div
        style={desktopStage ? { opacity: fgOpacity, y: fgY } : undefined}
        className="text-center space-y-2.5 max-w-2xl mx-auto will-change-transform"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
          02 · Five layers, one quiet surface
        </p>
        <h2 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
          Every thought, plan, and rhythm resolves into its natural place.
        </h2>
      </motion.div>

      {/* Layer 2 — Mid-ground Layered Planes */}
      <motion.div
        style={desktopStage ? { scale: midScale, rotateX: midRotateX } : undefined}
        className="will-change-transform"
      >
        <PointerTiltCard maxTiltDeg={4} disabled={!desktopStage}>
          <div className="w-full max-w-3xl mx-auto flex flex-col gap-2.5">
            {DEPTH_PLANES.map((plane, idx) => (
              <DepthPlaneRow
                key={plane.id}
                plane={plane}
                index={idx}
                progress={progress}
                desktopStage={desktopStage}
                onSelect={onSelectCompass}
              />
            ))}
          </div>
        </PointerTiltCard>
      </motion.div>

      <motion.p
        style={desktopStage ? { opacity: fgOpacity } : undefined}
        className="text-center text-sm text-ink-secondary max-w-xl mx-auto"
      >
        Connected beneath the surface, calm on top — learn five destinations once and let everything else adapt.
      </motion.p>
    </div>
  );
}

function PhilosophyChapter({
  scrollRef,
  desktopStage,
  isDark,
  compassIdx,
  setCompassIdx,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
  compassIdx: number;
  setCompassIdx: (idx: number) => void;
}) {
  return (
    <VisorCameraStage
      id="philosophy"
      scrollRef={scrollRef}
      desktopStage={desktopStage}
      className="bg-surface/40"
      atmosphere={<ChapterAtmosphere chapterIndex={2} isDark={isDark} accentAlign="left" />}
    >
      {(progress) => (
        <PhilosophyInner
          progress={progress}
          desktopStage={desktopStage}
          compassIdx={compassIdx}
          setCompassIdx={setCompassIdx}
        />
      )}
    </VisorCameraStage>
  );
}

function PhilosophyInner({
  progress,
  desktopStage,
  compassIdx,
  setCompassIdx,
}: {
  progress: MotionValue<number>;
  desktopStage: boolean;
  compassIdx: number;
  setCompassIdx: (idx: number) => void;
}) {
  const activeCompass = COMPASS_DESTINATIONS[compassIdx];
  const midScale = useTransform(progress, [0.05, 0.45, 0.92], [0.82, 1.0, 1.12]);
  const midRotateY = useTransform(progress, [0.05, 0.48, 0.92], [-4, 0, 4]);
  const fgOpacity = useTransform(progress, [0.06, 0.28, 0.68, 0.9], [0.25, 1, 1, 0]);
  const fgY = useTransform(progress, [0.06, 0.3, 0.72, 0.94], [24, 0, 0, -28]);

  return (
    <div className="relative z-10 mx-auto max-w-6xl w-full px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      {/* Layer 2 — Mid-ground Interactive Compass + Linked Contacts/Knowledge Card */}
      <motion.div
        style={desktopStage ? { scale: midScale, rotateY: midRotateY } : undefined}
        className="lg:col-span-5 will-change-transform"
      >
        <PointerTiltCard maxTiltDeg={4} disabled={!desktopStage}>
          <div className="rounded-[30px] bg-surface border border-rule p-6 space-y-5 forma-card-shadow">
            <div className="relative mx-auto w-[210px] h-[210px] sm:w-[240px] sm:h-[240px]">
              <svg viewBox="0 0 320 320" className="w-full h-full" aria-hidden="true">
                <circle
                  cx="160"
                  cy="160"
                  r="128"
                  fill="none"
                  stroke="var(--color-rule-strong)"
                  strokeWidth="1.2"
                />
                <line x1="160" y1="20" x2="160" y2="300" stroke="var(--color-rule)" strokeWidth="1" />
                <line x1="20" y1="160" x2="300" y2="160" stroke="var(--color-rule)" strokeWidth="1" />
              </svg>

              <motion.div
                animate={{ rotate: activeCompass.angle }}
                transition={MOTION_SPRING}
                className="pointer-events-none absolute inset-0 flex items-start justify-center pt-3"
              >
                <span className="h-3 w-3 rounded-full bg-accent border-2 border-surface shadow-sm" />
              </motion.div>

              <div className="absolute inset-0 flex items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeCompass.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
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

            {/* Live Vault Wikilink + Contacts Follow-up Strip */}
            <div className="rounded-2xl bg-canvas border border-rule p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-ink font-medium truncate">
                  {activeCompass.sampleNoteTitle}
                </span>
                <span className="font-mono text-[10px] uppercase text-ink-muted shrink-0">
                  Linked Vault
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-ink-secondary pt-1 border-t border-rule/70">
                <Users className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <span className="truncate">{activeCompass.sampleContact}</span>
              </div>
            </div>
          </div>
        </PointerTiltCard>
      </motion.div>

      {/* Layer 3 — Foreground Story */}
      <motion.div
        style={desktopStage ? { opacity: fgOpacity, y: fgY } : undefined}
        className="lg:col-span-7 space-y-5 will-change-transform"
      >
        <div className="space-y-2.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            03 · Five fixed destinations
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
                'px-4 py-2 min-h-[40px] rounded-full border text-xs font-medium transition-colors cursor-pointer',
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
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className="rounded-[26px] bg-canvas border border-rule p-6 sm:p-7 space-y-2"
          >
            <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-[-0.025em]">
              {activeCompass.headline}
            </h3>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
              {activeCompass.body}
            </p>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function SystemStudioChapter({
  scrollRef,
  desktopStage,
  isDark,
  reduced,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
  reduced: boolean;
}) {
  return (
    <VisorCameraStage
      id="system"
      scrollRef={scrollRef}
      desktopStage={desktopStage}
      atmosphere={<ChapterAtmosphere chapterIndex={3} isDark={isDark} accentAlign="right" />}
    >
      {(progress) => <SystemStudioInner progress={progress} desktopStage={desktopStage} reduced={reduced} />}
    </VisorCameraStage>
  );
}

function SystemStudioInner({
  progress,
  desktopStage,
  reduced,
}: {
  progress: MotionValue<number>;
  desktopStage: boolean;
  reduced: boolean;
}) {
  const fgOpacity = useTransform(progress, [0.06, 0.28, 0.68, 0.9], [0.25, 1, 1, 0]);
  const fgY = useTransform(progress, [0.06, 0.3, 0.72, 0.94], [24, 0, 0, -28]);
  const midScale = useTransform(progress, [0.05, 0.45, 0.92], [0.82, 1.0, 1.12]);
  const midRotateX = useTransform(progress, [0.05, 0.48, 0.92], [5, 0, -4]);

  return (
    <div className="relative z-10 mx-auto max-w-6xl w-full px-4 sm:px-8 space-y-6">
      {/* Layer 3 — Foreground Headline */}
      <motion.div
        style={desktopStage ? { opacity: fgOpacity, y: fgY } : undefined}
        className="space-y-2 max-w-2xl will-change-transform"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
          04 · One connected environment
        </p>
        <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08]">
          Watch work, creative output, and rhythm move together.
        </h2>
      </motion.div>

      {/* Layer 2 — Mid-ground Interactive Workspace Previews inside Headset Tilt */}
      <motion.div
        style={desktopStage ? { scale: midScale, rotateX: midRotateX } : undefined}
        className="will-change-transform"
      >
        <PointerTiltCard maxTiltDeg={3.5} disabled={!desktopStage}>
          <LiveStudioStageCard reduced={reduced} />
        </PointerTiltCard>
      </motion.div>
    </div>
  );
}

function AdaptChapter({
  scrollRef,
  desktopStage,
  isDark,
  preset,
  setPreset,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
  preset: PresetId;
  setPreset: (id: PresetId) => void;
}) {
  return (
    <VisorCameraStage
      id="adapt"
      scrollRef={scrollRef}
      desktopStage={desktopStage}
      className="bg-surface/40"
      atmosphere={<ChapterAtmosphere chapterIndex={4} isDark={isDark} />}
    >
      {(progress) => (
        <AdaptInner
          progress={progress}
          desktopStage={desktopStage}
          preset={preset}
          setPreset={setPreset}
        />
      )}
    </VisorCameraStage>
  );
}

function AdaptInner({
  progress,
  desktopStage,
  preset,
  setPreset,
}: {
  progress: MotionValue<number>;
  desktopStage: boolean;
  preset: PresetId;
  setPreset: (id: PresetId) => void;
}) {
  const activePreset = ADAPT_PRESETS[preset];
  const [appliedAiDemo, setAppliedAiDemo] = useState(false);

  const fgOpacity = useTransform(progress, [0.06, 0.28, 0.68, 0.9], [0.25, 1, 1, 0]);
  const fgY = useTransform(progress, [0.06, 0.3, 0.72, 0.94], [24, 0, 0, -28]);
  const midScale = useTransform(progress, [0.05, 0.45, 0.92], [0.82, 1.0, 1.12]);
  const midRotateY = useTransform(progress, [0.05, 0.48, 0.92], [4, 0, -4]);

  return (
    <div className="relative z-10 mx-auto max-w-6xl w-full px-4 sm:px-8 space-y-6">
      {/* Layer 3 — Foreground Copy + Interactive Preset Tabs */}
      <motion.div
        style={desktopStage ? { opacity: fgOpacity, y: fgY } : undefined}
        className="space-y-4 will-change-transform"
      >
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            05 · Personalise my FORMA
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08]">
            FORMA adapts to you — not the other way around.
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['student', 'creator', 'founder', 'minimal'] as PresetId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPreset(id);
                setAppliedAiDemo(false);
              }}
              className={cn(
                'px-4 py-2 min-h-[40px] rounded-full border text-xs font-medium transition-colors cursor-pointer',
                preset === id
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-canvas border-rule text-ink-secondary hover:text-ink hover:border-rule-strong'
              )}
            >
              {ADAPT_PRESETS[id].label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Layer 2 — Mid-ground Interactive Architect + Miniature AI Drawer */}
      <motion.div
        style={desktopStage ? { scale: midScale, rotateY: midRotateY } : undefined}
        className="will-change-transform"
      >
        <PointerTiltCard maxTiltDeg={4} disabled={!desktopStage}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Miniature FORMA AI Drawer + Architect summary */}
            <div className="lg:col-span-5 rounded-[28px] bg-invert text-invert-ink p-6 flex flex-col justify-between gap-5 border border-invert-rule forma-card-shadow">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-invert-muted flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    FORMA AI · {activePreset.pace}
                  </p>
                </div>
                <p className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] leading-snug">
                  {activePreset.summary}
                </p>
                <div className="rounded-2xl bg-invert-chip border border-invert-rule p-3.5 space-y-2.5">
                  <p className="text-xs text-invert-ink leading-relaxed">{activePreset.aiProposal}</p>
                  <button
                    type="button"
                    onClick={() => setAppliedAiDemo((v) => !v)}
                    className="h-8 px-3.5 rounded-full bg-surface text-ink text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-canvas transition-colors"
                  >
                    {appliedAiDemo && <Check className="w-3 h-3" />}
                    {appliedAiDemo ? 'Preview applied' : activePreset.aiAction}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-invert-rule text-xs">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-invert-muted mb-1">
                    Enabled
                  </p>
                  <p className="text-invert-ink font-medium">
                    {activePreset.capabilities.join(' · ')}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-invert-muted mb-1">
                    Kept hidden
                  </p>
                  <p className="text-invert-muted">{activePreset.hidden.join(' · ')}</p>
                </div>
              </div>
            </div>

            {/* Morphing Overview Cockpit Layout */}
            <div className="lg:col-span-7 rounded-[28px] bg-canvas border border-rule-strong p-6 flex flex-col justify-between gap-4 forma-card-shadow">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.12em] text-ink-muted">
                <span>Live Overview Layout</span>
                <span>{activePreset.label} Workspace</span>
              </div>
              <div className="grid grid-cols-2 gap-3 flex-1">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={preset}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: MOTION_EASE }}
                    className="col-span-2 grid grid-cols-2 gap-3"
                  >
                    {activePreset.tiles.map((tile) => (
                      <div
                        key={tile.id}
                        className={cn(
                          tile.span,
                          'rounded-2xl bg-surface border border-rule p-4 flex flex-col justify-between min-h-[88px]'
                        )}
                      >
                        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                          {tile.detail}
                        </span>
                        <span className="font-display text-sm sm:text-base font-semibold text-ink">
                          {tile.title}
                        </span>
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </PointerTiltCard>
      </motion.div>
    </div>
  );
}

function JourneyChapter({
  scrollRef,
  desktopStage,
  isDark,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
}) {
  return (
    <VisorCameraStage
      id="journey"
      scrollRef={scrollRef}
      desktopStage={desktopStage}
      atmosphere={<ChapterAtmosphere chapterIndex={5} isDark={isDark} />}
    >
      {(progress) => <JourneyInner progress={progress} desktopStage={desktopStage} />}
    </VisorCameraStage>
  );
}

function JourneyInner({
  progress,
  desktopStage,
}: {
  progress: MotionValue<number>;
  desktopStage: boolean;
}) {
  const spineScale = useTransform(progress, [0.08, 0.72], [0.05, 1]);
  const fgOpacity = useTransform(progress, [0.06, 0.28, 0.7, 0.92], [0.25, 1, 1, 0]);
  const fgY = useTransform(progress, [0.06, 0.3, 0.72, 0.94], [22, 0, 0, -26]);
  const midScale = useTransform(progress, [0.05, 0.48, 0.92], [0.85, 1.0, 1.1]);
  const midRotateX = useTransform(progress, [0.05, 0.48, 0.92], [4, 0, -4]);

  return (
    <div className="relative z-10 mx-auto max-w-5xl w-full px-4 sm:px-8 space-y-8">
      {/* Layer 3 — Foreground Title */}
      <motion.div
        style={desktopStage ? { opacity: fgOpacity, y: fgY } : undefined}
        className="text-center space-y-2 max-w-2xl mx-auto will-change-transform"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
          06 · Continuous flow
        </p>
        <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.035em] leading-[1.08]">
          One rhythm from first thought to finished week.
        </h2>
      </motion.div>

      {/* Layer 2 — Mid-ground Scroll-Illuminated Spine */}
      <motion.div
        style={desktopStage ? { scale: midScale, rotateX: midRotateX } : undefined}
        className="will-change-transform"
      >
        <PointerTiltCard maxTiltDeg={3.5} disabled={!desktopStage}>
          <div className="rounded-[28px] bg-surface/96 border border-rule p-6 sm:p-8 forma-card-shadow">
            <div className="relative pl-8 sm:pl-10">
              <span
                aria-hidden="true"
                className="absolute left-2.5 sm:left-3.5 top-2 bottom-2 w-[2px] bg-rule rounded-full"
              />
              <motion.span
                aria-hidden="true"
                style={desktopStage ? { scaleY: spineScale } : undefined}
                className="absolute left-2.5 sm:left-3.5 top-2 bottom-2 w-[2px] bg-ink rounded-full origin-top will-change-transform"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                {JOURNEY_STEPS.map((item) => (
                  <div key={item.step} className="relative">
                    <span
                      aria-hidden="true"
                      className="hidden md:block absolute -left-3 top-2 h-2 w-2 rounded-full bg-surface border border-ink"
                    />
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em]">
                        {item.step}
                      </h3>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        {item.dest}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-ink-secondary mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </PointerTiltCard>
      </motion.div>
    </div>
  );
}

function InvitationPortalChapter({
  scrollRef,
  desktopStage,
  isDark,
  isAuthenticated,
  launchingPortal,
  onTriggerPortalInterview,
  onOpenAuth,
  onEnterPreview,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  desktopStage: boolean;
  isDark: boolean;
  isAuthenticated: boolean;
  launchingPortal: boolean;
  onTriggerPortalInterview: () => void;
  onOpenAuth: () => void;
  onEnterPreview: () => void;
}) {
  const { scrollYProgress } = useScroll({
    target: scrollRef,
    offset: ['start end', 'end end'],
  });
  const portalScale = useTransform(scrollYProgress, [0.05, 0.72, 1], [0.84, 1, 1]);
  const portalRotateX = useTransform(scrollYProgress, [0.05, 0.75], [6, 0]);
  const portalOpacity = useTransform(scrollYProgress, [0.02, 0.48], [0.3, 1]);

  return (
    <section
      id="invitation"
      ref={scrollRef}
      className={cn(
        'forma-snap-section relative border-t border-rule bg-invert text-invert-ink',
        desktopStage ? 'h-[150svh]' : 'min-h-[82svh] py-20 flex flex-col justify-center'
      )}
    >
      <div
        style={{ perspective: desktopStage ? '1200px' : undefined }}
        className={cn(
          'w-full px-4 sm:px-8',
          desktopStage
            ? 'sticky top-0 h-svh overflow-hidden flex flex-col items-center justify-center'
            : 'relative flex flex-col items-center justify-center'
        )}
      >
        <ChapterAtmosphere chapterIndex={6} isDark={!isDark} />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] sm:w-[700px] h-[560px] sm:h-[700px] rounded-full border border-invert-rule/60 forma-orbit-slow"
        />

        {/* Portal Frame: zooms cleanly into workspace frame on click */}
        <motion.div
          style={
            desktopStage
              ? { scale: portalScale, rotateX: portalRotateX, opacity: portalOpacity }
              : undefined
          }
          animate={
            launchingPortal
              ? { scale: 1.24, opacity: 0 }
              : undefined
          }
          transition={{ duration: 0.42, ease: MOTION_EASE }}
          className="relative z-10 w-full max-w-4xl will-change-transform"
        >
          <PointerTiltCard maxTiltDeg={4} disabled={!desktopStage || launchingPortal}>
            <div className="rounded-[34px] border border-invert-rule bg-invert-chip/40 p-7 sm:p-12 text-center space-y-6">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-invert-muted">
                <Sparkles className="w-3.5 h-3.5" />
                07 · Portal into Personal Setup
              </span>
              <h2 className="font-display text-3xl sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.04em] leading-[1.04] text-balance">
                Shape an environment that feels like yours.
              </h2>
              <p className="text-sm sm:text-base text-invert-muted max-w-xl mx-auto leading-relaxed">
                Step straight into a calm two-minute interview to tailor your Overview, capabilities,
                and rhythm — or sign in with Google to sync across every device.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Button
                  size="lg"
                  onClick={onTriggerPortalInterview}
                  disabled={launchingPortal}
                  className="w-full sm:w-auto min-h-[48px] rounded-full px-8 bg-surface text-ink hover:bg-canvas whitespace-nowrap"
                >
                  Personalise &amp; Enter FORMA
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={isAuthenticated ? onEnterPreview : onOpenAuth}
                  className="w-full sm:w-auto min-h-[48px] rounded-full px-7 border-invert-rule text-invert-ink hover:bg-invert-chip bg-transparent whitespace-nowrap"
                >
                  {isAuthenticated ? 'Enter Overview directly' : 'Sign in with Google'}
                </Button>
              </div>
            </div>
          </PointerTiltCard>
        </motion.div>
      </div>
    </section>
  );
}

export function PublicLanding({
  isAuthenticated,
  isDark,
  onToggleTheme,
  onOpenAuth,
  onEnterPreview,
  onEnterWorkspace,
  onEnterOnboardingInterview,
}: PublicLandingProps) {
  const reduced = Boolean(useReducedMotion());
  const desktopStage = useVisorDesktopStage();
  const { scrollYProgress: pageProgress } = useScroll();

  const [activeChapter, setActiveChapter] = useState<string>('hero');
  const [compassIdx, setCompassIdx] = useState(0);
  const [preset, setPreset] = useState<PresetId>('student');
  const [focusRunning, setFocusRunning] = useState(false);
  const [launchingPortal, setLaunchingPortal] = useState(false);

  const heroRef = useRef<HTMLElement | null>(null);
  const convergenceRef = useRef<HTMLElement | null>(null);
  const philosophyRef = useRef<HTMLElement | null>(null);
  const systemRef = useRef<HTMLElement | null>(null);
  const adaptRef = useRef<HTMLElement | null>(null);
  const journeyRef = useRef<HTMLElement | null>(null);
  const invitationRef = useRef<HTMLElement | null>(null);
  const portalTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (portalTimerRef.current !== null) {
        window.clearTimeout(portalTimerRef.current);
      }
    };
  }, []);

  // Track which chapter is currently active for both side progress rail & canvas mood shifting.
  useEffect(() => {
    const elements = CHAPTERS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (elements.length === 0) return;

    const updateActive = () => {
      const centerY = window.innerHeight * 0.45;
      let bestId: string = CHAPTERS[0].id;
      let bestScore = -Infinity;
      for (const el of elements) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= centerY && rect.bottom >= centerY) {
          setActiveChapter(el.id);
          return;
        }
        const dist = Math.min(Math.abs(rect.top - centerY), Math.abs(rect.bottom - centerY));
        const score = -dist;
        if (score > bestScore) {
          bestScore = score;
          bestId = el.id;
        }
      }
      setActiveChapter(bestId);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    window.addEventListener('resize', updateActive, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateActive);
      window.removeEventListener('resize', updateActive);
    };
  }, []);

  const jumpToSection = useCallback(
    (id: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (desktopStage && id !== 'hero' && id !== 'invitation') {
        const targetTop = el.getBoundingClientRect().top + window.scrollY + Math.round(window.innerHeight * 0.14);
        window.scrollTo({ top: targetTop, behavior: reduced ? 'auto' : 'smooth' });
      } else {
        el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [reduced, desktopStage]
  );

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }, [reduced]);

  const handlePortalLaunch = useCallback(() => {
    const enterTarget = onEnterOnboardingInterview ?? onEnterPreview;
    if (reduced) {
      enterTarget();
      return;
    }
    if (launchingPortal) return;
    setLaunchingPortal(true);
    portalTimerRef.current = window.setTimeout(() => {
      setLaunchingPortal(false);
      enterTarget();
    }, 380);
  }, [launchingPortal, onEnterOnboardingInterview, onEnterPreview, reduced]);

  const primaryCta = isAuthenticated ? onEnterWorkspace : onOpenAuth;
  const primaryLabel = isAuthenticated ? 'Open Workspace' : 'Start Free';
  const activeMoodIdx = Math.max(
    0,
    CHAPTERS.findIndex((c) => c.id === activeChapter)
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-clip bg-canvas text-ink selection:bg-accent selection:text-accent-ink">
        {/* Shared GPU-friendly spatial starfield across the landing film */}
        <div className="fixed inset-0 z-0 pointer-events-none">
          <DepthFieldCanvas
            isDark={isDark}
            moodIndex={activeMoodIdx}
            scrollProgress={pageProgress}
          />
        </div>

        <LandingNavChrome
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          primaryCta={primaryCta}
          primaryLabel={primaryLabel}
          reduced={reduced}
          activeChapter={activeChapter}
          onJumpToSection={jumpToSection}
          onScrollToTop={scrollToTop}
        />

        <main className="relative z-10">
          <HeroChapter
            heroRef={heroRef}
            desktopStage={desktopStage}
            isDark={isDark}
            primaryCta={primaryCta}
            primaryLabel={primaryLabel}
            onEnterPreview={onEnterPreview}
            onSelectCompass={(idx) => {
              setCompassIdx(idx);
              jumpToSection('philosophy');
            }}
            focusRunning={focusRunning}
            onToggleFocus={() => setFocusRunning((v) => !v)}
          />

          <ConvergenceChapter
            scrollRef={convergenceRef}
            desktopStage={desktopStage}
            isDark={isDark}
            onSelectCompass={(idx) => {
              setCompassIdx(idx);
              jumpToSection('philosophy');
            }}
          />

          <PhilosophyChapter
            scrollRef={philosophyRef}
            desktopStage={desktopStage}
            isDark={isDark}
            compassIdx={compassIdx}
            setCompassIdx={setCompassIdx}
          />

          <SystemStudioChapter
            scrollRef={systemRef}
            desktopStage={desktopStage}
            isDark={isDark}
            reduced={reduced}
          />

          <AdaptChapter
            scrollRef={adaptRef}
            desktopStage={desktopStage}
            isDark={isDark}
            preset={preset}
            setPreset={setPreset}
          />

          <JourneyChapter
            scrollRef={journeyRef}
            desktopStage={desktopStage}
            isDark={isDark}
          />

          <InvitationPortalChapter
            scrollRef={invitationRef}
            desktopStage={desktopStage}
            isDark={isDark}
            isAuthenticated={isAuthenticated}
            launchingPortal={launchingPortal}
            onTriggerPortalInterview={handlePortalLaunch}
            onOpenAuth={onOpenAuth}
            onEnterPreview={onEnterPreview}
          />
        </main>

        <footer className="relative z-10 border-t border-rule bg-canvas px-4 sm:px-8 py-8">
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
    </MotionConfig>
  );
}
