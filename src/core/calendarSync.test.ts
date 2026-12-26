import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNextRecurrenceDate } from './osEngine';
import { buildGoogleCalendarUrl, buildIcsCalendar, recurrenceToRRule } from './calendarSync';
import { formatMorningNudgeSummary, shouldTriggerMorningNudge } from '../lib/morningNudge';

test('computeNextRecurrenceDate advances daily, weekdays, weekly, and clamps month-end dates', () => {
  assert.equal(computeNextRecurrenceDate('2026-12-24', 'daily'), '2026-12-25');
  // Friday 2026-12-25 -> skips Sat/Sun -> Monday 2026-12-28
  assert.equal(computeNextRecurrenceDate('2026-12-25', 'weekdays'), '2026-12-28');
  assert.equal(computeNextRecurrenceDate('2026-12-24', 'weekly'), '2026-12-31');
  // Month-end clamp: Jan 31 -> Feb 28 (non-leap 2027) and Feb 29 (leap 2028)
  assert.equal(computeNextRecurrenceDate('2027-01-31', 'monthly'), '2027-02-28');
  assert.equal(computeNextRecurrenceDate('2028-01-31', 'monthly'), '2028-02-29');
  assert.equal(computeNextRecurrenceDate('2026-12-24', 'none'), '2026-12-24');
});

test('buildIcsCalendar emits valid VCALENDAR with events, open recurring tasks, and escaped commas', () => {
  const ics = buildIcsCalendar(
    [
      {
        id: 'e1',
        ownerId: 'u1',
        title: 'Design Review, Q1',
        notes: 'Line 1\nLine 2',
        kind: 'event',
        domain: 'agency',
        date: '2026-12-26',
        allDay: false,
        startTime: '09:00',
        endTime: '10:30',
      },
    ],
    [
      {
        id: 't1',
        ownerId: 'u1',
        title: 'Daily Planning',
        domain: 'life',
        status: 'todo',
        priority: 'now',
        dueDate: '2026-12-26',
        dueTime: '08:00',
        recurrence: 'weekdays',
        areaId: 'personal_dev',
        isExam: false,
      },
      {
        id: 't_done',
        ownerId: 'u1',
        title: 'Completed Task',
        domain: 'life',
        status: 'done',
        priority: 'normal',
        dueDate: '2026-12-26',
        areaId: 'personal_dev',
        isExam: false,
      },
    ],
    { now: new Date('2026-12-24T12:00:00Z') }
  );

  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /SUMMARY:Design Review\\, Q1/);
  assert.match(ics, /DESCRIPTION:Line 1\\nLine 2/);
  assert.match(ics, /DTSTART:20261226T090000/);
  assert.match(ics, /DTEND:20261226T103000/);
  assert.match(ics, /SUMMARY:Daily Planning/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR/);
  assert.equal(ics.includes('Completed Task'), false);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test('buildGoogleCalendarUrl formats template link with optional RRULE', () => {
  const url = buildGoogleCalendarUrl({
    title: 'Weekly Reset',
    date: '2026-12-27',
    allDay: false,
    startTime: '18:00',
    endTime: '19:00',
    notes: 'Clear inbox',
    recurrence: 'weekly',
  });
  assert.ok(url.startsWith('https://calendar.google.com/calendar/render?'));
  assert.ok(url.includes('text=Weekly+Reset'));
  assert.ok(url.includes('dates=20261227T180000%2F20261227T190000'));
  assert.ok(url.includes('recur=RRULE%3AFREQ%3DWEEKLY'));
  assert.equal(recurrenceToRRule('none'), null);
});

test('morning nudge trigger respects enabled state, schedule time, once-per-day cap, and open task count', () => {
  const prefs = { enabled: true, timeHHMM: '08:30', lastSentIso: '' };
  assert.equal(shouldTriggerMorningNudge(prefs, '08:29', '2026-12-24', 3), false);
  assert.equal(shouldTriggerMorningNudge(prefs, '08:30', '2026-12-24', 3), true);
  assert.equal(shouldTriggerMorningNudge(prefs, '09:15', '2026-12-24', 0), false);
  assert.equal(
    shouldTriggerMorningNudge({ ...prefs, lastSentIso: '2026-12-24' }, '09:15', '2026-12-24', 3),
    false
  );
  assert.equal(
    shouldTriggerMorningNudge({ ...prefs, enabled: false }, '09:15', '2026-12-24', 3),
    false
  );

  const summary = formatMorningNudgeSummary({
    openTaskCount: 4,
    overdueCount: 1,
    topTaskTitle: 'Ship launch polish',
    habitsOpenCount: 2,
  });
  assert.equal(summary.title, 'Morning Briefing · Big Move: Ship launch polish');
  assert.match(summary.body, /4 open tasks · 1 earlier to recalibrate · 2 habits open/);
});
