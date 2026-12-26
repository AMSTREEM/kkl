import {
  BottleneckId,
  CapabilityId,
  CheckInMomentId,
  EnergyWindowId,
  EnvironmentConfig,
  FocusTagId,
  LifeAreaConfigs,
  LifeAreaId,
  OccupationSituationId,
  OverviewSectionId,
  PrimaryDestination,
  SeededTemplateItem,
  UserLifeProfile,
  WorkspaceTrackId,
  WorkspaceView,
} from '../types/os';

export interface LifeAreaMeta {
  id: LifeAreaId;
  label: string;
  shortLabel: string;
  description: string;
  defaultView: WorkspaceView;
  destination: PrimaryDestination;
  views: WorkspaceView[];
  capabilities: CapabilityId[];
}

export const LIFE_AREA_CATALOG: LifeAreaMeta[] = [
  {
    id: 'habits_health',
    label: 'Habits & Gym',
    shortLabel: 'Habits',
    description: 'Daily routines, gym splits, recovery, and steady consistency.',
    defaultView: 'habits',
    destination: 'growth',
    views: ['habits', 'health'],
    capabilities: ['habits', 'health'],
  },
  {
    id: 'work_projects',
    label: 'Work & Projects',
    shortLabel: 'Work',
    description: 'Tasks, active projects, deadlines, and calendar time blocks.',
    defaultView: 'tasks',
    destination: 'organise',
    views: ['tasks', 'projects', 'calendar'],
    capabilities: [],
  },
  {
    id: 'creative',
    label: 'Creative Output',
    shortLabel: 'Create',
    description: 'Drafts, ideas, writing, design, and shipping finished work.',
    defaultView: 'create',
    destination: 'create',
    views: ['create'],
    capabilities: [],
  },
  {
    id: 'people_contacts',
    label: 'People & Contacts',
    shortLabel: 'People',
    description: 'Clients, collaborators, founders, mentors, and thoughtful follow-ups.',
    defaultView: 'contacts',
    destination: 'knowledge',
    views: ['contacts', 'vault'],
    capabilities: ['contacts'],
  },
  {
    id: 'reflection',
    label: 'Reflection & Reviews',
    shortLabel: 'Review',
    description: 'Quick daily check-ins, calm weekly resets, and clear perspective.',
    defaultView: 'reset',
    destination: 'growth',
    views: ['reset'],
    capabilities: [],
  },
  {
    id: 'quick_capture',
    label: 'Quick Capture',
    shortLabel: 'Inbox',
    description: 'One trusted inbox for fast notes, links, ideas, and tasks on the go.',
    defaultView: 'inbox',
    destination: 'knowledge',
    views: ['inbox', 'vault'],
    capabilities: [],
  },
];

export interface FocusTagMeta {
  id: FocusTagId;
  label: string;
  description: string;
  followUpQuestion: string;
  followUpOptions: Array<{ value: string; label: string }>;
}

export const FOCUS_TAG_CATALOG: FocusTagMeta[] = [
  {
    id: 'faith',
    label: 'Faith & spiritual routine',
    description: 'Prayer, scripture, reflection, or grounding daily rhythms.',
    followUpQuestion: 'What anchors your faith or spiritual routine best?',
    followUpOptions: [
      { value: 'morning_prayer', label: 'Morning prayer & reading' },
      { value: 'evening_gratitude', label: 'Evening gratitude & quiet reflection' },
      { value: 'weekly_gathering', label: 'Weekly study or gathering prep' },
    ],
  },
  {
    id: 'study',
    label: 'Study & learning',
    description: 'Courses, exams, reading notes, and active learning blocks.',
    followUpQuestion: 'What matters most in your study rhythm?',
    followUpOptions: [
      { value: 'courses_exams', label: 'Courses, deadlines & exams' },
      { value: 'self_study', label: 'Self-paced reading & skill building' },
      { value: 'research_notes', label: 'Connected notes & research' },
    ],
  },
  {
    id: 'finances',
    label: 'Personal finances',
    description: 'Balances, monthly cashflow, savings, and recurring bills.',
    followUpQuestion: 'Which finance view helps you breathe easiest?',
    followUpOptions: [
      { value: 'monthly_budget', label: 'Monthly income vs spending' },
      { value: 'subscriptions', label: 'Tracking recurring bills & renewals' },
      { value: 'savings_goal', label: 'Building a savings or runway buffer' },
    ],
  },
  {
    id: 'family',
    label: 'Family & community',
    description: 'Shared routines, loved ones, and staying present with people.',
    followUpQuestion: 'How would you like FORMA to support family & community?',
    followUpOptions: [
      { value: 'check_ins', label: 'Gentle check-in reminders' },
      { value: 'shared_dates', label: 'Key dates & gatherings' },
      { value: 'present_time', label: 'Protecting distraction-free evenings' },
    ],
  },
];

export const PRIMARY_FOCUS_TAG_CATALOG: FocusTagMeta[] = FOCUS_TAG_CATALOG.filter(
  (tag) => tag.id === 'study' || tag.id === 'finances'
);

export const OPTIONAL_LIFE_FOCUS_TAGS: FocusTagMeta[] = FOCUS_TAG_CATALOG.filter(
  (tag) => tag.id === 'faith' || tag.id === 'family'
);

export interface OptionMeta<T extends string> {
  id: T;
  label: string;
  description: string;
}

export const OCCUPATION_OPTIONS: OptionMeta<OccupationSituationId>[] = [
  {
    id: 'entrepreneur',
    label: 'Founder / Entrepreneur',
    description: 'Building a business, startup, or venture.',
  },
  {
    id: 'freelancer',
    label: 'Freelancer / Consultant',
    description: 'Managing clients, deliverables, and independent income.',
  },
  {
    id: 'professional',
    label: 'Discipline & Career Builder',
    description: 'Compounding output, gym consistency, and career momentum.',
  },
  {
    id: 'side_builder',
    label: 'Aspiring / Side Builder',
    description: 'Turning ambitious ideas into tangible shipped projects.',
  },
  {
    id: 'student',
    label: 'Ambitious Student',
    description: 'Balancing coursework, exams, and personal growth.',
  },
];

export const BOTTLENECK_OPTIONS: OptionMeta<BottleneckId>[] = [
  {
    id: 'forgetting',
    label: 'Forgetting',
    description: 'Good intentions slip past because nothing prompts me at the right moment.',
  },
  {
    id: 'overwhelm',
    label: 'Overwhelm from long lists',
    description: 'Too many visible items drain momentum before I even begin.',
  },
  {
    id: 'shifting_schedule',
    label: 'Shifting schedule',
    description: 'Days rarely go as planned, so rigid systems fall apart fast.',
  },
  {
    id: 'low_energy',
    label: 'Low energy / motivation',
    description: 'Starting feels heavy when tasks look too big for how I feel.',
  },
];

export const CHECK_IN_OPTIONS: OptionMeta<CheckInMomentId>[] = [
  {
    id: 'morning',
    label: 'Morning plan',
    description: 'Set 1–3 clear priorities before the day gets noisy.',
  },
  {
    id: 'midday',
    label: 'Midday reset',
    description: 'Pause briefly, drop friction, and adjust the afternoon.',
  },
  {
    id: 'evening',
    label: 'Evening review',
    description: 'Close loops gently and leave tomorrow lighter.',
  },
];

export const ENERGY_WINDOW_OPTIONS: OptionMeta<EnergyWindowId>[] = [
  {
    id: 'early_morning',
    label: 'Early morning',
    description: 'Clearest thinking right as the day begins.',
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    description: 'Steady focus once the morning warms up.',
  },
  {
    id: 'late_night',
    label: 'Late night',
    description: 'Quiet evening hours bring my best work.',
  },
];

