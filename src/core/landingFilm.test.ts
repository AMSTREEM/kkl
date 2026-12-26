import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLandingBriefingPreview,
  COMPETITOR_CONTRAST_ROWS,
  LANDING_CHAPTER_META,
} from '../lib/landingChoreography';

test('landing chapters cover acts 01 through 05 with persuasion principles', () => {
  assert.equal(LANDING_CHAPTER_META.length, 5);
  assert.deepEqual(
    LANDING_CHAPTER_META.map((c) => c.index),
    ['01', '02', '03', '04', '05']
  );
  for (const chapter of LANDING_CHAPTER_META) {
    assert.ok(chapter.coordLabel.length > 0);
    assert.ok(chapter.persuasionPrinciple.length > 10);
  }
  assert.match(LANDING_CHAPTER_META[0].persuasionPrinciple, /Notion/i);
  assert.match(LANDING_CHAPTER_META[3].persuasionPrinciple, /Amateurs rely on motivation/i);
});

test('competitor contrast matrix highlights Notion, Motion, TickTick, and $6.49 vs $64 anchoring', () => {
  const joined = COMPETITOR_CONTRAST_ROWS.map((r) => `${r.capability} ${r.forma} ${r.legacyStack}`).join(' ');
  assert.match(joined, /Notion/i);
  assert.match(joined, /Motion/i);
  assert.match(joined, /TickTick/i);
  assert.match(joined, /\$6\.49\/mo/);
  assert.match(joined, /\$64\/mo/);
});

test('buildLandingBriefingPreview reflects chosen pull, energy window, and custom task', () => {
  const preview = buildLandingBriefingPreview('work_life_blur', 'early_morning', 'Finish Q2 brief');
  assert.match(preview.bigMove, /Finish Q2 brief/);
  assert.equal(preview.quickWins.length, 2);
  assert.match(preview.warning, /gym|shift/i);
});
