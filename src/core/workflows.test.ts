import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecalibratedPlan,
  buildVisionActionDraft,
  detectWholeLifeCollisions,
} from './todayMomentum';
import { buildMorningBriefing } from '../lib/morningNudge';
import { calculateIdentityLedger } from './reviewAnalytics';
import { GymTrainingState } from './gymTraining';
import { HabitItem, TaskItem } from '../types/os';

function makeTask(partial: Partial<TaskItem> & { id: string; title: string }): TaskItem {
  return {
    ownerId: 'user-1',
    domain: 'life',
    status: 'todo',
    priority: 'normal',
    dueDate: '2026-04-10',
    areaId: 'personal_dev',
    isExam: false,
    ...partial,
  };
}

function makeHabit(partial: Partial<HabitItem> & { id: string; title: string }): HabitItem {
  return {
    ownerId: 'user-1',
    category: 'focus',
    polarity: 'good',
    targetDaysPerMonth: 25,
    completedDates: [],
    ...partial,
  };
}

test('Engine A: buildRecalibratedPlan protects 1/2/3 non-negotiables by energy and defers rest', () => {
  const todayIso = '2026-04-10';
  const tasks: TaskItem[] = [
    makeTask({ id: 't1', title: 'Ship landing', priority: 'now', dueDate: '2026-04-08' }),
    makeTask({ id: 't2', title: 'Call client', priority: 'high', dueDate: '2026-04-09' }),
    makeTask({ id: 't3', title: 'Draft outline', priority: 'normal', dueDate: '2026-04-10' }),
    makeTask({ id: 't4', title: 'Clean inbox', priority: 'quick', dueDate: '2026-04-10' }),
    makeTask({ id: 't5', title: 'Already done', status: 'done', dueDate: '2026-04-08' }),
  ];

  const low = buildRecalibratedPlan({ tasks, energyLevel: 'low', todayIso });
  assert.equal(low.protectedTasks.length, 1);
  assert.equal(low.protectedTasks[0].id, 't1');
  assert.equal(low.deferredTasks.length, 3);
  assert.equal(low.taskUpdates.find((u) => u.task.id === 't1')?.nextDueDate, '2026-04-11');
  assert.ok(low.taskUpdates.every((u) => u.task.id !== 't5'));

  const med = buildRecalibratedPlan({ tasks, energyLevel: 'medium', todayIso });
  assert.equal(med.protectedTasks.length, 2);
  assert.equal(med.deferredTasks.length, 2);

  const high = buildRecalibratedPlan({ tasks, energyLevel: 'high', todayIso });
  assert.equal(high.protectedTasks.length, 3);
  assert.equal(high.deferredTasks.length, 1);
});

test('Engine B: buildMorningBriefing returns 1 Big Move, up to 2 Quick Wins, and 1 Warning', () => {
  const briefing = buildMorningBriefing({
    todayIso: '2026-04-10',
    tasks: [
      makeTask({ id: 't1', title: 'Finalize Q2 proposal', priority: 'now', dueDate: '2026-04-10' }),
      makeTask({ id: 't2', title: 'Send invoice', priority: 'quick', dueDate: '2026-04-10' }),
      makeTask({ id: 't3', title: 'Reply to Maya', priority: 'quick', dueDate: '2026-04-10' }),
      makeTask({ id: 't4', title: 'Extra normal', priority: 'normal', dueDate: '2026-04-10' }),
    ],
    events: [
      {
        id: 'e1',
        title: 'Architecture Deep Work',
        date: '2026-04-10',
        allDay: false,
        startTime: '09:00',
        endTime: '11:00',
        kind: 'event',
      },
    ],
    heavyGymLabelToday: 'Heavy Leg Day',
  });

  assert.equal(briefing.bigMove.taskId, 't1');
  assert.equal(briefing.quickWins.length, 2);
  assert.equal(briefing.warning.kind, 'collision');
  assert.ok(briefing.warning.title.includes('Heavy Leg Day'));
});

test('Engine C: buildVisionActionDraft builds project with 4 milestones, 5 tasks, and 45m focus block', () => {
  const draft = buildVisionActionDraft({
    vision: 'Launch freelance design studio',
    todayIso: '2026-04-10',
  });

  assert.equal(draft.project.title, 'Launch freelance design studio');
  assert.equal(draft.project.actionSteps.length, 4);
  assert.equal(draft.tasks.length, 5);
  assert.equal(draft.tasks[0].priority, 'now');
  assert.equal(draft.focusBlock.date, '2026-04-10');
  assert.equal(draft.focusBlock.startTime, '09:00');
  assert.equal(draft.focusBlock.endTime, '09:45');
});

test('Engine D: detectWholeLifeCollisions catches heavy leg day overlapping >=90m block and CRM collision', () => {
  const gymState: GymTrainingState = {
    presetId: 'ppl',
    splitName: 'Push Pull Legs',
    split: {
      0: { label: 'Push', isRest: false, exercises: [] },
      1: { label: 'Pull', isRest: false, exercises: [] },
      2: { label: 'Heavy Legs', isRest: false, exercises: [] },
      3: { label: 'Upper', isRest: false, exercises: [] },
      4: { label: 'Lower', isRest: false, exercises: [] },
      5: { label: 'Rest', isRest: true, exercises: [] },
      6: { label: 'Rest', isRest: true, exercises: [] },
    },
    logs: {},
    updatedAt: '2026-04-08T00:00:00.000Z',
  };

  // 2026-04-08 is Wednesday (WeekdayKey 2 -> Heavy Legs)
  const collisions = detectWholeLifeCollisions({
    todayIso: '2026-04-08',
    gymState,
    gymEnabled: true,
    events: [
      {
        id: 'ev1',
        title: 'Product Architecture',
        date: '2026-04-08',
        allDay: false,
        startTime: '09:00',
        endTime: '11:00',
        kind: 'event',
      },
    ],
    clients: [
      {
        id: 'c1',
        name: 'Jordan',
        company: 'Northstar',
        stage: 'active',
        nextActionDate: '2026-04-08',
      },
    ],
  });

  assert.equal(collisions.length, 2);
  assert.equal(collisions[0].suggestedDate, '2026-04-09');
});

test('Engine E: calculateIdentityLedger computes 30-day consistency ratio without single-day zero reset', () => {
  const ledger = calculateIdentityLedger({
    todayIso: '2026-04-10',
    habits: [
      makeHabit({
        id: 'h1',
        title: 'Morning page',
        trackingStartDate: '2026-04-06',
        completedDates: ['2026-04-06', '2026-04-07', '2026-04-09', '2026-04-10'],
      }),
    ],
    tasks: [
      makeTask({ id: 't1', title: 'Task 1', status: 'done', dueDate: '2026-04-09', updatedAt: '2026-04-09T10:00:00Z' }),
      makeTask({ id: 't2', title: 'Task 2', status: 'todo', dueDate: '2026-04-10' }),
    ],
    gymLogs: {
      '2026-04-09': { status: 'done' },
      '2026-04-10': { status: 'rest' },
    },
  });

  // 4/5 habits + 1/2 tasks + 2/2 gym = 7/9 = 78%
  assert.equal(ledger.executedCount, 7);
  assert.equal(ledger.scheduledCount, 9);
  assert.equal(ledger.consistencyPct, 78);
  assert.ok(ledger.headline.includes('78%'));
});
