import {
  CapabilityId,
  EnvironmentConfig,
  OccupationSituationId,
  OverviewSectionId,
  UserLifeProfile,
  WorkspaceTrackId,
  WorkspaceView,
} from '../types/os';

export interface TrackPresetMeta {
  id: WorkspaceTrackId;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  audienceHint: string;
  pace: 'simple' | 'full';
  defaultOccupation: OccupationSituationId;
  enableCapabilities: CapabilityId[];
  disableCapabilities: CapabilityId[];
  overviewSections: OverviewSectionId[];
}

export interface TrackPrimaryNavItem {
  id: string;
  view: WorkspaceView;
  label: string;
  matchViews: WorkspaceView[];
}

export interface TrackSubnavItem {
  view: WorkspaceView;
  label: string;
  badge?: number;
}

export const WORKSPACE_TRACK_PRESETS: Record<WorkspaceTrackId, TrackPresetMeta> = {
  aspiring_builder: {
    id: 'aspiring_builder',
    label: 'Aspiring Builder',
    shortLabel: 'Builder',
    tagline: 'Start building & stay consistent',
    description:
      'Focused workspace for turning ideas into shipped projects. Cuts agency and finance clutter so your daily build target, habits, and inbox stay front and centre.',
    audienceHint: 'Group 1 · Wants to start building',
    pace: 'simple',
    defaultOccupation: 'side_builder',
    enableCapabilities: ['habits'],
    disableCapabilities: ['agency', 'finance'],
    overviewSections: ['today', 'focus', 'priorities', 'upcoming', 'habits', 'projects'],
  },
  solopreneur: {
    id: 'solopreneur',
    label: 'Solopreneur & Freelancer',
    shortLabel: 'Solopreneur',
    tagline: 'Manage clients, cashflow & life solo',
    description:
      'Full solo-operator workspace bringing active projects, client pipeline, follow-ups, monthly cashflow, habits, and weekly resets into one calm cockpit.',
    audienceHint: 'Group 2 · Already building solo',
    pace: 'full',
    defaultOccupation: 'freelancer',
    enableCapabilities: ['habits', 'contacts', 'agency', 'finance'],
    disableCapabilities: [],
    overviewSections: [
      'today',
      'focus',
      'priorities',
      'upcoming',
      'habits',
      'projects',
      'lifeBalance',
    ],
  },
};

export function isValidWorkspaceTrack(value: unknown): value is WorkspaceTrackId {
  return value === 'aspiring_builder' || value === 'solopreneur';
}

/**
 * Resolves the active dual-track mode for a user profile.
 * Explicit `workspaceTrack` always wins; otherwise falls back cleanly based on occupation.
 */
export function resolveWorkspaceTrack(profile?: UserLifeProfile | null): WorkspaceTrackId {
  if (isValidWorkspaceTrack(profile?.workspaceTrack)) {
    return profile.workspaceTrack;
  }
  if (profile?.occupation === 'entrepreneur' || profile?.occupation === 'freelancer') {
    return 'solopreneur';
  }
  return 'aspiring_builder';
}

export function getTrackPreset(track: WorkspaceTrackId): TrackPresetMeta {
  return WORKSPACE_TRACK_PRESETS[track];
}

export function getTrackDisplayLabel(track: WorkspaceTrackId): string {
  return WORKSPACE_TRACK_PRESETS[track].label;
}

/**
 * Computes non-destructive capability list when switching modes.
 * Preserves optional add-ons like `academics` so user opt-ins never disappear.
 */
export function applyTrackCapabilities(
  current: CapabilityId[],
  track: WorkspaceTrackId
): CapabilityId[] {
  const preset = WORKSPACE_TRACK_PRESETS[track];
  const next = new Set<CapabilityId>(current);
  for (const cap of preset.enableCapabilities) next.add(cap);
  for (const cap of preset.disableCapabilities) next.delete(cap);
  return Array.from(next);
}

/**
 * Returns the exact 4 primary top-bar / bottom-bar navigation destinations for each track.
 */
export function getTrackPrimaryNav(
  track: WorkspaceTrackId,
  _config?: Pick<EnvironmentConfig, 'enabledCapabilities'> | null
): TrackPrimaryNavItem[] {
  if (track === 'solopreneur') {
    return [
      { id: 'today', view: 'command', label: 'Today', matchViews: ['command'] },
      {
        id: 'work',
        view: 'tasks',
        label: 'Work',
        matchViews: ['tasks', 'projects', 'calendar'],
      },
      {
        id: 'clients',
        view: 'agency',
        label: 'Clients',
        matchViews: ['agency', 'contacts'],
      },
      { id: 'money', view: 'finance', label: 'Money', matchViews: ['finance'] },
    ];
  }

  return [
    { id: 'today', view: 'command', label: 'Today', matchViews: ['command'] },
    {
      id: 'build',
      view: 'tasks',
      label: 'Build',
      matchViews: ['tasks', 'projects', 'calendar'],
    },
    {
      id: 'habits',
      view: 'habits',
      label: 'Habits',
      matchViews: ['habits', 'health'],
    },
    {
      id: 'inbox',
      view: 'inbox',
      label: 'Inbox',
      matchViews: ['inbox', 'vault', 'create'],
    },
  ];
}

