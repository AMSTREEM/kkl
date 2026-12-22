import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractOpenQuestions,
  filterMissingById,
  findRelatedFolios,
  findStalledGoals,
  mergeRecordsById,
  partitionMergeImport,
  removeFolioReferences,
  removeGoalReferences,
  removeProjectReferences,
  removeShelfReferences,
} from './related';
import { Folio, Goal, Project } from '../types/forma';

function makeFolio(overrides: Partial<Folio>): Folio {
  return {
    id: overrides.id ?? 'f_default',
    ownerId: 'u1',
    title: overrides.title ?? 'Untitled',
    body: overrides.body ?? '',
    excerpt: '',
    status: 'active',
    shelfIds: overrides.shelfIds ?? [],
    tags: overrides.tags ?? [],
    outgoingTitles: [],
    isPinned: false,
    isTrashed: overrides.isTrashed ?? false,
    wordCount: 0,
    domain: overrides.domain ?? 'thinking',
    projectId: overrides.projectId ?? '',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: overrides.updatedAt ?? '2026-12-01T00:00:00Z',
  };
}

describe('cascade reference cleanup', () => {
  it('removes deleted project, goal, shelf, and folio references cleanly', () => {
    const tasks = [{ id: 't1', projectId: 'p1', goalId: 'g1' }, { id: 't2', projectId: 'p2', goalId: 'g2' }];
    assert.deepEqual(removeProjectReferences(tasks, 'p1').map((t) => t.projectId), ['', 'p2']);
    assert.deepEqual(removeGoalReferences(tasks, 'g1').map((t) => t.goalId), ['', 'g2']);

    const folios = [makeFolio({ id: 'f1', shelfIds: ['s1', 's2'] }), makeFolio({ id: 'f2', shelfIds: ['s2'] })];
    assert.deepEqual(removeShelfReferences(folios, 's1')[0].shelfIds, ['s2']);

    const projects: Project[] = [
      {
        id: 'p1',
        ownerId: 'u1',
        title: 'P1',
        description: '',
        kind: 'project',
        domain: 'creating',
        status: 'active',
        targetDate: '',
        goalId: 'g1',
        linkedFolioIds: ['f1', 'f2'],
        createdAt: '',
        updatedAt: '',
      },
    ];
    assert.deepEqual(removeFolioReferences(projects, 'f1')[0].linkedFolioIds, ['f2']);
  });
});

describe('pagination merge, idempotent seeding & import partitioning', () => {
  it('deduplicates records by ID and prefers incoming versions', () => {
    const merged = mergeRecordsById(
      [{ id: 'a', v: 1 }, { id: 'b', v: 1 }],
      [{ id: 'b', v: 2 }, { id: 'c', v: 1 }]
    );
    assert.deepEqual(merged, [{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'c', v: 1 }]);
  });

  it('filters only missing starter IDs so repeated seeding creates zero duplicates', () => {
    const first = filterMissingById([{ id: 's1' }, { id: 's2' }], new Set(['s1']));
    assert.equal(first.toCreate.length, 1);
    assert.equal(first.toCreate[0].id, 's2');
    assert.equal(first.skipped, 1);

    const second = filterMissingById([{ id: 's1' }, { id: 's2' }], new Set(['s1', 's2']));
    assert.equal(second.toCreate.length, 0);
    assert.equal(second.skipped, 2);
  });

  it('skips existing IDs during merge import', () => {
    const res = partitionMergeImport([{ id: '1' }, { id: '2' }, { id: '3' }], new Set(['2']));
    assert.deepEqual(res.toWrite.map((x) => x.id), ['1', '3']);
    assert.equal(res.skipped, 1);
  });
});

describe('knowledge synthesis & stalled goals', () => {
  it('ranks related Folios by shared project, tags, and shelves', () => {
    const target = makeFolio({ id: 'target', projectId: 'p1', tags: ['systems'], shelfIds: ['s1'], domain: 'thinking' });
    const strong = makeFolio({ id: 'strong', projectId: 'p1', tags: ['systems'], shelfIds: ['s1'] });
    const medium = makeFolio({ id: 'medium', tags: ['systems'] });
    const trashed = makeFolio({ id: 'trashed', projectId: 'p1', isTrashed: true });
    const unrelated = makeFolio({ id: 'unrelated' });

    const matches = findRelatedFolios(target, [target, unrelated, trashed, medium, strong]);
    assert.deepEqual(matches.map((m) => m.folio.id), ['strong', 'medium']);
  });

  it('extracts explicit open questions ignoring headings and code fences', () => {
    const folio = makeFolio({
      id: 'f1',
      title: 'Inquiry',
      body: [
        '# Why do systems drift?',
        '- How can we reduce cognitive friction?',
        '```',
        'const what = isThisCodeQuestion?;',
        '```',
        'Short?',
        '> Should we review quarterly goals weekly?',
      ].join('\n'),
    });
    const qs = extractOpenQuestions([folio]);
    assert.deepEqual(
      qs.map((q) => q.question),
      ['How can we reduce cognitive friction?', 'Should we review quarterly goals weekly?']
    );
  });

  it('flags active incomplete goals older than threshold as stalled', () => {
    const goals: Goal[] = [
      {
        id: 'stale',
        ownerId: 'u1',
        title: 'Old goal',
        description: '',
        domain: 'developing',
        horizon: 'quarter',
        status: 'active',
        currentValue: 2,
        targetValue: 10,
        unit: 'units',
        targetDate: '',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'fresh',
        ownerId: 'u1',
        title: 'Fresh goal',
        description: '',
        domain: 'developing',
        horizon: 'quarter',
        status: 'active',
        currentValue: 2,
        targetValue: 10,
        unit: 'units',
        targetDate: '',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-18T00:00:00Z',
      },
      {
        id: 'done',
        ownerId: 'u1',
        title: 'Done goal',
        description: '',
        domain: 'developing',
        horizon: 'quarter',
        status: 'achieved',
        currentValue: 10,
        targetValue: 10,
        unit: 'units',
        targetDate: '',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-02T00:00:00Z',
      },
    ];
    const stalled = findStalledGoals(goals, 14, '2026-12-21');
    assert.deepEqual(stalled.map((g) => g.id), ['stale']);
  });
});
