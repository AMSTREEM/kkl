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

export interface MorningBriefingSummary {
  bigMove: {
    title: string;
    detail: string;
    taskId?: string;
  };
  quickWins: Array<{
    id: string;
    title: string;
    detail: string;
  }>;
  warning: {
    kind: 'collision' | 'crm' | 'carryover' | 'clear';
    title: string;
    detail: string;
    view: 'tasks' | 'calendar' | 'agency' | 'contacts';
  };
}

const BRIEFING_PRIORITY_RANK: Record<'now' | 'high' | 'normal' | 'quick', number> = {
  now: 0,
  high: 1,
  normal: 2,
  quick: 3,
};

export function buildMorningBriefing(params: {
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: 'now' | 'high' | 'normal' | 'quick';
    dueDate: string;
    projectId?: string;
  }>;
  events: Array<{
    id: string;
    title: string;
    date: string;
    allDay: boolean;
    startTime: string;
    endTime: string;
    kind: string;
  }>;
  clients?: Array<{
    id: string;
    name: string;
    company?: string;
    stage: string;
    nextAction: string;
    nextActionDate: string;
  }>;
  contacts?: Array<{
    id: string;
    title: string;
    contactFollowUpDate?: string;
  }>;
  heavyGymLabelToday?: string | null;
  todayIso: string;
}): MorningBriefingSummary {
  const { tasks, events, clients = [], contacts = [], heavyGymLabelToday, todayIso } = params;
  const openTasks = tasks
    .filter((t) => t.status !== 'done')
    .slice()
    .sort((a, b) => {
      const pDiff = (BRIEFING_PRIORITY_RANK[a.priority] ?? 2) - (BRIEFING_PRIORITY_RANK[b.priority] ?? 2);
      if (pDiff !== 0) return pDiff;
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    });

  const topTask = openTasks[0];
  const bigMove = topTask
    ? {
        taskId: topTask.id,
        title: topTask.title,
        detail:
          topTask.dueDate && topTask.dueDate < todayIso
            ? 'Carried from earlier · highest leverage'
            : topTask.dueDate === todayIso
            ? 'Scheduled today · primary outcome'
            : `${topTask.priority.toUpperCase()} priority · primary move`,
      }
    : {
        title: 'Pick one non-negotiable for today',
        detail: 'Keep the morning lightweight until you name today’s main move.',
      };

  const quickWins = openTasks
    .filter((t) => t.id !== topTask?.id && (t.priority === 'quick' || t.priority === 'normal'))
    .sort((a, b) => (a.priority === 'quick' ? 0 : 1) - (b.priority === 'quick' ? 0 : 1))
    .slice(0, 2)
    .map((t) => ({
      id: t.id,
      title: t.title,
      detail: t.priority === 'quick' ? 'Quick win (<15m)' : 'Steady progress',
    }));

  const todayEvents = events.filter((e) => e.date === todayIso && !e.allDay && e.kind !== 'deadline');
  const longEventToday = todayEvents.find((e) => {
    if (!/^\d{2}:\d{2}$/.test(e.startTime) || !/^\d{2}:\d{2}$/.test(e.endTime)) return false;
    const [sh, sm] = e.startTime.split(':').map(Number);
    const [eh, em] = e.endTime.split(':').map(Number);
    return eh * 60 + em - (sh * 60 + sm) >= 90;
  });

  const dueClient = clients
    .filter((c) => c.stage !== 'completed' && Boolean(c.nextActionDate) && c.nextActionDate <= todayIso)
    .sort((a, b) => a.nextActionDate.localeCompare(b.nextActionDate))[0];

  const dueContact = contacts
    .filter((c) => Boolean(c.contactFollowUpDate) && c.contactFollowUpDate! <= todayIso)
    .sort((a, b) => (a.contactFollowUpDate || '').localeCompare(b.contactFollowUpDate || ''))[0];

  const carryoverCount = openTasks.filter((t) => Boolean(t.dueDate) && t.dueDate < todayIso).length;

  let warning: MorningBriefingSummary['warning'];
  if (heavyGymLabelToday && longEventToday) {
    warning = {
      kind: 'collision',
      title: `${heavyGymLabelToday} + ${longEventToday.title}`,
      detail: 'Heavy training collides with a 90m+ calendar block today — pace energy carefully.',
      view: 'calendar',
    };
  } else if (dueClient) {
    const label = dueClient.company ? `${dueClient.name} (${dueClient.company})` : dueClient.name;
    warning = {
      kind: 'crm',
      title: `Follow up: ${label}`,
      detail: dueClient.nextAction || `Due ${dueClient.nextActionDate}`,
      view: 'agency',
    };
  } else if (dueContact) {
    warning = {
      kind: 'crm',
      title: `Check in: ${dueContact.title}`,
      detail: `Relationship check-in scheduled ${dueContact.contactFollowUpDate}`,
      view: 'contacts',
    };
  } else if (carryoverCount > 0) {
    warning = {
      kind: 'carryover',
      title: `${carryoverCount} earlier ${carryoverCount === 1 ? 'task' : 'tasks'} open`,
      detail: 'Tap Recalibrate to ease spillover cleanly without losing momentum.',
      view: 'tasks',
    };
  } else {
    warning = {
      kind: 'clear',
      title: 'Zero schedule collisions',
      detail:
        todayEvents.length > 0
          ? `${todayEvents.length} timed block${todayEvents.length === 1 ? '' : 's'} queued today.`
          : 'Open runway for deep focus today.',
      view: 'calendar',
    };
  }

  return {
    bigMove,
    quickWins,
    warning,
  };
}

export function formatMorningNudgeSummary(params: {
  openTaskCount: number;
  overdueCount: number;
  topTaskTitle?: string;
  habitsOpenCount: number;
  quickWinCount?: number;
  warningHeadline?: string;
}): { title: string; body: string } {
  const { openTaskCount, overdueCount, topTaskTitle, habitsOpenCount, quickWinCount, warningHeadline } = params;
  const title = topTaskTitle
    ? `Morning Briefing · Big Move: ${topTaskTitle}`
    : `Morning Briefing · ${openTaskCount} task${openTaskCount === 1 ? '' : 's'} queued`;
  const parts: string[] = [];
  if (typeof quickWinCount === 'number' && quickWinCount > 0) {
    parts.push(`${quickWinCount} quick win${quickWinCount === 1 ? '' : 's'}`);
  } else if (openTaskCount > 0) {
    parts.push(`${openTaskCount} open task${openTaskCount === 1 ? '' : 's'}`);
  }
  if (warningHeadline) {
    parts.push(warningHeadline);
  } else if (overdueCount > 0) {
    parts.push(`${overdueCount} earlier to recalibrate`);
  }
  if (habitsOpenCount > 0) {
    parts.push(`${habitsOpenCount} habit${habitsOpenCount === 1 ? '' : 's'} open`);
  }
  return {
    title,
    body: parts.length > 0 ? `${parts.join(' · ')}.` : 'Your 3-minute morning briefing is ready.',
  };
}

export function dispatchMorningNudge(params: {
  openTaskCount: number;
  overdueCount: number;
  topTaskTitle?: string;
  habitsOpenCount: number;
  quickWinCount?: number;
  warningHeadline?: string;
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