export interface ModuleDirectoryItem {
  view: WorkspaceView;
  label: string;
  group: 'Core' | 'Organise' | 'Knowledge' | 'Create' | 'Growth';
  description: string;
  capability?: CapabilityId;
}

export const ALL_MODULES_CATALOG: ModuleDirectoryItem[] = [
  { view: 'command', label: 'Overview', group: 'Core', description: 'Your daily command centre' },
  { view: 'tasks', label: 'Tasks', group: 'Organise', description: 'Priorities, list & board' },
  { view: 'projects', label: 'Projects', group: 'Organise', description: 'Goals & multi-step outcomes' },
  { view: 'calendar', label: 'Calendar', group: 'Organise', description: 'Events & focus blocks' },
  { view: 'agency', label: 'Clients', group: 'Organise', description: 'Leads & retainers', capability: 'agency' },
  { view: 'finance', label: 'Finance', group: 'Organise', description: 'Accounts & cashflow', capability: 'finance' },
  { view: 'vault', label: 'Knowledge Vault', group: 'Knowledge', description: 'Connected notes & links' },
  { view: 'inbox', label: 'Inbox', group: 'Knowledge', description: 'Quick capture & triage' },
  { view: 'contacts', label: 'People', group: 'Knowledge', description: 'Relationships & follow-ups', capability: 'contacts' },
  { view: 'student', label: 'Academics', group: 'Knowledge', description: 'Courses, GPA & exams', capability: 'academics' },
  { view: 'create', label: 'Create Studio', group: 'Create', description: 'Drafts & creative output' },
  { view: 'habits', label: 'Habits', group: 'Growth', description: 'Rolling habit matrix', capability: 'habits' },
  { view: 'health', label: 'Gym', group: 'Growth', description: 'Workout splits & training logs', capability: 'health' },
  { view: 'reset', label: 'Weekly Review', group: 'Growth', description: 'Calm weekly reset' },
  { view: 'settings', label: 'Settings', group: 'Core', description: 'Modules, theme & data' },
];

export const ALL_LIFE_AREA_IDS: LifeAreaId[] = LIFE_AREA_CATALOG.map((a) => a.id);
export const ALL_FOCUS_TAG_IDS: FocusTagId[] = FOCUS_TAG_CATALOG.map((t) => t.id);

export const HABITS_FIRST_OPTIONS = [
  { id: 'sleep', label: 'Sleep' },
  { id: 'movement', label: 'Movement' },
  { id: 'prayer_mindfulness', label: 'Prayer / mindfulness' },
  { id: 'hydration', label: 'Hydration' },
];

export const PRIMARY_HABITS_FIRST_OPTIONS = HABITS_FIRST_OPTIONS.filter(
  (o) => o.id !== 'prayer_mindfulness'
);

export const PEOPLE_FOCUS_OPTIONS = [
  { id: 'clients', label: 'Clients' },
  { id: 'collaborators_mentors', label: 'Collaborators / mentors' },
  { id: 'family_community', label: 'Family / community check-ins' },
];

export const PRIMARY_PEOPLE_FOCUS_OPTIONS = PEOPLE_FOCUS_OPTIONS.filter(
  (o) => o.id !== 'family_community'
);

export type BranchingQuestionKind = 'multi' | 'single';

export interface BranchingQuestion {
  id: string;
  sourceType: 'area' | 'tag';
  sourceId: LifeAreaId | FocusTagId;
  areaLabel: string;
  prompt: string;
  helper?: string;
  kind: BranchingQuestionKind;
  options: Array<{ value: string; label: string }>;
  customPlaceholder?: string;
  field: keyof LifeAreaConfigs;
  customField?: keyof LifeAreaConfigs;
  secondaryField?: {
    field: keyof LifeAreaConfigs;
    prompt: string;
    options: Array<{ value: string; label: string }>;
  };
}

export function defaultUserLifeProfile(): UserLifeProfile {
  return {
    selectedAreas: [],
    primaryAreas: [],
    focusTags: [],
    areaConfigs: {},
    rhythm: {
      checkInMoments: [],
    },
    seededTemplates: [],
    updatedAt: new Date().toISOString(),
  };
}

function cleanShortStr(value: unknown, maxLen = 140): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : undefined;
}

