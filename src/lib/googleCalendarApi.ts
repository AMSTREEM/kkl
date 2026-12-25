import {
  GoogleCalendarRemoteEvent,
  mapFormaEventToGoogleBody,
} from '../core/googleCalendarSync';
import { clearGoogleCalendarAccessToken } from './firebaseAuth';
import { OsCalendarEvent } from '../types/os';

const GOOGLE_CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

export class GoogleCalendarApiError extends Error {
  status: number;
  code: 'auth_expired' | 'api_error';

  constructor(message: string, status: number, code: 'auth_expired' | 'api_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function googleCalendarFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${GOOGLE_CALENDAR_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    clearGoogleCalendarAccessToken();
    throw new GoogleCalendarApiError(
      'Google Calendar access expired. Click Reconnect Google to refresh permission.',
      401,
      'auth_expired'
    );
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    const msg = body?.error?.message || `Google Calendar request failed (${res.status}).`;
    throw new GoogleCalendarApiError(msg, res.status, 'api_error');
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function fetchGoogleCalendarEvents(
  accessToken: string
): Promise<GoogleCalendarRemoteEvent[]> {
  const now = new Date();
  const minDt = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const maxDt = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    singleEvents: 'true',
    showDeleted: 'true',
    maxResults: '250',
    timeMin: minDt,
    timeMax: maxDt,
  });
  const data = await googleCalendarFetch<{ items?: GoogleCalendarRemoteEvent[] }>(
    accessToken,
    `/calendars/primary/events?${params.toString()}`,
    { method: 'GET' }
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  evt: OsCalendarEvent
): Promise<GoogleCalendarRemoteEvent> {
  const body = mapFormaEventToGoogleBody(evt);
  return googleCalendarFetch<GoogleCalendarRemoteEvent>(
    accessToken,
    '/calendars/primary/events',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function updateGoogleCalendarEvent(
  accessToken: string,
  googleEventId: string,
  evt: OsCalendarEvent
): Promise<GoogleCalendarRemoteEvent> {
  const body = mapFormaEventToGoogleBody(evt);
  return googleCalendarFetch<GoogleCalendarRemoteEvent>(
    accessToken,
    `/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  googleEventId: string
): Promise<void> {
  await googleCalendarFetch<void>(
    accessToken,
    `/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
    { method: 'DELETE' }
  );
}
