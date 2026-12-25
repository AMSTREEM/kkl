import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLocalDateTimeOffset,
  mapFormaEventToGoogleBody,
  mapGoogleEventToForma,
  planBidirectionalCalendarSync,
} from './googleCalendarSync';
import { OsCalendarEvent } from '../types/os';

function sampleLocal(overrides: Partial<OsCalendarEvent> = {}): OsCalendarEvent {
  return {
    id: 'evt_1',
    ownerId: 'u1',
    title: 'Design Sprint Review',
    notes: 'Walk through desktop and mobile layouts.',
    kind: 'event',
    domain: 'agency',
    date: '2026-05-14',
    allDay: false,
    startTime: '10:00',
    endTime: '11:30',
    projectId: '',
    courseId: '',
    clientId: '',
    ...overrides,
  };
}

test('mapGoogleEventToForma maps all-day and timed Google events cleanly and skips cancelled', () => {
  assert.equal(mapGoogleEventToForma({ id: 'g0', status: 'cancelled' }), null);

  const allDayMapped = mapGoogleEventToForma({
    id: 'g1',
    status: 'confirmed',
    summary: 'Deep Focus Retreat',
    description: 'Offsite planning day',
    start: { date: '2026-06-01' },
    end: { date: '2026-06-02' },
    updated: '2026-05-01T12:00:00.000Z',
  });
  assert.ok(allDayMapped);
  assert.equal(allDayMapped.title, 'Deep Focus Retreat');
  assert.equal(allDayMapped.allDay, true);
  assert.equal(allDayMapped.date, '2026-06-01');
  assert.equal(allDayMapped.googleEventId, 'g1');
  assert.equal(allDayMapped.syncSource, 'google');

  const timedMapped = mapGoogleEventToForma({
    id: 'g2',
    status: 'confirmed',
    summary: 'Product Sync',
    start: { dateTime: '2026-06-02T14:30:00Z' },
    end: { dateTime: '2026-06-02T15:30:00Z' },
  });
  assert.ok(timedMapped);
  assert.equal(timedMapped.allDay, false);
  assert.match(timedMapped.startTime, /^\d{2}:\d{2}$/);
});

test('mapFormaEventToGoogleBody formats timed and all-day events with RFC3339 offset', () => {
  const offset = formatLocalDateTimeOffset('2026-05-14', '10:00');
  assert.match(offset, /^2026-05-14T10:00:00[+-]\d{2}:\d{2}$/);

  const bodyTimed = mapFormaEventToGoogleBody(sampleLocal(), 'America/New_York');
  assert.equal(bodyTimed.summary, 'Design Sprint Review');
  assert.equal((bodyTimed.start as { timeZone: string }).timeZone, 'America/New_York');

  const bodyAllDay = mapFormaEventToGoogleBody(
    sampleLocal({ allDay: true, startTime: '', endTime: '', date: '2026-05-20' })
  );
  assert.deepEqual(bodyAllDay.start, { date: '2026-05-20' });
  assert.deepEqual(bodyAllDay.end, { date: '2026-05-21' });
});

test('planBidirectionalCalendarSync imports unlinked remote, pushes unlinked local, and removes cancelled google-origin events', () => {
  const localOnly = sampleLocal({ id: 'evt_local', title: 'Local Unsynced Block' });
  const linkedCancelled = sampleLocal({
    id: 'evt_g_del',
    googleEventId: 'g_cancelled',
    syncSource: 'google',
  });
  const linkedChangedLocal = sampleLocal({
    id: 'evt_both',
    title: 'Updated Locally in FORMA',
    googleEventId: 'g_shared',
    syncSource: 'forma',
    googleUpdatedAt: '2026-05-10T10:00:00.000Z',
    updatedAt: '2026-05-12T10:00:00.000Z',
  });

  const plan = planBidirectionalCalendarSync(
    [localOnly, linkedCancelled, linkedChangedLocal],
    [
      {
        id: 'g_new_remote',
        status: 'confirmed',
        summary: 'Client Kickoff Call',
        start: { date: '2026-05-18' },
        end: { date: '2026-05-19' },
      },
      {
        id: 'g_cancelled',
        status: 'cancelled',
      },
      {
        id: 'g_shared',
        status: 'confirmed',
        summary: 'Old Remote Title',
        updated: '2026-05-10T10:00:00.000Z',
        start: { date: '2026-05-14' },
        end: { date: '2026-05-15' },
      },
    ]
  );

  assert.equal(plan.toCreateLocal.length, 1);
  assert.equal(plan.toCreateLocal[0].title, 'Client Kickoff Call');
  assert.deepEqual(plan.toDeleteLocalIds, ['evt_g_del']);
  assert.equal(plan.toCreateRemote.length, 1);
  assert.equal(plan.toCreateRemote[0].id, 'evt_local');
  assert.equal(plan.toUpdateRemote.length, 1);
  assert.equal(plan.toUpdateRemote[0].googleEventId, 'g_shared');
});
