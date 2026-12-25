import { OsCalendarEvent, TaskItem, TaskRecurrence } from '../types/os';
import { addDaysIso } from './osEngine';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

function toCompactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function addMinutesToHHMM(hhmm: string, deltaMinutes: number): { timeHHMM: string; dayOffset: number } {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) {
    return { timeHHMM: '10:00', dayOffset: 0 };
  }
  const total = h * 60 + m + deltaMinutes;
  const dayOffset = Math.floor(total / 1440);
  const wrapped = ((total % 1440) + 1440) % 1440;
  const nh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const nm = String(wrapped % 60).padStart(2, '0');
  return { timeHHMM: `${nh}:${nm}`, dayOffset };
}

function toCompactDateTime(isoDate: string, hhmm: string): string {
  const cleanDate = toCompactDate(isoDate);
  const [hStr = '09', mStr = '00'] = hhmm.split(':');
  return `${cleanDate}T${hStr.padStart(2, '0')}${mStr.padStart(2, '0')}00`;
}

export function recurrenceToRRule(recurrence?: TaskRecurrence): string | null {
  if (!recurrence || recurrence === 'none') return null;
  if (recurrence === 'daily') return 'FREQ=DAILY';
  if (recurrence === 'weekdays') return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
  if (recurrence === 'weekly') return 'FREQ=WEEKLY';
  if (recurrence === 'monthly') return 'FREQ=MONTHLY';
  return null;
}

function formatUtcStamp(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

export function buildIcsCalendar(
  events: OsCalendarEvent[],
  tasks: TaskItem[],
  options?: { calendarName?: string; includeOpenTasks?: boolean; now?: Date }
): string {
  const calendarName = options?.calendarName || 'FORMA Schedule';
  const includeOpenTasks = options?.includeOpenTasks ?? true;
  const dtStamp = formatUtcStamp(options?.now);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Amstreem//FORMA Personal Operating Environment//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const evt of events) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(evt.date)) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:evt-${evt.id}@forma.amstreem.com`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`SUMMARY:${escapeIcsText(evt.title)}`);
    if (evt.notes) {
      lines.push(`DESCRIPTION:${escapeIcsText(evt.notes)}`);
    }
    lines.push(`CATEGORIES:${escapeIcsText(`${evt.kind.toUpperCase()},${evt.domain.toUpperCase()}`)}`);
    if (evt.allDay || !evt.startTime) {
      const endIso = addDaysIso(evt.date, 1);
      lines.push(`DTSTART;VALUE=DATE:${toCompactDate(evt.date)}`);
      lines.push(`DTEND;VALUE=DATE:${toCompactDate(endIso)}`);
    } else {
      const startDt = toCompactDateTime(evt.date, evt.startTime);
      let endDateIso = evt.date;
      let endHHMM = evt.endTime;
      if (!endHHMM || endHHMM <= evt.startTime) {
        const computed = addMinutesToHHMM(evt.startTime, 60);
        endHHMM = computed.timeHHMM;
        if (computed.dayOffset > 0) endDateIso = addDaysIso(evt.date, computed.dayOffset);
      }
      lines.push(`DTSTART:${startDt}`);
      lines.push(`DTEND:${toCompactDateTime(endDateIso, endHHMM)}`);
    }
    lines.push('END:VEVENT');
  }

  if (includeOpenTasks) {
    for (const task of tasks) {
      if (task.status === 'done' || !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) continue;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:task-${task.id}@forma.amstreem.com`);
      lines.push(`DTSTAMP:${dtStamp}`);
      const prefix = task.isExam ? '[Exam] ' : '';
      lines.push(`SUMMARY:${escapeIcsText(`${prefix}${task.title}`)}`);
      if (task.notes) {
        lines.push(`DESCRIPTION:${escapeIcsText(task.notes)}`);
      }
      const rrule = recurrenceToRRule(task.recurrence);
      if (rrule) {
        lines.push(`RRULE:${rrule}`);
      }
      if (task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime)) {
        const computed = addMinutesToHHMM(task.dueTime, 30);
        const endDateIso = computed.dayOffset > 0 ? addDaysIso(task.dueDate, computed.dayOffset) : task.dueDate;
        lines.push(`DTSTART:${toCompactDateTime(task.dueDate, task.dueTime)}`);
        lines.push(`DTEND:${toCompactDateTime(endDateIso, computed.timeHHMM)}`);
      } else {
        const endIso = addDaysIso(task.dueDate, 1);
        lines.push(`DTSTART;VALUE=DATE:${toCompactDate(task.dueDate)}`);
        lines.push(`DTEND;VALUE=DATE:${toCompactDate(endIso)}`);
      }
      lines.push('END:VEVENT');
    }
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function buildGoogleCalendarUrl(item: {
  title: string;
  date: string;
  allDay?: boolean;
  startTime?: string;
  endTime?: string;
  notes?: string;
  recurrence?: TaskRecurrence;
}): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : '2026-01-01';
  let datesParam = '';
  if (item.allDay || !item.startTime) {
    datesParam = `${toCompactDate(safeDate)}/${toCompactDate(addDaysIso(safeDate, 1))}`;
  } else {
    let endDateIso = safeDate;
    let endHHMM = item.endTime;
    if (!endHHMM || endHHMM <= item.startTime) {
      const computed = addMinutesToHHMM(item.startTime, 60);
      endHHMM = computed.timeHHMM;
      if (computed.dayOffset > 0) endDateIso = addDaysIso(safeDate, computed.dayOffset);
    }
    datesParam = `${toCompactDateTime(safeDate, item.startTime)}/${toCompactDateTime(endDateIso, endHHMM)}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.title || 'Scheduled Session',
    dates: datesParam,
  });
  if (item.notes) {
    params.set('details', item.notes);
  }
  const rrule = recurrenceToRRule(item.recurrence);
  if (rrule) {
    params.set('recur', `RRULE:${rrule}`);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
