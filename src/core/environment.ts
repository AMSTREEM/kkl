import {
  CapabilityId,
  EnvironmentConfig,
  OptionalModuleId,
  OverviewSectionId,
  PrimaryDestination,
  UserLifeProfile,
  UserProfileData,
  WorkspaceView,
} from '../types/os';
import {
  compactUserLifeProfileForCloud,
  sanitizeUserLifeProfile,
} from './lifeProfile';

export const ENV_CONFIG_STORAGE_PREFIX = 'forma_env_config_v1:';

export interface PrimaryDestinationMeta {
  id: PrimaryDestination;
  label: string;
  shortLabel: string;
  defaultView: WorkspaceView;
  summary: string;
}

export const PRIMARY_DESTINATIONS: PrimaryDestinationMeta[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    defaultView: 'command',
    summary: 'Your daily command centre: where you are, what matters, and what comes next.',
  },
  {
    id: 'organise',
    label: 'Organise',
    shortLabel: 'Organise',
    defaultView: 'tasks',
    summary: 'Tasks, projects, goals, calendar, and optional client or finance operations.',
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    shortLabel: 'Knowledge',
    defaultView: 'vault',
    summary: 'Connected notes, inbox triage, references, and optional academic or contact tracking.',
  },
  {
    id: 'create',
    label: 'Create',
    shortLabel: 'Create',
    defaultView: 'create',
    summary: 'A focused studio for drafts, creative projects, and turning research into finished work.',
  },
  {
    id: 'growth',
    label: 'Growth',
    shortLabel: 'Growth',
    defaultView: 'habits',
    summary: 'Habits, gym training, and calm weekly reflection.',
  },
];

export type CapabilityPackGroup = 'core' | 'advanced';

export interface CapabilityMeta {
  id: CapabilityId;
  label: string;
  destination: PrimaryDestination;
  description: string;
  packGroup: CapabilityPackGroup;
  firestoreModule?: OptionalModuleId;
  view: WorkspaceView;
}

export const CAPABILITY_CATALOG: CapabilityMeta[] = [
  {
    id: 'habits',
    label: 'Habits & Routines',
    destination: 'growth',
    packGroup: 'core',
    description: 'Track daily consistency, gentle rhythms, and cues without streak guilt.',
    view: 'habits',
  },
  {
    id: 'health',
    label: 'Gym & Training',
    destination: 'growth',
    packGroup: 'core',
    description: '7-day workout split builder, 1-tap session logging, and training adherence inside Growth.',
    view: 'health',
  },
  {
    id: 'contacts',
    label: 'Personal CRM & People',
    destination: 'knowledge',
    packGroup: 'core',
    description: 'Keep notes, context, and follow-up dates for collaborators, mentors, and people inside Knowledge.',
    view: 'contacts',
  },
  {
    id: 'agency',
    label: 'Agency & Client CRM',
    destination: 'organise',
    packGroup: 'advanced',
    description: 'Manage client leads, discovery, retainers, next actions, and recurring pipeline inside Organise.',
    firestoreModule: 'agency',
    view: 'agency',
  },
  {
    id: 'finance',
    label: 'Personal Finance Ledger',
    destination: 'organise',
    packGroup: 'advanced',
    description: 'Track accounts, monthly cashflow transactions, and subscriptions cleanly inside Organise.',
    firestoreModule: 'finance',
    view: 'finance',
  },
  {
    id: 'academics',
    label: 'Academics & Courses',
    destination: 'knowledge',
    packGroup: 'advanced',
    description: 'Track courses, credits, GPA calculations, and exam schedules inside Knowledge.',
    firestoreModule: 'academics',
    view: 'student',
  },
];

export const ALL_CAPABILITY_IDS: CapabilityId[] = CAPABILITY_CATALOG.map((c) => c.id);

export interface OverviewSectionMeta {
  id: OverviewSectionId;
  label: string;
  description: string;
  requiresCapability?: CapabilityId;
}

