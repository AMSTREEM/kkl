import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildImportPreviewReport,
  isValidIsoDate,
  isValidTimeHHMM,
  isValidTimeRange,
  sanitizeBoundedStringList,
  validateCalendarEventInput,
  validateGoalInput,
  validateHabitInput,
  validateProjectInput,
  validateTaskInput,
} from './validation';

describe('validation primitives', () => {
  it('validates real calendar ISO dates and rejects impossible dates', () => {
    assert.equal(isValidIsoDate('2026-12-21'), true);
    assert.equal(isValidIsoDate('2024-02-29'), true);
    assert.equal(isValidIsoDate('2026-02-29'), false);
    assert.equal(isValidIsoDate('2026-13-01'), false);
    assert.equal(isValidIsoDate('21-12-2026'), false);
    assert.equal(isValidIsoDate(''), false);
  });

  it('validates 24-hour HH:MM time and ranges', () => {
    assert.equal(isValidTimeHHMM('00:00'), true);
    assert.equal(isValidTimeHHMM('23:59'), true);
    assert.equal(isValidTimeHHMM('24:00'), false);
    assert.equal(isValidTimeHHMM('9:05'), false);

    assert.equal(isValidTimeRange('', ''), true);
    assert.equal(isValidTimeRange('09:00', '10:30'), true);
    assert.equal(isValidTimeRange('10:00', '10:00'), true);
    assert.equal(isValidTimeRange('14:00', '13:00'), false);
    assert.equal(isValidTimeRange('bad', '13:00'), false);
  });

  it('deduplicates, trims, and bounds string lists', () => {
    assert.deepEqual(
      sanitizeBoundedStringList(['  alpha ', '', 123, 'alpha', 'beta', 'gamma'], 2, 10),
      ['alpha', 'beta']
    );
  });
});

describe('entity input validators', () => {
  it('validates calendar events including all-day and end-before-start rules', () => {
    assert.equal(
      validateCalendarEventInput({
        title: 'Deep work',
        date: '2026-12-21',
        allDay: false,
        startTime: '09:00',
        endTime: '11:00',
      }).ok,
      true
    );
    assert.equal(
      validateCalendarEventInput({
        title: 'Conference day',
        date: '2026-12-21',
        allDay: true,
        startTime: '14:00',
        endTime: '09:00',
      }).ok,
      true
    );
    assert.equal(
      validateCalendarEventInput({
        title: 'Bad range',
        date: '2026-12-21',
        allDay: false,
        startTime: '15:00',
        endTime: '14:00',
      }).ok,
      false
    );
    assert.equal(
      validateCalendarEventInput({
        title: 'End without start',
        date: '2026-12-21',
        allDay: false,
        startTime: '',
        endTime: '14:00',
      }).ok,
      false
    );
    assert.equal(
      validateCalendarEventInput({
        title: '   ',
        date: '2026-12-21',
      }).ok,
      false
    );
  });

  it('validates task, project, goal, and habit inputs', () => {
    assert.equal(validateTaskInput({ title: 'Read chapter 4', dueDate: '2026-12-22', dueTime: '08:30' }).ok, true);
    assert.equal(validateTaskInput({ title: 'Bad date', dueDate: '2026-02-30' }).ok, false);

    assert.equal(validateProjectInput({ title: 'Distributed Systems', targetDate: '2027-01-15' }).ok, true);
    assert.equal(validateProjectInput({ title: '' }).ok, false);

    assert.equal(validateGoalInput({ title: 'Read 12 books', targetValue: 12, currentValue: 3 }).ok, true);
    assert.equal(validateGoalInput({ title: 'Invalid target', targetValue: 0 }).ok, false);
    assert.equal(validateGoalInput({ title: 'Negative progress', targetValue: 10, currentValue: -1 }).ok, false);

    assert.equal(validateHabitInput({ title: 'Morning walk', targetPerWeek: 7 }).ok, true);
    assert.equal(validateHabitInput({ title: 'Too high', targetPerWeek: 8 }).ok, false);
  });
});

describe('buildImportPreviewReport', () => {
  it('rejects non-object or malformed top-level payloads', () => {
    assert.equal(buildImportPreviewReport(null).ok, false);
    assert.equal(buildImportPreviewReport([]).ok, false);
    assert.equal(buildImportPreviewReport({ folios: [] }).ok, false);
  });

  it('validates collections, detects duplicates, repairs broken refs, and reports invalid items', () => {
    const raw = {
      shelves: [
        { id: 'shelf_1', name: 'Core' },
        { id: 'shelf_1', name: 'Duplicate Shelf' },
        { name: 42 },
      ],
      goals: [{ id: 'goal_1', title: 'Ship v2', targetValue: 10, targetDate: 'not-a-date' }],
      folios: [
        {
          id: 'folio_1',
          title: 'Systems Note',
          body: 'Hello world',
          shelfIds: ['shelf_1', 'missing_shelf'],
          projectId: 'missing_proj',
        },
        { id: 'folio_existing', title: 'Already exists', body: 'Existing' },
        { body: 'No title' },
      ],
      projects: [
        {
          id: 'proj_1',
          title: 'FORMA 2.0',
          goalId: 'missing_goal',
          linkedFolioIds: ['folio_1', 'missing_folio'],
        },
      ],
      tasks: [
        { id: 'task_1', title: 'Write tests', projectId: 'proj_1', goalId: 'bad_goal' },
        { id: 'task_bad' },
      ],
      habits: [
        { id: 'hab_1', title: 'Journal', completedDates: ['2026-12-20', 'bad-date', '2026-12-20'] },
      ],
      events: [
        { id: 'evt_1', title: 'Review', date: '2026-12-22', startTime: '14:00', endTime: '12:00', projectId: 'missing' },
        { id: 'evt_bad', title: 'Bad date', date: '2026-99-99' },
      ],
    };

    const res = buildImportPreviewReport(raw, {
      folios: new Set(['folio_existing']),
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.deepEqual(res.report.counts, {
      shelves: 1,
      folios: 2,
      projects: 1,
      goals: 1,
      tasks: 1,
      habits: 1,
      events: 1,
    });
    // 1 internal duplicate shelf + 1 existing folio ID duplicate
    assert.equal(res.report.duplicates, 2);
    // invalid goal date, missing shelf, missing proj on folio, missing goal & missing folio on project, bad goal on task, invalid endTime & missing project on event
    assert.equal(res.report.repairedRefs, 8);
    // invalid shelf, invalid folio, invalid task, invalid event
    assert.equal(res.report.issues.length, 4);

    assert.deepEqual(res.report.bundle.folios[0].shelfIds, ['shelf_1']);
    assert.equal(res.report.bundle.folios[0].projectId, '');
    assert.deepEqual(res.report.bundle.projects[0].linkedFolioIds, ['folio_1']);
    assert.equal(res.report.bundle.projects[0].goalId, '');
    assert.deepEqual(res.report.bundle.habits[0].completedDates, ['2026-12-20']);
    assert.equal(res.report.bundle.events[0].endTime, '');
    assert.equal(res.report.bundle.events[0].projectId, '');
  });
});
