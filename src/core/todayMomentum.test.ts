import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyRhythmAnchorToCue,
  buildHabit7DayRhythm,
  calculate14DayMomentum,
  collectDailyRolloverTasks,
  computeRemainingSeconds,
  evaluateGoalGradient,
  parseRhythmAnchor,
  resolveIdentityStatement,
  stripRhythmAnchor,
} from './todayMomentum';
import { applyPresetSplit, defaultGymState, setWorkoutLogForDate } from './gymTraining';
import type { HabitItem, ProjectOrGoal, TaskItem } from '../types/os';

function makeHabit(id: string, completedDates: string[]): HabitItem {
  return {
    id,
    ownerId: 'u1',
    title: `Habit ${id}`,
    category: 'Daily',
    polarity: 'good',
    targetDaysPerMonth: 20,
    completedDates,
    missedDates: [],
    scheduleDays: [0, 1, 2, 3, 4, 5, 6],
  };
}

function makeTask(id: string, status: TaskItem['status'], updatedAt?: string): TaskItem {
  return {
    id,
    ownerId: 'u1',
    title: `Task ${id}`,
    domain: 'life',
    status,
    priority: 'high',
    dueDate: '',
    areaId: 'growth',
    isExam: false,
    updatedAt,
  };
}

function makeProject(
  id: string,
  title: string,
  kind: ProjectOrGoal['kind'],
  status: ProjectOrGoal['status'] = 'in_progress'
): ProjectOrGoal {
  return {
    id,
    ownerId: 'u1',
    kind,
    title,
    domain: 'life',
    areaId: 'growth',
    quarter: 'Q4',
    status,
    actionSteps: [],
    dueDate: '',
  };
}

