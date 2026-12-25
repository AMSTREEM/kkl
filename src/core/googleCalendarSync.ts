import { OS_LIMITS, sanitizeMultiline, sanitizeText } from './osValidation';
import { addDaysIso } from './osEngine';
import { OsCalendarEvent } from '../types/os';

export interface GoogleCalendarEventTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

export interface GoogleCalendarRemoteEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  updated?: string;
  start?: GoogleCalendarEventTime;
  end?: GoogleCalendarEventTime;
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

export interface CalendarSyncPlan {
  toCreateLocal: Array<Omit<OsCalendarEvent, 'id' | 'ownerId'>>;
  toUpdateLocal: OsCalendarEvent[];
  toDeleteLocalIds: string[];
  toCreateRemote: OsCalendarEvent[];
  toUpdateRemote: Array<{ googleEventId: string; local: OsCalendarEvent }>;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDateTimeOffset(dateIso: string, hhmm: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [hh, mm] = (hhmm || '09:00').split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  const offsetMin = -dt.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const offH = pad2(Math.floor(abs / 60));
  const offM = pad2(abs % 60);
  return `${dateIso}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}:00${sign}${offH}:${offM}`;
}

function extractDateAndTime(t?: GoogleCalendarEventTime): {
  date: string;
  timeHHMM: string;
  allDay: boolean;
} | null {
  if (!t) return null;
  if (typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date)) {
    return { date: t.date, timeHHMM: '', allDay: true };
  }
  if (typeof t.dateTime === 'string' && t.dateTime.length >= 16) {
    const parsed = new Date(t.dateTime);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = pad2(parsed.getMonth() + 1);
      const d = pad2(parsed.getDate());
      const hh = pad2(parsed.getHours());
      const mm = pad2(parsed.getMinutes());
      return { date: `${y}-${m}-${d}`, timeHHMM: `${hh}:${mm}`, allDay: false };
    }
    const isoMatch = t.dateTime.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    if (isoMatch) {
      return { date: isoMatch[1], timeHHMM: isoMatch[2], allDay: false };
    }
  }
  return null;
}

export function mapGoogleEventToForma(
  remote: GoogleCalendarRemoteEvent
): Omit<OsCalendarEvent, 'id' | 'ownerId'> | null {
  if (!remote || !remote.id || remote.status === 'cancelled') return null;
  const startInfo = extractDateAndTime(remote.start);
  if (!startInfo) return null;

  const endInfo = extractDateAndTime(remote.end);
  const allDay = startInfo.allDay;
  let endTime = '';
  if (!allDay && endInfo && !endInfo.allDay && endInfo.date === startInfo.date) {
    endTime = endInfo.timeHHMM >= startInfo.timeHHMM ? endInfo.timeHHMM : '';
  }

  return {
    title: sanitizeText(remote.summary || 'Google Event', OS_LIMITS.eventTitleMax) || 'Google Event',
    notes: sanitizeMultiline(remote.description || '', OS_LIMITS.eventNotesMax),
    kind: 'event',
    domain: 'life',
    date: startInfo.date,
    allDay,
    startTime: allDay ? '' : startInfo.timeHHMM,
    endTime,
    projectId: '',
    courseId: '',
    clientId: '',
    googleEventId: remote.id.slice(0, 160),
    syncSource: 'google',
    ...(typeof remote.updated === 'string' && remote.updated
      ? { googleUpdatedAt: remote.updated.slice(0, 48) }
      : {}),
  };
}

