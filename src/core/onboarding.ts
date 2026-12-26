import {
  BottleneckId,
  EnergyWindowId,
  EnvironmentConfig,
  OccupationSituationId,
  OptionalModuleId,
  UserLifeProfile,
  UserProfileData,
  WorkspaceView,
} from '../types/os';
import { isCapabilityEnabled, isOverviewSectionVisible } from './environment';
import { buildSeededTemplates, getAreaMeta } from './lifeProfile';

export type OnboardingFocusMode = 'simple' | 'full';
export type OnboardingTrack = 'essentials' | 'full';
export type StarterPresetId = 'daily' | 'student' | 'builder';

export interface OnboardingReflection {
  organisedLevel?: 'overwhelmed' | 'mixed' | 'mostly';
  ideasPlace?: 'nowhere' | 'scattered' | 'one_place';
  goalsConnected?: 'not_really' | 'somewhat' | 'yes';
  postponedFrequency?: 'often' | 'sometimes' | 'rarely';
  topFocus?: 'tasks' | 'habits' | 'ideas' | 'projects' | 'planning';
  skipped?: boolean;
}

export interface OnboardingArtifacts {
  capturedTitle?: string;
  organisedTitle?: string;
  organisedKind?: 'task' | 'project';
  plannedTitle?: string;
  focusedTitle?: string;
}

export type ConfirmedWorkspaceAction =
  | { type: 'vault_inbox_created'; id: string; title?: string }
  | { type: 'vault_note_created'; id: string; title?: string }
  | { type: 'task_created'; id: string; title?: string }
  | { type: 'project_created'; id: string; title?: string }
  | { type: 'habit_created'; id: string; title?: string }
  | { type: 'habit_logged'; id: string }
  | { type: 'event_created'; id: string; title?: string }
  | { type: 'focus_started'; taskId?: string | null; title?: string }
  | { type: 'theme_toggled' };

export interface PerUserOnboardingState {
  focusMode: OnboardingFocusMode;
  track: OnboardingTrack;
  completed: boolean;
  paused: boolean;
  currentStepId: string;
  completedStepIds: string[];
  dismissedChecklist: boolean;
  reflection?: OnboardingReflection;
}

export interface OnboardingPillar {
  id: 'thinking' | 'learning' | 'creating' | 'organising' | 'developing';
  label: string;
  summary: string;
  targetView: WorkspaceView;
  requiresFullMode?: boolean;
}

export const FORMA_WELCOME_COPY =
  'FORMA is your personal environment for thinking, learning, creating, organising and developing. Start with what matters today. Discover the rest as you need it.';

export const FORMA_REFLECTION_TRANSITION_COPY =
  "You don't have to organise everything today. Start by giving the things that matter a place.";

export const FORMA_COMPLETION_COPY =
  "You're ready. Start with what matters. FORMA will be here as your plans develop.";

export const REFLECTION_QUESTIONS: Array<{
  key: keyof Omit<OnboardingReflection, 'skipped'>;
  prompt: string;
  options: Array<{ value: string; label: string }>;
}> = [
  {
    key: 'organisedLevel',
    prompt: 'When you think about everything you need to manage, how organised do you currently feel?',
    options: [
      { value: 'overwhelmed', label: 'Carrying too much in my head' },
      { value: 'mixed', label: 'Some structure, still scattered' },
      { value: 'mostly', label: 'Mostly organised, refining' },
    ],
  },
  {
    key: 'ideasPlace',
    prompt: 'Do you have a reliable place for your ideas, responsibilities and plans?',
    options: [
      { value: 'nowhere', label: 'Mostly in my head' },
      { value: 'scattered', label: 'Split across several apps' },
      { value: 'one_place', label: 'Mostly in one system' },
    ],
  },
  {
    key: 'goalsConnected',
    prompt: 'Are the goals that matter to you connected to actual actions?',
    options: [
      { value: 'not_really', label: 'Not really yet' },
      { value: 'somewhat', label: 'A few are' },
      { value: 'yes', label: 'Usually yes' },
    ],
  },
  {
    key: 'postponedFrequency',
    prompt: 'How often do things you intended to do get forgotten or postponed?',
    options: [
      { value: 'often', label: 'More often than I want' },
      { value: 'sometimes', label: 'Every now and then' },
      { value: 'rarely', label: 'Rarely' },
    ],
  },
  {
    key: 'topFocus',
    prompt: 'What would you most like to improve about the way you manage your life?',
    options: [
      { value: 'tasks', label: 'Clear next actions' },
      { value: 'planning', label: 'Intentional scheduling' },
      { value: 'habits', label: 'Daily consistency' },
      { value: 'ideas', label: 'Keeping ideas together' },
      { value: 'projects', label: 'Finishing projects' },
    ],
  },
];

export function getReflectionGuidance(reflection?: OnboardingReflection): string | null {
  if (!reflection || reflection.skipped) return null;
  switch (reflection.topFocus) {
    case 'ideas':
      return 'We will start by giving one loose thought a reliable home, then turn it into action.';
    case 'projects':
      return 'We will move from capture straight into a concrete task or project with clear momentum.';
    case 'planning':
      return 'We will capture one item, give it direction, and place it directly onto your Calendar.';
    case 'habits':
      return 'We will start with simple daily clarity first, then show you where habits and Weekly Review live.';
    case 'tasks':
      return 'We will turn what is sitting in your head into a single clear next action.';
    default:
      break;
  }
  if (reflection.organisedLevel === 'overwhelmed' || reflection.ideasPlace === 'nowhere') {
    return 'Start Simple is a calm place to begin — one thought, one action, one focus block.';
  }
  if (reflection.organisedLevel === 'mostly' && reflection.ideasPlace === 'one_place') {
    return 'If you prefer seeing everything immediately, Explore Everything opens the full workspace right away.';
  }
  return null;
}

