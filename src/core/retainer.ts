import type { AgencyClient } from '../types/os';

export const RETAINER_HOURS_MAX = 1000;
const NEAR_LIMIT = 0.8;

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

/** Negative values correct a mistaken entry. */
export function logRetainerHours(client: AgencyClient, hours: number, month = toMonthKey()): AgencyClient {
  const { used } = getRetainerStatus(client, month);
  return { ...client, hoursUsed: clampHours(used + hours), hoursMonth: month };
}

export function buildScopeNote(client: AgencyClient, month = toMonthKey()): string {
  const s = getRetainerStatus(client, month);
  const state =
    s.level === 'over'
      ? `we are ${s.over} h over the ${s.included} h included this month`
      : `we have used ${s.used} of the ${s.included} h included this month, leaving ${s.remaining} h`;
  return `Hi ${client.name}, a quick update on your retainer: ${state}. Before I start anything further, would you like me to bill the extra time or move it to next month?`;
}
