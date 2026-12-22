import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActivityHeatmap,
  computeActivitySeries,
  computeWeeklyDelta,
  computeWorkspaceMetrics,
  extractTaskCounts,
} from './analytics';
import { buildKnowledgeIndex } from './knowledge';
import { EXAMPLE_FOLIOS, EXAMPLE_SHELVES } from './seedData';

test('extractTaskCounts skips fenced code blocks and computes accurate percentage', () => {
  const sample = [
    {
      ...EXAMPLE_FOLIOS[0],
      body: '- [x] Done one\n- [ ] Pending one\n```md\n- [x] Ignore inside fence\n```\n- [x] Done two',
      isTrashed: false,
    },
  ];
  const res = extractTaskCounts(sample);
  assert.deepEqual(res, { total: 3, completed: 2, pending: 1, completionRate: 67 });
});

test('computeActivitySeries creates bounded daily buckets and sums active words', () => {
  const nowMs = Date.parse('2026-12-21T12:00:00Z');
  const folios = [
    { ...EXAMPLE_FOLIOS[0], updatedAt: '2026-12-21T09:00:00Z', wordCount: 120, isTrashed: false },
    { ...EXAMPLE_FOLIOS[1], updatedAt: '2026-12-20T09:00:00Z', wordCount: 80, isTrashed: false },
    { ...EXAMPLE_FOLIOS[2], updatedAt: '2026-12-21T09:00:00Z', wordCount: 999, isTrashed: true },
  ];
  const series = computeActivitySeries(folios, 7, nowMs);
  assert.equal(series.length, 7);
  assert.equal(series[6].isoDate, '2026-12-21');
  assert.equal(series[6].words, 120);
  assert.equal(series[6].folios, 1);
  assert.equal(series[5].words, 80);
});

test('computeActivityHeatmap assigns monotonic intensity levels based on max day volume', () => {
  const nowMs = Date.parse('2026-12-21T12:00:00Z');
  const folios = [
    { ...EXAMPLE_FOLIOS[0], updatedAt: '2026-12-21T09:00:00Z', wordCount: 400, isTrashed: false },
    { ...EXAMPLE_FOLIOS[1], updatedAt: '2026-12-19T09:00:00Z', wordCount: 50, isTrashed: false },
    { ...EXAMPLE_FOLIOS[2], updatedAt: '2026-12-18T09:00:00Z', wordCount: 900, isTrashed: true },
  ];
  const grid = computeActivityHeatmap(folios, 28, nowMs);
  assert.equal(grid.length, 28);
  assert.equal(grid[27].level, 4);
  assert.equal(grid[25].level, 1);
  assert.equal(grid[24].level, 0);
});

test('computeWeeklyDelta calculates current vs previous week and peak day accurately', () => {
  const nowMs = Date.parse('2026-12-21T12:00:00Z');
  const folios = [
    { ...EXAMPLE_FOLIOS[0], updatedAt: '2026-12-20T09:00:00Z', wordCount: 300, isTrashed: false },
    { ...EXAMPLE_FOLIOS[1], updatedAt: '2026-12-10T09:00:00Z', wordCount: 200, isTrashed: false },
  ];
  const delta = computeWeeklyDelta(folios, nowMs);
  assert.equal(delta.wordsCurrent, 300);
  assert.equal(delta.wordsPrevious, 200);
  assert.equal(delta.deltaPercent, 50);
  assert.equal(delta.activeDays, 1);
  assert.equal(delta.peakDayWords, 300);
});

test('computeWorkspaceMetrics accurately tracks shelves, statuses, tags, and link coverage', () => {
  const idx = buildKnowledgeIndex(EXAMPLE_FOLIOS);
  const metrics = computeWorkspaceMetrics(EXAMPLE_FOLIOS, EXAMPLE_SHELVES, idx.edges);
  assert.equal(metrics.totalFolios, EXAMPLE_FOLIOS.length);
  assert.equal(metrics.totalShelves, EXAMPLE_SHELVES.length);
  assert.ok(metrics.totalWords > 0);
  assert.equal(metrics.linkedFolios + metrics.orphanFolios, metrics.totalFolios);
  const statusSum = metrics.statusBreakdown.reduce((s, x) => s + x.value, 0);
  assert.equal(statusSum, metrics.totalFolios);
  assert.ok(metrics.topTags.length > 0);
});
