import { OptionalModuleId, UserProfileData, WorkspaceView } from '../types/os';

export type OnboardingFocusMode = 'simple' | 'full';
export type StarterPresetId = 'daily' | 'student' | 'builder';

export interface PerUserOnboardingState {
  focusMode: OnboardingFocusMode;
  completed: boolean;
  paused: boolean;
  currentStepId: string;
  completedStepIds: string[];
  dismissedChecklist: boolean;
}

export interface OnboardingPillar {
  id: 'thinking' | 'learning' | 'creating' | 'organising' | 'developing';
  label: string;
  summary: string;
  targetView: WorkspaceView;
}

export const FORMA_PILLARS: OnboardingPillar[] = [
  {
    id: 'thinking',
    label: 'Thinking',
    summary: 'Unload thoughts in Inbox & link evergreen ideas in Vault.',
    targetView: 'vault',
  },
  {
    id: 'learning',
    label: 'Learning',
    summary: 'Track courses, reading notes, and exam prep without panic.',
    targetView: 'student',
  },
  {
    id: 'creating',
    label: 'Creating',
    summary: 'Protect deep focus blocks with Focus Studio & Projects.',
    targetView: 'projects',
  },
  {
    id: 'organising',
    label: 'Organising',
    summary: 'Route daily next actions, tasks, and calendar blocks in one place.',
    targetView: 'tasks',
  },
  {
    id: 'developing',
    label: 'Developing',
    summary: 'Build daily habit streaks and calibrate in Weekly Review.',
    targetView: 'habits',
  },
];

export const STARTER_PRESETS: Array<{
  id: StarterPresetId;
  label: string;
  description: string;
  focusMode: OnboardingFocusMode;
  enabledModules: OptionalModuleId[];
}> = [
  {
    id: 'daily',
    label: 'Calm Daily Focus',
    description: 'Overview, Work, Habits & Review — minimal clutter.',
    focusMode: 'simple',
    enabledModules: [],
  },
  {
    id: 'student',
    label: 'Study & Organise',
    description: 'Full OS with Academics, Vault notes, Tasks & Habits.',
    focusMode: 'full',
    enabledModules: ['academics'],
  },
  {
    id: 'builder',
    label: 'Creator & Studio',
    description: 'Full OS with Agency clients, Finance, Projects & Vault.',
    focusMode: 'full',
    enabledModules: ['agency', 'finance'],
  },
];

export interface OnboardingStepMeta {
  id: string;
  sectionKey: string;
  sectionLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  tip: string;
  interactiveHint?: string;
  view?: WorkspaceView;
  target?: string;
  centered?: boolean;
  moduleId?: OptionalModuleId;
}

export const ONBOARDING_STORAGE_PREFIX = 'forma_onboarding_v2:';