export const OVERVIEW_SECTION_CATALOG: OverviewSectionMeta[] = [
  { id: 'today', label: 'Daily Summary', description: 'Today ring, greeting, and key status cues.' },
  { id: 'focus', label: 'Focus Studio', description: 'Distraction-free session timer linked to your active task.' },
  { id: 'priorities', label: 'Next Actions', description: 'Your highest-priority open tasks with quick add.' },
  { id: 'upcoming', label: 'Upcoming Schedule', description: 'Next events, deadlines, and exams.' },
  {
    id: 'habits',
    label: 'Daily Habits',
    description: 'One-tap check-in for today’s active habits.',
    requiresCapability: 'habits',
  },
  { id: 'projects', label: 'Active Projects', description: 'Progress rings for projects currently in motion.' },
  { id: 'lifeBalance', label: 'Domain Balance', description: 'Visual balance across your active areas.' },
  { id: 'scratchpad', label: 'Scratchpad', description: 'Autosaved freeform notes for rapid thoughts.' },
];

export const ALL_OVERVIEW_SECTION_IDS: OverviewSectionId[] = OVERVIEW_SECTION_CATALOG.map((s) => s.id);

export const SIMPLE_OVERVIEW_SECTIONS: OverviewSectionId[] = [
  'today',
  'focus',
  'priorities',
  'upcoming',
  'habits',
];

export const FULL_OVERVIEW_SECTIONS: OverviewSectionId[] = [
  'today',
  'focus',
  'priorities',
  'upcoming',
  'habits',
  'projects',
  'lifeBalance',
  'scratchpad',
];

