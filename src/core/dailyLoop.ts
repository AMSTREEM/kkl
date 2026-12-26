export interface DailyCloseRecord {
  closedDateIso: string;
  closedAt: string;
  tomorrowTaskId?: string;
  tomorrowTitle?: string;
  consistencyAtClose: number;
  bigMoveDone: boolean;
  habitsDone: number;
  habitsTotal: number;
}

export interface DailyCloseSummary {
  headline: string;
  detail: string;
  readyToClose: boolean;
  completionCount: number;
  totalCount: number;
}

export const DAILY_CLOSE_STORAGE_PREFIX = 'forma_daily_close_v1:';

export function getDailyCloseStorageKey(ownerId: string): string {
  const safe = (ownerId || 'preview').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'preview';
  return `${DAILY_CLOSE_STORAGE_PREFIX}${safe}`;
}

export function isDailyCloseValidForDate(
  record: DailyCloseRecord | null | undefined,
  todayIso: string
): boolean {
  return Boolean(record && record.closedDateIso === todayIso);
}

export function readDailyCloseRecord(ownerId: string, todayIso: string): DailyCloseRecord | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getDailyCloseStorageKey(ownerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyCloseRecord>;
    if (!parsed || typeof parsed !== 'object' || parsed.closedDateIso !== todayIso) {
      return null;
    }
    return {
      closedDateIso: todayIso,
      closedAt: typeof parsed.closedAt === 'string' ? parsed.closedAt : new Date().toISOString(),
      ...(typeof parsed.tomorrowTaskId === 'string' && parsed.tomorrowTaskId
        ? { tomorrowTaskId: parsed.tomorrowTaskId }
        : {}),
      ...(typeof parsed.tomorrowTitle === 'string' && parsed.tomorrowTitle.trim()
        ? { tomorrowTitle: parsed.tomorrowTitle.trim().slice(0, 180) }
        : {}),
      consistencyAtClose: Number.isFinite(parsed.consistencyAtClose)
        ? Math.max(0, Math.min(100, Math.round(Number(parsed.consistencyAtClose))))
        : 0,
      bigMoveDone: Boolean(parsed.bigMoveDone),
      habitsDone: Number.isFinite(parsed.habitsDone) ? Math.max(0, Math.round(Number(parsed.habitsDone))) : 0,
      habitsTotal: Number.isFinite(parsed.habitsTotal)
        ? Math.max(0, Math.round(Number(parsed.habitsTotal)))
        : 0,
    };
  } catch {
    return null;
  }
}

export function writeDailyCloseRecord(ownerId: string, record: DailyCloseRecord): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getDailyCloseStorageKey(ownerId), JSON.stringify(record));
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

export function clearDailyCloseRecord(ownerId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getDailyCloseStorageKey(ownerId));
  } catch {
    // Ignore storage errors cleanly
  }
}

export function buildDailyCloseSummary(input: {
  hasBigMove: boolean;
  bigMoveDone: boolean;
  habitsDone: number;
  habitsTotal: number;
  consistencyPct: number;
}): DailyCloseSummary {
  const habitCount = Math.min(3, Math.max(0, input.habitsTotal));
  const habitsFinished = Math.min(habitCount, Math.max(0, input.habitsDone));
  const totalCount = (input.hasBigMove ? 1 : 0) + habitCount;
  const completionCount = (input.bigMoveDone ? 1 : 0) + habitsFinished;

  if (totalCount === 0) {
    return {
      headline: 'Set one move to make today count.',
      detail: 'Even a 10-minute step moves your 30-day ratio forward.',
      readyToClose: true,
      completionCount: 0,
      totalCount: 0,
    };
  }

  if (completionCount === totalCount) {
    return {
      headline: 'Everything that mattered today is done.',
      detail: `Close the loop to lock ${Math.round(input.consistencyPct)}% consistency and prep tomorrow.`,
      readyToClose: true,
      completionCount,
      totalCount,
    };
  }

  if (input.bigMoveDone) {
    return {
      headline: 'Big Move shipped. Close anytime.',
      detail: `${completionCount} of ${totalCount} checked · ${Math.round(input.consistencyPct)}% 30-day ratio.`,
      readyToClose: true,
      completionCount,
      totalCount,
    };
  }

  return {
    headline: 'Finish today cleanly—no guilt if you wrap early.',
    detail: `${completionCount} of ${totalCount} checked · Closing now preps tomorrow’s #1 move.`,
    readyToClose: true,
    completionCount,
    totalCount,
  };
}
