import { OsCollectionName, OsPaginationMap, OsWorkspaceData } from '../types/os';
import { normalizeEnabledModules } from '../core/osEngine';
import { createCleanOsWorkspace } from '../core/osSeed';
import { sanitizeUserLifeProfile } from '../core/lifeProfile';
import {
  finiteNumber,
  normalizeClientRecord,
  normalizeCourseRecord,
  normalizeEnumValue,
  normalizeEventRecord,
  normalizeFinanceRecord,
  normalizeHabitRecord,
  normalizeProjectRecord,
  normalizeTaskRecord,
  normalizeVaultRecord,
  OS_LIMITS,
  sanitizeMultiline,
  sanitizeStringArray,
  sanitizeText,
  VALID_CURRENCIES,
} from '../core/osValidation';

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
const PREVIEW_SESSION_HINT_KEY = 'forma_has_preview_session_v1';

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

export function readPreviewSessionHint(): boolean {
  try {
    const explicit = localStorage.getItem(PREVIEW_SESSION_HINT_KEY);
    if (explicit === '0') return false;
    if (explicit === '1') return true;
    // Upgrade existing preview users who already have saved local workspace data
    return localStorage.getItem(LOCAL_PREVIEW_KEY) !== null;
  } catch {
    return false;
  }
}

export function writePreviewSessionHint(active: boolean): void {
  try {
    if (active) localStorage.setItem(PREVIEW_SESSION_HINT_KEY, '1');
    else localStorage.setItem(PREVIEW_SESSION_HINT_KEY, '0');
  } catch {
    // ignore storage errors
  }
}

export function loadPreviewOsWorkspace(): OsWorkspaceData {
  const clean = createCleanOsWorkspace('preview');
  try {
    const raw = localStorage.getItem(LOCAL_PREVIEW_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OsWorkspaceData> | null;
      if (
        parsed &&
        typeof parsed === 'object' &&
        (Array.isArray(parsed.tasks) ||
          Array.isArray(parsed.habits) ||
          Array.isArray(parsed.vault) ||
          typeof parsed.displayName === 'string')
      ) {
        const parsedEnvJson =
          typeof parsed.environmentConfigJson === 'string' && parsed.environmentConfigJson.length <= 4000
            ? parsed.environmentConfigJson
            : undefined;
        let fallbackLifeProfile: unknown = parsed.userLifeProfile;
        if (!fallbackLifeProfile && parsedEnvJson) {
          try {
            const envObj = JSON.parse(parsedEnvJson) as { userLifeProfile?: unknown };
            fallbackLifeProfile = envObj?.userLifeProfile;
          } catch {
            // ignore corrupt nested JSON
          }
        }
        return {
          ...clean,
          ownerId: 'preview',
          email: typeof parsed.email === 'string' && parsed.email.length <= OS_LIMITS.emailMax ? parsed.email : undefined,
          displayName: sanitizeText(parsed.displayName, OS_LIMITS.displayNameMax) || clean.displayName,
          theme: parsed.theme === 'dark' || parsed.theme === 'system' ? parsed.theme : readThemePreference(),
          editorFont: parsed.editorFont === 'serif' ? 'serif' : 'sans',
          readingWidth:
            parsed.readingWidth === 'narrow' || parsed.readingWidth === 'wide' ? parsed.readingWidth : 'standard',
          currencyCode: normalizeEnumValue(parsed.currencyCode, VALID_CURRENCIES, clean.currencyCode),
          gpaScale: parsed.gpaScale === '5.0_ph' ? '5.0_ph' : '4.0',
          studyStreak: Math.round(finiteNumber(parsed.studyStreak, 0, 0, 5000)),
          weeklyResetDoneIds: sanitizeStringArray(parsed.weeklyResetDoneIds, OS_LIMITS.weeklyResetMax, 64),
          enabledModules: normalizeEnabledModules(parsed.enabledModules),
          scratchpad: sanitizeMultiline(parsed.scratchpad, OS_LIMITS.scratchpadMax),
          weeklyReflection: sanitizeMultiline(parsed.weeklyReflection, OS_LIMITS.reflectionMax),
          focusMode: parsed.focusMode === 'simple' ? 'simple' : 'full',
          onboardingCompleted: Boolean(parsed.onboardingCompleted),
          onboardingStepId: sanitizeText(parsed.onboardingStepId, 64) || 'welcome',
          onboardingCompletedSteps: sanitizeStringArray(parsed.onboardingCompletedSteps, 30, 64),
          ...(parsedEnvJson ? { environmentConfigJson: parsedEnvJson } : {}),
          userLifeProfile: sanitizeUserLifeProfile(fallbackLifeProfile),
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks.map((t) => normalizeTaskRecord(t, 'preview')) : [],
          habits: Array.isArray(parsed.habits) ? parsed.habits.map((h) => normalizeHabitRecord(h, 'preview')) : [],
          projects: Array.isArray(parsed.projects) ? parsed.projects.map((p) => normalizeProjectRecord(p, 'preview')) : [],
          courses: Array.isArray(parsed.courses) ? parsed.courses.map((c) => normalizeCourseRecord(c, 'preview')) : [],
          clients: Array.isArray(parsed.clients) ? parsed.clients.map((cl) => normalizeClientRecord(cl, 'preview')) : [],
          finance: Array.isArray(parsed.finance) ? parsed.finance.map((f) => normalizeFinanceRecord(f, 'preview')) : [],
          vault: Array.isArray(parsed.vault) ? parsed.vault.map((v) => normalizeVaultRecord(v, 'preview')) : [],
          events: Array.isArray(parsed.events) ? parsed.events.map((e) => normalizeEventRecord(e, 'preview')) : [],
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
  customTaskText?: string;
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
    if (typeof parsed.customTaskText === 'string') {
      const clean = parsed.customTaskText.trim().slice(0, 120);
      if (clean) seed.customTaskText = clean;
    }
    if (!seed.primaryPull && !seed.bottleneck && !seed.energyWindow && !seed.customTaskText) {
      return null;
    }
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
  if (typeof next.customTaskText === 'string') {
    const clean = next.customTaskText.trim().slice(0, 120);
    if (clean) next.customTaskText = clean;
    else delete next.customTaskText;
  }
  try {
    localStorage.setItem(LANDING_SEED_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearLandingCustomTask(): void {
  const existing = readLandingSeed();
  if (!existing?.customTaskText) return;
  const rest: LandingSeed = { ...existing, updatedAt: Date.now() };
  delete rest.customTaskText;
  if (!rest.primaryPull && !rest.bottleneck && !rest.energyWindow) {
    clearLandingSeed();
    return;
  }
  try {
    localStorage.setItem(LANDING_SEED_KEY, JSON.stringify(rest));
  } catch {
    // ignore storage errors
  }
}

export function clearLandingSeed(): void {
  try {
    localStorage.removeItem(LANDING_SEED_KEY);
  } catch {
    // ignore storage errors
  }
}

const HOME_SCREEN_PROMPT_SEEN_KEY = 'forma_a2hs_seen_v1';

export function readHomeScreenPromptSeen(): boolean {
  try {
    return localStorage.getItem(HOME_SCREEN_PROMPT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeHomeScreenPromptSeen(): void {
  try {
    localStorage.setItem(HOME_SCREEN_PROMPT_SEEN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}
