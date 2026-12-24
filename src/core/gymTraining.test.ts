import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyPresetSplit,
  build30DayGymHeatmap,
  calculateWeeklyTrainingAdherence,
  defaultGymState,
  formatSessionLabel,
  getScheduledSessionForDate,
  getWeekdayKeyFromIso,
  getWeekDatesMonToSun,
  sanitizeGymState,
  setWorkoutLogForDate,
  shiftSplitForwardOneDay,
  updateSplitDay,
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
});
