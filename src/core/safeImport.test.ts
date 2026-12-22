import test from 'node:test';
import assert from 'node:assert/strict';
import { OsCollectionName } from '../types/os';
import {
  detectRemoteConflicts,
  OS_COLLECTIONS,
  partitionMergeRecords,
  runStagedReplace,
  StagedReplaceDriver,
  validateImportPayload,
} from './safeImport';

function samplePayload() {
  return JSON.stringify({
    version: 2,
    profile: { displayName: 'Jordan', currencyCode: 'USD', gpaScale: '4.0' },
    data: {
      projects: [
        {
          id: 'proj_1',
          kind: 'project',
          title: 'Launch Site',
          domain: 'agency',
          areaId: 'business_agency',
          quarter: 'Q1',
          status: 'in_progress',
          actionSteps: ['Wireframe', 'Ship'],
          dueDate: '2026-12-30',
        },
      ],
      tasks: [
        {
          id: 'task_1',
          title: 'Review layout',
          domain: 'agency',
          status: 'todo',
          priority: 'high',
          dueDate: '2026-12-22',
          dueTime: '09:30',
          areaId: 'business_agency',
          projectId: 'proj_1',
          isExam: false,
        },
        {
          id: 'task_orphan',
          title: 'Orphaned task',
          domain: 'life',
          status: 'todo',
          priority: 'normal',
          dueDate: '',
          areaId: 'personal_dev',
          projectId: 'nonexistent_proj',
          isExam: false,
        },
      ],
      events: [
        {
          id: 'evt_1',
          title: 'Critique',
          notes: '',
          kind: 'event',
          domain: 'agency',
          date: '2026-12-22',
          allDay: false,
          startTime: '10:00',
          endTime: '11:00',
          projectId: 'proj_1',
        },
      ],
    },
  });
}

test('validateImportPayload accepts valid bundle and clears dangling internal refs with warnings', () => {
  const res = validateImportPayload(samplePayload());
  assert.equal(res.ok, true);
  assert.equal(res.totalRecords, 4);
  assert.equal(res.brokenReferences.length, 1);
  assert.equal(res.warnings.length, 1);
  assert.equal(res.bundle?.tasks.find((t) => t.id === 'task_orphan')?.projectId, '');
});

test('validateImportPayload rejects invalid JSON, duplicate IDs, bad dates, and inverted event times', () => {
  assert.equal(validateImportPayload('{not json').ok, false);

  const dup = validateImportPayload(
    JSON.stringify({
      data: {
        tasks: [
          { id: 't1', title: 'A', domain: 'life', status: 'todo', priority: 'normal', dueDate: '', areaId: 'personal_dev', isExam: false },
          { id: 't1', title: 'B', domain: 'life', status: 'todo', priority: 'normal', dueDate: '', areaId: 'personal_dev', isExam: false },
        ],
      },
    })
  );
  assert.equal(dup.ok, false);
  assert.ok(dup.duplicateIds.includes('tasks:t1'));

  const badDate = validateImportPayload(
    JSON.stringify({
      data: {
        tasks: [
          { id: 't1', title: 'Bad date', domain: 'life', status: 'todo', priority: 'normal', dueDate: '2026-02-31', areaId: 'personal_dev', isExam: false },
        ],
      },
    })
  );
  assert.equal(badDate.ok, false);

  const badRange = validateImportPayload(
    JSON.stringify({
      data: {
        events: [
          { id: 'e1', title: 'Backwards', notes: '', kind: 'event', domain: 'life', date: '2026-12-22', allDay: false, startTime: '15:00', endTime: '12:00' },
        ],
      },
    })
  );
  assert.equal(badRange.ok, false);
});

test('detectRemoteConflicts and partitionMergeRecords preserve existing remote data', () => {
  const parsed = validateImportPayload(samplePayload());
  assert.ok(parsed.bundle);
  const remoteIds = Object.fromEntries(OS_COLLECTIONS.map((c) => [c, new Set<string>()])) as Record<OsCollectionName, Set<string>>;
  remoteIds.tasks.add('task_1');
  remoteIds.tasks.add('older_page_2_task');

  const report = detectRemoteConflicts(parsed.bundle, remoteIds);
  assert.equal(report.totalConflicts, 1);
  assert.deepEqual(report.conflicts.tasks, ['task_1']);
  assert.equal(report.totalNew, 3);

  const partitioned = partitionMergeRecords(parsed.bundle.tasks, remoteIds.tasks);
  assert.deepEqual(partitioned.skippedIds, ['task_1']);
  assert.deepEqual(partitioned.toWrite.map((t) => t.id), ['task_orphan']);
});