export function mapFormaEventToGoogleBody(
  evt: OsCalendarEvent,
  timeZone?: string
): Record<string, unknown> {
  const safeTitle = sanitizeText(evt.title, OS_LIMITS.eventTitleMax) || 'FORMA Block';
  const safeNotes = sanitizeMultiline(evt.notes, OS_LIMITS.eventNotesMax);
  const resolvedTz =
    timeZone ||
    (typeof Intl !== 'undefined' ? new Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC');

  if (evt.allDay || !evt.startTime) {
    return {
      summary: safeTitle,
      description: safeNotes,
      start: { date: evt.date },
      end: { date: addDaysIso(evt.date, 1) },
      extendedProperties: {
        private: {
          formaId: evt.id,
          formaKind: evt.kind,
        },
      },
    };
  }

  const startHHMM = evt.startTime;
  const [sh, sm] = startHHMM.split(':').map(Number);
  const defaultEndH = Math.min(23, (Number.isFinite(sh) ? sh : 9) + 1);
  const fallbackEnd = `${pad2(defaultEndH)}:${pad2(Number.isFinite(sm) ? sm : 0)}`;
  const endHHMM = evt.endTime && evt.endTime > startHHMM ? evt.endTime : fallbackEnd;

  return {
    summary: safeTitle,
    description: safeNotes,
    start: {
      dateTime: formatLocalDateTimeOffset(evt.date, startHHMM),
      timeZone: resolvedTz,
    },
    end: {
      dateTime: formatLocalDateTimeOffset(evt.date, endHHMM),
      timeZone: resolvedTz,
    },
    extendedProperties: {
      private: {
        formaId: evt.id,
        formaKind: evt.kind,
      },
    },
  };
}

function eventsDifferFromMapped(
  local: OsCalendarEvent,
  mapped: Omit<OsCalendarEvent, 'id' | 'ownerId'>
): boolean {
  return (
    local.title !== mapped.title ||
    local.notes !== mapped.notes ||
    local.date !== mapped.date ||
    local.allDay !== mapped.allDay ||
    (local.startTime || '') !== (mapped.startTime || '') ||
    (local.endTime || '') !== (mapped.endTime || '')
  );
}

export function planBidirectionalCalendarSync(
  localEvents: OsCalendarEvent[],
  remoteEvents: GoogleCalendarRemoteEvent[]
): CalendarSyncPlan {
  const plan: CalendarSyncPlan = {
    toCreateLocal: [],
    toUpdateLocal: [],
    toDeleteLocalIds: [],
    toCreateRemote: [],
    toUpdateRemote: [],
  };

  const localByGoogleId = new Map<string, OsCalendarEvent>();
  const localByFormaId = new Map<string, OsCalendarEvent>();
  for (const evt of localEvents) {
    localByFormaId.set(evt.id, evt);
    if (evt.googleEventId) {
      localByGoogleId.set(evt.googleEventId, evt);
    }
  }

  const seenRemoteIds = new Set<string>();

  for (const remote of remoteEvents) {
    if (!remote.id) continue;
    seenRemoteIds.add(remote.id);

    const linkedLocal =
      localByGoogleId.get(remote.id) ||
      (remote.extendedProperties?.private?.formaId
        ? localByFormaId.get(remote.extendedProperties.private.formaId)
        : undefined);

    if (remote.status === 'cancelled') {
      if (linkedLocal && linkedLocal.syncSource === 'google') {
        plan.toDeleteLocalIds.push(linkedLocal.id);
      }
      continue;
    }

    const mapped = mapGoogleEventToForma(remote);
    if (!mapped) continue;

    if (!linkedLocal) {
      plan.toCreateLocal.push(mapped);
      continue;
    }

    if (eventsDifferFromMapped(linkedLocal, mapped)) {
      const remoteUpdatedMs = remote.updated ? Date.parse(remote.updated) : 0;
      const storedGoogleMs = linkedLocal.googleUpdatedAt ? Date.parse(linkedLocal.googleUpdatedAt) : 0;
      const localUpdatedMs = linkedLocal.updatedAt ? Date.parse(linkedLocal.updatedAt) : 0;

      if (remoteUpdatedMs > storedGoogleMs && remoteUpdatedMs >= localUpdatedMs) {
        plan.toUpdateLocal.push({
          ...linkedLocal,
          title: mapped.title,
          notes: mapped.notes,
          date: mapped.date,
          allDay: mapped.allDay,
          startTime: mapped.startTime,
          endTime: mapped.endTime,
          googleEventId: remote.id.slice(0, 160),
          syncSource: linkedLocal.syncSource || 'google',
          googleUpdatedAt: mapped.googleUpdatedAt,
        });
      } else {
        plan.toUpdateRemote.push({
          googleEventId: remote.id,
          local: linkedLocal,
        });
      }
    }
  }

  for (const evt of localEvents) {
    if (!evt.googleEventId) {
      plan.toCreateRemote.push(evt);
    } else if (!seenRemoteIds.has(evt.googleEventId) && evt.syncSource === 'forma') {
      plan.toCreateRemote.push(evt);
    }
  }

  return plan;
}
