import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFullCalendarEntries,
  formatTimeRange,
  getAgendaEntries,
  getMonthGridCells,
  getStartOfWeekIso,
  getWeekDaysIso,
  parseIsoDateLocal,
  shiftMonth,
  sortCalendarEntries,
} from './calendar';
import { CalendarEvent, Goal, Habit, Project, TaskItem } from '../types/forma';

describe('calendar date helpers', () => {
  it('parses ISO dates in local timezone without off-by-one shift', () => {
    const dt = parseIsoDateLocal('2026-12-21');
    assert.equal(dt.getFullYear(), 2026);
    assert.equal(dt.getMonth(), 11);
    assert.equal(dt.getDate(), 21);
  });

  it('computes Monday-start and Sunday-start week arrays', () => {
    // 2026-12-21 is Monday
    assert.equal(getStartOfWeekIso('2026-12-23', true), '2026-12-21');
    assert.equal(getStartOfWeekIso('2026-12-27', true), '2026-12-21');
    assert.equal(getStartOfWeekIso('2026-12-23', false), '2026-12-20');

    const week = getWeekDaysIso('2026-12-24', true);
    assert.equal(week.length, 7);
    assert.equal(week[0], '2026-12-21');
    assert.equal(week[6], '2026-12-27');
  });

  it('builds month grid cells aligned to full weeks and shifts months cleanly', () => {
    const cells = getMonthGridCells(2026, 11);
    assert.equal(cells.length % 7, 0);
    assert.equal(cells.filter((c) => c.inMonth).length, 31);

    assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
    assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
  });

  it('formats all-day, start-only, and ranged times cleanly', () => {
    assert.equal(formatTimeRange('', '', true), 'All day');
    assert.equal(formatTimeRange('09:00', '10:30', true), 'All day');
    assert.equal(formatTimeRange('09:00', '', false), '09:00');
    assert.equal(formatTimeRange('09:00', '10:30', false), '09:00 – 10:30');
  });
});

describe('buildFullCalendarEntries & agenda', () => {
  const events: CalendarEvent[] = [
    {
      id: 'e1',
      ownerId: 'u1',
      title: 'Architecture Review',
      notes: '',
      kind: 'review',
      domain: 'creating',
      date: '2026-12-21',
      allDay: false,
      startTime: '14:00',
      endTime: '15:00',
      projectId: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'e2',
      ownerId: 'u1',
      title: 'Reading Retreat',
      notes: '',
      kind: 'study',
      domain: 'learning',
      date: '2026-12-21',
      allDay: true,
      startTime: '',
      endTime: '',
      projectId: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const tasks: TaskItem[] = [
    {
      id: 't1',
      ownerId: 'u1',
      title: 'Morning standup notes',
      notes: '',
      domain: 'organising',
      priority: 'high',
      status: 'todo',
      dueDate: '2026-12-21',
      dueTime: '09:30',
      projectId: '',
      goalId: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const projects: Project[] = [
    {
      id: 'p1',
      ownerId: 'u1',
      title: 'Course Launch',
      description: '',
      kind: 'course',
      domain: 'learning',
      status: 'active',
      targetDate: '2026-12-24',
      goalId: '',
      linkedFolioIds: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const goals: Goal[] = [
    {
      id: 'g1',
      ownerId: 'u1',
      title: 'Publish essay',
      description: '',
      domain: 'developing',
      horizon: 'month',
      status: 'active',
      currentValue: 1,
      targetValue: 2,
      unit: 'essays',
      targetDate: '2026-12-28',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const habits: Habit[] = [
    {
      id: 'h1',
      ownerId: 'u1',
      title: 'Daily Walk',
      cue: '',
      domain: 'developing',
      frequency: 'daily',
      targetPerWeek: 7,
      completedDates: ['2026-12-21'],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'h2',
      ownerId: 'u1',
      title: 'Weekly Review',
      cue: '',
      domain: 'developing',
      frequency: 'weekly',
      targetPerWeek: 1,
      completedDates: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  it('orders all-day before timed entries before daily habits', () => {
    const entries = buildFullCalendarEntries({
      events,
      tasks,
      projects,
      goals,
      habits,
      habitRangeDates: ['2026-12-21'],
    });
    const dec21 = sortCalendarEntries(entries.filter((e) => e.date === '2026-12-21'));
    assert.deepEqual(
      dec21.map((x) => x.sourceId),
      ['e2', 't1', 'e1', 'h1']
    );
    assert.equal(dec21[3].completed, true);
    assert.equal(dec21[2].endTime, '15:00');
    // Weekly habit excluded from daily range overlay
    assert.equal(entries.some((x) => x.sourceId === 'h2'), false);
  });

  it('groups upcoming agenda entries excluding habits and past dates', () => {
    const entries = buildFullCalendarEntries({
      events,
      tasks,
      projects,
      goals,
      habits,
      habitRangeDates: ['2026-12-21'],
    });
    const groups = getAgendaEntries(entries, '2026-12-21', 5);
    assert.deepEqual(
      groups.map((g) => g.date),
      ['2026-12-21', '2026-12-24']
    );
    assert.equal(groups[0].items.some((x) => x.sourceType === 'habit'), false);
  });
});