function cleanEnumArray<T extends string>(raw: unknown, allowed: readonly T[], maxItems = 8): T[] {
  if (!Array.isArray(raw)) return [];
  const allowSet = new Set<string>(allowed);
  const out: T[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    if (!allowSet.has(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item as T);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeUserLifeProfile(raw: unknown): UserLifeProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;

  const workspaceTrack: WorkspaceTrackId | undefined =
    obj.workspaceTrack === 'aspiring_builder' || obj.workspaceTrack === 'solopreneur'
      ? obj.workspaceTrack
      : undefined;

  const occupation: OccupationSituationId | undefined =
    obj.occupation === 'entrepreneur' ||
    obj.occupation === 'freelancer' ||
    obj.occupation === 'professional' ||
    obj.occupation === 'side_builder' ||
    obj.occupation === 'student'
      ? obj.occupation
      : undefined;

  const selectedAreas = cleanEnumArray<LifeAreaId>(obj.selectedAreas, ALL_LIFE_AREA_IDS, 6);
  const primaryRaw = cleanEnumArray<LifeAreaId>(obj.primaryAreas, ALL_LIFE_AREA_IDS, 2);
  const primaryAreas = primaryRaw.filter((id) => selectedAreas.includes(id)).slice(0, 2);
  const focusTags = cleanEnumArray<FocusTagId>(obj.focusTags, ALL_FOCUS_TAG_IDS, 4);

  const rawCfg = obj.areaConfigs && typeof obj.areaConfigs === 'object'
    ? (obj.areaConfigs as Record<string, unknown>)
    : {};
  const areaConfigs: LifeAreaConfigs = {};

  const habitsFirst = cleanEnumArray(
    rawCfg.habitsFirst,
    ['sleep', 'movement', 'prayer_mindfulness', 'hydration'],
    4
  );
  if (habitsFirst.length > 0) areaConfigs.habitsFirst = habitsFirst;
  if (rawCfg.dailyHabitCount === '1_3' || rawCfg.dailyHabitCount === '4_plus') {
    areaConfigs.dailyHabitCount = rawCfg.dailyHabitCount;
  }
  const habitsCustom = cleanShortStr(rawCfg.habitsCustom, 100);
  if (habitsCustom) areaConfigs.habitsCustom = habitsCustom;

  if (
    rawCfg.workStyle === 'solo_focus' ||
    rawCfg.workStyle === 'client_deliverables' ||
    rawCfg.workStyle === 'long_term_milestones'
  ) {
    areaConfigs.workStyle = rawCfg.workStyle;
  }
  if (rawCfg.workProjectLoad === '1_2' || rawCfg.workProjectLoad === '3_5' || rawCfg.workProjectLoad === '6_plus') {
    areaConfigs.workProjectLoad = rawCfg.workProjectLoad;
  }
  const workCustom = cleanShortStr(rawCfg.workCustom, 100);
  if (workCustom) areaConfigs.workCustom = workCustom;

  if (
    rawCfg.creativeMedium === 'writing' ||
    rawCfg.creativeMedium === 'design_video' ||
    rawCfg.creativeMedium === 'code' ||
    rawCfg.creativeMedium === 'idea_vault'
  ) {
    areaConfigs.creativeMedium = rawCfg.creativeMedium;
  }
  if (
    rawCfg.creativeCadence === 'daily' ||
    rawCfg.creativeCadence === 'weekly' ||
    rawCfg.creativeCadence === 'when_inspired'
  ) {
    areaConfigs.creativeCadence = rawCfg.creativeCadence;
  }
  const creativeCustom = cleanShortStr(rawCfg.creativeCustom, 100);
  if (creativeCustom) areaConfigs.creativeCustom = creativeCustom;

  const peopleFocus = cleanEnumArray(
    rawCfg.peopleFocus,
    ['clients', 'collaborators_mentors', 'family_community'],
    3
  );
  if (peopleFocus.length > 0) areaConfigs.peopleFocus = peopleFocus;
  const peopleCustom = cleanShortStr(rawCfg.peopleCustom, 100);
  if (peopleCustom) areaConfigs.peopleCustom = peopleCustom;

  if (rawCfg.reflectionDepth === 'quick_2min' || rawCfg.reflectionDepth === 'deep_weekly') {
    areaConfigs.reflectionDepth = rawCfg.reflectionDepth;
  }
  const reflectionCustom = cleanShortStr(rawCfg.reflectionCustom, 100);
  if (reflectionCustom) areaConfigs.reflectionCustom = reflectionCustom;

  if (
    rawCfg.captureHabit === 'voice_text' ||
    rawCfg.captureHabit === 'links_ideas' ||
    rawCfg.captureHabit === 'tasks_on_go'
  ) {
    areaConfigs.captureHabit = rawCfg.captureHabit;
  }
  const captureCustom = cleanShortStr(rawCfg.captureCustom, 100);
  if (captureCustom) areaConfigs.captureCustom = captureCustom;

  const faithPractice = cleanShortStr(rawCfg.faithPractice, 80);
  if (faithPractice) areaConfigs.faithPractice = faithPractice;
  const studyFocus = cleanShortStr(rawCfg.studyFocus, 80);
  if (studyFocus) areaConfigs.studyFocus = studyFocus;
  const financesFocus = cleanShortStr(rawCfg.financesFocus, 80);
  if (financesFocus) areaConfigs.financesFocus = financesFocus;
  const familyFocus = cleanShortStr(rawCfg.familyFocus, 80);
  if (familyFocus) areaConfigs.familyFocus = familyFocus;

  const bottleneck: BottleneckId | undefined =
    obj.bottleneck === 'forgetting' ||
    obj.bottleneck === 'overwhelm' ||
    obj.bottleneck === 'shifting_schedule' ||
    obj.bottleneck === 'low_energy'
      ? obj.bottleneck
      : undefined;

  const rawRhythm = obj.rhythm && typeof obj.rhythm === 'object'
    ? (obj.rhythm as Record<string, unknown>)
    : {};
  const checkInMoments = cleanEnumArray<CheckInMomentId>(
    rawRhythm.checkInMoments,
    ['morning', 'midday', 'evening'],
    3
  );
  const energyWindow: EnergyWindowId | undefined =
    rawRhythm.energyWindow === 'early_morning' ||
    rawRhythm.energyWindow === 'afternoon' ||
    rawRhythm.energyWindow === 'late_night'
      ? rawRhythm.energyWindow
      : undefined;

  const seededTemplates = Array.isArray(obj.seededTemplates)
    ? Array.from(
        new Set(
          obj.seededTemplates
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().slice(0, 64))
            .filter(Boolean)
        )
      ).slice(0, 20)
    : [];

  return {
    ...(workspaceTrack ? { workspaceTrack } : {}),
    ...(occupation ? { occupation } : {}),
    selectedAreas,
    primaryAreas,
    focusTags,
    areaConfigs,
    ...(bottleneck ? { bottleneck } : {}),
    rhythm: {
      checkInMoments,
      ...(energyWindow ? { energyWindow } : {}),
    },
    seededTemplates,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString(),
  };
}

/**
 * Strips optional freeform custom notes from a profile so cloud serialization
 * always fits comfortably within Firestore's 3900-byte environmentConfigJson cap.
 */
export function compactUserLifeProfileForCloud(
  profile: UserLifeProfile,
  stripCustomNotes = false
): UserLifeProfile {
  if (!stripCustomNotes) return profile;
  const {
    habitsCustom: _hc,
    workCustom: _wc,
    creativeCustom: _cc,
    peopleCustom: _pc,
    reflectionCustom: _rc,
    captureCustom: _cac,
    ...rest
  } = profile.areaConfigs;
  return {
    ...profile,
    areaConfigs: rest,
  };
}

/**
 * Builds Step 3 deep branching questions strictly for selected life areas
 * and selected focus tags — unselected areas are skipped completely.
 */
export function buildBranchingQuestions(profile: Pick<UserLifeProfile, 'selectedAreas' | 'focusTags'>): BranchingQuestion[] {
  const qs: BranchingQuestion[] = [];
  const selected = new Set(profile?.selectedAreas ?? []);

  if (selected.has('habits_health')) {
    qs.push({
      id: 'area-habits_health',
      sourceType: 'area',
      sourceId: 'habits_health',
      areaLabel: 'Habits & Gym',
      prompt: 'What would you like to track first?',
      helper: 'Pick the rhythms that matter right now. You can add more anytime.',
      kind: 'multi',
      field: 'habitsFirst',
      customField: 'habitsCustom',
      customPlaceholder: 'Or add a custom routine (e.g., 20-min evening walk)',
      options: PRIMARY_HABITS_FIRST_OPTIONS.map((o) => ({ value: o.id, label: o.label })),
      secondaryField: {
        field: 'dailyHabitCount',
        prompt: 'What feels like a realistic daily habit count?',
        options: [
          { value: '1_3', label: '1–3 steady habits' },
          { value: '4_plus', label: '4+ daily habits' },
        ],
      },
    });
  }

  if (selected.has('work_projects')) {
    qs.push({
      id: 'area-work_projects',
      sourceType: 'area',
      sourceId: 'work_projects',
      areaLabel: 'Work & Projects',
      prompt: 'How does your work usually flow?',
      helper: 'We will tailor Organise and Overview around this rhythm.',
      kind: 'single',
      field: 'workStyle',
      customField: 'workCustom',
      customPlaceholder: 'Optional note about your current work focus…',
      options: [
        { value: 'solo_focus', label: 'Solo focus tasks' },
        { value: 'client_deliverables', label: 'Client deliverables' },
        { value: 'long_term_milestones', label: 'Long-term milestones' },
      ],
      secondaryField: {
        field: 'workProjectLoad',
        prompt: 'How many active projects are you carrying right now?',
        options: [
          { value: '1_2', label: '1–2 projects' },
          { value: '3_5', label: '3–5 projects' },
          { value: '6_plus', label: '6+ projects' },
        ],
      },
    });
  }

  if (selected.has('creative')) {
    qs.push({
      id: 'area-creative',
      sourceType: 'area',
      sourceId: 'creative',
      areaLabel: 'Creative Output',
      prompt: 'What is your primary creative medium?',
      helper: 'Create Studio will open with a starter draft suited to how you make things.',
      kind: 'single',
      field: 'creativeMedium',
      customField: 'creativeCustom',
      customPlaceholder: 'Optional note about what you are creating next…',
      options: [
        { value: 'writing', label: 'Writing' },
        { value: 'design_video', label: 'Design / video' },
        { value: 'code', label: 'Code' },
        { value: 'idea_vault', label: 'Idea vault' },
      ],
      secondaryField: {
        field: 'creativeCadence',
        prompt: 'Preferred publishing or creation cadence?',
        options: [
          { value: 'daily', label: 'Daily momentum' },
          { value: 'weekly', label: 'Weekly rhythm' },
          { value: 'when_inspired', label: 'When inspired' },
        ],
      },
    });
  }

  if (selected.has('people_contacts')) {
    qs.push({
      id: 'area-people_contacts',
      sourceType: 'area',
      sourceId: 'people_contacts',
      areaLabel: 'People & Contacts',
      prompt: 'Who do you want to keep close?',
      helper: 'We will keep follow-up context calm and easy to revisit.',
      kind: 'multi',
      field: 'peopleFocus',
      customField: 'peopleCustom',
      customPlaceholder: 'Optional note (e.g., check in with mentor monthly)',
      options: PRIMARY_PEOPLE_FOCUS_OPTIONS.map((o) => ({ value: o.id, label: o.label })),
    });
  }

  if (selected.has('reflection')) {
    qs.push({
      id: 'area-reflection',
      sourceType: 'area',
      sourceId: 'reflection',
      areaLabel: 'Reflection & Reviews',
      prompt: 'Which reflection depth feels sustainable?',
      kind: 'single',
      field: 'reflectionDepth',
      customField: 'reflectionCustom',
      customPlaceholder: 'Optional prompt you like asking yourself…',
      options: [
        { value: 'quick_2min', label: '2-minute check-in' },
        { value: 'deep_weekly', label: 'Deep weekly review' },
      ],
    });
  }

  if (selected.has('quick_capture')) {
    qs.push({
      id: 'area-quick_capture',
      sourceType: 'area',
      sourceId: 'quick_capture',
      areaLabel: 'Quick Capture',
      prompt: 'What do you catch most on the go?',
      kind: 'single',
      field: 'captureHabit',
      customField: 'captureCustom',
      customPlaceholder: 'Optional note on where loose thoughts usually show up…',
      options: [
        { value: 'voice_text', label: 'Voice / text notes' },
        { value: 'links_ideas', label: 'Links & ideas' },
        { value: 'tasks_on_go', label: 'Tasks on the go' },
      ],
    });
  }

  // One brief follow-up for each selected focus tag
  const tagFieldMap: Record<FocusTagId, keyof LifeAreaConfigs> = {
    faith: 'faithPractice',
    study: 'studyFocus',
    finances: 'financesFocus',
    family: 'familyFocus',
  };

  for (const tagId of profile?.focusTags ?? []) {
    const meta = FOCUS_TAG_CATALOG.find((t) => t.id === tagId);
    if (!meta) continue;
    qs.push({
      id: `tag-${tagId}`,
      sourceType: 'tag',
      sourceId: tagId,
      areaLabel: meta.label,
      prompt: meta.followUpQuestion,
      kind: 'single',
      field: tagFieldMap[tagId],
      options: meta.followUpOptions,
    });
  }

  return qs;
}

export function getAreaMeta(id: LifeAreaId): LifeAreaMeta {
  return LIFE_AREA_CATALOG.find((a) => a.id === id) ?? LIFE_AREA_CATALOG[0];
}

export function getPinnedViews(profile?: UserLifeProfile | null): WorkspaceView[] {
  if (!profile?.primaryAreas?.length) return [];
  const out: WorkspaceView[] = [];
  const seen = new Set<WorkspaceView>();
  for (const areaId of profile.primaryAreas) {
    const view = getAreaMeta(areaId).defaultView;
    if (!seen.has(view)) {
      seen.add(view);
      out.push(view);
    }
  }
  return out;
}

export function getPinnedDestinations(profile?: UserLifeProfile | null): PrimaryDestination[] {
  if (!profile?.primaryAreas?.length) return [];
  const out: PrimaryDestination[] = ['overview'];
  for (const areaId of profile.primaryAreas) {
    const dest = getAreaMeta(areaId).destination;
    if (!out.includes(dest)) out.push(dest);
  }
  return out;
}

export function getSecondaryModules(profile?: UserLifeProfile | null): ModuleDirectoryItem[] {
  const pinned = new Set<WorkspaceView>(['command', ...getPinnedViews(profile)]);
  return ALL_MODULES_CATALOG.filter((m) => !pinned.has(m.view) && m.view !== 'settings');
}

export function getDailyPriorityCap(profile?: UserLifeProfile | null): number {
  if (profile?.bottleneck === 'overwhelm') return 3;
  return 5;
}

export interface DerivedEnvironmentPlan {
  enabledCapabilities: CapabilityId[];
  overviewSections: OverviewSectionId[];
  defaultDestination: PrimaryDestination;
  pace: 'simple' | 'full';
  feedbackTone: 'gentle' | 'direct' | 'quiet';
  dailyItemCap: number;
  pinnedViews: WorkspaceView[];
  secondaryViews: WorkspaceView[];
  summary: string;
  understandingSummary: string;
}

export function deriveEnvironmentFromLifeProfile(
  profile: UserLifeProfile,
  currentConfig?: Pick<EnvironmentConfig, 'enabledCapabilities' | 'feedbackTone'>
): DerivedEnvironmentPlan {
  const caps = new Set<CapabilityId>(['habits']);
  const selectedAreas = profile.selectedAreas ?? [];
  const primaryAreas = profile.primaryAreas ?? [];
  const focusTags = profile.focusTags ?? [];
  const areaConfigs = profile.areaConfigs ?? {};
  const selected = new Set(selectedAreas);
  const tags = new Set(focusTags);

  if (selected.has('habits_health')) {
    caps.add('habits');
    caps.add('health');
  } else if (!currentConfig?.enabledCapabilities.includes('habits')) {
    caps.delete('habits');
  }

  if (selected.has('people_contacts') || tags.has('family')) {
    caps.add('contacts');
  }
  if (tags.has('study')) caps.add('academics');
  if (tags.has('finances')) caps.add('finance');
  if (areaConfigs.workStyle === 'client_deliverables') caps.add('agency');

  const isOverwhelm = profile.bottleneck === 'overwhelm';
  const pace: 'simple' | 'full' = isOverwhelm || selected.size <= 2 ? 'simple' : 'full';

  const sections: OverviewSectionId[] = ['today', 'focus', 'priorities'];
  if (selected.has('work_projects') || !isOverwhelm) {
    sections.push('upcoming');
  }
  if (caps.has('habits') && (selected.has('habits_health') || !isOverwhelm)) {
    sections.push('habits');
  }
  if (!isOverwhelm && (selected.has('work_projects') || selected.has('creative'))) {
    sections.push('projects');
  }
  if (!isOverwhelm && selected.size >= 4) {
    sections.push('lifeBalance');
  }
  if (selected.has('quick_capture') || selected.has('creative')) {
    sections.push('scratchpad');
  }

  const orderedSections = Array.from(new Set<OverviewSectionId>(sections));
  const defaultDestination: PrimaryDestination = 'overview';

  const pinnedViews = getPinnedViews(profile);
  const secondaryViews = getSecondaryModules(profile).map((m) => m.view);
  const dailyItemCap = getDailyPriorityCap(profile);

  const areaLabels = selectedAreas.map((id) => getAreaMeta(id).label);
  const primaryLabels = primaryAreas.map((id) => getAreaMeta(id).label);
  const tagLabels = focusTags
    .map((id) => FOCUS_TAG_CATALOG.find((t) => t.id === id)?.label)
    .filter((s): s is string => Boolean(s));

  const bottleneckLabel = BOTTLENECK_OPTIONS.find((o) => o.id === profile.bottleneck)?.label;
  const energyLabel = ENERGY_WINDOW_OPTIONS.find((o) => o.id === profile.rhythm?.energyWindow)?.label;

  const summary =
    primaryLabels.length > 0
      ? `Built around ${primaryLabels.join(' & ')}${isOverwhelm ? ' with a calm 3-item daily cap' : ''}.`
      : 'Tailored around your selected life areas. Every other module stays one click away in All Modules.';

  const parts: string[] = [];
  if (areaLabels.length > 0) parts.push(`Active areas: ${areaLabels.join(', ')}.`);
  if (tagLabels.length > 0) parts.push(`Focus tags: ${tagLabels.join(', ')}.`);
  if (bottleneckLabel) parts.push(`Key friction: ${bottleneckLabel}.`);
  if (energyLabel) parts.push(`Peak energy: ${energyLabel}.`);
  const understandingSummary = parts.join(' ').slice(0, 500);

  return {
    enabledCapabilities: Array.from(caps),
    overviewSections: orderedSections,
    defaultDestination,
    pace,
    feedbackTone: currentConfig?.feedbackTone || 'gentle',
    dailyItemCap,
    pinnedViews,
    secondaryViews,
    summary,
    understandingSummary,
  };
}

/**
 * Generates up to 8 concrete, non-generic starter items tailored strictly to the
 * user's selected areas, Step 3 branch answers, and focus tags.
 * Every item carries a stable `key` so re-opening and expanding never duplicates.
 */
export function buildSeededTemplates(profile: UserLifeProfile): SeededTemplateItem[] {
  const items: SeededTemplateItem[] = [];
  const selected = new Set(profile?.selectedAreas ?? []);
  const cfg = profile?.areaConfigs ?? {};

  if (selected.has('habits_health')) {
    const picks = cfg.habitsFirst && cfg.habitsFirst.length > 0 ? cfg.habitsFirst : ['sleep'];
    const map: Record<string, { title: string; cue: string; cat: string }> = {
      sleep: { title: 'Wind-down & sleep on time', cue: 'Dim screens 30 min before bed', cat: 'Sleep' },
      movement: { title: '25-min intentional movement', cue: 'Shoes by the door', cat: 'Fitness' },
      prayer_mindfulness: { title: '10-min quiet prayer & mindfulness', cue: 'First calm window of the day', cat: 'Mindfulness' },
      hydration: { title: 'Start with a full glass of water', cue: 'Before first coffee or phone check', cat: 'Health' },
    };
    const limit = cfg.dailyHabitCount === '1_3' ? 2 : 3;
    for (const key of picks.slice(0, limit)) {
      const m = map[key];
      if (!m) continue;
      items.push({
        key: `habit_${key}`,
        kind: 'habit',
        title: m.title,
        category: m.cat,
        cue: m.cue,
        areaId: 'health_fitness',
        view: 'habits',
        lifeArea: 'habits_health',
      });
    }
    if (cfg.habitsCustom) {
      items.push({
        key: 'habit_custom',
        kind: 'habit',
        title: cfg.habitsCustom,
        category: 'Daily',
        cue: 'Custom anchor from personal setup',
        areaId: 'health_fitness',
        view: 'habits',
        lifeArea: 'habits_health',
      });
    }
  }

  if (selected.has('work_projects')) {
    if (cfg.workStyle === 'client_deliverables') {
      items.push({
        key: 'task_work_client',
        kind: 'task',
        title: 'List this week’s top client deliverable',
        areaId: 'business_agency',
        priority: 'high',
        view: 'tasks',
        lifeArea: 'work_projects',
      });
    } else if (cfg.workStyle === 'long_term_milestones') {
      items.push({
        key: 'proj_work_milestone',
        kind: 'project',
        title: 'Key Season Milestone',
        detail: 'Break your biggest current milestone into 2–3 doable next steps.',
        areaId: 'personal_dev',
        view: 'projects',
        lifeArea: 'work_projects',
      });
    } else {
      items.push({
        key: 'task_work_focus',
        kind: 'task',
        title: 'Choose one solo focus block for today',
        areaId: 'personal_dev',
        priority: 'now',
        view: 'tasks',
        lifeArea: 'work_projects',
      });
    }
  }

  if (selected.has('creative')) {
    const mediumTitles: Record<string, string> = {
      writing: 'First rough draft — outline 3 honest points',
      design_video: 'Visual concept brief & shot list',
      code: 'Build note & next shipping milestone',
      idea_vault: 'Open creative sparks & experiments',
    };
    const med = cfg.creativeMedium || 'writing';
    items.push({
      key: `note_creative_${med}`,
      kind: 'note',
      title: mediumTitles[med] || 'Creative starter draft',
      detail: `Created for your ${cfg.creativeCadence ? cfg.creativeCadence.replace('_', ' ') : 'creative'} cadence.`,
      areaId: 'creative',
      view: 'create',
      lifeArea: 'creative',
    });
  }

  if (selected.has('people_contacts')) {
    const first = cfg.peopleFocus?.[0] || 'collaborators_mentors';
    const labelMap: Record<string, string> = {
      clients: 'Key client check-in',
      collaborators_mentors: 'Mentor or collaborator check-in',
      family_community: 'Family or community catch-up',
    };
    items.push({
      key: `contact_${first}`,
      kind: 'contact',
      title: labelMap[first] || 'Important person check-in',
      detail: 'Starter contact card — edit with a real name and next follow-up date.',
      areaId: 'relationships',
      view: 'contacts',
      lifeArea: 'people_contacts',
    });
  }

  if (selected.has('reflection')) {
    const isQuick = cfg.reflectionDepth !== 'deep_weekly';
    items.push({
      key: isQuick ? 'event_reflection_quick' : 'event_reflection_deep',
      kind: 'event',
      title: isQuick ? '2-minute calm check-in' : 'Weekly reflection & reset',
      detail: isQuick ? 'Quick pause to notice what worked today.' : 'Review wins, clear open loops, and set next week.',
      areaId: 'personal_dev',
      view: 'reset',
      lifeArea: 'reflection',
    });
  }

  if (selected.has('quick_capture')) {
    items.push({
      key: 'inbox_welcome_capture',
      kind: 'inbox',
      title:
        cfg.captureHabit === 'links_ideas'
          ? 'Drop a link or spark you want to revisit'
          : cfg.captureHabit === 'tasks_on_go'
          ? 'Offload one task sitting in your head'
          : 'Try a quick thought capture right here',
      detail: 'Promote inbox items to Tasks, Projects, or Notes whenever you are ready.',
      areaId: 'knowledge',
      view: 'inbox',
      lifeArea: 'quick_capture',
    });
  }

  // Focus-tag starter items (added only if space left within 8-item cap)
  const focusTags = profile?.focusTags ?? [];
  if (focusTags.includes('faith')) {
    items.push({
      key: 'tag_faith_habit',
      kind: 'habit',
      title: 'Daily prayer & grounding moment',
      category: 'Faith',
      cue: cfg.faithPractice === 'evening_gratitude' ? 'Before winding down at night' : 'Before checking messages',
      areaId: 'personal_dev',
      view: 'habits',
      focusTag: 'faith',
    });
  }
  if (focusTags.includes('study')) {
    items.push({
      key: 'tag_study_task',
      kind: 'task',
      title: 'Plan your next focused study session',
      areaId: 'studies',
      priority: 'normal',
      view: 'student',
      focusTag: 'study',
    });
  }
  if (focusTags.includes('finances')) {
    items.push({
      key: 'tag_finances_task',
      kind: 'task',
      title: 'Review one recurring bill or monthly balance',
      areaId: 'finance',
      priority: 'normal',
      view: 'finance',
      focusTag: 'finances',
    });
  }
  if (focusTags.includes('family')) {
    items.push({
      key: 'tag_family_task',
      kind: 'task',
      title: 'Schedule one present moment with family or friends',
      areaId: 'relationships',
      priority: 'normal',
      view: 'contacts',
      focusTag: 'family',
    });
  }

  return items.slice(0, 8);
}

export function buildLifeProfileAiContext(
  profile?: UserLifeProfile | null,
  dailyState?: { lightDay?: boolean; activeMoment?: CheckInMomentId; freshStart?: boolean }
): string {
  const lines: string[] = [];
  const effectiveTrack: WorkspaceTrackId =
    profile?.workspaceTrack === 'solopreneur' || profile?.workspaceTrack === 'aspiring_builder'
      ? profile.workspaceTrack
      : profile?.occupation === 'entrepreneur' || profile?.occupation === 'freelancer'
      ? 'solopreneur'
      : 'aspiring_builder';
  lines.push(
    `Active workspace mode: ${
      effectiveTrack === 'solopreneur'
        ? 'Solopreneur & Freelancer (already building — managing clients, cashflow, goals, and life)'
        : 'Aspiring Builder (wants to start building — needs discipline, focus, and simple daily momentum)'
    }`
  );
  if (profile?.occupation) {
    const occLabel = OCCUPATION_OPTIONS.find((o) => o.id === profile.occupation)?.label || profile.occupation;
    lines.push(`User situation: ${occLabel}`);
  }
  if (profile && (profile.selectedAreas?.length ?? 0) > 0) {
    const areas = (profile.selectedAreas ?? []).map((id) => getAreaMeta(id).label).join(', ');
    lines.push(`Selected life areas: ${areas}`);
    if ((profile.primaryAreas?.length ?? 0) > 0) {
      lines.push(
        `Primary season focus: ${profile.primaryAreas.map((id) => getAreaMeta(id).label).join(', ')}`
      );
    }
    if ((profile.focusTags?.length ?? 0) > 0) {
      lines.push(
        `Focus tags: ${profile.focusTags
          .map((id) => FOCUS_TAG_CATALOG.find((t) => t.id === id)?.label || id)
          .join(', ')}`
      );
    }
    if (profile.bottleneck) {
      lines.push(
        `Main consistency bottleneck: ${BOTTLENECK_OPTIONS.find((o) => o.id === profile.bottleneck)?.label || profile.bottleneck}`
      );
    }
    if ((profile.rhythm?.checkInMoments?.length ?? 0) > 0) {
      lines.push(`Preferred check-ins: ${profile.rhythm.checkInMoments.join(', ')}`);
    }
    if (profile.rhythm?.energyWindow) {
      lines.push(
        `Peak energy window: ${ENERGY_WINDOW_OPTIONS.find((o) => o.id === profile.rhythm.energyWindow)?.label || profile.rhythm.energyWindow}`
      );
    }
  }
  if (dailyState?.activeMoment) {
    lines.push(`Current rhythm window: ${dailyState.activeMoment}`);
  }
  if (dailyState?.lightDay) {
    lines.push('Light Day mode is active: keep suggestions calm and narrowed to 1 core habit and 1 priority.');
  }
  if (dailyState?.freshStart) {
    lines.push('User is returning after a gap: offer one small, guilt-free step to restart gently.');
  }
  return lines.join('\n');
}

export interface DailyAnchorCue {
  id: string;
  label: string;
  detail: string;
  view: WorkspaceView;
}

export interface RhythmCheckInPrompt {
  moment: CheckInMomentId;
  naturalMoment: CheckInMomentId;
  eyebrow: string;
  headline: string;
  body: string;
  energyNote: string | null;
  actionLabel: string;
  actionView: WorkspaceView;
  anchors: DailyAnchorCue[];
}

/**
 * Resolves morning / midday / evening window shifted dynamically around the user's
 * peak energy window (early risers shift earlier; late-night builders shift later).
 */
export function resolveRhythmTimeWindow(
  profile: UserLifeProfile | undefined | null,
  hour: number
): CheckInMomentId {
  const energy = profile?.rhythm?.energyWindow;
  const h = Number.isFinite(hour) ? Math.max(0, Math.min(23, Math.floor(hour))) : 12;

  if (energy === 'early_morning') {
    if (h < 11) return 'morning';
    if (h < 16) return 'midday';
    return 'evening';
  }
  if (energy === 'afternoon') {
    if (h < 12) return 'morning';
    if (h < 18) return 'midday';
    return 'evening';
  }
  if (energy === 'late_night') {
    if (h < 13) return 'morning';
    if (h < 20) return 'midday';
    return 'evening';
  }
  if (h < 12) return 'morning';
  if (h < 17) return 'midday';
  return 'evening';
}

export function resolveGreetingForRhythm(
  hour: number,
  profile?: UserLifeProfile | null
): string {
  const moment = resolveRhythmTimeWindow(profile, hour);
  if (moment === 'morning') return 'Good morning';
  if (moment === 'midday') return 'Good afternoon';
  return 'Good evening';
}

/**
 * Builds flexible daily anchors from focusTags and bottleneck instead of forcing
 * a rigid 9-to-5 schedule.
 */
export function resolveDailyAnchors(
  profile?: UserLifeProfile | null
): DailyAnchorCue[] {
  if (!profile) return [];
  const anchors: DailyAnchorCue[] = [];
  const tags = profile.focusTags ?? [];
  const faithPractice = profile.areaConfigs?.faithPractice;
  if (tags.includes('faith')) {
    anchors.push({
      id: 'faith',
      label:
        faithPractice === 'evening_gratitude'
          ? 'Evening gratitude window'
          : faithPractice === 'weekly_study'
          ? 'Quiet study & reflection'
          : 'Prayer & grounding window',
      detail: 'Unrushed pause whenever it fits today',
      view: 'habits',
    });
  }
  if (tags.includes('study')) {
    anchors.push({
      id: 'study',
      label: 'Flexible study block',
      detail: 'One focused block at your natural pace',
      view: 'student',
    });
  }
  if (tags.includes('family')) {
    anchors.push({
      id: 'family',
      label: 'Presence & check-in',
      detail: 'Keep space open for people who matter',
      view: 'contacts',
    });
  }
  if (tags.includes('finances')) {
    anchors.push({
      id: 'finances',
      label: 'Calm money check-in',
      detail: 'Quick look at one recurring item or balance',
      view: 'finance',
    });
  }
  if (profile.bottleneck === 'shifting_schedule' && anchors.length < 3) {
    anchors.push({
      id: 'flex',
      label: 'Flexible day buffer',
      detail: 'Shift blocks freely as the day changes',
      view: 'calendar',
    });
  }
  if (profile.bottleneck === 'low_energy' && anchors.length < 3) {
    anchors.push({
      id: 'rest',
      label: 'Protected rest pause',
      detail: 'Short reset beats pushing through fatigue',
      view: 'habits',
    });
  }
  return anchors.slice(0, 3);
}

export function resolveRhythmCheckInCard(
  profile: UserLifeProfile | undefined | null,
  hour: number
): RhythmCheckInPrompt | null {
  const naturalMoment = resolveRhythmTimeWindow(profile, hour);
  const moments = profile?.rhythm?.checkInMoments ?? [];
  const activeMoment: CheckInMomentId =
    moments.length === 0
      ? naturalMoment
      : moments.includes(naturalMoment)
      ? naturalMoment
      : moments[0];

  const energyNote =
    profile?.rhythm?.energyWindow === 'early_morning'
      ? 'Peak window: Early morning — shifted earlier for your rhythm'
      : profile?.rhythm?.energyWindow === 'afternoon'
      ? 'Peak window: Afternoon — deep focus fits midday onward'
      : profile?.rhythm?.energyWindow === 'late_night'
      ? 'Peak window: Late night — evenings stay open for calm focus'
      : null;

  const anchors = resolveDailyAnchors(profile);
  const primaryArea = profile?.primaryAreas?.[0];
  const primaryView = primaryArea ? getAreaMeta(primaryArea).defaultView : undefined;

  if (activeMoment === 'morning') {
    return {
      moment: 'morning',
      naturalMoment,
      eyebrow: 'Morning plan',
      headline: 'Choose what truly matters today.',
      body:
        profile?.bottleneck === 'overwhelm'
          ? 'Keep today gentle — start with one anchor before opening the rest.'
          : 'Set a calm direction before stepping into messages or noise.',
      energyNote,
      actionLabel: primaryArea ? `Open ${getAreaMeta(primaryArea).shortLabel}` : 'Open Tasks',
      actionView: primaryView ?? 'tasks',
      anchors,
    };
  }
  if (activeMoment === 'midday') {
    return {
      moment: 'midday',
      naturalMoment,
      eyebrow: 'Midday reset',
      headline: 'Pause briefly and lighten the rest of the day.',
      body: 'Release anything that no longer fits and protect one clear next window.',
      energyNote,
      actionLabel: 'Review schedule',
      actionView: 'calendar',
      anchors,
    };
  }
  return {
    moment: 'evening',
    naturalMoment,
    eyebrow: 'Evening close',
    headline: 'Close today gently.',
    body: 'Note one small win, offload lingering thoughts, and give tomorrow a lighter start.',
    energyNote,
    actionLabel: 'Open Review',
    actionView: 'reset',
    anchors,
  };
}

export function resolveBottleneckTip(profile?: UserLifeProfile | null): string | null {
  switch (profile?.bottleneck) {
    case 'overwhelm':
      return 'Showing your top 3 priorities first to keep today calm. Expand anytime.';
    case 'forgetting':
      return 'Anchor one tiny daily cue to a routine you already do automatically.';
    case 'shifting_schedule':
      return 'Plans shift — move unfinished items forward without friction.';
    case 'low_energy':
      return 'Start with a 5-minute or quick-win action to build gentle momentum.';
    default:
      return null;
  }
}

export function buildRhythmCardKey(todayIso: string, slot: CheckInMomentId): string {
  return `${todayIso}:${slot}`;
}

export function isRhythmCardDismissed(
  dismissedKey: string | undefined | null,
  todayIso: string,
  slot: CheckInMomentId
): boolean {
  if (!dismissedKey) return false;
  return dismissedKey === buildRhythmCardKey(todayIso, slot);
}

/**
 * Light Day automatically resets at the start of the next local calendar day.
 */
export function isLightDayActive(lightDayIso: string | undefined | null, todayIso: string): boolean {
  return Boolean(lightDayIso && lightDayIso === todayIso);
}

function diffIsoDays(fromIso: string, toIso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromIso) || !/^\d{4}-\d{2}-\d{2}$/.test(toIso)) return 0;
  const fromMs = new Date(`${fromIso}T12:00:00`).getTime();
  const toMs = new Date(`${toIso}T12:00:00`).getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Detects when a user returns after missing 1 or more full calendar days
 * (lastActiveIso <= today - 2 days), without guilt or red overdue alerts.
 */
