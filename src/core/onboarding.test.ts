import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTourSteps,
  findFeatureStepIndex,
  findNextUncompletedStepIndex,
  findStepIndexById,
  FORMA_PILLARS,
  getOnboardingStorageKey,
  ONBOARDING_STORAGE_PREFIX,
  readLocalOnboardingState,
  resolveEffectiveOnboardingState,
  sanitizeStepIdList,
  STARTER_PRESETS,
  writeLocalOnboardingState,
} from './onboarding';

test('getOnboardingStorageKey isolates storage per UID and strips unsafe characters', () => {
  assert.equal(getOnboardingStorageKey('user_alpha_1'), `${ONBOARDING_STORAGE_PREFIX}user_alpha_1`);
  assert.equal(getOnboardingStorageKey('user_beta_2'), `${ONBOARDING_STORAGE_PREFIX}user_beta_2`);
  assert.notEqual(getOnboardingStorageKey('user_alpha_1'), getOnboardingStorageKey('user_beta_2'));
  assert.equal(getOnboardingStorageKey('bad/key:with spaces'), `${ONBOARDING_STORAGE_PREFIX}badkeywithspaces`);
  assert.equal(getOnboardingStorageKey('!!!'), `${ONBOARDING_STORAGE_PREFIX}preview`);
});

test('sanitizeStepIdList removes non-strings, empties, duplicates, and caps at 30', () => {
  const many = Array.from({ length: 40 }, (_, i) => `step_${i}`);
  const result = sanitizeStepIdList([' overview-next ', 'overview-next', '', 123, ...many]);
  assert.equal(result[0], 'overview-next');
  assert.equal(result.length, 30);
  assert.equal(new Set(result).size, result.length);
});

test('resolveEffectiveOnboardingState merges remote profile and per-user local cache', () => {
  const resolved = resolveEffectiveOnboardingState(
    'uid_123',
    {
      focusMode: 'simple',
      onboardingCompleted: false,
      onboardingStepId: 'work-tasks',
      onboardingCompletedSteps: ['overview-next'],
    },
    {
      focusMode: 'full',
      completed: false,
      paused: true,
      currentStepId: 'overview-focus',
      completedStepIds: ['overview-habits', 'overview-next'],
      dismissedChecklist: true,
    }
  );

  assert.equal(resolved.focusMode, 'simple');
  assert.equal(resolved.completed, false);
  assert.equal(resolved.paused, true);
  assert.equal(resolved.currentStepId, 'work-tasks');
  assert.equal(resolved.dismissedChecklist, true);
  assert.deepEqual(resolved.completedStepIds, ['overview-next', 'overview-habits']);
});

test('readLocalOnboardingState and writeLocalOnboardingState isolate users in localStorage', () => {
  const backing = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => {
        backing.set(k, v);
      },
    },
  };

  try {
    writeLocalOnboardingState('uid_a', {
      focusMode: 'simple',
      completed: true,
      paused: false,
      currentStepId: 'settings-ready',
      completedStepIds: ['overview-next'],
      dismissedChecklist: true,
    });
    writeLocalOnboardingState('uid_b', {
      focusMode: 'full',
      completed: false,
      paused: true,
      currentStepId: 'work-projects',
      completedStepIds: [],
      dismissedChecklist: false,
    });

    const a = readLocalOnboardingState('uid_a');
    const b = readLocalOnboardingState('uid_b');
    assert.ok(a && b);
    assert.equal(a.completed, true);
    assert.equal(a.focusMode, 'simple');
    assert.equal(b.completed, false);
    assert.equal(b.paused, true);
    assert.equal(b.currentStepId, 'work-projects');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('buildTourSteps orders sections consecutively and omits advanced/module views in simpleMode', () => {
  const fullSteps = buildTourSteps({
    simpleMode: false,
    enabledModules: ['finance', 'academics', 'agency'],
  });
  const fullSections = fullSteps.map((s) => s.sectionKey);
  assert.deepEqual(
    [
      'welcome',
      'overview',
      'overview',
      'overview',
      'overview',
      'overview',
      'inbox',
      'work',
      'work',
      'work',
      'habits',
      'vault',
      'modules',
      'modules',
      'modules',
      'review',
      'controls',
      'controls',
    ],
    fullSections
  );
  // Module steps always keep deterministic order: academics, agency, finance
  const moduleIds = fullSteps.filter((s) => s.sectionKey === 'modules').map((s) => s.moduleId);
  assert.deepEqual(moduleIds, ['academics', 'agency', 'finance']);

  const simpleSteps = buildTourSteps({
    simpleMode: true,
    enabledModules: ['academics', 'agency', 'finance'],
  });
  assert.equal(simpleSteps.some((s) => s.sectionKey === 'inbox'), false);
  assert.equal(simpleSteps.some((s) => s.sectionKey === 'vault'), false);
  assert.equal(simpleSteps.some((s) => s.sectionKey === 'modules'), false);
  assert.equal(simpleSteps.some((s) => s.id === 'overview-radar'), false);
  assert.equal(simpleSteps[0].id, 'welcome');
  assert.equal(simpleSteps[simpleSteps.length - 1].id, 'settings-ready');
});

test('step lookup helpers resolve indices safely', () => {
  const steps = buildTourSteps({ simpleMode: false, enabledModules: ['academics'] });
  assert.equal(findStepIndexById(steps, 'work-tasks'), steps.findIndex((s) => s.id === 'work-tasks'));
  assert.equal(findStepIndexById(steps, 'missing-step'), 0);

  assert.equal(
    findNextUncompletedStepIndex(steps, ['welcome', 'overview-today'], 0),
    steps.findIndex((s) => s.id === 'overview-next')
  );
  assert.equal(
    findFeatureStepIndex(steps, 'habits'),
    steps.findIndex((s) => s.sectionKey === 'habits')
  );
  assert.equal(
    findFeatureStepIndex(steps, 'global-controls'),
    steps.findIndex((s) => s.id === 'global-controls')
  );
});

test('FORMA_PILLARS covers all 5 core pillars and STARTER_PRESETS have valid modes', () => {
  assert.deepEqual(
    FORMA_PILLARS.map((p) => p.id),
    ['thinking', 'learning', 'creating', 'organising', 'developing']
  );
  assert.equal(STARTER_PRESETS.length, 3);
  for (const preset of STARTER_PRESETS) {
    assert.ok(preset.focusMode === 'simple' || preset.focusMode === 'full');
    assert.ok(Array.isArray(preset.enabledModules));
  }
});