describe('todayMomentum', () => {
  it('allows rest days to reach 100% using active pillars only', () => {
    const todayIso = '2026-12-24'; // Thursday (rest day on PPL preset)
    const gymState = setWorkoutLogForDate(applyPresetSplit(defaultGymState(), 'ppl'), todayIso, {
      status: 'rest',
    });

    const summary = calculate14DayMomentum({
      todayIso,
      habits: [makeHabit('h1', [todayIso])],
      habitsEnabled: true,
      gymState,
      gymEnabled: true,
      tasks: [makeTask('t1', 'done', `${todayIso}T09:00:00.000Z`)],
      todayOneThingCompleted: true,
      todayHasOneThing: true,
    });

    assert.equal(summary.points.length, 14);
    assert.equal(summary.todayScore, 100);
    assert.equal(summary.todayHasActivePillar, true);
    assert.equal(summary.points[13].gymStatus, 'rest');
    assert.equal(summary.streakDays, 1);
  });

  it('updates today score immediately when One Thing is completed', () => {
    const todayIso = '2026-12-21'; // Monday (Push day on PPL)
    const gymState = applyPresetSplit(defaultGymState(), 'ppl');
    const habits = [makeHabit('h1', [todayIso])];

    const before = calculate14DayMomentum({
      todayIso,
      habits,
      habitsEnabled: true,
      gymState,
      gymEnabled: true,
      tasks: [makeTask('t1', 'todo')],
      todayOneThingCompleted: false,
      todayHasOneThing: true,
    });

    const after = calculate14DayMomentum({
      todayIso,
      habits,
      habitsEnabled: true,
      gymState,
      gymEnabled: true,
      tasks: [makeTask('t1', 'todo')],
      todayOneThingCompleted: true,
      todayHasOneThing: true,
    });

    assert.ok(after.todayScore > before.todayScore);
    assert.equal(before.todayScore, 33); // 1/3 active pillars
    assert.equal(after.todayScore, 67); // 2/3 active pillars
  });

  it('gives brand-new empty accounts Day 1 of showing up without crashing', () => {
    const summary = calculate14DayMomentum({
      todayIso: '2026-12-24',
      habits: [],
      habitsEnabled: false,
      gymState: null,
      gymEnabled: false,
      tasks: [],
      todayOneThingCompleted: false,
      todayHasOneThing: false,
    });

    assert.equal(summary.points.length, 14);
    assert.equal(summary.todayScore, 0);
    assert.equal(summary.todayHasActivePillar, false);
    assert.equal(summary.displayDayCount, 1);
    assert.equal(summary.todayPillarNote, 'Ready when you are');
  });

  it('builds a 7-day trailing rhythm dot trail ending on today', () => {
    const todayIso = '2026-12-24';
    const habit = makeHabit('h1', ['2026-12-24', '2026-12-22', '2026-12-18']);
    const dots = buildHabit7DayRhythm(habit, todayIso);

    assert.equal(dots.length, 7);
    assert.equal(dots[0].isoDate, '2026-12-18');
    assert.equal(dots[0].state, 'done');
    assert.equal(dots[6].isoDate, '2026-12-24');
    assert.equal(dots[6].isToday, true);
    assert.equal(dots[6].state, 'done');
    assert.equal(dots[5].state, 'empty');
    assert.equal(dots[4].state, 'done');
  });

  it('resolves identity statements using goal -> project -> Day X fallback order', () => {
    const activeGoal = makeProject('p1', 'Ship v1', 'goal', 'in_progress');
    const activeProject = makeProject('p2', 'Client Site', 'project', 'in_progress');
    const doneGoal = makeProject('p3', 'Old Goal', 'goal', 'completed');

    const fromGoal = resolveIdentityStatement('Saved goal', [doneGoal, activeProject, activeGoal], 6);
    assert.equal(fromGoal.source, 'goal');
    assert.match(fromGoal.headline, /Ship v1/);
    assert.match(fromGoal.headline, /Day 6/);

    const fromSaved = resolveIdentityStatement('Run 5k', [doneGoal, activeProject], 3);
    assert.equal(fromSaved.source, 'goal');
    assert.match(fromSaved.headline, /Run 5k/);

    const fromProject = resolveIdentityStatement('', [doneGoal, activeProject], 4);
    assert.equal(fromProject.source, 'project');
    assert.match(fromProject.headline, /Client Site/);

    const fromStreak = resolveIdentityStatement('', [doneGoal], 1);
    assert.equal(fromStreak.source, 'streak');
    assert.match(fromStreak.headline, /Day 1 of showing up/);

    const fromMultiStreak = resolveIdentityStatement('', [], 9);
    assert.equal(fromMultiStreak.source, 'streak');
    assert.match(fromMultiStreak.headline, /Day 9 of showing up/);
  });

  it('parses, strips, and applies Time-of-Day rhythm anchors cleanly', () => {
    assert.equal(parseRhythmAnchor('Morning · After coffee'), 'morning');
    assert.equal(parseRhythmAnchor('Afternoon · Deep block'), 'afternoon');
    assert.equal(parseRhythmAnchor('Evening'), 'evening');
    assert.equal(parseRhythmAnchor('After brushing teeth'), 'anytime');
    assert.equal(stripRhythmAnchor('Morning · After coffee'), 'After coffee');
    assert.equal(applyRhythmAnchorToCue('After coffee', 'evening'), 'Evening · After coffee');
    assert.equal(applyRhythmAnchorToCue('Evening · After dinner', 'anytime'), 'After dinner');
  });

  it('computes Goal-Gradient acceleration cues and >=75% luminance flags accurately', () => {
    const res = evaluateGoalGradient({
      momentumPct: 83,
      todayHasActivePillar: true,
      habitsDone: 2,
      habitsTotal: 3,
      oneThingDone: true,
      hasOneThing: true,
      gymDoneToday: true,
      gymScheduledToday: true,
      gymIsRestDayToday: false,
      gymCompletedWeek: 3,
      gymScheduledWeek: 4,
    });
    assert.equal(res.isHighMomentum, true);
    assert.equal(res.isDayComplete, false);
    assert.equal(res.todayCue, '1 habit left to close out today');
    assert.equal(res.habitsCue, '1 habit left to close out today');
    assert.equal(res.gymWeeklyCue, '1 workout away from hitting your weekly split');
    assert.equal(res.isGymNearTarget, true);
  });

  it('collects open overdue carryover tasks sorted by priority and earliest dueDate', () => {
    const todayIso = '2026-12-24';
    const tasks: TaskItem[] = [
      { ...makeTask('done-old', 'done'), dueDate: '2026-12-20', priority: 'now' },
      { ...makeTask('today-open', 'todo'), dueDate: '2026-12-24', priority: 'now' },
      { ...makeTask('future-open', 'todo'), dueDate: '2026-12-28', priority: 'now' },
      { ...makeTask('undated', 'todo'), dueDate: '', priority: 'now' },
      { ...makeTask('yest-normal', 'todo'), dueDate: '2026-12-23', priority: 'normal' },
      { ...makeTask('older-high', 'doing'), dueDate: '2026-12-21', priority: 'high' },
      { ...makeTask('yest-now', 'todo'), dueDate: '2026-12-23', priority: 'now' },
    ];

    const rollover = collectDailyRolloverTasks(tasks, todayIso);
    assert.deepEqual(
      rollover.map((t) => t.id),
      ['yest-now', 'older-high', 'yest-normal']
    );
  });

  it('computes drift-free remaining seconds cleanly across tab sleep', () => {
    const start = 1_700_000_000_000;
    const target = start + 25 * 60 * 1000; // 25m session
    assert.equal(computeRemainingSeconds(target, start), 1500);
    assert.equal(computeRemainingSeconds(target, start + 125_400), 1375);
    assert.equal(computeRemainingSeconds(target, target + 5_000), 0);
  });
});


