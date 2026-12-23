import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEnvironmentPatch,
  defaultEnvironmentConfig,
  extractFirestoreModules,
  getEnvironmentStorageKey,
  isCapabilityEnabled,
  isOverviewSectionVisible,
  migrateEnvironmentConfig,
  readLocalEnvironmentConfig,
  resolveDefaultViewForDestination,
  serializeEnvironmentConfigForCloud,
  viewToDestination,
  writeLocalEnvironmentConfig,
} from './environment';

test('viewToDestination maps every workspace view into exactly the five primary destinations', () => {
  assert.equal(viewToDestination('command'), 'overview');
  assert.equal(viewToDestination('tasks'), 'organise');
  assert.equal(viewToDestination('projects'), 'organise');
  assert.equal(viewToDestination('calendar'), 'organise');
  assert.equal(viewToDestination('agency'), 'organise');
  assert.equal(viewToDestination('finance'), 'organise');
  assert.equal(viewToDestination('vault'), 'knowledge');
  assert.equal(viewToDestination('inbox'), 'knowledge');
  assert.equal(viewToDestination('contacts'), 'knowledge');
  assert.equal(viewToDestination('student'), 'knowledge');
  assert.equal(viewToDestination('create'), 'create');
  assert.equal(viewToDestination('habits'), 'growth');
  assert.equal(viewToDestination('health'), 'growth');
  assert.equal(viewToDestination('reset'), 'growth');
});

test('migrateEnvironmentConfig safely preserves existing Firestore module flags and handles legacy profiles', () => {
  const migrated = migrateEnvironmentConfig({
    focusMode: 'simple',
    enabledModules: ['academics', 'finance'],
    onboardingCompleted: true,
  });
  assert.equal(migrated.pace, 'simple');
  assert.equal(migrated.feedbackTone, 'gentle');
  assert.equal(migrated.architectCompleted, true);
  assert.equal(isCapabilityEnabled(migrated, 'academics'), true);
  assert.equal(isCapabilityEnabled(migrated, 'finance'), true);
  assert.equal(isCapabilityEnabled(migrated, 'agency'), false);
  assert.equal(isCapabilityEnabled(migrated, 'habits'), true);
  assert.deepEqual(extractFirestoreModules(migrated.enabledCapabilities), ['academics', 'finance']);

  // Stale local agency flag should respect authoritative Firestore removal
  const reconciled = migrateEnvironmentConfig(
    { focusMode: 'full', enabledModules: ['academics'], onboardingCompleted: true },
    {
      enabledCapabilities: ['habits', 'health', 'agency'],
      overviewSections: ['priorities', 'habits'],
    }
  );
  assert.equal(isCapabilityEnabled(reconciled, 'academics'), true);
  assert.equal(isCapabilityEnabled(reconciled, 'agency'), false);
  assert.equal(isCapabilityEnabled(reconciled, 'health'), true);
  assert.equal(reconciled.overviewSections.includes('today'), true);
});

test('applyEnvironmentPatch safely updates capabilities, tone, and syncPending flags', () => {
  const base = defaultEnvironmentConfig({ focusMode: 'simple', enabledModules: ['finance'] });
  assert.equal(base.feedbackTone, 'gentle');
  const updated = applyEnvironmentPatch(base, {
    disableCapabilities: ['finance', 'habits'],
    enableCapabilities: ['academics', 'health'],
    feedbackTone: 'quiet',
    summary: 'Tailored for study and training.',
    markArchitectCompleted: true,
    syncPending: true,
  });
  assert.equal(isCapabilityEnabled(updated, 'finance'), false);
  assert.equal(isCapabilityEnabled(updated, 'habits'), false);
  assert.equal(isCapabilityEnabled(updated, 'academics'), true);
  assert.equal(isCapabilityEnabled(updated, 'health'), true);
  assert.equal(isOverviewSectionVisible(updated, 'habits'), false);
  assert.equal(updated.architectCompleted, true);
  assert.equal(updated.feedbackTone, 'quiet');
  assert.equal(updated.syncPending, true);
  assert.equal(updated.architectSummary, 'Tailored for study and training.');

  const cleared = applyEnvironmentPatch(updated, { syncPending: false });
  assert.equal(cleared.syncPending, undefined);
});

