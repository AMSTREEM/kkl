import { OptionalModuleId, UserProfileData, WorkspaceView } from '../types/os';

export type OnboardingFocusMode = 'simple' | 'full';
export type OnboardingTrack = 'essentials' | 'full';
export type StarterPresetId = 'daily' | 'student' | 'builder';

export type ConfirmedWorkspaceAction =
  | { type: 'vault_inbox_created'; id: string }
  | { type: 'vault_note_created'; id: string }
  | { type: 'task_created'; id: string }
  | { type: 'project_created'; id: string }
  | { type: 'habit_created'; id: string }
  | { type: 'habit_logged'; id: string }
  | { type: 'event_created'; id: string }
  | { type: 'focus_started'; taskId?: string | null }
  | { type: 'theme_toggled' };

export interface PerUserOnboardingState {
  focusMode: OnboardingFocusMode;
  track: OnboardingTrack;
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

export const FORMA_WELCOME_COPY =
  'FORMA is your personal environment for thinking, learning, creating, organising and developing. Start with what matters today. Discover the rest as you need it.';

export const FORMA_COMPLETION_COPY =
  "You're ready. Start with what matters. FORMA will be here as your plans develop.";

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
  track: OnboardingTrack;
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
  requiredAction?: 'capture' | 'organise' | 'focus' | 'task' | 'project' | 'event' | 'habit' | 'note' | 'inbox' | 'theme';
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
        focusMode: state.focusMode === 'full' ? 'full' : 'simple',
        track: state.track === 'full' ? 'full' : 'essentials',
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
  };
}

/**
 * Concise default ~2-minute onboarding: Welcome -> Capture -> Organise -> Focus -> Ready.
 */
export function buildEssentialTourSteps(): OnboardingStepMeta[] {
  return [
    {
      id: 'welcome',
      track: 'essentials',
      sectionKey: 'welcome',
      sectionLabel: 'Welcome',
      eyebrow: 'Welcome · ~2 min',
      title: 'Welcome to FORMA.',
      description: FORMA_WELCOME_COPY,
      tip: 'Choose a starting pace below. You can switch between Start Simple and Explore Everything anytime without losing data.',
      view: 'command',
      centered: true,
    },
    {
      id: 'essential-capture',
      track: 'essentials',
      sectionKey: 'capture',
      sectionLabel: 'Capture',
      eyebrow: 'Step 1 of 3 · Capture',
      title: 'Capture what is on your mind',
      description:
        'Start by getting one thought, idea, or reminder out of your head. Saving it creates a real entry inside your workspace Inbox.',
      tip: 'Use the Capture button in the top bar anytime (or press C). This step completes once your entry is confirmed saved.',
      interactiveHint: 'Save 1 idea',
      view: 'command',
      target: '[data-tour="capture-btn"]',
      requiredAction: 'capture',
    },
    {
      id: 'essential-organise',
      track: 'essentials',
      sectionKey: 'organise',
      sectionLabel: 'Organise',
      eyebrow: 'Step 2 of 3 · Organise',
      title: 'Turn intent into a clear next action',
      description:
        'Add one real task or project you care about today. Only what matters now sits in Next Actions on Overview.',
      tip: 'Add it directly in the highlighted Next Actions card or use the form below. It only marks complete after saving succeeds.',
      interactiveHint: 'Add 1 task or project',
      view: 'command',
      target: '[data-tour="next-actions"]',
      requiredAction: 'organise',
    },
    {
      id: 'essential-focus',
      track: 'essentials',
      sectionKey: 'focus',
      sectionLabel: 'Focus',
      eyebrow: 'Step 3 of 3 · Focus',
      title: 'Step into calm, uninterrupted focus',
      description:
        'Start a real focus timer right inside Focus Studio or pick a task you already saved to work on next.',
      tip: 'A 15-minute session is often enough to build momentum. Skip anytime if you prefer to explore first.',
      interactiveHint: 'Start a session',
      view: 'command',
      target: '[data-tour="focus-studio"]',
      requiredAction: 'focus',
    },
    {
      id: 'essential-ready',
      track: 'essentials',
      sectionKey: 'ready',
      sectionLabel: 'Ready',
      eyebrow: 'All set',
      title: "You're ready.",
      description: FORMA_COMPLETION_COPY,
      tip: 'Open Guide anytime for the optional Full OS walkthrough, feature spotlights, keyboard shortcuts, or to replay this setup.',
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
      eyebrow: simpleMode ? 'Habits · Monthly Matrix' : 'Habits · Matrix & Health',
      title: 'Rolling Habits Matrix & Cues',
      description: simpleMode
        ? 'Cycle days Completed → Missed → Unlogged. Blank days stay neutral.'
        : 'Cycle days Completed → Missed → Unlogged with trigger cues, plus switch to Health & Fitness for training logs.',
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

export function buildTourSteps(params: {
  simpleMode: boolean;
  enabledModules: OptionalModuleId[];
  track?: OnboardingTrack;
}): OnboardingStepMeta[] {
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
    case 'work-calendar':
      return action.type === 'event_created';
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