export function shouldShowFreshStart(
  lastActiveIso: string | undefined | null,
  freshStartDismissedIso: string | undefined | null,
  todayIso: string,
  openItemsCount: number
): { show: boolean; daysAway: number } {
  if (!lastActiveIso || openItemsCount <= 0) return { show: false, daysAway: 0 };
  if (freshStartDismissedIso === todayIso) return { show: false, daysAway: 0 };
  const diff = diffIsoDays(lastActiveIso, todayIso);
  if (diff >= 2) {
    return { show: true, daysAway: diff };
  }
  return { show: false, daysAway: 0 };
}

export interface RoomStarterAction {
  title: string;
  description: string;
  ctaLabel: string;
  presetTitle: string;
  category?: string;
  cue?: string;
}

/**
 * Provides one relevant starter action for an empty daily room based on userLifeProfile.
 */
export function buildRoomStarterAction(
  room: 'habits' | 'inbox' | 'review',
  profile?: UserLifeProfile | null
): RoomStarterAction {
  const focusTags = profile?.focusTags ?? [];
  const selectedAreas = profile?.selectedAreas ?? [];
  const areaConfigs = profile?.areaConfigs ?? {};
  if (room === 'habits') {
    if (focusTags.includes('faith')) {
      return {
        title: 'Start with one grounding rhythm',
        description: 'Track a gentle daily prayer or quiet reflection window without streak pressure.',
        ctaLabel: 'Add quiet prayer habit',
        presetTitle: '10-min quiet prayer & grounding',
        category: 'Faith',
        cue: areaConfigs.faithPractice === 'evening_gratitude' ? 'Before winding down' : 'Before first messages',
      };
    }
    const first = areaConfigs.habitsFirst?.[0];
    if (first === 'movement') {
      return {
        title: 'Start with gentle movement',
        description: 'One small movement anchor keeps energy steady even on busy days.',
        ctaLabel: 'Add 20m movement habit',
        presetTitle: '20-min intentional movement',
        category: 'Health',
        cue: 'Midday reset or after work',
      };
    }
    if (first === 'hydration') {
      return {
        title: 'Start with a simple anchor',
        description: 'A single repeatable cue builds calm consistency faster than a long list.',
        ctaLabel: 'Add morning water habit',
        presetTitle: 'Full glass of water after waking',
        category: 'Health',
        cue: 'Before coffee or phone',
      };
    }
    return {
      title: 'Start with one core habit',
      description: 'Begin gently — blank days stay neutral and never reset your worth.',
      ctaLabel: 'Add wind-down habit',
      presetTitle: 'Wind-down & sleep on time',
      category: 'Sleep',
      cue: 'Dim screens 30 min before rest',
    };
  }

  if (room === 'inbox') {
    if (selectedAreas.includes('creative')) {
      return {
        title: 'Inbox is clear and quiet',
        description: 'Drop rough sparks, article links, or draft ideas here and shape them when you are ready.',
        ctaLabel: 'Capture a creative spark',
        presetTitle: 'Idea spark to explore in Create Studio',
      };
    }
    if (focusTags.includes('study')) {
      return {
        title: 'Inbox is clear and quiet',
        description: 'Unload study questions, reading links, or quick reminders before they scatter.',
        ctaLabel: 'Capture a study note',
        presetTitle: 'Question to revisit in next study block',
      };
    }
    if (selectedAreas.includes('work_projects')) {
      return {
        title: 'Inbox is clear and quiet',
        description: 'Drop loose commitments here first, then turn them into tasks or notes later.',
        ctaLabel: 'Capture a quick thought',
        presetTitle: 'Follow-up to sort during my next reset',
      };
    }
    return {
      title: 'Inbox is clear and quiet',
      description: 'Give passing thoughts a calm landing spot before deciding where they belong.',
      ctaLabel: 'Try one quick capture',
      presetTitle: 'One thing I want to remember this week',
    };
  }

  return {
    title: 'A quiet weekly pause',
    description:
      selectedAreas.includes('habits_health')
        ? 'Notice what felt steady this week and gently drop what added noise.'
        : 'Look back softly on what moved forward and choose one calm focus next week.',
    ctaLabel: 'Start reflection',
    presetTitle: 'What gave me calm momentum this week?',
  };
}