test('migrateEnvironmentConfig keeps strictly newer syncPending local edits over stale cloud JSON', () => {
  const olderCloud = serializeEnvironmentConfigForCloud({
    ...defaultEnvironmentConfig({ focusMode: 'simple', enabledModules: [] }),
    feedbackTone: 'gentle',
    overviewSections: ['today', 'priorities'],
    updatedAt: '2026-01-01T10:00:00.000Z',
  });
  const newerLocal = {
    ...defaultEnvironmentConfig({ focusMode: 'simple', enabledModules: [] }),
    feedbackTone: 'direct' as const,
    overviewSections: ['today', 'focus', 'priorities'] as const,
    syncPending: true,
    updatedAt: '2026-01-01T11:00:00.000Z',
  };
  const resolved = migrateEnvironmentConfig(
    { focusMode: 'simple', enabledModules: [], environmentConfigJson: olderCloud },
    newerLocal
  );
  assert.equal(resolved.feedbackTone, 'direct');
  assert.equal(resolved.syncPending, true);
  assert.deepEqual(resolved.overviewSections, ['today', 'focus', 'priorities']);

  // Newer cloud config supersedes even if local had syncPending on an older timestamp
  const newerCloud = serializeEnvironmentConfigForCloud({
    ...defaultEnvironmentConfig({ focusMode: 'simple', enabledModules: [] }),
    feedbackTone: 'quiet',
    overviewSections: ['today', 'upcoming'],
    updatedAt: '2026-01-01T12:00:00.000Z',
  });
  const superseded = migrateEnvironmentConfig(
    { focusMode: 'simple', enabledModules: [], environmentConfigJson: newerCloud },
    newerLocal
  );
  assert.equal(superseded.feedbackTone, 'quiet');
  assert.equal(superseded.syncPending, undefined);
});

test('serializeEnvironmentConfigForCloud always yields valid JSON within 3900 UTF-8 bytes', () => {
  const bloated = {
    ...defaultEnvironmentConfig({ focusMode: 'full', enabledModules: ['academics', 'agency', 'finance'] }),
    architectSummary: 'Calm '.repeat(120),
    understandingSummary: 'You are building '.repeat(120),
    suggestedWorkflows: Array.from({ length: 5 }, (_, i) => `Workflow ${i + 1}: ` + 'plan '.repeat(60)),
  };
  const serialized = serializeEnvironmentConfigForCloud(bloated);
  assert.ok(new TextEncoder().encode(serialized).length <= 3900);
  const parsed = JSON.parse(serialized) as { version: number; feedbackTone: string };
  assert.equal(parsed.version, 1);
  assert.equal(parsed.feedbackTone, 'gentle');
});

test('readLocalEnvironmentConfig and writeLocalEnvironmentConfig isolate users cleanly', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  };
  try {
    assert.notEqual(getEnvironmentStorageKey('u1'), getEnvironmentStorageKey('u2'));
    writeLocalEnvironmentConfig('u1', {
      ...defaultEnvironmentConfig({ focusMode: 'full', enabledModules: ['agency'] }),
      overviewSections: ['today', 'priorities'],
    });
    const u1 = readLocalEnvironmentConfig('u1', { focusMode: 'full', enabledModules: ['agency'] });
    const u2 = readLocalEnvironmentConfig('u2', { focusMode: 'simple', enabledModules: [] });
    assert.deepEqual(u1.overviewSections, ['today', 'priorities']);
    assert.equal(isCapabilityEnabled(u2, 'agency'), false);
    assert.equal(u2.overviewSections.includes('focus'), true);
  } finally {
    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('resolveDefaultViewForDestination falls back gracefully when habits/health are disabled', () => {
  const base = defaultEnvironmentConfig({ focusMode: 'simple', enabledModules: [] });
  assert.equal(resolveDefaultViewForDestination(base, 'growth'), 'habits');
  const healthOnly = applyEnvironmentPatch(base, {
    disableCapabilities: ['habits'],
    enableCapabilities: ['health'],
  });
  assert.equal(resolveDefaultViewForDestination(healthOnly, 'growth'), 'health');
  const minimal = applyEnvironmentPatch(healthOnly, { disableCapabilities: ['health'] });
  assert.equal(resolveDefaultViewForDestination(minimal, 'growth'), 'reset');
  assert.equal(resolveDefaultViewForDestination(minimal, 'overview'), 'command');
});

