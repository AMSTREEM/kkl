import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  build30DayHabitHeatmap,
  buildWeeklyFocusSeries,
  formatWeeklyReflectionPrompts,
  isWeekendDate,
  parseWeeklyReflectionPrompts,
} from './reviewAnalytics';
import type { HabitItem, OsCalendarEvent } from '../types/os';

describe('reviewAnalytics', () => {
  it('builds a 30-day habit heatmap ignoring bad habits and bucketing completion levels', () => {
    const todayIso = '2026-12-24';
    const habits: HabitItem[] = [
      {
        id: 'h1',
        ownerId: 'u1',
        title: 'Walk',
        category: 'Health',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-24', '2026-12-23'],
        missedDates: [],
        scheduleDays: [1, 2, 3, 4, 5],
        trackingStartDate: '2026-12-01',
      },
      {
        id: 'h2',
        ownerId: 'u1',
        title: 'Read',
        category: 'Growth',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-24'],
        missedDates: [],
        scheduleDays: [1, 2, 3, 4, 5],
        trackingStartDate: '2026-12-01',
      },
      {
        id: 'h3',
        ownerId: 'u1',
        title: 'Doomscroll',
        category: 'Focus',
        polarity: 'bad',
        targetDaysPerMonth: 20,
        completedDates: ['2026-12-22'],
        missedDates: [],
        scheduleDays: [1, 2, 3, 4, 5],
        trackingStartDate: '2026-12-01',
      },
    ];

    const cells = build30DayHabitHeatmap(habits, todayIso);
    assert.equal(cells.length, 30);
    assert.equal(cells[29].isoDate, '2026-12-24');
    assert.equal(cells[29].doneCount, 2);
    assert.equal(cells[29].totalHabits, 2);
    assert.equal(cells[29].level, 4);

    assert.equal(cells[28].isoDate, '2026-12-23');
    assert.equal(cells[28].doneCount, 1);
    assert.equal(cells[28].level, 2);

    // Bad habit logged on 2026-12-22 should not count toward good-habit heatmap
    assert.equal(cells[27].isoDate, '2026-12-22');
    assert.equal(cells[27].doneCount, 0);
    assert.equal(cells[27].level, 0);
  });

  it('builds a 7-day weekly focus series combining focus logs and timed calendar blocks', () => {
    const todayIso = '2026-12-24';
    const focusHistory: Record<string, number> = {
      '2026-12-24': 50,
      '2026-12-22': 25,
    };
    const events: OsCalendarEvent[] = [
      {
        id: 'e1',
        ownerId: 'u1',
        title: 'Deep work',
        notes: '',
        kind: 'event',
        domain: 'life',
        date: '2026-12-24',
        allDay: false,
        startTime: '09:00',
        endTime: '10:30',
      },
      {
        id: 'e2',
        ownerId: 'u1',
        title: 'All-day retreat',
        notes: '',
        kind: 'event',
        domain: 'life',
        date: '2026-12-24',
        allDay: true,
        startTime: '',
        endTime: '',
      },
      {
        id: 'e3',
        ownerId: 'u1',
        title: 'Submission deadline',
        notes: '',
        kind: 'deadline',
        domain: 'student',
        date: '2026-12-24',
        allDay: false,
        startTime: '11:00',
        endTime: '12:00',
      },
      {
        id: 'e4',
        ownerId: 'u1',
        title: 'Study block',
        notes: '',
        kind: 'study',
        domain: 'student',
        date: '2026-12-21',
        allDay: false,
        startTime: '14:00',
        endTime: '16:00',
      },
    ];

    const series = buildWeeklyFocusSeries(focusHistory, events, todayIso);
    assert.equal(series.length, 7);

    const today = series[6];
    assert.equal(today.isoDate, '2026-12-24');
    assert.equal(today.focusMinutes, 50);
    assert.equal(today.scheduledMinutes, 90);
    assert.equal(today.totalHours, 2.33);

    const dec22 = series[4];
    assert.equal(dec22.isoDate, '2026-12-22');
    assert.equal(dec22.focusMinutes, 25);
    assert.equal(dec22.scheduledMinutes, 0);

    const dec21 = series[3];
    assert.equal(dec21.isoDate, '2026-12-21');
    assert.equal(dec21.scheduledMinutes, 120);
    assert.equal(dec21.scheduledHours, 2);
  });

  it('round-trips structured guided reflection prompts and preserves legacy unstructured notes', () => {
    const empty = parseWeeklyReflectionPrompts('');
    assert.deepEqual(empty, { biggestWin: '', whatSlipped: '', nextOneThing: '' });
    assert.equal(formatWeeklyReflectionPrompts(empty), '');

    const legacy = parseWeeklyReflectionPrompts('Solid quiet week overall.');
    assert.deepEqual(legacy, {
      biggestWin: 'Solid quiet week overall.',
      whatSlipped: '',
      nextOneThing: '',
    });

    const formatted = formatWeeklyReflectionPrompts({
      biggestWin: '  Finished draft  ',
      whatSlipped: 'Late bedtimes',
      nextOneThing: 'Morning walks',
    });
    const parsed = parseWeeklyReflectionPrompts(formatted);
    assert.deepEqual(parsed, {
      biggestWin: 'Finished draft',
      whatSlipped: 'Late bedtimes',
      nextOneThing: 'Morning walks',
    });
  });

  it('detects weekend dates cleanly', () => {
    assert.equal(isWeekendDate(new Date('2026-12-26T12:00:00')), true); // Saturday
    assert.equal(isWeekendDate(new Date('2026-12-27T12:00:00')), true); // Sunday
    assert.equal(isWeekendDate(new Date('2026-12-24T12:00:00')), false); // Thursday
    assert.equal(isWeekendDate(new Date('2026-12-28T12:00:00')), false); // Monday
  });
});
