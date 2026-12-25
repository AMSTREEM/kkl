export interface MorningNudgePrefs {
  enabled: boolean;
  timeHHMM: string;
  lastSentIso: string;
}

const DEFAULT_PREFS: MorningNudgePrefs = {
  enabled: false,
  timeHHMM: '08:30',
  lastSentIso: '',
};

export function getMorningNudgeStorageKey(ownerId: string): string {
  return `forma_morning_nudge_v1:${ownerId || 'preview'}`;
}

export function readMorningNudgePrefs(ownerId: string): MorningNudgePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(getMorningNudgeStorageKey(ownerId));
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<MorningNudgePrefs>;
    const validTime =
      typeof parsed.timeHHMM === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.timeHHMM)
        ? parsed.timeHHMM
        : DEFAULT_PREFS.timeHHMM;
    return {
      enabled: Boolean(parsed.enabled),
      timeHHMM: validTime,
      lastSentIso: typeof parsed.lastSentIso === 'string' ? parsed.lastSentIso : '',
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writeMorningNudgePrefs(ownerId: string, prefs: MorningNudgePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getMorningNudgeStorageKey(ownerId), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNudgeNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function shouldTriggerMorningNudge(
  prefs: MorningNudgePrefs,
  nowHHMM: string,
  todayIso: string,
  openTaskCount: number
): boolean {
  if (!prefs.enabled) return false;
  if (openTaskCount <= 0) return false;
  if (prefs.lastSentIso === todayIso) return false;
  return nowHHMM >= prefs.timeHHMM;
}

export function formatMorningNudgeSummary(params: {
  openTaskCount: number;
  overdueCount: number;
  topTaskTitle?: string;
  habitsOpenCount: number;
}): { title: string; body: string } {
  const { openTaskCount, overdueCount, topTaskTitle, habitsOpenCount } = params;
  const title = topTaskTitle
    ? `Morning focus: ${topTaskTitle}`
    : `${openTaskCount} task${openTaskCount === 1 ? '' : 's'} queued today`;
  const parts: string[] = [];
  if (openTaskCount > 0) {
    parts.push(`${openTaskCount} open task${openTaskCount === 1 ? '' : 's'}`);
  }
  if (overdueCount > 0) {
    parts.push(`${overdueCount} carried over`);
  }
  if (habitsOpenCount > 0) {
    parts.push(`${habitsOpenCount} habit${habitsOpenCount === 1 ? '' : 's'} left`);
  }
  return {
    title,
    body: parts.length > 0 ? `${parts.join(' · ')}. Take today one step at a time.` : 'Your morning plan is ready.',
  };
}

export function dispatchMorningNudge(params: {
  openTaskCount: number;
  overdueCount: number;
  topTaskTitle?: string;
  habitsOpenCount: number;
  pushToast: (msg: string, tone?: 'neutral' | 'positive' | 'danger') => void;
}): void {
  const summary = formatMorningNudgeSummary(params);
  if (typeof window !== 'undefined' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const notification = new Notification(summary.title, {
        body: summary.body,
        icon: '/pwa-192x192.png',
        tag: 'forma-morning-nudge',
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
  params.pushToast(`${summary.title} — ${summary.body}`, 'neutral');
}