test('runStagedReplace executes zero deletes if staging fails', async () => {
  const parsed = validateImportPayload(samplePayload());
  assert.ok(parsed.bundle);
  let deleteCalls = 0;

  const driver: StagedReplaceDriver = {
    writeBatch: async (col) => {
      if (col === 'events') throw new Error('Simulated staging failure');
    },
    verifyIds: async () => ({ missingIds: [] }),
    listRemoteIds: async () => ['stale_1'],
    deleteBatch: async () => {
      deleteCalls += 1;
    },
  };

  const res = await runStagedReplace({ bundle: parsed.bundle, driver });
  assert.equal(res.ok, false);
  assert.equal(res.failedPhase, 'staging');
  assert.equal(deleteCalls, 0);
  assert.equal(res.prunedCount, 0);
});

test('runStagedReplace executes zero deletes if verification detects missing remote IDs', async () => {
  const parsed = validateImportPayload(samplePayload());
  assert.ok(parsed.bundle);
  let deleteCalls = 0;

  const driver: StagedReplaceDriver = {
    writeBatch: async () => {},
    verifyIds: async (col) => ({ missingIds: col === 'tasks' ? ['task_1'] : [] }),
    listRemoteIds: async () => ['stale_1'],
    deleteBatch: async () => {
      deleteCalls += 1;
    },
  };

  const res = await runStagedReplace({ bundle: parsed.bundle, driver });
  assert.equal(res.ok, false);
  assert.equal(res.failedPhase, 'verifying');
  assert.equal(deleteCalls, 0);
});

test('runStagedReplace reports exact remaining stale IDs on partial prune failure', async () => {
  const parsed = validateImportPayload(samplePayload());
  assert.ok(parsed.bundle);
  const store = new Map<OsCollectionName, Set<string>>();
  for (const col of OS_COLLECTIONS) store.set(col, new Set());
  store.get('tasks')!.add('old_task_a');
  store.get('tasks')!.add('old_task_b');
  store.get('projects')!.add('old_proj_1');

  const driver: StagedReplaceDriver = {
    writeBatch: async (col, docs) => {
      for (const d of docs) store.get(col)!.add(d.id);
    },
    verifyIds: async (col, ids) => ({
      missingIds: ids.filter((id) => !store.get(col)!.has(id)),
    }),
    listRemoteIds: async (col) => Array.from(store.get(col)!),
    deleteBatch: async (col, ids) => {
      if (col === 'tasks') throw new Error('Simulated prune network drop');
      for (const id of ids) store.get(col)!.delete(id);
    },
  };

  const res = await runStagedReplace({ bundle: parsed.bundle, driver });
  assert.equal(res.ok, false);
  assert.equal(res.failedPhase, 'pruning');
  assert.equal(res.stagedCount, 4);
  assert.equal(res.prunedCount, 1); // old_proj_1 pruned
  assert.equal(res.remainingStale.length, 1);
  assert.equal(res.remainingStale[0].col, 'tasks');
  assert.deepEqual(res.remainingStale[0].ids.sort(), ['old_task_a', 'old_task_b']);
});

test('runStagedReplace completes cleanly and prunes only obsolete IDs', async () => {
  const parsed = validateImportPayload(samplePayload());
  assert.ok(parsed.bundle);
  const store = new Map<OsCollectionName, Set<string>>();
  for (const col of OS_COLLECTIONS) store.set(col, new Set());
  store.get('tasks')!.add('task_1');
  store.get('tasks')!.add('obsolete_task');

  const driver: StagedReplaceDriver = {
    writeBatch: async (col, docs) => {
      for (const d of docs) store.get(col)!.add(d.id);
    },
    verifyIds: async (col, ids) => ({
      missingIds: ids.filter((id) => !store.get(col)!.has(id)),
    }),
    listRemoteIds: async (col) => Array.from(store.get(col)!),
    deleteBatch: async (col, ids) => {
      for (const id of ids) store.get(col)!.delete(id);
    },
  };

  const res = await runStagedReplace({ bundle: parsed.bundle, driver });
  assert.equal(res.ok, true);
  assert.equal(res.stagedCount, 4);
  assert.equal(res.prunedCount, 1);
  assert.equal(res.remainingStale.length, 0);
  assert.ok(store.get('tasks')!.has('task_1'));
  assert.ok(!store.get('tasks')!.has('obsolete_task'));
});