// ---------------------------------------------------------------------------
// Local 7-day workspace usage tracking & gentle weekly adaptation suggestions
// ---------------------------------------------------------------------------

export interface UsageDayBucket {
  [view: string]: number;
}

export interface WorkspaceUsageLog {
  days: Record<string, UsageDayBucket>;
}

export interface WeeklyAdaptationSuggestion {
  id: string;
  weekKey: string;
  title: string;
  body: string;
  mostUsedView: WorkspaceView;
  mostUsedLabel: string;
  mostUsedVisits: number;
  quietAreaLabel?: string;
}

export function getUsageStorageKey(ownerId: string): string {
  return `forma.usage7d.v1.${ownerId || 'preview'}`;
}

export function getSuggestionDismissKey(ownerId: string): string {
  return `forma.weeklySuggestionDismiss.v1.${ownerId || 'preview'}`;
}

export function getLocalWeekKey(todayIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return todayIso;
  const d = new Date(`${todayIso}T12:00:00`);
  const day = d.getDay() || 7; // Mon=1..Sun=7
  d.setDate(d.getDate() - (day - 1));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dt = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dt}`;
}

export function pruneUsageLog(log: WorkspaceUsageLog, todayIso: string): WorkspaceUsageLog {
  const days: Record<string, UsageDayBucket> = {};
  for (const [iso, bucket] of Object.entries(log.days || {})) {
    const diff = diffIsoDays(iso, todayIso);
    if (diff >= 0 && diff < 7 && bucket && typeof bucket === 'object') {
      days[iso] = { ...bucket };
    }
  }
  return { days };
}

export function appendUsageVisit(
  log: WorkspaceUsageLog,
  view: WorkspaceView,
  todayIso: string
): WorkspaceUsageLog {
  const pruned = pruneUsageLog(log, todayIso);
  const bucket = { ...(pruned.days[todayIso] || {}) };
  bucket[view] = Math.min(200, (bucket[view] || 0) + 1);
  pruned.days[todayIso] = bucket;
  return pruned;
}

export function readWorkspaceUsageLog(ownerId: string, todayIso: string): WorkspaceUsageLog {
  if (typeof window === 'undefined' || !window.localStorage) return { days: {} };
  try {
    const raw = window.localStorage.getItem(getUsageStorageKey(ownerId));
    if (!raw) return { days: {} };
    const parsed = JSON.parse(raw) as WorkspaceUsageLog;
    return pruneUsageLog(parsed, todayIso);
  } catch {
    return { days: {} };
  }
}

export function recordWorkspaceVisit(ownerId: string, view: WorkspaceView, todayIso: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (view === 'settings' || view === 'command') return;
  try {
    const current = readWorkspaceUsageLog(ownerId, todayIso);
    const next = appendUsageVisit(current, view, todayIso);
    window.localStorage.setItem(getUsageStorageKey(ownerId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function isWeeklySuggestionDismissed(ownerId: string, weekKey: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(getSuggestionDismissKey(ownerId)) === weekKey;
  } catch {
    return false;
  }
}

export function dismissWeeklySuggestion(ownerId: string, weekKey: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getSuggestionDismissKey(ownerId), weekKey);
  } catch {
    // Ignore quota errors
  }
}

const VIEW_TO_LIFE_AREA: Partial<Record<WorkspaceView, LifeAreaId>> = {
  habits: 'habits_health',
  health: 'habits_health',
  tasks: 'work_projects',
  projects: 'work_projects',
  calendar: 'work_projects',
  create: 'creative',
  contacts: 'people_contacts',
  reset: 'reflection',
  inbox: 'quick_capture',
};

const VIEW_LABEL: Partial<Record<WorkspaceView, string>> = {
  habits: 'Habits',
  health: 'Gym',
  tasks: 'Tasks',
  projects: 'Projects',
  calendar: 'Calendar',
  create: 'Create',
  vault: 'Vault',
  contacts: 'People',
  reset: 'Review',
  inbox: 'Inbox',
  student: 'Academics',
  agency: 'Clients',
  finance: 'Finance',
};

/**
 * Surfaces one calm, dismissible adaptation suggestion when actual 7-day room visits
 * diverge meaningfully from the user's pinned setup.
 */
export function computeWeeklyAdaptationSuggestion(
  profile: UserLifeProfile | undefined | null,
  usageLog: WorkspaceUsageLog,
  todayIso: string
): WeeklyAdaptationSuggestion | null {
  if (!profile?.primaryAreas?.length) return null;
  const pruned = pruneUsageLog(usageLog, todayIso);
  const viewCounts: Record<string, number> = {};
  const areaCounts: Record<string, number> = {};

  let activeDays = 0;
  for (const bucket of Object.values(pruned.days || {})) {
    let dayHasValidVisit = false;
    for (const [view, count] of Object.entries(bucket)) {
      if (view === 'command' || view === 'settings' || count <= 0) continue;
      dayHasValidVisit = true;
      viewCounts[view] = (viewCounts[view] || 0) + count;
      const area = VIEW_TO_LIFE_AREA[view as WorkspaceView];
      if (area) {
        areaCounts[area] = (areaCounts[area] || 0) + count;
      }
    }
    if (dayHasValidVisit) activeDays += 1;
  }

  // Wait until at least 3 distinct active days are logged before suggesting layout changes.
  if (activeDays < 3) return null;

  const totalVisits = Object.values(viewCounts).reduce((sum, n) => sum + n, 0);
  if (totalVisits < 5) return null;

  const sortedViews = Object.entries(viewCounts).sort((a, b) => b[1] - a[1]);
  const [topView, topCount] = sortedViews[0] as [WorkspaceView, number];
  const topArea = VIEW_TO_LIFE_AREA[topView];
  const primarySet = new Set(profile.primaryAreas);
  const quietPrimary = profile.primaryAreas.find((id) => (areaCounts[id] || 0) === 0);
  const weekKey = getLocalWeekKey(todayIso);

  // Case 1: Frequently using an unpinned room while a pinned area sat quiet all week
  if (topCount >= 3 && (!topArea || !primarySet.has(topArea))) {
    const topLabel = VIEW_LABEL[topView] || topView;
    const quietLabel = quietPrimary ? getAreaMeta(quietPrimary).shortLabel : undefined;
    return {
      id: `promote-${topView}-${weekKey}`,
      weekKey,
      title: quietLabel
        ? `You visited ${topLabel} most — pin it next to or ahead of ${quietLabel}?`
        : `You have been spending time in ${topLabel} lately.`,
      body: quietLabel
        ? `Over the past 7 days you opened ${topLabel} ${topCount} times while ${quietLabel} stayed quiet. Keep your layout as-is or adjust it gently anytime.`
        : `Over the past 7 days you opened ${topLabel} ${topCount} times. You can pin it closer to the front or keep your current setup.`,
      mostUsedView: topView,
      mostUsedLabel: topLabel,
      mostUsedVisits: topCount,
      quietAreaLabel: quietLabel,
    };
  }

  // Case 2: One pinned area thrived while another pinned area stayed untouched for 7 days
  if (quietPrimary && topArea && primarySet.has(topArea) && topCount >= 3) {
    const topLabel = getAreaMeta(topArea).shortLabel;
    const quietLabel = getAreaMeta(quietPrimary).shortLabel;
    return {
      id: `simplify-${quietPrimary}-${weekKey}`,
      weekKey,
      title: `${topLabel} carried your week — lighten ${quietLabel} for now?`,
      body: `You visited ${topLabel} ${topCount} times in the last 7 days while ${quietLabel} went untouched. There is no rush to use every room at once.`,
      mostUsedView: topView,
      mostUsedLabel: topLabel,
      mostUsedVisits: topCount,
      quietAreaLabel: quietLabel,
    };
  }

  return null;
}