export const FORMA_PILLARS: OnboardingPillar[] = [
  {
    id: 'thinking',
    label: 'Thinking',
    summary: 'Unload thoughts in Inbox and develop connected ideas in the Knowledge Vault.',
    targetView: 'vault',
    requiresFullMode: true,
  },
  {
    id: 'learning',
    label: 'Learning',
    summary: 'Keep study resources, courses, and reading notes connected to real work.',
    targetView: 'student',
    requiresFullMode: true,
  },
  {
    id: 'creating',
    label: 'Creating',
    summary: 'Turn ideas into projects, quarterly goals, and focused work sessions.',
    targetView: 'projects',
  },
  {
    id: 'organising',
    label: 'Organising',
    summary: 'Bring tasks, commitments, deadlines, and calendar blocks into one schedule.',
    targetView: 'tasks',
  },
  {
    id: 'developing',
    label: 'Developing',
    summary: 'Build habits, maintain steady routines, and calibrate in Weekly Review.',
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
  track: OnboardingTrack;
  sectionKey: string;
  sectionLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  lookingAt?: string;
  whatToClick?: string;
  whyItMatters?: string;
  tip: string;
  interactiveHint?: string;
  view?: WorkspaceView;
  target?: string;
  centered?: boolean;
  moduleId?: OptionalModuleId;
  requiredAction?:
    | 'capture'
    | 'organise'
    | 'plan'
    | 'focus'
    | 'task'
    | 'project'
    | 'event'
    | 'habit'
    | 'note'
    | 'inbox'
    | 'theme';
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

export function sanitizeReflection(raw: unknown): OnboardingReflection | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: OnboardingReflection = {};
  if (obj.organisedLevel === 'overwhelmed' || obj.organisedLevel === 'mixed' || obj.organisedLevel === 'mostly') {
    out.organisedLevel = obj.organisedLevel;
  }
  if (obj.ideasPlace === 'nowhere' || obj.ideasPlace === 'scattered' || obj.ideasPlace === 'one_place') {
    out.ideasPlace = obj.ideasPlace;
  }
  if (obj.goalsConnected === 'not_really' || obj.goalsConnected === 'somewhat' || obj.goalsConnected === 'yes') {
    out.goalsConnected = obj.goalsConnected;
  }
  if (obj.postponedFrequency === 'often' || obj.postponedFrequency === 'sometimes' || obj.postponedFrequency === 'rarely') {
    out.postponedFrequency = obj.postponedFrequency;
  }
  if (
    obj.topFocus === 'tasks' ||
    obj.topFocus === 'habits' ||
    obj.topFocus === 'ideas' ||
    obj.topFocus === 'projects' ||
    obj.topFocus === 'planning'
  ) {
    out.topFocus = obj.topFocus;
  }
  if (typeof obj.skipped === 'boolean') out.skipped = obj.skipped;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function defaultPerUserOnboardingState(): PerUserOnboardingState {
  return {
    focusMode: 'simple',
    track: 'essentials',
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
      focusMode: parsed.focusMode === 'full' ? 'full' : 'simple',
      track: parsed.track === 'full' ? 'full' : 'essentials',
      completed: Boolean(parsed.completed),
      paused: Boolean(parsed.paused),
      currentStepId:
        typeof parsed.currentStepId === 'string' && parsed.currentStepId.trim()
          ? parsed.currentStepId.trim().slice(0, 64)
          : 'welcome',
      completedStepIds: sanitizeStepIdList(parsed.completedStepIds),
      dismissedChecklist: Boolean(parsed.dismissedChecklist),
      reflection: sanitizeReflection(parsed.reflection),
    };
  } catch {
    return null;
  }
}

export function writeLocalOnboardingState(uid: string, state: PerUserOnboardingState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const cleanReflection = sanitizeReflection(state.reflection);
    window.localStorage.setItem(
      getOnboardingStorageKey(uid),
      JSON.stringify({
        focusMode: state.focusMode === 'full' ? 'full' : 'simple',
        track: state.track === 'full' ? 'full' : 'essentials',
        completed: Boolean(state.completed),
        paused: Boolean(state.paused),
        currentStepId: (state.currentStepId || 'welcome').slice(0, 64),
        completedStepIds: sanitizeStepIdList(state.completedStepIds),
        dismissedChecklist: Boolean(state.dismissedChecklist),
        ...(cleanReflection ? { reflection: cleanReflection } : {}),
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
  const hasCloudCompleted = typeof profile.onboardingCompleted === 'boolean';
  const hasCloudSteps = Array.isArray(profile.onboardingCompletedSteps);

  // Cloud profile is authoritative when present so resets/replays across devices win over stale local cache.
  const completedStepIds = hasCloudSteps
    ? sanitizeStepIdList(profile.onboardingCompletedSteps)
    : sanitizeStepIdList(local?.completedStepIds ?? []);

  const focusMode: OnboardingFocusMode =
    profile.focusMode === 'simple' || profile.focusMode === 'full'
      ? profile.focusMode
      : local?.focusMode ?? 'simple';

  const completed = hasCloudCompleted
    ? Boolean(profile.onboardingCompleted)
    : Boolean(local?.completed);

  const rawStepId =
    typeof profile.onboardingStepId === 'string' && profile.onboardingStepId.trim()
      ? profile.onboardingStepId.trim()
      : local?.currentStepId || 'welcome';

  const inferredTrack: OnboardingTrack =
    local?.track === 'full' ||
    (rawStepId !== 'welcome' &&
      rawStepId !== 'reflection' &&
      !rawStepId.startsWith('essential-'))
      ? 'full'
      : 'essentials';

  return {
    focusMode,
    track: inferredTrack,
    completed,
    paused: completed ? false : Boolean(local?.paused),
    currentStepId: rawStepId,
    completedStepIds,
    dismissedChecklist: Boolean(local?.dismissedChecklist),
    reflection: sanitizeReflection(local?.reflection),
  };
}

/**
 * Default hands-on onboarding journey:
 * Welcome -> Reflection & Path -> Capture -> Organise -> Plan -> Focus -> Discover -> Ready.
 */
export function buildEssentialTourSteps(): OnboardingStepMeta[] {
  return [
    {
      id: 'welcome',
      track: 'essentials',
      sectionKey: 'welcome',
      sectionLabel: 'Welcome',
      eyebrow: 'Welcome to FORMA',
      title: 'One calm place for the life you are building.',
      description: FORMA_WELCOME_COPY,
      tip: 'This short hands-on walkthrough takes about 2–3 minutes. Pause or skip anytime.',
      view: 'command',
      centered: true,
    },
    {
      id: 'reflection',
      track: 'essentials',
      sectionKey: 'reflection',
      sectionLabel: 'Starting point',
      eyebrow: 'A brief pause · Optional',
      title: 'Where are you starting from?',
      description:
        'How many things that genuinely matter to you are still waiting for structure? Answer only what resonates — or skip straight ahead.',
      tip: FORMA_REFLECTION_TRANSITION_COPY,
      view: 'command',
      centered: true,
    },
    {
      id: 'essential-capture',
      track: 'essentials',
      sectionKey: 'capture',
      sectionLabel: 'Capture',
      eyebrow: 'Stage 1 of 5 · Capture',
      title: 'Give one thought somewhere to go',
      description:
        'Think of one thing you have been meaning to do, an idea you have been carrying, or something you do not want to forget.',
      lookingAt: 'The Capture control in your top bar and your Inbox.',
      whatToClick: 'Save one thought below, or click Capture in the top bar (set to Inbox).',
      whyItMatters: 'You stop relying on memory to hold open loops.',
      tip: 'This step advances to confirmed complete only after your entry is genuinely saved.',
      interactiveHint: 'Save 1 thought',
      view: 'command',
      target: '[data-tour="capture-btn"]',
      requiredAction: 'capture',
    },
    {
      id: 'essential-organise',
      track: 'essentials',
      sectionKey: 'organise',
      sectionLabel: 'Organise',
      eyebrow: 'Stage 2 of 5 · Organise',
      title: 'Turn that thought into direction',
      description:
        'Capturing something is the first step. Now turn it into a concrete task or project with a clear next action.',
      lookingAt: 'Your Next Actions card on Overview.',
      whatToClick: 'Choose Task or Project below and save it (or add directly in Next Actions).',
      whyItMatters: 'Tasks hold concrete next steps; Projects group outcomes that take multiple steps.',
      tip: 'Only your highest-priority next actions appear here so home stays calm.',
      interactiveHint: 'Create 1 task or project',
      view: 'command',
      target: '[data-tour="next-actions"]',
      requiredAction: 'organise',
    },
    {
      id: 'essential-plan',
      track: 'essentials',
      sectionKey: 'plan',
      sectionLabel: 'Plan',
      eyebrow: 'Stage 3 of 5 · Plan',
      title: 'Give important work a place in your time',
      description:
        'Intentions without a time slot are easy to postpone. Block a short window today on your real Calendar.',
      lookingAt: 'Your Calendar inside Work (Month, Week, Day, and Agenda views).',
      whatToClick: 'Schedule a real time block below, or use the New Event button on the Calendar.',
      whyItMatters: 'Events, deadlines, and tasks stay connected inside one schedule.',
      tip: 'You can edit or remove this block anytime right on the Calendar.',
      interactiveHint: 'Schedule 1 block',
      view: 'calendar',
      target: '[data-tour="work-calendar"]',
      requiredAction: 'plan',
    },
    {
      id: 'essential-focus',
      track: 'essentials',
      sectionKey: 'focus',
      sectionLabel: 'Focus',
      eyebrow: 'Stage 4 of 5 · Focus',
      title: 'Move from planning into calm action',
      description:
        'When everything is organised, the only question left is what deserves your attention next.',
      lookingAt: 'Focus Studio right next to Today on Overview.',
      whatToClick: 'Pick your task (optional) and press Start Focus Session.',
      whyItMatters: 'A short timed session removes friction when getting started feels hard.',
      tip: 'You can pause, reset, or adjust durations (15, 25, 45, 60 min) anytime.',
      interactiveHint: 'Start 1 focus session',
      view: 'command',
      target: '[data-tour="focus-studio"]',
      requiredAction: 'focus',
    },
    {
      id: 'essential-discover',
      track: 'essentials',
      sectionKey: 'discover',
      sectionLabel: 'Explore',
      eyebrow: 'Stage 5 of 5 · Five Pillars',
      title: 'Where everything else lives',
      description:
        'You do not need to learn every corner today. Each pillar connects back into the same workspace when you are ready.',
      tip: 'Simple Focus keeps navigation quiet while preserving full access through Explore and Settings.',
      view: 'command',
      centered: true,
    },
    {
      id: 'essential-ready',
      track: 'essentials',
      sectionKey: 'ready',
      sectionLabel: 'Ready',
      eyebrow: 'First steps complete',
      title: "You've already taken the first steps.",
      description: FORMA_COMPLETION_COPY,
      tip: 'Open Guide anytime for the optional Full OS walkthrough, feature spotlights, or keyboard shortcuts.',
      view: 'command',
      centered: true,
    },
  ];
}

/**
 * Optional deeper Full OS walkthrough kept available from Guide & Settings.
 */
export function buildFullTourSteps(params: {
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
        track: 'full',
        sectionKey: 'modules',
        sectionLabel: 'Modules',
        eyebrow: 'Optional Module · Academics',
        title: 'Courses, GPA Simulator & Exams',
        description:
          'Track credit weights, experiment with target grades before finals, and see upcoming exams right alongside your tasks.',
        tip: 'Keep it active for study terms, or hide it anytime without losing saved records.',
        interactiveHint: 'Keep or hide',
        view: 'student',
        target: '[data-tour="module-academics"]',
        moduleId: 'academics',
      };
    }
    if (mod === 'agency') {
      return {
        id: 'module-agency',
        track: 'full',
        sectionKey: 'modules',
        sectionLabel: 'Modules',
        eyebrow: 'Optional Module · Agency',
        title: 'Client Pipeline & Monthly Retainers',
        description:
          'Manage leads, active client stages, recurring retainers, and follow-up dates inside the exact same calm workflow.',
        tip: 'Toggle off cleanly in Settings if you prefer a purely personal workspace.',
        interactiveHint: 'Keep or hide',
        view: 'agency',
        target: '[data-tour="module-agency"]',
        moduleId: 'agency',
      };
    }
    return {
      id: 'module-finance',
      track: 'full',
      sectionKey: 'modules',
      sectionLabel: 'Modules',
      eyebrow: 'Optional Module · Finance',
      title: 'Accounts, Cashflow & Subscriptions',
      description:
        'See liquid balances, monthly income vs spending, 6-month cashflow charts, and recurring bills in one private ledger.',
      tip: 'Keeps money clarity one click away without noisy notifications.',
      interactiveHint: 'Keep or hide',
      view: 'finance',
      target: '[data-tour="module-finance"]',
      moduleId: 'finance',
    };
  });

  return [
    {
      id: 'welcome',
      track: 'full',
      sectionKey: 'welcome',
      sectionLabel: 'Welcome',
      eyebrow: 'Optional Full OS Walkthrough',
      title: 'Explore the complete environment.',
      description: FORMA_WELCOME_COPY,
      tip: 'This deeper walkthrough covers each workspace area. Pause or exit anytime and return whenever you like.',
      view: 'command',
      centered: true,
    },
    {
      id: 'overview-today',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 1 of ${simpleMode ? '4' : '5'}`,
      title: 'Today: your calm starting point',
      description:
        'FORMA opens here every day. The Today view summarizes your daily momentum, priority actions, and active habits at a glance.',
      tip: 'Use Simple Focus or Full OS anytime to adjust how much is shown.',
      view: 'command',
      target: '[data-tour="hero-today"]',
    },
    {
      id: 'overview-next',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 2 of ${simpleMode ? '4' : '5'}`,
      title: 'Next Actions: act right from home',
      description:
        'Only your highest-priority actions appear here. Add a real task directly inside the card or below.',
      tip: 'This step completes only once your task is confirmed saved.',
      interactiveHint: 'Add 1 task',
      view: 'command',
      target: '[data-tour="next-actions"]',
      requiredAction: 'task',
    },
    {
      id: 'overview-focus',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 3 of ${simpleMode ? '4' : '5'}`,
      title: 'Focus Studio: calm timed sessions',
      description:
        'Pair a 15, 25, 45, or 60-minute focus ring directly with your current task.',
      tip: 'Starting a short session lowers friction when getting started feels hard.',
      interactiveHint: 'Start focus',
      view: 'command',
      target: '[data-tour="focus-studio"]',
      requiredAction: 'focus',
    },
    {
      id: 'overview-habits',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Overview',
      eyebrow: `Overview · 4 of ${simpleMode ? '4' : '5'}`,
      title: 'Daily Habits: one-tap check-ins',
      description:
        'Tap any habit in the highlighted list to mark today complete without navigating away from Overview.',
      tip: 'Blank days stay neutral rather than punishing you.',
      interactiveHint: 'Log 1 habit',
      view: 'command',
      target: '[data-tour="overview-habits"]',
      requiredAction: 'habit',
    },
    ...(!simpleMode
      ? [
          {
            id: 'overview-radar',
            track: 'full' as const,
            sectionKey: 'overview',
            sectionLabel: 'Overview',
            eyebrow: 'Overview · 5 of 5',
            title: '8-Domain Life Balance Radar',
            description:
              'As you build tasks, projects, study, and routines, this view reflects balance across life domains.',
            tip: 'It stays tucked away until you have activity so Overview remains calm.',
            view: 'command' as WorkspaceView,
            target: '[data-tour="life-radar"]',
          },
          {
            id: 'inbox-capture',
            track: 'full' as const,
            sectionKey: 'inbox',
            sectionLabel: 'Inbox',
            eyebrow: 'Inbox · Capture & Triage',
            title: 'Unload thoughts first, sort later',
            description:
              'Drop reminders, links, or ideas into Inbox. Later, promote any item into a Task, Project, or Vault note.',
            tip: 'This step completes once your Inbox entry is saved.',
            interactiveHint: 'Save 1 thought',
            view: 'inbox' as WorkspaceView,
            target: '[data-tour="inbox-capture"]',
            requiredAction: 'inbox' as const,
          },
        ]
      : []),
    {
      id: 'work-projects',
      track: 'full',
      sectionKey: 'work',
      sectionLabel: 'Work',
      eyebrow: 'Work · 1 of 3 · Projects',
      title: 'Projects & Quarterly Goals',
      description:
        'Projects hold multi-step outcomes, success criteria, and target quarters linked to your tasks.',
      tip: 'Name one project or goal to see how progress tracks automatically.',
      interactiveHint: 'Add 1 project',
      view: 'projects',
      target: '[data-tour="work-projects"]',
      requiredAction: 'project',
    },
    {
      id: 'work-tasks',
      track: 'full',
      sectionKey: 'work',
      sectionLabel: 'Work',
      eyebrow: 'Work · 2 of 3 · Tasks',
      title: 'Tasks, Priorities & Board View',
      description:
        'Keep every concrete next action sorted by priority or switch between List and Kanban Board views.',
      tip: 'Every task here stays synced with Overview’s Next Actions.',
      interactiveHint: 'Add 1 task',
      view: 'tasks',
      target: '[data-tour="work-tasks"]',
      requiredAction: 'task',
    },
    {
      id: 'work-calendar',
      track: 'full',
      sectionKey: 'work',
      sectionLabel: 'Work',
      eyebrow: 'Work · 3 of 3 · Calendar',
      title: 'Calendar & Time Blocking',
      description:
        'View Month, Week, Day, or Agenda layouts alongside scheduled study sessions, deadlines, and habit logs.',
      tip: 'Block one short slot today to see it appear on your schedule.',
      interactiveHint: 'Schedule 1 block',
      view: 'calendar',
      target: '[data-tour="work-calendar"]',
      requiredAction: 'event',
    },
    {
      id: 'habits-matrix',
      track: 'full',
      sectionKey: 'habits',
      sectionLabel: 'Habits',
      eyebrow: simpleMode ? 'Habits · Monthly Matrix' : 'Habits · Matrix & Gym',
      title: 'Rolling Habits Matrix & Cues',
      description: simpleMode
        ? 'Cycle days Completed → Missed → Unlogged. Blank days stay neutral.'
        : 'Cycle days Completed → Missed → Unlogged with trigger cues, plus switch to Gym & Training for workout splits and logs.',
      tip: 'Log or create one small habit to see how consistency tracks.',
      interactiveHint: 'Log 1 habit',
      view: 'habits',
      target: '[data-tour="habit-matrix"]',
      requiredAction: 'habit',
    },
    ...(!simpleMode
      ? [
          {
            id: 'vault-workspace',
            track: 'full' as const,
            sectionKey: 'vault',
            sectionLabel: 'Vault',
            eyebrow: 'Vault · Knowledge & CRM',
            title: 'Connected Notes & Personal CRM',
            description:
              'Write Markdown folios with [[wikilinks]] and automatic backlinks, plus keep follow-up reminders in Personal CRM.',
            tip: 'Save a note to start building your linked library.',
            interactiveHint: 'Save 1 note',
            view: 'vault' as WorkspaceView,
            target: '[data-tour="vault-workspace"]',
            requiredAction: 'note' as const,
          },
        ]
      : []),
    ...moduleSteps,
    {
      id: 'review-checklist',
      track: 'full',
      sectionKey: 'review',
      sectionLabel: 'Review',
      eyebrow: 'Review · Weekly Reset',
      title: 'A 5-minute Weekly Review',
      description:
        'Review summarizes completed tasks, 7-day habit consistency, active projects, and reflection notes.',
      tip: 'Checking off steps on the checklist autosaves to your account.',
      view: 'reset',
      target: '[data-tour="review-checklist"]',
    },
    {
      id: 'global-controls',
      track: 'full',
      sectionKey: 'controls',
      sectionLabel: 'Controls',
      eyebrow: 'Global Speed Bar',
      title: 'Capture, Search & Theme',
      description:
        'Always available in the top-right bar: press C to capture, ⌘K to jump or search, or switch Light and Dark modes.',
      tip: 'Try toggling the theme right in the top bar or below.',
      interactiveHint: 'Try Theme or Search',
      view: 'reset',
      target: '[data-tour="top-actions"]',
      requiredAction: 'theme',
    },
    {
      id: 'settings-ready',
      track: 'full',
      sectionKey: 'controls',
      sectionLabel: 'Finish',
      eyebrow: 'Settings · Always Flexible',
      title: "You're ready.",
      description: FORMA_COMPLETION_COPY,
      tip: 'Reopen Guide anytime to replay Quick Start, this Full OS walkthrough, or any individual feature spotlight.',
      view: 'settings',
      target: '[data-tour="settings-experience"]',
    },
  ];
}

/**
 * Adaptive walkthrough generated strictly from the user's live EnvironmentConfig.
 * Never includes hidden Overview sections or disabled optional capabilities.
 */
export function buildAdaptiveTourSteps(config: EnvironmentConfig): OnboardingStepMeta[] {
  const steps: OnboardingStepMeta[] = [
    {
      id: 'welcome',
      track: 'full',
      sectionKey: 'welcome',
      sectionLabel: 'Overview',
      eyebrow: 'Your tailored environment',
      title: 'Built around what matters to you.',
      description:
        config.architectSummary ||
        'This short walkthrough visits only the areas active in your workspace. Skip or exit anytime.',
      tip: 'You can adjust capabilities or replay this guide anytime from Settings.',
      view: 'command',
      centered: true,
    },
    {
      id: 'overview-today',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Today',
      eyebrow: 'Overview · Anchor',
      title: 'Your daily starting point',
      description:
        'Overview keeps your day calm and oriented so you can see priorities and progress without digging through menus.',
      tip: 'Daily Summary stays pinned as your anchor.',
      view: 'command',
      target: '[data-tour="hero-today"]',
    },
  ];

  if (isOverviewSectionVisible(config, 'priorities')) {
    steps.push({
      id: 'overview-next',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Actions',
      eyebrow: 'Overview · Next Actions',
      title: 'Focus on what comes next',
      description: 'Add a task right here or mark high-priority items done directly from Overview.',
      tip: 'Every change saves cleanly to your workspace.',
      view: 'command',
      target: '[data-tour="next-actions"]',
    });
  }

  if (isOverviewSectionVisible(config, 'focus')) {
    steps.push({
      id: 'overview-focus',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Focus',
      eyebrow: 'Overview · Focus Studio',
      title: 'Calm, timed focus blocks',
      description: 'Pair a short focus session with your active task whenever starting feels heavy.',
      tip: 'Pause or adjust duration anytime.',
      view: 'command',
      target: '[data-tour="focus-studio"]',
    });
  }

  if (isCapabilityEnabled(config, 'habits') && isOverviewSectionVisible(config, 'habits')) {
    steps.push({
      id: 'overview-habits',
      track: 'full',
      sectionKey: 'habits',
      sectionLabel: 'Habits',
      eyebrow: 'Growth · Daily Habits',
      title: 'Gentle daily consistency',
      description: 'Log habits with a single tap. Missed days stay neutral and never punish you.',
      tip: 'Turn Habits off anytime without losing history.',
      view: 'command',
      target: '[data-tour="overview-habits"]',
    });
  }

  steps.push({
    id: 'work-tasks',
    track: 'full',
    sectionKey: 'work',
    sectionLabel: 'Organise',
    eyebrow: 'Organise · Tasks & Calendar',
    title: 'Keep commitments in one place',
    description: 'Plan tasks, multi-step projects, and calendar time blocks together in Organise.',
    tip: 'Switch between List and Board views freely.',
    view: 'tasks',
    target: '[data-tour="work-tasks"]',
  });

  if (isCapabilityEnabled(config, 'academics')) {
    steps.push({
      id: 'module-academics',
      track: 'full',
      sectionKey: 'modules',
      sectionLabel: 'Academics',
      eyebrow: 'Knowledge · Academics',
      title: 'Courses, GPA & exams',
      description: 'Keep credits, study loads, and upcoming exam dates beside your notes.',
      tip: 'Enabled because it is active in your personal setup.',
      view: 'student',
      target: '[data-tour="module-academics"]',
      moduleId: 'academics',
    });
  }

  if (isCapabilityEnabled(config, 'agency')) {
    steps.push({
      id: 'module-agency',
      track: 'full',
      sectionKey: 'modules',
      sectionLabel: 'Clients',
      eyebrow: 'Organise · Client Pipeline',
      title: 'Active clients & retainers',
      description: 'Track leads, discovery, and recurring work inside Organise.',
      tip: 'Hide anytime in Settings without removing records.',
      view: 'agency',
      target: '[data-tour="module-agency"]',
      moduleId: 'agency',
    });
  }

  if (isCapabilityEnabled(config, 'finance')) {
    steps.push({
      id: 'module-finance',
      track: 'full',
      sectionKey: 'modules',
      sectionLabel: 'Finance',
      eyebrow: 'Organise · Personal Finance',
      title: 'Cashflow & subscriptions',
      description: 'Review balances, monthly spending, and recurring bills privately.',
      tip: 'Hide anytime without deleting history.',
      view: 'finance',
      target: '[data-tour="module-finance"]',
      moduleId: 'finance',
    });
  }

  steps.push({
    id: 'settings-ready',
    track: 'full',
    sectionKey: 'ready',
    sectionLabel: 'Ready',
    eyebrow: 'All set',
    title: "You've seen what your environment can do.",
    description: 'Now make something of it — at your own pace. FORMA adapts whenever your week changes.',
    tip: 'Open Personalise my FORMA or Settings anytime to refine your layout.',
    view: 'command',
    centered: true,
  });

  return steps;
}

/**
 * Crisp, skippable spotlight walkthrough strictly across the user's pinned views,
 * referencing the real starter items generated from their setup answers.
 */
export function buildLifeProfileTourSteps(
  profile: UserLifeProfile,
  config?: EnvironmentConfig
): OnboardingStepMeta[] {
  const templates = buildSeededTemplates(profile);
  const firstByArea = (areaId: string) => templates.find((t) => t.lifeArea === areaId);
  const pinnedAreas =
    profile.primaryAreas.length > 0
      ? profile.primaryAreas
      : profile.selectedAreas.slice(0, 2);

  const steps: OnboardingStepMeta[] = [
    {
      id: 'welcome',
      track: 'full',
      sectionKey: 'welcome',
      sectionLabel: 'Start',
      eyebrow: 'Your personalised FORMA',
      title: 'Walk through the areas you pinned.',
      description:
        config?.architectSummary ||
        'This brief spotlight tour visits only your primary areas and the starter items we created from your answers. Skip anytime.',
      tip: 'Every other module stays one click away under All Modules.',
      view: 'command',
      centered: true,
    },
    {
      id: 'overview-today',
      track: 'full',
      sectionKey: 'overview',
      sectionLabel: 'Today',
      eyebrow: 'Overview · Your anchor',
      title: 'Start every day calmly here',
      description:
        profile.bottleneck === 'overwhelm'
          ? 'Your daily priorities are capped to 3 items at a time so Today stays calm. Expand whenever you want more.'
          : 'See your daily priorities, active rhythm check-in, and progress without digging through menus.',
      tip:
        profile.rhythm.checkInMoments.length > 0
          ? `Tuned for your ${profile.rhythm.checkInMoments.join(' & ')} rhythm.`
          : 'Adjust your layout anytime from Personalise my FORMA.',
      view: 'command',
      target: '[data-tour="hero-today"]',
    },
  ];

  const areaStepMap = (areaId: (typeof pinnedAreas)[number]): OnboardingStepMeta | null => {
    const meta = getAreaMeta(areaId);
    const seed = firstByArea(areaId);
    const itemLine = seed ? ` Starter ready: “${seed.title}”.` : '';

    switch (areaId) {
      case 'habits_health':
        return {
          id: 'pinned-habits',
          track: 'full',
          sectionKey: 'habits',
          sectionLabel: meta.shortLabel,
          eyebrow: `${meta.label} · Pinned`,
          title: seed ? `Track “${seed.title}”` : 'Gentle daily consistency',
          description: `Check off habits with one tap on the rolling matrix.${itemLine} Blank days stay neutral rather than punishing you.`,
          tip: seed?.cue ? `Cue: ${seed.cue}` : 'Add or pause habits anytime.',
          view: 'habits',
          target: '[data-tour="habit-matrix"]',
        };
      case 'work_projects':
        return {
          id: 'pinned-work',
          track: 'full',
          sectionKey: 'work',
          sectionLabel: meta.shortLabel,
          eyebrow: `${meta.label} · Pinned`,
          title: seed ? `Start with “${seed.title}”` : 'Clear next actions',
          description: `Keep concrete commitments and priorities together in one calm list.${itemLine}`,
          tip: 'Switch between List and Board views freely.',
          view: seed?.kind === 'project' ? 'projects' : 'tasks',
          target: seed?.kind === 'project' ? '[data-tour="work-projects"]' : '[data-tour="work-tasks"]',
        };
      case 'creative':
        return {
          id: 'pinned-create',
          track: 'full',
          sectionKey: 'create',
          sectionLabel: meta.shortLabel,
          eyebrow: `${meta.label} · Pinned`,
          title: seed ? `Open “${seed.title}”` : 'Your focused studio',
          description: `Shape rough sparks into finished drafts inside Create Studio.${itemLine}`,
          tip: 'Everything connects directly to your Knowledge Vault and Tasks.',
          view: 'create',
          centered: true,
        };
      case 'people_contacts':
        return {
          id: 'pinned-people',
          track: 'full',
          sectionKey: 'people',
          sectionLabel: meta.shortLabel,
          eyebrow: `${meta.label} · Pinned`,
          title: seed ? `Keep “${seed.title}” close` : 'Thoughtful follow-ups',
          description: `Store context and gentle follow-up reminders for the people who matter.${itemLine}`,
          tip: 'Edit starter cards with real names anytime.',
          view: 'contacts',
          target: '[data-tour="crm-workspace"]',
        };
      case 'reflection':
        return {
          id: 'pinned-review',
          track: 'full',
          sectionKey: 'review',
          sectionLabel: meta.shortLabel,
          eyebrow: `${meta.label} · Pinned`,
          title: seed ? `Check in: “${seed.title}”` : 'A calm reset ritual',
          description: `Step back, note what worked, and clear open loops without pressure.${itemLine}`,
          tip: 'Notes autosave as you write.',
          view: 'reset',
          target: '[data-tour="review-checklist"]',
        };
      case 'quick_capture':
        return {
          id: 'pinned-inbox',
          track: 'full',
          sectionKey: 'inbox',
          sectionLabel: meta.shortLabel,
          eyebrow: `${meta.label} · Pinned`,
          title: seed ? `Inbox ready: “${seed.title}”` : 'Unload thoughts first',
          description: `Drop notes, links, or tasks here and sort them later.${itemLine}`,
          tip: 'Press C anytime to capture from anywhere in FORMA.',
          view: 'inbox',
          target: '[data-tour="inbox-capture"]',
        };
      default:
        return null;
    }
  };

  for (const areaId of pinnedAreas) {
    const step = areaStepMap(areaId);
    if (step) steps.push(step);
  }

  steps.push({
    id: 'settings-ready',
    track: 'full',
    sectionKey: 'ready',
    sectionLabel: 'Done',
    eyebrow: 'Ready when you are',
    title: 'Your space is set up.',
    description:
      'Focus on your pinned areas first. Reopen Personalise my FORMA anytime to expand or adjust any life area.',
    tip: 'Use All Modules in the top bar whenever you want to visit another corner.',
    view: 'command',
    centered: true,
  });

  return steps;
}

export function buildTourSteps(params: {
  simpleMode: boolean;
  enabledModules: OptionalModuleId[];
  track?: OnboardingTrack;
  environmentConfig?: EnvironmentConfig;
}): OnboardingStepMeta[] {
  if (
    params.environmentConfig?.userLifeProfile &&
    params.environmentConfig.userLifeProfile.selectedAreas.length > 0 &&
    params.track === 'full'
  ) {
    return buildLifeProfileTourSteps(
      params.environmentConfig.userLifeProfile,
      params.environmentConfig
    );
  }
  if (params.environmentConfig && params.track === 'full') {
    return buildAdaptiveTourSteps(params.environmentConfig);
  }
  if (params.track === 'full') {
    return buildFullTourSteps({
      simpleMode: params.simpleMode,
      enabledModules: params.enabledModules,
    });
  }
  return buildEssentialTourSteps();
}

/**
 * Pure completion mapper: determines which active onboarding step (if any)
 * is genuinely satisfied by a confirmed persisted workspace action.
 */
export function doesActionCompleteStep(
  stepId: string | null | undefined,
  action: ConfirmedWorkspaceAction
): boolean {
  if (!stepId) return false;
  switch (stepId) {
    case 'essential-capture':
      return action.type === 'vault_inbox_created' || action.type === 'vault_note_created';
    case 'essential-organise':
      return action.type === 'task_created' || action.type === 'project_created';
    case 'essential-plan':
    case 'work-calendar':
      return action.type === 'event_created';
    case 'essential-focus':
    case 'overview-focus':
      return action.type === 'focus_started';
    case 'overview-next':
    case 'work-tasks':
      return action.type === 'task_created';
    case 'overview-habits':
      return action.type === 'habit_logged' || action.type === 'habit_created';
    case 'inbox-capture':
      return action.type === 'vault_inbox_created';
    case 'work-projects':
      return action.type === 'project_created';
    case 'habits-matrix':
      return action.type === 'habit_created' || action.type === 'habit_logged';
    case 'vault-workspace':
      return action.type === 'vault_note_created';
    case 'global-controls':
      return action.type === 'theme_toggled';
    default:
      return false;
  }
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
  const byId = steps.findIndex((s) => s.id === featureKey);
  if (byId >= 0) return byId;
  const bySection = steps.findIndex((s) => s.sectionKey === featureKey);
  return bySection >= 0 ? bySection : 0;
}

export function getFocusSessionsStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `forma_focus_sessions_v2:${safe}`;
}

export function getArchitectOpeningPrompt(config?: Pick<EnvironmentConfig, 'architectCompleted'>): string {
  if (config?.architectCompleted) {
    return 'What feels different in your week right now, or what would you like your FORMA workspace to emphasise?';
  }
  return 'What does a normal week look like for you right now, and what feels hardest to keep in one calm place?';
}

export type QuickSetupAreaCardId =
  | 'work_goals'
  | 'daily_habits'
  | 'health_energy'
  | 'notes_inbox'
  | 'crm_clients'
  | 'create_ideas';

export interface QuickSetupAreaOption {
  id: QuickSetupAreaCardId;
  label: string;
  lifeArea: UserLifeProfile['selectedAreas'][number];
  capability?: 'habits' | 'health' | 'contacts';
}

export const QUICK_SETUP_AREA_OPTIONS: QuickSetupAreaOption[] = [
  { id: 'work_goals', label: 'Shipping & Deep Work', lifeArea: 'work_projects' },
  { id: 'daily_habits', label: 'Daily Habits', lifeArea: 'habits_health', capability: 'habits' },
  { id: 'health_energy', label: 'Gym & Training', lifeArea: 'habits_health', capability: 'health' },
  { id: 'notes_inbox', label: 'Notes & Inbox', lifeArea: 'quick_capture' },
  { id: 'crm_clients', label: 'Founders & Network', lifeArea: 'people_contacts', capability: 'contacts' },
  { id: 'create_ideas', label: 'Build Log & Drafts', lifeArea: 'creative' },
];

export const FOCUS_SUGGESTION_CHIPS: string[] = [
  'Ship my v1 product launch',
  'Land 2 new retainer clients',
  'Protect 2h deep build mornings',
  'Publish weekly build log & outreach',
];

export interface TinyHabitOption {
  id: string;
  label: string;
  cue: string;
}

export const TINY_HABIT_OPTIONS: TinyHabitOption[] = [
  { id: 'water', label: 'Drink one glass of water', cue: 'Right after waking up' },
  { id: 'stretch', label: '2-minute stretch', cue: 'Before sitting down to work' },
  { id: 'write', label: 'Write one line', cue: 'Morning quiet minute' },
  { id: 'walk', label: '5-minute walk', cue: 'Right after lunch' },
  { id: 'inbox', label: 'Clear one inbox item', cue: 'End of your workday' },
  { id: 'read', label: 'Read two pages', cue: 'Before going to sleep' },
];

export type BuilderIdentityTier = 'aspiring_builder' | 'active_builder' | 'self_improver';
export type DailyTimeBudgetId = '30m' | '90m' | '3h_plus';

export const BUILDER_IDENTITY_OPTIONS: Array<{
  id: BuilderIdentityTier;
  label: string;
  description: string;
  defaultOccupation: OccupationSituationId;
  defaultAreas: QuickSetupAreaCardId[];
}> = [
  {
    id: 'aspiring_builder',
    label: 'Aspiring Builder',
    description: 'Starting a business, product, or project — building real discipline and execution.',
    defaultOccupation: 'side_builder',
    defaultAreas: ['work_goals', 'daily_habits', 'create_ideas'],
  },
  {
    id: 'active_builder',
    label: 'Solopreneur & Freelancer',
    description: 'Already working for yourself — juggling clients, projects, income, and life.',
    defaultOccupation: 'entrepreneur',
    defaultAreas: ['work_goals', 'crm_clients', 'daily_habits'],
  },
  {
    id: 'self_improver',
    label: 'Personal & Study Mode',
    description: 'Optional discipline, gym splits, habits, and optional study tracking.',
    defaultOccupation: 'professional',
    defaultAreas: ['daily_habits', 'health_energy', 'work_goals'],
  },
];

export const DAILY_TIME_BUDGET_OPTIONS: Array<{
  id: DailyTimeBudgetId;
  label: string;
  hint: string;
  taskCap: number;
  blockMinutes: number;
}> = [
  { id: '30m', label: '30 min', hint: '1 non-negotiable today', taskCap: 1, blockMinutes: 30 },
  { id: '90m', label: '90 min', hint: '2 focused tasks + 45m sprint', taskCap: 2, blockMinutes: 45 },
  { id: '3h_plus', label: '3h+', hint: '5 priorities + 60m deep block', taskCap: 5, blockMinutes: 60 },
];

export const ONBOARDING_OBSTACLE_OPTIONS: Array<{
  id: BottleneckId;
  label: string;
  description: string;
}> = [
  {
    id: 'forgetting',
    label: 'Ideas stuck in drafts',
    description: 'Big ambition, scattered notes, and not enough shipped milestones.',
  },
  {
    id: 'low_energy',
    label: 'Restarting from zero',
    description: 'Strong streaks collapse once client crunches or heavy weeks hit.',
  },
  {
    id: 'overwhelm',
    label: 'Overwhelmed by long lists',
    description: 'Opening 4 apps and 30 tasks kills momentum before you start.',
  },
  {
    id: 'shifting_schedule',
    label: 'Work colliding with health',
    description: 'Deadlines keep swallowing gym splits, sleep, and personal growth.',
  },
];

export function buildLifeProfileFromQuickSetup(
  selectedCardIds: QuickSetupAreaCardId[],
  existing?: UserLifeProfile,
  occupation?: OccupationSituationId,
  options?: {
    energyWindow?: EnergyWindowId;
    bottleneck?: BottleneckId;
    identityTier?: BuilderIdentityTier;
    identityTiers?: BuilderIdentityTier[];
    dailyBudget?: DailyTimeBudgetId;
  }
): {
  userLifeProfile: UserLifeProfile;
  enabledCapabilities: EnvironmentConfig['enabledCapabilities'];
  pace: 'simple' | 'full';
} {
  const safeCards: QuickSetupAreaCardId[] =
    selectedCardIds.length > 0 ? selectedCardIds : ['work_goals', 'daily_habits'];

  const areaSet = new Set<UserLifeProfile['selectedAreas'][number]>();
  const primaryAreas: UserLifeProfile['primaryAreas'] = [];
  const capSet = new Set<EnvironmentConfig['enabledCapabilities'][number]>();

  for (const cardId of safeCards) {
    const opt = QUICK_SETUP_AREA_OPTIONS.find((item) => item.id === cardId);
    if (!opt) continue;
    areaSet.add(opt.lifeArea);
    if (!primaryAreas.includes(opt.lifeArea) && primaryAreas.length < 3) {
      primaryAreas.push(opt.lifeArea);
    }
    if (opt.capability) capSet.add(opt.capability);
  }

  // Always keep habits available if user selected Health & Energy so Today's habit loop works smoothly
  if (capSet.has('health')) capSet.add('habits');

  const tiers: BuilderIdentityTier[] = Array.from(
    new Set([
      ...(options?.identityTiers ?? []),
      ...(options?.identityTier ? [options.identityTier] : []),
    ])
  );
  const primaryTier =
    tiers.includes('active_builder')
      ? 'active_builder'
      : tiers.includes('aspiring_builder')
      ? 'aspiring_builder'
      : tiers[0];

  const resolvedOccupation =
    occupation ??
    (primaryTier
      ? BUILDER_IDENTITY_OPTIONS.find((o) => o.id === primaryTier)?.defaultOccupation
      : undefined) ??
    existing?.occupation;

  for (const tier of tiers) {
    if (tier === 'active_builder') {
      capSet.add('agency');
      capSet.add('contacts');
      capSet.add('habits');
    } else if (tier === 'self_improver') {
      capSet.add('habits');
      capSet.add('health');
    } else if (tier === 'aspiring_builder') {
      capSet.add('habits');
    }
  }

  if (resolvedOccupation === 'entrepreneur' || resolvedOccupation === 'freelancer') {
    capSet.add('agency');
  } else if (resolvedOccupation === 'side_builder') {
    capSet.add('finance');
  } else if (resolvedOccupation === 'student') {
    capSet.add('academics');
  }

  const resolvedEnergyWindow: EnergyWindowId =
    options?.energyWindow ?? existing?.rhythm?.energyWindow ?? 'early_morning';
  const resolvedBottleneck: BottleneckId =
    options?.bottleneck ?? existing?.bottleneck ?? 'overwhelm';
  const existingCheckIns = existing?.rhythm?.checkInMoments ?? [];

  const pace: 'simple' | 'full' =
    tiers.includes('active_builder') || options?.dailyBudget === '3h_plus' ? 'full' : 'simple';

  const userLifeProfile: UserLifeProfile = {
    ...(resolvedOccupation ? { occupation: resolvedOccupation } : {}),
    selectedAreas: Array.from(areaSet),
    primaryAreas: primaryAreas.slice(0, 3),
    focusTags: existing?.focusTags ?? [],
    areaConfigs: existing?.areaConfigs ?? {},
    bottleneck: resolvedBottleneck,
    rhythm: {
      energyWindow: resolvedEnergyWindow,
      checkInMoments: existingCheckIns.length > 0 ? existingCheckIns : ['morning'],
    },
    seededTemplates: existing?.seededTemplates ?? [],
    updatedAt: new Date().toISOString(),
  };

  return {
    userLifeProfile,
    enabledCapabilities: Array.from(capSet),
    pace,
  };
}

export interface PersonalizedLaunchSeed {
  project: {
    title: string;
    purpose: string;
    successCriteria: string;
    domain: 'life' | 'agency' | 'student';
    quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    actionSteps: string[];
    dueDate: string;
  };
  tasks: Array<{
    title: string;
    priority: 'now' | 'high' | 'normal';
    domain: 'life' | 'agency' | 'student';
    dueDate: string;
  }>;
  focusBlock: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    domain: 'life' | 'agency' | 'student';
  };
}

export function buildPersonalizedLaunchSeed(params: {
  focusGoal: string;
  identityTier?: BuilderIdentityTier;
  identityTiers?: BuilderIdentityTier[];
  dailyBudget?: DailyTimeBudgetId;
  energyWindow?: EnergyWindowId;
  todayIso: string;
}): PersonalizedLaunchSeed | null {
  const cleanGoal = params.focusGoal.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!cleanGoal) return null;

  const tiers = new Set([
    ...(params.identityTiers ?? []),
    ...(params.identityTier ? [params.identityTier] : []),
  ]);
  const domain: 'life' | 'agency' | 'student' =
    tiers.has('active_builder') ? 'agency' : 'life';
  const budgetMeta =
    DAILY_TIME_BUDGET_OPTIONS.find((b) => b.id === params.dailyBudget) ??
    DAILY_TIME_BUDGET_OPTIONS[1];

  const month = Number(params.todayIso.slice(5, 7)) || 1;
  const quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' =
    month <= 3 ? 'Q1' : month <= 6 ? 'Q2' : month <= 9 ? 'Q3' : 'Q4';

  const startTime =
    params.energyWindow === 'afternoon'
      ? '13:30'
      : params.energyWindow === 'late_night'
      ? '20:30'
      : '08:30';
  const [sh, sm] = startTime.split(':').map(Number);
  const endTotal = sh * 60 + sm + budgetMeta.blockMinutes;
  const endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;

  const [y, m, d] = params.todayIso.split('-').map(Number);
  const dueDt = new Date(y || 2026, (m || 1) - 1, (d || 1) + 14);
  const dueDate = `${dueDt.getFullYear()}-${String(dueDt.getMonth() + 1).padStart(2, '0')}-${String(dueDt.getDate()).padStart(2, '0')}`;

  const allTasks: PersonalizedLaunchSeed['tasks'] = [
    {
      title: cleanGoal,
      priority: 'now',
      domain,
      dueDate: params.todayIso,
    },
    {
      title: `Define first shippable milestone for ${cleanGoal}`,
      priority: 'high',
      domain,
      dueDate: params.todayIso,
    },
    {
      title: `Lock 1 outreach or distribution step for ${cleanGoal}`,
      priority: 'high',
      domain,
      dueDate: params.todayIso,
    },
    {
      title: `Clear top bottleneck blocking ${cleanGoal}`,
      priority: 'normal',
      domain,
      dueDate: params.todayIso,
    },
    {
      title: `Log 5-minute progress note on ${cleanGoal}`,
      priority: 'normal',
      domain,
      dueDate: params.todayIso,
    },
  ];

  return {
    project: {
      title: cleanGoal,
      purpose: `Primary 30-day focus configured during workspace setup.`,
      successCriteria: 'First milestone shipped cleanly.',
      domain,
      quarter,
      actionSteps: [
        `Define clear finish line for ${cleanGoal}`,
        `Complete first deep work sprint`,
        `Ship milestone & log distribution follow-up`,
        `Review progress in Weekly Review`,
      ],
      dueDate,
    },
    tasks: allTasks.slice(0, budgetMeta.taskCap),
    focusBlock: {
      title: `Focus: ${cleanGoal}`,
      date: params.todayIso,
      startTime,
      endTime,
      domain,
    },
  };
}

export const VIEW_INLINE_TIPS: Partial<Record<WorkspaceView, string>> = {
  tasks: 'Pick one priority first — everything else can wait its turn.',
  projects: 'Keep projects to clear outcomes; small steps live in Tasks.',
  calendar: 'Protect calm time blocks for what matters most.',
  habits: 'Tap once to check in. Blank days stay neutral and guilt-free.',
  health: 'Log today’s session in one tap — rest days protect your momentum.',
  inbox: 'Unload thoughts here first. Sort them whenever you are ready.',
  vault: 'Connect notes with [[links]] to keep ideas easy to revisit.',
  contacts: 'Keep light follow-up notes for the people who matter.',
  create: 'Shape rough sparks into drafts without switching tabs.',
  reset: 'Step back once a week to review progress and reset calmly.',
  settings: 'Toggle modules anytime — hiding never deletes saved records.',
  student: 'Track courses and target grades without cluttering Today.',
  agency: 'Keep active clients, stages, and follow-ups calm and clear.',
  finance: 'Review balances and cashflow privately in one ledger.',
};

const VIEW_TIPS_STORAGE_PREFIX = 'forma_view_tips_v1:';

export function getViewTipsStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${VIEW_TIPS_STORAGE_PREFIX}${safe}`;
}

export function readDismissedViewTips(uid: string): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getViewTipsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeStepIdList(parsed);
  } catch {
    return [];
  }
}

export function dismissViewTip(uid: string, view: WorkspaceView): string[] {
  const current = readDismissedViewTips(uid);
  if (current.includes(view)) return current;
  const next = sanitizeStepIdList([...current, view]);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(getViewTipsStorageKey(uid), JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

