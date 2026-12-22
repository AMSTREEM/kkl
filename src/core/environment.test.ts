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

test('applyEnvironmentPatch safely updates capabilities and overview visibility without corrupting config', () => {
  const base = defaultEnvironmentConfig({ focusMode: 'simple', enabledModules: ['finance'] });
  const updated = applyEnvironmentPatch(base, {
    disableCapabilities: ['finance', 'habits'],
    enableCapabilities: ['academics', 'health'],
    summary: 'Tailored for study and training.',
    markArchitectCompleted: true,
  });
  assert.equal(isCapabilityEnabled(updated, 'finance'), false);
  assert.equal(isCapabilityEnabled(updated, 'habits'), false);
  assert.equal(isCapabilityEnabled(updated, 'academics'), true);
  assert.equal(isCapabilityEnabled(updated, 'health'), true);
  assert.equal(isOverviewSectionVisible(updated, 'habits'), false);
  assert.equal(updated.architectCompleted, true);
  assert.equal(updated.architectSummary, 'Tailored for study and training.');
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
