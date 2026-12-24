import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addExerciseToDay,
  applyPresetSplit,
  build30DayGymHeatmap,
  calculateWeeklyTrainingAdherence,
  defaultGymState,
  formatSessionLabel,
  getExerciseProgressForDate,
  getScheduledSessionForDate,
  getWeekdayKeyFromIso,
  getWeekDatesMonToSun,
  removeExerciseFromDay,
  reorderExerciseInDay,
  sanitizeGymState,
  setWorkoutLogForDate,
  shiftSplitForwardOneDay,
  startCustomSplit,
  toggleExerciseCompletion,
  updateExerciseInDay,
  updateExerciseWeightForDate,
  updateSplitDay,
  updateSplitName,
  WORKOUT_SPLIT_PRESETS,
} from './gymTraining';

describe('gymTraining', () => {
  it('applies every workout split preset accurately', () => {
    const base = defaultGymState();
    for (const preset of WORKOUT_SPLIT_PRESETS) {
      const next = applyPresetSplit(base, preset.id);
      assert.equal(next.presetId, preset.id);
      const trainingDays = Object.values(next.split).filter((d) => !d.isRest).length;
      assert.equal(trainingDays, preset.daysPerWeek);
      assert.deepEqual(next.split, preset.split);
    }
  });

  it('updates a single split day and marks the split as custom', () => {
    const base = applyPresetSplit(defaultGymState(), 'ppl');
    const toggledRest = updateSplitDay(base, 0, { isRest: true });
    assert.equal(toggledRest.presetId, 'custom');
    assert.equal(toggledRest.split[0].isRest, true);
    assert.equal(toggledRest.split[0].label, 'Rest Day');

    const renamed = updateSplitDay(toggledRest, 0, { isRest: false, label: 'Cardio / Core' });
    assert.equal(renamed.split[0].isRest, false);
    assert.equal(renamed.split[0].label, 'Cardio / Core');
  });

  it('shifts the 7-day split forward by one day without losing any scheduled workout', () => {
    const base = applyPresetSplit(defaultGymState(), 'bro_split');
    const originalLabels = [0, 1, 2, 3, 4, 5, 6].map((d) => base.split[d as 0].label);

    const fromIso = '2026-12-21'; // Monday
    const shifted = shiftSplitForwardOneDay(base, fromIso);

    assert.equal(shifted.presetId, 'custom');
    assert.equal(shifted.logs[fromIso]?.status, 'missed');
    // Sunday's slot moves to Monday, Monday's slot moves to Tuesday, etc.
    for (let i = 0; i < 7; i += 1) {
      const expectedSrc = (i + 6) % 7;
      assert.equal(shifted.split[i as 0].label, originalLabels[expectedSrc]);
    }

    // Existing log on fromIso must not be overwritten
    const withDone = setWorkoutLogForDate(base, fromIso, { status: 'done' });
    const shiftedWithExisting = shiftSplitForwardOneDay(withDone, fromIso);
    assert.equal(shiftedWithExisting.logs[fromIso]?.status, 'done');
  });

  it('calculates weekly training adherence with a forgiving rest-preserving streak', () => {
    let state = applyPresetSplit(defaultGymState(), 'ppl'); // 5 scheduled training days (Mon-Fri/Sat)
    // 2026-12-21 = Mon, 2026-12-22 = Tue, 2026-12-23 = Wed, 2026-12-24 = Thu, 2026-12-25 = Fri
    state = setWorkoutLogForDate(state, '2026-12-21', { status: 'done' });
    state = setWorkoutLogForDate(state, '2026-12-22', { status: 'done' });
    state = setWorkoutLogForDate(state, '2026-12-23', { status: 'rest' });
    state = setWorkoutLogForDate(state, '2026-12-24', { status: 'done' });
    state = setWorkoutLogForDate(state, '2026-12-25', { status: 'missed' });

    const adherence = calculateWeeklyTrainingAdherence(state, '2026-12-24');
    assert.equal(adherence.scheduled, 5);
    assert.equal(adherence.completed, 3);
    assert.equal(adherence.restLogged, 1);
    assert.equal(adherence.missed, 1);
    assert.equal(adherence.pct, 60);
    // Done (Thu) + Rest (Wed) + Done (Tue) + Done (Mon) = 4 consecutive honoring days
    assert.equal(adherence.consistencyStreak, 4);
  });

  it('breaks consistency streak on missed or unlogged days', () => {
    let state = defaultGymState();
    state = setWorkoutLogForDate(state, '2026-12-21', { status: 'done' });
    state = setWorkoutLogForDate(state, '2026-12-22', { status: 'missed' });
    state = setWorkoutLogForDate(state, '2026-12-23', { status: 'rest' });
    state = setWorkoutLogForDate(state, '2026-12-24', { status: 'done' });

    const adherence = calculateWeeklyTrainingAdherence(state, '2026-12-24');
    assert.equal(adherence.consistencyStreak, 2);
  });

  it('builds a 30-day gym heatmap with expected intensity buckets', () => {
    let state = defaultGymState();
    state = setWorkoutLogForDate(state, '2026-12-24', { status: 'done' });
    state = setWorkoutLogForDate(state, '2026-12-23', { status: 'rest' });
    state = setWorkoutLogForDate(state, '2026-12-22', { status: 'missed' });

    const cells = build30DayGymHeatmap(state, '2026-12-24');
    assert.equal(cells.length, 30);
    const byIso = new Map(cells.map((c) => [c.isoDate, c]));
    assert.equal(byIso.get('2026-12-24')?.level, 4);
    assert.equal(byIso.get('2026-12-23')?.level, 2);
    assert.equal(byIso.get('2026-12-22')?.level, 1);
    assert.equal(byIso.get('2026-12-21')?.level, 0);
  });

  it('maps weekdays Mon-Sun consistently and formats session labels', () => {
    assert.equal(getWeekdayKeyFromIso('2026-12-21'), 0); // Monday
    assert.equal(getWeekdayKeyFromIso('2026-12-27'), 6); // Sunday
    const week = getWeekDatesMonToSun('2026-12-24');
    assert.equal(week.length, 7);
    assert.equal(week[0].isoDate, '2026-12-21');
    assert.equal(week[6].isoDate, '2026-12-27');

    const ppl = applyPresetSplit(defaultGymState(), 'ppl');
    assert.equal(formatSessionLabel(getScheduledSessionForDate(ppl, '2026-12-21')), 'Push Day');
    assert.equal(formatSessionLabel(getScheduledSessionForDate(ppl, '2026-12-24')), 'Scheduled Rest');
    assert.equal(formatSessionLabel({ isRest: false, label: 'Leg Day' }), 'Leg Day');
  });

  it('sanitizes malformed persisted payloads safely', () => {
    const clean = sanitizeGymState({
      presetId: 'unknown_preset',
      split: {
        0: { isRest: false, label: '  Upper  ' },
        1: 'bad',
      },
      logs: {
        '2026-12-24': { status: 'done', energy: 'high', notes: 'PR bench' },
        'bad-date': { status: 'done' },
        '2026-12-23': { status: 'invalid' },
      },
    });
    assert.equal(clean.presetId, 'ppl');
    assert.equal(clean.split[0].label, 'Upper');
    assert.equal(clean.logs['2026-12-24']?.status, 'done');
    assert.equal(clean.logs['2026-12-24']?.energy, 'high');
    assert.equal(clean.logs['bad-date'], undefined);
    assert.equal(clean.logs['2026-12-23'], undefined);
  });

  it('supports creating and renaming a custom split while preserving days and exercises', () => {
    const base = applyPresetSplit(defaultGymState(), 'upper_lower');
    const custom = startCustomSplit(base, 'My 2027 Strength Split');
    assert.equal(custom.presetId, 'custom');
    assert.equal(custom.splitName, 'My 2027 Strength Split');
    assert.deepEqual(custom.split, base.split);

    const renamed = updateSplitName(custom, 'Hypertrophy Block');
    assert.equal(renamed.presetId, 'custom');
    assert.equal(renamed.splitName, 'Hypertrophy Block');
    assert.equal(renamed.split[0].label, 'Upper');
    assert.ok((renamed.split[0].exercises?.length ?? 0) > 0);
  });

  it('adds, edits, reorders, and removes custom exercises on a training day', () => {
    let state = applyPresetSplit(defaultGymState(), 'full_body_3x');
    // Tuesday (1) starts as Rest Day — adding an exercise switches it to a Training Day.
    state = addExerciseToDay(state, 1, 'Incline Dumbbell Press', '3 × 10');
    state = addExerciseToDay(state, 1, 'Lat Pulldown', '4 × 12');
    state = addExerciseToDay(state, 1, 'Face Pulls', '3 × 15');

    assert.equal(state.presetId, 'custom');
    assert.equal(state.split[1].isRest, false);
    assert.equal(state.split[1].exercises?.length, 3);

    const [first, second] = state.split[1].exercises ?? [];
    assert.equal(first.name, 'Incline Dumbbell Press');
    assert.equal(first.target, '3 × 10');

    state = updateExerciseInDay(state, 1, first.id, { name: 'Flat DB Press', target: '4 × 8' });
    assert.equal(state.split[1].exercises?.[0].name, 'Flat DB Press');
    assert.equal(state.split[1].exercises?.[0].target, '4 × 8');

    state = reorderExerciseInDay(state, 1, second.id, 'up');
    assert.equal(state.split[1].exercises?.[0].id, second.id);
    assert.equal(state.split[1].exercises?.[1].id, first.id);

    state = removeExerciseFromDay(state, 1, first.id);
    assert.equal(state.split[1].exercises?.length, 2);
    assert.ok(!state.split[1].exercises?.some((e) => e.id === first.id));
  });

  it('tracks checklist completions and weights without prematurely marking workout done', () => {
    let state = applyPresetSplit(defaultGymState(), 'ppl');
    const iso = '2026-12-21'; // Monday (Push, 4 exercises)
    const exercises = state.split[0].exercises ?? [];
    assert.equal(exercises.length, 4);

    state = toggleExerciseCompletion(state, iso, exercises[0].id);
    assert.equal(state.logs[iso]?.status, undefined);
    assert.deepEqual(getExerciseProgressForDate(state, iso), { done: 1, total: 4, pct: 25 });

    state = updateExerciseWeightForDate(state, iso, exercises[0].id, '80 lb');
    assert.equal(state.logs[iso]?.exerciseWeights?.[exercises[0].id], '80 lb');

    state = toggleExerciseCompletion(state, iso, exercises[1].id);
    assert.deepEqual(getExerciseProgressForDate(state, iso), { done: 2, total: 4, pct: 50 });

    // Clearing the status preserves checked exercises and logged weights
    state = setWorkoutLogForDate(state, iso, {
      ...state.logs[iso],
      status: 'done',
    });
    assert.equal(state.logs[iso]?.status, 'done');
    assert.equal(state.logs[iso]?.completedExerciseIds?.length, 2);
    assert.equal(state.logs[iso]?.exerciseWeights?.[exercises[0].id], '80 lb');

    // Shifting a day forward preserves checklist-only logs while setting missed status
    const shifted = shiftSplitForwardOneDay(
      toggleExerciseCompletion(applyPresetSplit(defaultGymState(), 'ppl'), iso, exercises[0].id),
      iso
    );
    assert.equal(shifted.logs[iso]?.status, 'missed');
    assert.deepEqual(shifted.logs[iso]?.completedExerciseIds, [exercises[0].id]);
  });

  it('sanitizes checklist-only logs and preserves multi-word custom day labels verbatim', () => {
    const clean = sanitizeGymState({
      presetId: 'custom',
      splitName: '  Push Focus  ',
      split: {
        0: {
          isRest: false,
          label: 'Chest & Shoulders',
          exercises: [
            { id: 'ex1', name: 'Incline DB Press', target: '3 × 10' },
            { id: 'ex1', name: 'Duplicate ID Kept Unique' },
            { name: '   ' },
          ],
        },
        1: {
          isRest: false,
          label: 'Back & Biceps',
          // legacy day without exercises field
        },
      },
      logs: {
        '2026-12-21': {
          completedExerciseIds: ['ex1', 'ex1', ''],
          exerciseWeights: { ex1: '  65 lb  ', bad: '   ' },
        },
      },
    });

    assert.equal(clean.presetId, 'custom');
    assert.equal(clean.splitName, 'Push Focus');
    assert.equal(clean.split[0].exercises?.length, 2);
    assert.notEqual(clean.split[0].exercises?.[0].id, clean.split[0].exercises?.[1].id);
    assert.ok((clean.split[1].exercises?.length ?? 0) > 0);
    assert.equal(clean.logs['2026-12-21']?.status, undefined);
    assert.deepEqual(clean.logs['2026-12-21']?.completedExerciseIds, ['ex1']);
    assert.deepEqual(clean.logs['2026-12-21']?.exerciseWeights, { ex1: '65 lb' });

    assert.equal(formatSessionLabel({ isRest: false, label: 'Chest & Shoulders' }), 'Chest & Shoulders');
    assert.equal(formatSessionLabel({ isRest: false, label: 'Back & Biceps' }), 'Back & Biceps');
    assert.equal(formatSessionLabel({ isRest: false, label: 'Conditioning' }), 'Conditioning');
    assert.equal(formatSessionLabel({ isRest: false, label: 'Push' }), 'Push Day');
  });
});
