import type { AgencyClient, WorkLogEntry } from '../types/os';

export const RETAINER_HOURS_MAX = 1000;
const NEAR_LIMIT = 0.8;
export const WORK_LOG_MAX = 100;
const NOTE_MAX = 140;

export type RetainerLevel = 'untracked' | 'ok' | 'near' | 'over';

export interface RetainerStatus {
  included: number;
  used: number;
  remaining: number;
  over: number;
  level: RetainerLevel;
}

export function toMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function clampHours(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) ? round(Math.min(RETAINER_HOURS_MAX, Math.max(0, n))) : 0;
}

/** Hours logged in an earlier month do not count against this month. */
export function getRetainerStatus(client: AgencyClient, month = toMonthKey()): RetainerStatus {
  const included = clampHours(client.hoursIncluded);
  const used = client.hoursMonth === month ? clampHours(client.hoursUsed) : 0;
  const level: RetainerLevel =
    included === 0 ? 'untracked' : used > included ? 'over' : used >= included * NEAR_LIMIT ? 'near' : 'ok';
  return {
    included,
    used,
    remaining: round(Math.max(0, included - used)),
    over: included > 0 ? round(Math.max(0, used - included)) : 0,
    level,
  };
}

export function cleanWorkLog(raw: unknown): WorkLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e && typeof e === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date)))
    .map((e): WorkLogEntry => {
      const hours = Number(e.hours);
      return {
        date: String(e.date),
        hours: Number.isFinite(hours) ? round(Math.max(-RETAINER_HOURS_MAX, Math.min(RETAINER_HOURS_MAX, hours))) : 0,
        note: String(e.note ?? '').trim().slice(0, NOTE_MAX),
        kind: e.kind === 'approval' ? 'approval' : 'work',
      };
    })
    .slice(-WORK_LOG_MAX);
}

export function toDayKey(date = new Date()): string {
  return `${toMonthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Negative values correct a mistaken entry. */
export function logRetainerHours(client: AgencyClient, hours: number, note = '', day = toDayKey()): AgencyClient {
  const month = day.slice(0, 7);
  const { used } = getRetainerStatus(client, month);
  const next = clampHours(used + hours);
  const workLog = cleanWorkLog([...(client.workLog ?? []), { date: day, hours: round(next - used), note, kind: 'work' }]);
  return { ...client, hoursUsed: next, hoursMonth: month, workLog };
}

/** Records that the client agreed to the time over scope. */
export function recordApproval(client: AgencyClient, note = '', day = toDayKey()): AgencyClient {
  const month = day.slice(0, 7);
  const extra = round(getRetainerStatus(client, month).over - approvedHours(client, month));
  if (extra <= 0) return client;
  const workLog = cleanWorkLog([...(client.workLog ?? []), { date: day, hours: extra, note, kind: 'approval' }]);
  return { ...client, workLog };
}

export function approvedHours(client: AgencyClient, month = toMonthKey()): number {
  return round(
    cleanWorkLog(client.workLog)
      .filter((e) => e.kind === 'approval' && e.date.startsWith(month))
      .reduce((sum, e) => sum + e.hours, 0)
  );
}

export function buildStatement(client: AgencyClient, month = toMonthKey()): string {
  const s = getRetainerStatus(client, month);
  const entries = cleanWorkLog(client.workLog).filter((e) => e.date.startsWith(month));
  const lines = entries.map((e) =>
    e.kind === 'approval'
      ? `${e.date}  Approved ${e.hours} h extra${e.note ? `: ${e.note}` : ''}`
      : `${e.date}  ${e.hours} h  ${e.note || 'Retainer work'}`
  );
  return [
    `Scope receipt for ${client.company}, ${month}`,
    '',
    ...(lines.length ? lines : ['No work logged this month.']),
    '',
    `Included: ${s.included} h`,
    `Used: ${s.used} h`,
    s.over > 0 ? `Over scope: ${s.over} h (approval recorded for ${approvedHours(client, month)} h)` : `Remaining: ${s.remaining} h`,
  ].join('\n');
}

export function buildScopeNote(client: AgencyClient, month = toMonthKey()): string {
  const s = getRetainerStatus(client, month);
  const state =
    s.level === 'over'
      ? `we are ${s.over} h over the ${s.included} h included this month`
      : `we have used ${s.used} of the ${s.included} h included this month, leaving ${s.remaining} h`;
  return `Hi ${client.name}, a quick update on your retainer: ${state}. Before I start anything further, would you like me to bill the extra time or move it to next month?`;
}