export function getEnvironmentStorageKey(uid: string): string {
  const safe = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${ENV_CONFIG_STORAGE_PREFIX}${safe}`;
}

export function viewToDestination(view: WorkspaceView): PrimaryDestination {
  switch (view) {
    case 'command':
      return 'overview';
    case 'tasks':
    case 'projects':
    case 'calendar':
    case 'agency':
    case 'finance':
      return 'organise';
    case 'vault':
    case 'inbox':
    case 'contacts':
    case 'student':
      return 'knowledge';
    case 'create':
      return 'create';
    case 'habits':
    case 'health':
    case 'reset':
      return 'growth';
    case 'settings':
    default:
      return 'overview';
  }
}

export function sanitizeCapabilityList(raw: unknown): CapabilityId[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(ALL_CAPABILITY_IDS);
  const out: CapabilityId[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    if (!allowed.has(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item as CapabilityId);
  }
  return out;
}

export function sanitizeOverviewSections(raw: unknown): OverviewSectionId[] {
  if (!Array.isArray(raw)) return [...SIMPLE_OVERVIEW_SECTIONS];
  const allowed = new Set<string>(ALL_OVERVIEW_SECTION_IDS);
  const out: OverviewSectionId[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    if (!allowed.has(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item as OverviewSectionId);
  }
  // Always ensure Overview retains a readable primary anchor.
  if (!out.includes('today')) out.unshift('today');
  return out.length > 0 ? out : [...SIMPLE_OVERVIEW_SECTIONS];
}

export function extractFirestoreModules(capabilities: CapabilityId[]): OptionalModuleId[] {
  const out: OptionalModuleId[] = [];
  if (capabilities.includes('academics')) out.push('academics');
  if (capabilities.includes('agency')) out.push('agency');
  if (capabilities.includes('finance')) out.push('finance');
  return out;
}

export function defaultEnvironmentConfig(
  profile?: Partial<Pick<UserProfileData, 'focusMode' | 'enabledModules' | 'onboardingCompleted'>>
): EnvironmentConfig {
  const pace = profile?.focusMode === 'full' ? 'full' : 'simple';
  const baseModules = profile?.enabledModules ?? [];
  const caps: CapabilityId[] = ['habits'];
  if (pace === 'full') {
    caps.push('health', 'contacts');
  }
  if (baseModules.includes('academics')) caps.push('academics');
  if (baseModules.includes('agency')) caps.push('agency');
  if (baseModules.includes('finance')) caps.push('finance');

  return {
    version: 1,
    enabledCapabilities: Array.from(new Set(caps)),
    overviewSections:
      pace === 'full' ? [...FULL_OVERVIEW_SECTIONS] : [...SIMPLE_OVERVIEW_SECTIONS],
    defaultDestination: 'overview',
    pace,
    feedbackTone: 'gentle',
    architectCompleted: Boolean(profile?.onboardingCompleted),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Safely migrates an existing user profile + optional local config without losing
 * any enabled Firestore module flags or overwriting newer cloud state with stale local data.
 */
export function migrateEnvironmentConfig(
  profile: Partial<Pick<UserProfileData, 'focusMode' | 'enabledModules' | 'onboardingCompleted' | 'environmentConfigJson'>>,
  rawLocal?: unknown
): EnvironmentConfig {
  const fallback = defaultEnvironmentConfig(profile);
  let cloudParsed: unknown = undefined;
  if (typeof profile.environmentConfigJson === 'string' && profile.environmentConfigJson.trim()) {
    try {
      cloudParsed = JSON.parse(profile.environmentConfigJson);
    } catch {
      cloudParsed = undefined;
    }
  }
  const localObj =
    rawLocal && typeof rawLocal === 'object' ? (rawLocal as Partial<EnvironmentConfig>) : null;
  const cloudObj =
    cloudParsed && typeof cloudParsed === 'object'
      ? (cloudParsed as Partial<EnvironmentConfig>)
      : null;

  // Choose cloud config when present and newer/equal, unless local has an unsynced pending edit that is strictly newer.
  let source: unknown = rawLocal;
  let pickedLocalPending = false;
  if (cloudObj) {
    const cloudTime = typeof cloudObj.updatedAt === 'string' ? cloudObj.updatedAt : '';
    const localTime = typeof localObj?.updatedAt === 'string' ? localObj.updatedAt : '';
    if (localObj?.syncPending && localTime > cloudTime) {
      source = localObj;
      pickedLocalPending = true;
    } else if (!localObj || cloudTime >= localTime) {
      source = cloudObj;
    }
  } else if (localObj?.syncPending) {
    pickedLocalPending = true;
  }

  if (!source || typeof source !== 'object') {
    return fallback;
  }
  const obj = source as Partial<EnvironmentConfig>;
  const localCaps = sanitizeCapabilityList(obj.enabledCapabilities);

  // Merge authoritative Firestore optional module flags so cross-device updates stay visible.
  const mergedCaps = new Set<CapabilityId>(localCaps);
  for (const mod of ['academics', 'agency', 'finance'] as OptionalModuleId[]) {
    if (profile.enabledModules?.includes(mod)) mergedCaps.add(mod);
    else mergedCaps.delete(mod);
  }

  const pace =
    profile.focusMode === 'full'
      ? 'full'
      : profile.focusMode === 'simple'
      ? 'simple'
      : obj.pace === 'full'
      ? 'full'
      : 'simple';
  const allowedDestinations = new Set<PrimaryDestination>(PRIMARY_DESTINATIONS.map((d) => d.id));
  const defaultDestination: PrimaryDestination =
    obj.defaultDestination && allowedDestinations.has(obj.defaultDestination)
      ? obj.defaultDestination
      : 'overview';
  const feedbackTone =
    obj.feedbackTone === 'direct' || obj.feedbackTone === 'quiet' || obj.feedbackTone === 'gentle'
      ? obj.feedbackTone
      : 'gentle';

  return {
    version: 1,
    enabledCapabilities: Array.from(mergedCaps),
    overviewSections: Array.isArray(obj.overviewSections)
      ? sanitizeOverviewSections(obj.overviewSections)
      : fallback.overviewSections,
    defaultDestination,
    pace,
    feedbackTone,
    architectCompleted: Boolean(obj.architectCompleted || profile.onboardingCompleted),
    architectSkipped: Boolean(obj.architectSkipped),
    architectSummary:
      typeof obj.architectSummary === 'string' ? obj.architectSummary.slice(0, 600) : undefined,
    understandingSummary:
      typeof obj.understandingSummary === 'string'
        ? obj.understandingSummary.slice(0, 600)
        : undefined,
    suggestedWorkflows: Array.isArray(obj.suggestedWorkflows)
      ? obj.suggestedWorkflows
          .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          .map((w) => w.trim().slice(0, 140))
          .slice(0, 5)
      : undefined,
    ...(obj.userLifeProfile ? { userLifeProfile: sanitizeUserLifeProfile(obj.userLifeProfile) } : {}),
    ...(typeof obj.lightDayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.lightDayIso)
      ? { lightDayIso: obj.lightDayIso }
      : {}),
    ...(typeof obj.freshStartDismissedIso === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(obj.freshStartDismissedIso)
      ? { freshStartDismissedIso: obj.freshStartDismissedIso }
      : {}),
    ...(typeof obj.lastActiveIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.lastActiveIso)
      ? { lastActiveIso: obj.lastActiveIso }
      : {}),
    ...(typeof obj.dismissedRhythmKey === 'string' &&
    /^\d{4}-\d{2}-\d{2}:(morning|midday|evening)$/.test(obj.dismissedRhythmKey)
      ? { dismissedRhythmKey: obj.dismissedRhythmKey }
      : {}),
    ...(typeof obj.missedDismissedIso === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(obj.missedDismissedIso)
      ? { missedDismissedIso: obj.missedDismissedIso }
      : {}),
    ...(pickedLocalPending ? { syncPending: true } : {}),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : fallback.updatedAt,
  };
}

const MAX_CLOUD_ENV_JSON_BYTES = 3900;

/**
 * Produces strictly valid JSON bounded to <= 3900 UTF-8 bytes by progressively compacting
 * optional prose fields. Never truncates a serialized JSON string arbitrarily.
 */
export function serializeEnvironmentConfigForCloud(config: EnvironmentConfig): string {
  const byteLen = (str: string) => new TextEncoder().encode(str).length;
  const safeLifeProfile = config.userLifeProfile
    ? sanitizeUserLifeProfile(config.userLifeProfile)
    : undefined;

  const compact: EnvironmentConfig = {
    version: 1,
    enabledCapabilities: sanitizeCapabilityList(config.enabledCapabilities),
    overviewSections: sanitizeOverviewSections(config.overviewSections),
    defaultDestination: config.defaultDestination,
    pace: config.pace,
    feedbackTone:
      config.feedbackTone === 'direct' || config.feedbackTone === 'quiet'
        ? config.feedbackTone
        : 'gentle',
    architectCompleted: Boolean(config.architectCompleted),
    ...(config.architectSkipped ? { architectSkipped: true } : {}),
    ...(config.architectSummary ? { architectSummary: config.architectSummary.slice(0, 400) } : {}),
    ...(config.understandingSummary
      ? { understandingSummary: config.understandingSummary.slice(0, 400) }
      : {}),
    ...(config.suggestedWorkflows?.length
      ? { suggestedWorkflows: config.suggestedWorkflows.slice(0, 4).map((w) => w.slice(0, 120)) }
      : {}),
    ...(safeLifeProfile ? { userLifeProfile: safeLifeProfile } : {}),
    ...(config.lightDayIso && /^\d{4}-\d{2}-\d{2}$/.test(config.lightDayIso)
      ? { lightDayIso: config.lightDayIso }
      : {}),
    ...(config.freshStartDismissedIso && /^\d{4}-\d{2}-\d{2}$/.test(config.freshStartDismissedIso)
      ? { freshStartDismissedIso: config.freshStartDismissedIso }
      : {}),
    ...(config.lastActiveIso && /^\d{4}-\d{2}-\d{2}$/.test(config.lastActiveIso)
      ? { lastActiveIso: config.lastActiveIso }
      : {}),
    ...(config.dismissedRhythmKey &&
    /^\d{4}-\d{2}-\d{2}:(morning|midday|evening)$/.test(config.dismissedRhythmKey)
      ? { dismissedRhythmKey: config.dismissedRhythmKey }
      : {}),
    ...(config.missedDismissedIso && /^\d{4}-\d{2}-\d{2}$/.test(config.missedDismissedIso)
      ? { missedDismissedIso: config.missedDismissedIso }
      : {}),
    updatedAt: config.updatedAt,
  };

  let serialized = JSON.stringify(compact);
  if (byteLen(serialized) <= MAX_CLOUD_ENV_JSON_BYTES) return serialized;

  // Step 1: Trim workflows
  delete compact.suggestedWorkflows;
  serialized = JSON.stringify(compact);
  if (byteLen(serialized) <= MAX_CLOUD_ENV_JSON_BYTES) return serialized;

  // Step 2: Trim understandingSummary
  delete compact.understandingSummary;
  serialized = JSON.stringify(compact);
  if (byteLen(serialized) <= MAX_CLOUD_ENV_JSON_BYTES) return serialized;

  // Step 3: Trim architectSummary
  delete compact.architectSummary;
  serialized = JSON.stringify(compact);
  if (byteLen(serialized) <= MAX_CLOUD_ENV_JSON_BYTES) return serialized;

  // Step 4: Strip optional freeform custom notes from life profile while keeping all selections intact
  if (compact.userLifeProfile) {
    compact.userLifeProfile = compactUserLifeProfileForCloud(compact.userLifeProfile, true);
    serialized = JSON.stringify(compact);
    if (byteLen(serialized) <= MAX_CLOUD_ENV_JSON_BYTES) return serialized;
  }

  throw new Error('Environment configuration exceeds supported cloud storage size.');
}

export function readLocalEnvironmentConfig(
  uid: string,
  profile: Partial<Pick<UserProfileData, 'focusMode' | 'enabledModules' | 'onboardingCompleted' | 'environmentConfigJson'>>
): EnvironmentConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return migrateEnvironmentConfig(profile);
  }
  try {
    const raw = window.localStorage.getItem(getEnvironmentStorageKey(uid));
    if (!raw) return migrateEnvironmentConfig(profile);
    return migrateEnvironmentConfig(profile, JSON.parse(raw));
  } catch {
    return migrateEnvironmentConfig(profile);
  }
}

export function writeLocalEnvironmentConfig(uid: string, config: EnvironmentConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getEnvironmentStorageKey(uid), JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function applyEnvironmentPatch(
  current: EnvironmentConfig,
  patch: {
    enableCapabilities?: CapabilityId[];
    disableCapabilities?: CapabilityId[];
    overviewSections?: OverviewSectionId[];
    defaultDestination?: PrimaryDestination;
    pace?: 'simple' | 'full';
    feedbackTone?: 'gentle' | 'direct' | 'quiet';
    summary?: string;
    understandingSummary?: string;
    suggestedWorkflows?: string[];
    userLifeProfile?: UserLifeProfile;
    lightDayIso?: string | null;
    freshStartDismissedIso?: string | null;
    lastActiveIso?: string | null;
    dismissedRhythmKey?: string | null;
    missedDismissedIso?: string | null;
    markArchitectCompleted?: boolean;
    markArchitectSkipped?: boolean;
    syncPending?: boolean;
  }
): EnvironmentConfig {
  const nextCaps = new Set<CapabilityId>(current.enabledCapabilities);
  if (patch.enableCapabilities) {
    for (const c of sanitizeCapabilityList(patch.enableCapabilities)) nextCaps.add(c);
  }
  if (patch.disableCapabilities) {
    for (const c of sanitizeCapabilityList(patch.disableCapabilities)) nextCaps.delete(c);
  }

  let nextSections = patch.overviewSections
    ? sanitizeOverviewSections(patch.overviewSections)
    : [...current.overviewSections];

  // Auto-hide overview habits widget when habits capability is explicitly disabled.
  if (!nextCaps.has('habits')) {
    nextSections = nextSections.filter((s) => s !== 'habits');
  } else if (patch.enableCapabilities?.includes('habits') && !nextSections.includes('habits')) {
    nextSections.push('habits');
  }

  const allowedDestinations = new Set<PrimaryDestination>(PRIMARY_DESTINATIONS.map((d) => d.id));
  const nextDest =
    patch.defaultDestination && allowedDestinations.has(patch.defaultDestination)
      ? patch.defaultDestination
      : current.defaultDestination;

  const nextTone =
    patch.feedbackTone === 'direct' ||
    patch.feedbackTone === 'quiet' ||
    patch.feedbackTone === 'gentle'
      ? patch.feedbackTone
      : current.feedbackTone || 'gentle';

  const nextLifeProfile = patch.userLifeProfile
    ? sanitizeUserLifeProfile(patch.userLifeProfile)
    : current.userLifeProfile;

  const next: EnvironmentConfig = {
    ...current,
    enabledCapabilities: Array.from(nextCaps),
    overviewSections: nextSections,
    defaultDestination: nextDest,
    pace: patch.pace ?? current.pace,
    feedbackTone: nextTone,
    architectCompleted: patch.markArchitectCompleted ?? current.architectCompleted,
    architectSkipped:
      patch.markArchitectCompleted === true
        ? false
        : patch.markArchitectSkipped ?? current.architectSkipped,
    architectSummary: patch.summary ? patch.summary.slice(0, 600) : current.architectSummary,
    understandingSummary: patch.understandingSummary
      ? patch.understandingSummary.slice(0, 600)
      : current.understandingSummary,
    suggestedWorkflows: patch.suggestedWorkflows
      ? patch.suggestedWorkflows.slice(0, 5).map((w) => w.slice(0, 140))
      : current.suggestedWorkflows,
    ...(nextLifeProfile ? { userLifeProfile: nextLifeProfile } : {}),
    updatedAt: new Date().toISOString(),
  };
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  if (patch.lightDayIso === null || patch.lightDayIso === '') {
    delete next.lightDayIso;
  } else if (typeof patch.lightDayIso === 'string' && isoRe.test(patch.lightDayIso)) {
    next.lightDayIso = patch.lightDayIso;
  } else if (current.lightDayIso && isoRe.test(current.lightDayIso)) {
    next.lightDayIso = current.lightDayIso;
  }
  if (patch.freshStartDismissedIso === null || patch.freshStartDismissedIso === '') {
    delete next.freshStartDismissedIso;
  } else if (
    typeof patch.freshStartDismissedIso === 'string' &&
    isoRe.test(patch.freshStartDismissedIso)
  ) {
    next.freshStartDismissedIso = patch.freshStartDismissedIso;
  } else if (current.freshStartDismissedIso && isoRe.test(current.freshStartDismissedIso)) {
    next.freshStartDismissedIso = current.freshStartDismissedIso;
  }
  if (patch.lastActiveIso === null || patch.lastActiveIso === '') {
    delete next.lastActiveIso;
  } else if (typeof patch.lastActiveIso === 'string' && isoRe.test(patch.lastActiveIso)) {
    next.lastActiveIso = patch.lastActiveIso;
  } else if (current.lastActiveIso && isoRe.test(current.lastActiveIso)) {
    next.lastActiveIso = current.lastActiveIso;
  }
  const rhythmKeyRe = /^\d{4}-\d{2}-\d{2}:(morning|midday|evening)$/;
  if (patch.dismissedRhythmKey === null || patch.dismissedRhythmKey === '') {
    delete next.dismissedRhythmKey;
  } else if (
    typeof patch.dismissedRhythmKey === 'string' &&
    rhythmKeyRe.test(patch.dismissedRhythmKey)
  ) {
    next.dismissedRhythmKey = patch.dismissedRhythmKey;
  } else if (current.dismissedRhythmKey && rhythmKeyRe.test(current.dismissedRhythmKey)) {
    next.dismissedRhythmKey = current.dismissedRhythmKey;
  }
  if (patch.missedDismissedIso === null || patch.missedDismissedIso === '') {
    delete next.missedDismissedIso;
  } else if (
    typeof patch.missedDismissedIso === 'string' &&
    isoRe.test(patch.missedDismissedIso)
  ) {
    next.missedDismissedIso = patch.missedDismissedIso;
  } else if (current.missedDismissedIso && isoRe.test(current.missedDismissedIso)) {
    next.missedDismissedIso = current.missedDismissedIso;
  }
  if (patch.syncPending === true) {
    next.syncPending = true;
  } else if (patch.syncPending === false) {
    delete next.syncPending;
  }
  return next;
}

export function isCapabilityEnabled(config: EnvironmentConfig, cap: CapabilityId): boolean {
  return config.enabledCapabilities.includes(cap);
}

export function isOverviewSectionVisible(
  config: EnvironmentConfig,
  section: OverviewSectionId
): boolean {
  if (section === 'habits' && !isCapabilityEnabled(config, 'habits')) return false;
  return config.overviewSections.includes(section);
}

/**
 * Resolves the safe landing view for a destination based on currently enabled capabilities.
 */
export function resolveDefaultViewForDestination(
  config: EnvironmentConfig,
  dest: PrimaryDestination
): WorkspaceView {
  if (dest === 'growth') {
    if (isCapabilityEnabled(config, 'habits')) return 'habits';
    if (isCapabilityEnabled(config, 'health')) return 'health';
    return 'reset';
  }
  return PRIMARY_DESTINATIONS.find((d) => d.id === dest)?.defaultView ?? 'command';
}