export function getOnboardingStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${ONBOARDING_STORAGE_PREFIX}${safe}`;
}

export function sanitizeStepIdList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of ids) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 64);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 30) break;
  }
  return out;
}

export function defaultPerUserOnboardingState(): PerUserOnboardingState {
  return {
    focusMode: 'full',
    completed: false,
    paused: false,
    currentStepId: 'welcome',
    completedStepIds: [],
    dismissedChecklist: false,
  };
}

export function readLocalOnboardingState(uid: string): PerUserOnboardingState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getOnboardingStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PerUserOnboardingState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      focusMode: parsed.focusMode === 'simple' ? 'simple' : 'full',
      completed: Boolean(parsed.completed),
      paused: Boolean(parsed.paused),
      currentStepId:
        typeof parsed.currentStepId === 'string' && parsed.currentStepId.trim()
          ? parsed.currentStepId.trim().slice(0, 64)
          : 'welcome',
      completedStepIds: sanitizeStepIdList(parsed.completedStepIds),
      dismissedChecklist: Boolean(parsed.dismissedChecklist),
    };
  } catch {
    return null;
  }
}

export function writeLocalOnboardingState(uid: string, state: PerUserOnboardingState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      getOnboardingStorageKey(uid),
      JSON.stringify({
        focusMode: state.focusMode === 'simple' ? 'simple' : 'full',
        completed: Boolean(state.completed),
        paused: Boolean(state.paused),
        currentStepId: (state.currentStepId || 'welcome').slice(0, 64),
        completedStepIds: sanitizeStepIdList(state.completedStepIds),
        dismissedChecklist: Boolean(state.dismissedChecklist),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function resolveEffectiveOnboardingState(
  uid: string,
  profile: Pick<
    UserProfileData,
    'focusMode' | 'onboardingCompleted' | 'onboardingStepId' | 'onboardingCompletedSteps'
  >,
  localOverride?: PerUserOnboardingState | null
): PerUserOnboardingState {
  const local = localOverride !== undefined ? localOverride : readLocalOnboardingState(uid);
  const completedStepIds = sanitizeStepIdList([
    ...(profile.onboardingCompletedSteps ?? []),
    ...(local?.completedStepIds ?? []),
  ]);
  const focusMode: OnboardingFocusMode =
    profile.focusMode === 'simple' || profile.focusMode === 'full'
      ? profile.focusMode
      : local?.focusMode ?? 'full';
  const completed = Boolean(profile.onboardingCompleted || local?.completed);
  const currentStepId =
    (typeof profile.onboardingStepId === 'string' && profile.onboardingStepId.trim()) ||
    local?.currentStepId ||
    'welcome';

  return {
    focusMode,
    completed,
    paused: Boolean(local?.paused),
    currentStepId,
    completedStepIds,
    dismissedChecklist: Boolean(local?.dismissedChecklist),
  };
}

export function buildTourSteps(params: {
  simpleMode: boolean;
  enabledModules: OptionalModuleId[];
}): OnboardingStepMeta[] {
  const { simpleMode, enabledModules } = params;
  const orderedModules: OptionalModuleId[] = (
    ['academics', 'agency', 'finance'] as OptionalModuleId[]
  ).filter((id) => !simpleMode && enabledModules.includes(id));

  const moduleSteps: OnboardingStepMeta[] = orderedModules.map((mod) => {
    if (mod === 'academics') {
      return {
        id: 'module-academics',
        sectionKey: 'modules',
        sectionLabel: 'Modules',
        eyebrow: 'Specialty Module · Academics',
        title: 'Courses, GPA Simulator & Exams',
        description:
          'Track credit weights, experiment with target grades before finals, and see upcoming exams right alongside your tasks.',
        tip: 'Optional module: keep it active for study terms, or turn it off anytime without losing saved records.',
        interactiveHint: 'Keep or remove',
        view: 'student',
        target: '[data-tour="module-academics"]',
        moduleId: 'academics',
      };
    }
    if (mod === 'agency') {
      return {
        id: 'module-agency',
        sectionKey: 'modules',
        sectionLabel: 'Modules',
        eyebrow: 'Specialty Module · Agency',
        title: 'Client Pipeline & Monthly Retainers',
        description:
          'Manage leads, active client stages, recurring retainers, and follow-up dates inside the exact same calm workflow.',
        tip: 'Great for freelance or client projects — toggle off cleanly if you prefer a purely personal workspace.',
        interactiveHint: 'Keep or remove',
        view: 'agency',
        target: '[data-tour="module-agency"]',
        moduleId: 'agency',
      };
    }
    return {
      id: 'module-finance',
      sectionKey: 'modules',
      sectionLabel: 'Modules',
      eyebrow: 'Specialty Module · Finance',
      title: 'Accounts, Cashflow & Subscriptions',
      description:
        'See liquid balances, monthly income vs spending, 6-month cashflow charts, and recurring bills in one private ledger.',
      tip: 'Keeps money clarity one click away without noisy notifications.',
      interactiveHint: 'Keep or remove',
      view: 'finance',
      target: '[data-tour="module-finance"]',
      moduleId: 'finance',
    };
  });

  return [
    {
      id: 'welcome',
      sectionKey: 'welcome',
      sectionLabel: 'Welcome',
      eyebrow: 'Quick Orientation · ~30 sec',
      title: 'One calm workspace for life & focus.',
      description:
        'FORMA connects five everyday habits of thought — Thinking, Learning, Creating, Organising, and Developing — so you never have to juggle separate apps.',
      tip: 'Choose how lightweight or complete you want FORMA today. You can skip right in or try each highlighted section live.',
      view: 'command',
      centered: true,
    },
    {
      id: 'overview-today',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 1 of ${simpleMode ? '4' : '5'}`,
      title: 'Today: your calm starting point',
      description:
        'FORMA opens here every day. The Today card summarizes your daily momentum, open priority actions, and active habits at a glance.',
      tip: 'Click "Full View · Simplify" inside the top-right of this card anytime to show fewer or more widgets.',
      view: 'command',
      target: '[data-tour="hero-today"]',
    },
    {
      id: 'overview-next',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 2 of ${simpleMode ? '4' : '5'}`,
      title: 'Next Actions: act right from home',
      description:
        'Only your highest-priority actions appear here. Try typing a real task directly into the highlighted Next Actions card (or use the quick box below).',
      tip: 'You can click straight through the spotlight onto the highlighted card itself — or try it below.',
      interactiveHint: 'Add 1 task',
      view: 'command',
      target: '[data-tour="next-actions"]',
    },
    {
      id: 'overview-focus',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 3 of ${simpleMode ? '4' : '5'}`,
      title: 'Focus Studio: calm timed sessions',
      description:
        'Pair a 15, 25, 45, or 60-minute focus ring directly with your current task. Click Start right inside the spotlighted card or below to begin.',
      tip: 'Starting a short 15 or 25-minute session lowers friction when getting started feels hard.',
      interactiveHint: 'Start focus',
      view: 'command',
      target: '[data-tour="focus-studio"]',
    },
    {
      id: 'overview-habits',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 4 of ${simpleMode ? '4' : '5'}`,
      title: 'Daily Habits: one-tap check-ins',
      description:
        'Tap any habit in the highlighted list to mark today complete and grow your streak without navigating away from Overview.',
      tip: 'Small daily check-ins keep consistency visible without perfectionism.',
      interactiveHint: 'Tap 1 habit',
      view: 'command',
      target: '[data-tour="overview-habits"]',
    },
    ...(!simpleMode
      ? [
          {
            id: 'overview-radar',
            sectionKey: 'overview',
            sectionLabel: 'Overview',
            eyebrow: 'Overview · 5 of 5',
            title: '8-Domain Life Balance Radar',
            description:
              'As you organize tasks, projects, study, and routines, this radar reflects all eight domains so you notice neglected areas early.',
            tip: 'That completes Overview. Next, we’ll step right into Inbox.',
            view: 'command' as WorkspaceView,
            target: '[data-tour="life-radar"]',
          },
        ]
      : []),
    ...(!simpleMode
      ? [
          {
            id: 'inbox-capture',
            sectionKey: 'inbox',
            sectionLabel: 'Inbox',
            eyebrow: 'Inbox · Capture & Triage',
            title: 'Unload open thoughts first, sort later',
            description:
              'Drop unorganized reminders, links, or ideas into Inbox so they stop crowding your head. Later, convert any item into a Task, Project, or Vault note.',
            tip: 'Try saving one quick thought directly in Inbox or via a starter chip below.',
            interactiveHint: 'Save 1 thought',
            view: 'inbox' as WorkspaceView,
            target: '[data-tour="inbox-capture"]',
          },
        ]
      : []),
    {
      id: 'work-projects',
      sectionKey: 'work',
      sectionLabel: 'Work',
      eyebrow: 'Work · 1 of 3 · Projects',
      title: 'Projects & Quarterly Goals',
      description:
        'Work brings Projects, Tasks, and Calendar together under one roof. Projects hold multi-step outcomes, success criteria, and target quarters.',
      tip: 'Try naming one project or goal below (or click + New Project inside the card).',
      interactiveHint: 'Add 1 project',
      view: 'projects',
      target: '[data-tour="work-projects"]',
    },
    {
      id: 'work-tasks',
      sectionKey: 'work',
      sectionLabel: 'Work',
      eyebrow: 'Work · 2 of 3 · Tasks',
      title: 'Tasks, Priorities & Board View',
      description:
        'Keep every concrete next action sorted by priority (Now, High, Normal) or switch between List and Kanban Board views.',
      tip: 'Every task you add here stays synced with Overview’s Next Actions.',
      interactiveHint: 'Add 1 task',
      view: 'tasks',
      target: '[data-tour="work-tasks"]',
    },
    {
      id: 'work-calendar',
      sectionKey: 'work',
      sectionLabel: 'Work',
      eyebrow: 'Work · 3 of 3 · Calendar',
      title: 'Calendar & Time Blocking',
      description:
        'View Month, Week, Day, or Agenda layouts alongside scheduled study sessions, deadlines, and habit completions.',
      tip: 'Block one short time slot onto today to see it appear on your schedule.',
      interactiveHint: 'Schedule 1 block',
      view: 'calendar',
      target: '[data-tour="work-calendar"]',
    },
    {
      id: 'habits-matrix',
      sectionKey: 'habits',
      sectionLabel: 'Habits',
      eyebrow: simpleMode ? 'Habits · Monthly Matrix' : 'Habits · Matrix & Health',
      title: 'Rolling Habits Matrix & Cues',
      description:
        simpleMode
          ? 'Cycle days Completed → Missed → Unlogged. Blank days stay neutral rather than breaking your motivation.'
          : 'Cycle days Completed → Missed → Unlogged with clear trigger cues, plus switch to Health & Fitness for training logs.',
      tip: 'Click any cell on the highlighted matrix or create one small habit below.',
      interactiveHint: 'Log 1 habit',
      view: 'habits',
      target: '[data-tour="habit-matrix"]',
    },
    ...(!simpleMode
      ? [
          {
            id: 'vault-workspace',
            sectionKey: 'vault',
            sectionLabel: 'Vault',
            eyebrow: 'Vault · Knowledge & CRM',
            title: 'Connected Notes & Personal CRM',
            description:
              'Write Markdown folios with [[wikilinks]] and automatic backlinks, plus keep follow-up reminders in Personal CRM.',
            tip: 'Save a starter note below or click directly in the Vault list to start writing.',
            interactiveHint: 'Save 1 note',
            view: 'vault' as WorkspaceView,
            target: '[data-tour="vault-workspace"]',
          },
        ]
      : []),
    ...moduleSteps,
    {
      id: 'review-checklist',
      sectionKey: 'review',
      sectionLabel: 'Review',
      eyebrow: 'Review · Weekly Reset',
      title: 'A 5-minute Weekly Review',
      description:
        'Review summarizes your completed tasks, 7-day habit consistency, active projects, and reflection notes so every Monday starts clean.',
      tip: 'Checking off steps on the highlighted checklist autosaves cleanly to your account.',
      view: 'reset',
      target: '[data-tour="review-checklist"]',
    },
    {
      id: 'global-controls',
      sectionKey: 'controls',
      sectionLabel: 'Controls',
      eyebrow: 'Global Speed Bar',
      title: '+ Capture, ⌘K Search & Theme',
      description:
        'Always available in your top-right bar: press C anywhere to quick-capture, ⌘K to jump or search, or invert Porcelain light & Void dark.',
      tip: 'Click directly on any control in the top bar or test Search / Theme below.',
      interactiveHint: 'Try Search or Theme',
      view: 'reset',
      target: '[data-tour="top-actions"]',
    },
    {
      id: 'settings-ready',
      sectionKey: 'controls',
      sectionLabel: 'Finish',
      eyebrow: 'Settings · Always Flexible',
      title: 'You’re ready to use FORMA.',
      description:
        'Reopen the Guide anytime from the top bar to replay any individual feature spotlight, check keyboard shortcuts, or adjust modules and backups.',
      tip: 'Your data stays synced to your account and never lost when switching between Simple Focus and Full OS.',
      view: 'settings',
      target: '[data-tour="settings-experience"]',
    },
  ];
}

export function findStepIndexById(steps: OnboardingStepMeta[], stepId: string): number {
  const idx = steps.findIndex((s) => s.id === stepId);
  return idx >= 0 ? idx : 0;
}

export function findNextUncompletedStepIndex(
  steps: OnboardingStepMeta[],
  completedStepIds: string[],
  startFromIndex = 0
): number {
  const done = new Set(completedStepIds);
  for (let i = Math.max(0, startFromIndex); i < steps.length; i += 1) {
    if (!done.has(steps[i].id)) return i;
  }
  return Math.max(0, steps.length - 1);
}

export function findFeatureStepIndex(
  steps: OnboardingStepMeta[],
  featureKey: string
): number {
  const bySection = steps.findIndex((s) => s.sectionKey === featureKey);
  if (bySection >= 0) return bySection;
  const byId = steps.findIndex((s) => s.id === featureKey);
  return byId >= 0 ? byId : 0;
}