/**
 * Returns secondary enabled views placed cleanly inside the "More" menu.
 * Gym & Training and Academics only appear when explicitly opted in via Settings -> Optional Modules & Add-Ons.
 */
export function getTrackExtraLinks(
  track: WorkspaceTrackId,
  config?: Pick<EnvironmentConfig, 'enabledCapabilities'> | null
): Array<{ view: WorkspaceView; label: string }> {
  const caps = new Set<CapabilityId>(config?.enabledCapabilities ?? ['habits']);
  const primaryViews = new Set<WorkspaceView>(
    getTrackPrimaryNav(track, config).flatMap((item) => item.matchViews)
  );

  const candidates: Array<{ view: WorkspaceView; label: string; enabled: boolean }> = [
    { view: 'reset', label: 'Weekly Review', enabled: true },
    { view: 'projects', label: 'Projects & Goals', enabled: !primaryViews.has('projects') },
    { view: 'calendar', label: 'Calendar', enabled: !primaryViews.has('calendar') },
    { view: 'habits', label: 'Habits', enabled: !primaryViews.has('habits') && caps.has('habits') },
    { view: 'inbox', label: 'Inbox', enabled: !primaryViews.has('inbox') },
    { view: 'vault', label: 'Knowledge Vault', enabled: !primaryViews.has('vault') },
    { view: 'contacts', label: 'People', enabled: !primaryViews.has('contacts') && caps.has('contacts') },
    { view: 'agency', label: 'Clients', enabled: !primaryViews.has('agency') && caps.has('agency') },
    { view: 'finance', label: 'Money', enabled: !primaryViews.has('finance') && caps.has('finance') },
    { view: 'health', label: 'Gym & Training', enabled: !primaryViews.has('health') && caps.has('health') },
    { view: 'student', label: 'Academics', enabled: caps.has('academics') },
  ];

  const out: Array<{ view: WorkspaceView; label: string }> = [];
  const seen = new Set<WorkspaceView>();
  for (const c of candidates) {
    if (!c.enabled || seen.has(c.view)) continue;
    seen.add(c.view);
    out.push({ view: c.view, label: c.label });
  }
  return out;
}

/**
 * Resolves the compact sub-navigation strip for the currently active view & track.
 */
export function getTrackSubnavItems(
  track: WorkspaceTrackId,
  activeView: WorkspaceView,
  config: Pick<EnvironmentConfig, 'enabledCapabilities'> | null | undefined,
  inboxCount: number
): TrackSubnavItem[] {
  const caps = new Set<CapabilityId>(config?.enabledCapabilities ?? ['habits']);

  if (activeView === 'tasks' || activeView === 'projects' || activeView === 'calendar') {
    return [
      { view: 'tasks', label: 'Tasks' },
      { view: 'projects', label: 'Projects & Goals' },
      { view: 'calendar', label: 'Calendar' },
    ];
  }

  if (track === 'solopreneur' && (activeView === 'agency' || activeView === 'contacts')) {
    const items: TrackSubnavItem[] = [{ view: 'agency', label: 'Clients & Pipeline' }];
    if (caps.has('contacts') || activeView === 'contacts') {
      items.push({ view: 'contacts', label: 'People' });
    }
    return items.length > 1 ? items : [];
  }

  if (track === 'aspiring_builder' && (activeView === 'inbox' || activeView === 'vault' || activeView === 'create')) {
    return [
      { view: 'inbox', label: 'Inbox', badge: inboxCount > 0 ? inboxCount : undefined },
      { view: 'vault', label: 'Knowledge Vault' },
      { view: 'create', label: 'Create Studio' },
    ];
  }

  if (track === 'solopreneur' && (activeView === 'inbox' || activeView === 'vault' || activeView === 'create' || activeView === 'student')) {
    const items: TrackSubnavItem[] = [
      { view: 'inbox', label: 'Inbox', badge: inboxCount > 0 ? inboxCount : undefined },
      { view: 'vault', label: 'Knowledge Vault' },
    ];
    if (activeView === 'create') items.push({ view: 'create', label: 'Create Studio' });
    if (caps.has('academics')) items.push({ view: 'student', label: 'Academics' });
    return items;
  }

  if (activeView === 'habits' || activeView === 'health' || activeView === 'reset') {
    const items: TrackSubnavItem[] = [];
    if (caps.has('habits')) items.push({ view: 'habits', label: 'Habits' });
    if (caps.has('health')) items.push({ view: 'health', label: 'Gym' });
    items.push({ view: 'reset', label: 'Weekly Review' });
    return items.length > 1 ? items : [];
  }

  return [];
}
