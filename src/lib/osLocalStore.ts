import { OsCollectionName, OsPaginationMap, OsWorkspaceData } from '../types/os';
import { normalizeEnabledModules } from '../core/osEngine';
import { createCleanOsWorkspace } from '../core/osSeed';
import { sanitizeUserLifeProfile } from '../core/lifeProfile';

export const OS_PAGE_SIZES: Record<OsCollectionName, number> = {
  tasks: 120,
  habits: 50,
  projects: 60,
  courses: 40,
  clients: 60,
  finance: 120,
  vault: 100,
  events: 120,
};

const LOCAL_PREVIEW_KEY = 'forma_oryn_preview_v1';
const THEME_KEY = 'forma_theme_preference_v1';
const CLOUD_SESSION_HINT_KEY = 'forma_has_cloud_session_v1';

export function emptyOsPagination(): OsPaginationMap {
  return {
    tasks: { hasMore: false, loading: false, error: null },
    habits: { hasMore: false, loading: false, error: null },
    projects: { hasMore: false, loading: false, error: null },
    courses: { hasMore: false, loading: false, error: null },
    clients: { hasMore: false, loading: false, error: null },
    finance: { hasMore: false, loading: false, error: null },
    vault: { hasMore: false, loading: false, error: null },
    events: { hasMore: false, loading: false, error: null },
  };
}

export function readThemePreference(): 'light' | 'dark' | 'system' {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function writeThemePreference(theme: 'light' | 'dark' | 'system'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export function readCloudSessionHint(): boolean {
  try {
    return localStorage.getItem(CLOUD_SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeCloudSessionHint(active: boolean): void {
  try {
    if (active) localStorage.setItem(CLOUD_SESSION_HINT_KEY, '1');
    else localStorage.removeItem(CLOUD_SESSION_HINT_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadPreviewOsWorkspace(): OsWorkspaceData {
  const clean = createCleanOsWorkspace('preview');
  try {
    const raw = localStorage.getItem(LOCAL_PREVIEW_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OsWorkspaceData>;
      if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.habits)) {
        return {
          ...clean,
          ...parsed,
          ownerId: 'preview',
          enabledModules: normalizeEnabledModules(parsed.enabledModules),
          userLifeProfile: sanitizeUserLifeProfile(parsed.userLifeProfile),
          tasks: parsed.tasks,
          habits: parsed.habits,
          projects: Array.isArray(parsed.projects) ? parsed.projects : [],
          courses: Array.isArray(parsed.courses) ? parsed.courses : [],
          clients: Array.isArray(parsed.clients) ? parsed.clients : [],
          finance: Array.isArray(parsed.finance) ? parsed.finance : [],
          vault: Array.isArray(parsed.vault) ? parsed.vault : [],
          events: Array.isArray(parsed.events) ? parsed.events : [],
        };
      }
    }
  } catch {
    // fall back to clean workspace
  }
  clean.theme = readThemePreference();
  return clean;
}

export function savePreviewOsWorkspace(data: OsWorkspaceData): void {
  try {
    localStorage.setItem(LOCAL_PREVIEW_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors in preview mode
  }
}

export function resetPreviewOsWorkspace(): OsWorkspaceData {
  const clean = createCleanOsWorkspace('preview');
  clean.theme = readThemePreference();
  savePreviewOsWorkspace(clean);
  return clean;
}

const safeOwnerKey = (ownerId: string) =>
  (ownerId || 'preview').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';

export function readDismissedRhythmKey(ownerId: string): string | undefined {
  try {
    const v = localStorage.getItem(`forma.dismissedRhythm.v1.${safeOwnerKey(ownerId)}`);
    if (v && /^\d{4}-\d{2}-\d{2}:(morning|midday|evening)$/.test(v)) return v;
  } catch {
    // ignore storage errors
  }
  return undefined;
}

export function writeDismissedRhythmKey(ownerId: string, key: string): void {
  try {
    if (!key) {
      localStorage.removeItem(`forma.dismissedRhythm.v1.${safeOwnerKey(ownerId)}`);
    } else {
      localStorage.setItem(`forma.dismissedRhythm.v1.${safeOwnerKey(ownerId)}`, key);
    }
  } catch {
    // ignore storage errors
  }
}

export function readMissedDismissedIso(ownerId: string): string | undefined {
  try {
    const v = localStorage.getItem(`forma.missedDismissedIso.v1.${safeOwnerKey(ownerId)}`);
    if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  } catch {
    // ignore storage errors
  }
  return undefined;
}

export function writeMissedDismissedIso(ownerId: string, iso: string): void {
  try {
    if (!iso) {
      localStorage.removeItem(`forma.missedDismissedIso.v1.${safeOwnerKey(ownerId)}`);
    } else {
      localStorage.setItem(`forma.missedDismissedIso.v1.${safeOwnerKey(ownerId)}`, iso);
    }
  } catch {
    // ignore storage errors
  }
}

export function readHandledMissedHabitIds(ownerId: string, todayIso: string): string[] {
  try {
    const raw = localStorage.getItem(`forma.handledMissedHabits.v1.${safeOwnerKey(ownerId)}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { date?: string; ids?: unknown };
    if (parsed.date !== todayIso || !Array.isArray(parsed.ids)) return [];
    return parsed.ids.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function writeHandledMissedHabitIds(ownerId: string, todayIso: string, ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids)).slice(0, 100);
    localStorage.setItem(
      `forma.handledMissedHabits.v1.${safeOwnerKey(ownerId)}`,
      JSON.stringify({ date: todayIso, ids: unique })
    );
  } catch {
    // ignore storage errors
  }
}

export type LandingPullId = 'overwhelm' | 'consistency' | 'work_life_blur' | 'restart';
export type LandingBottleneckId = 'forgetting' | 'overwhelm' | 'shifting_schedule' | 'low_energy';
export type LandingEnergyWindowId = 'early_morning' | 'afternoon' | 'late_night';

export interface LandingSeed {
  primaryPull?: LandingPullId;
  bottleneck?: LandingBottleneckId;
  energyWindow?: LandingEnergyWindowId;
  updatedAt: number;
}

const LANDING_SEED_KEY = 'forma.landingSeed.v1';

const VALID_PULL_IDS = new Set<LandingPullId>([
  'overwhelm',
  'consistency',
  'work_life_blur',
  'restart',
]);

const VALID_BOTTLENECK_IDS = new Set<LandingBottleneckId>([
  'forgetting',
  'overwhelm',
  'shifting_schedule',
  'low_energy',
]);

const VALID_ENERGY_WINDOWS = new Set<LandingEnergyWindowId>([
  'early_morning',
  'afternoon',
  'late_night',
]);

export function readLandingSeed(): LandingSeed | null {
  try {
    const raw = localStorage.getItem(LANDING_SEED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LandingSeed> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const seed: LandingSeed = {
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
    if (typeof parsed.primaryPull === 'string' && VALID_PULL_IDS.has(parsed.primaryPull as LandingPullId)) {
      seed.primaryPull = parsed.primaryPull as LandingPullId;
    }
    if (
      typeof parsed.bottleneck === 'string' &&
      VALID_BOTTLENECK_IDS.has(parsed.bottleneck as LandingBottleneckId)
    ) {
      seed.bottleneck = parsed.bottleneck as LandingBottleneckId;
    }
    if (
      typeof parsed.energyWindow === 'string' &&
      VALID_ENERGY_WINDOWS.has(parsed.energyWindow as LandingEnergyWindowId)
    ) {
      seed.energyWindow = parsed.energyWindow as LandingEnergyWindowId;
    }
    if (!seed.primaryPull && !seed.bottleneck && !seed.energyWindow) return null;
    return seed;
  } catch {
    return null;
  }
}

export function writeLandingSeed(patch: Omit<LandingSeed, 'updatedAt'>): LandingSeed {
  const existing = readLandingSeed();
  const next: LandingSeed = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(LANDING_SEED_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearLandingSeed(): void {
  try {
    localStorage.removeItem(LANDING_SEED_KEY);
  } catch {
    // ignore storage errors
  }
}

