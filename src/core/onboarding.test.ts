import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEssentialTourSteps,
  buildFullTourSteps,
  buildTourSteps,
  doesActionCompleteStep,
  findFeatureStepIndex,
  findNextUncompletedStepIndex,
  findStepIndexById,
  FORMA_COMPLETION_COPY,
  FORMA_PILLARS,
  FORMA_WELCOME_COPY,
  getFocusSessionsStorageKey,
  getOnboardingStorageKey,
  getReflectionGuidance,
  ONBOARDING_STORAGE_PREFIX,
  readLocalOnboardingState,
  resolveEffectiveOnboardingState,
  sanitizeReflection,
  sanitizeStepIdList,
  STARTER_PRESETS,
  writeLocalOnboardingState,
} from './onboarding';
import { createCleanOsWorkspace } from './osSeed';

test('getOnboardingStorageKey and getFocusSessionsStorageKey isolate storage per UID', () => {
  assert.equal(getOnboardingStorageKey('user_alpha_1'), `${ONBOARDING_STORAGE_PREFIX}user_alpha_1`);
  assert.equal(getOnboardingStorageKey('user_beta_2'), `${ONBOARDING_STORAGE_PREFIX}user_beta_2`);
  assert.notEqual(getOnboardingStorageKey('user_alpha_1'), getOnboardingStorageKey('user_beta_2'));
  assert.equal(getOnboardingStorageKey('bad/key:with spaces'), `${ONBOARDING_STORAGE_PREFIX}badkeywithspaces`);
  assert.equal(getOnboardingStorageKey('!!!'), `${ONBOARDING_STORAGE_PREFIX}preview`);

  assert.notEqual(getFocusSessionsStorageKey('user_alpha_1'), getFocusSessionsStorageKey('user_beta_2'));
  assert.equal(getFocusSessionsStorageKey('!!!'), 'forma_focus_sessions_v2:preview');
});

test('sanitizeStepIdList removes non-strings, empties, duplicates, and caps at 30', () => {
  const many = Array.from({ length: 40 }, (_, i) => `step_${i}`);
  const result = sanitizeStepIdList([' essential-capture ', 'essential-capture', '', 123, ...many]);
  assert.equal(result[0], 'essential-capture');
  assert.equal(result.length, 30);
  assert.equal(new Set(result).size, result.length);
});

test('resolveEffectiveOnboardingState treats authoritative cloud fields as source of truth over stale local cache', () => {
  // Replay / reset in cloud (onboardingCompleted: false, empty steps) must NOT be overridden by stale local completed: true
  const resetState = resolveEffectiveOnboardingState(
    'uid_123',
    {
      focusMode: 'simple',
      onboardingCompleted: false,
      onboardingStepId: 'welcome',
      onboardingCompletedSteps: [],
    },
    {
      focusMode: 'full',
      track: 'full',
      completed: true,
      paused: true,
      currentStepId: 'settings-ready',
      completedStepIds: ['essential-capture', 'essential-organise'],
      dismissedChecklist: true,
    }
  );

  assert.equal(resetState.focusMode, 'simple');
  assert.equal(resetState.completed, false);
  assert.equal(resetState.paused, true);
  assert.equal(resetState.currentStepId, 'welcome');
  assert.equal(resetState.dismissedChecklist, true);
  assert.deepEqual(resetState.completedStepIds, []);

  // When cloud marks onboarding complete, paused is always cleared
  const doneState = resolveEffectiveOnboardingState(
    'uid_123',
    {
      focusMode: 'simple',
      onboardingCompleted: true,
      onboardingStepId: 'essential-ready',
      onboardingCompletedSteps: ['essential-capture', 'essential-organise', 'essential-focus'],
    },
    {
      focusMode: 'simple',
      track: 'essentials',
      completed: false,
      paused: true,
      currentStepId: 'essential-capture',
      completedStepIds: [],
      dismissedChecklist: false,
    }
  );
  assert.equal(doneState.completed, true);
  assert.equal(doneState.paused, false);
  assert.equal(doneState.track, 'essentials');
  assert.deepEqual(doneState.completedStepIds, [
    'essential-capture',
    'essential-organise',
    'essential-focus',
  ]);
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
      track: 'essentials',
      completed: true,
      paused: false,
      currentStepId: 'essential-ready',
      completedStepIds: ['essential-capture'],
      dismissedChecklist: true,
      reflection: { organisedLevel: 'overwhelmed', topFocus: 'planning' },
    });
    writeLocalOnboardingState('uid_b', {
      focusMode: 'full',
      track: 'full',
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
    assert.equal(a.track, 'essentials');
    assert.deepEqual(a.reflection, { organisedLevel: 'overwhelmed', topFocus: 'planning' });
    assert.equal(b.completed, false);
    assert.equal(b.paused, true);
    assert.equal(b.track, 'full');
    assert.equal(b.currentStepId, 'work-projects');
    assert.equal(b.reflection, undefined);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('default essentials onboarding track guides Welcome -> Reflection -> Capture -> Organise -> Plan -> Focus -> Discover -> Ready', () => {
  const steps = buildTourSteps({ simpleMode: true, enabledModules: [] });
  assert.deepEqual(
    steps.map((s) => s.id),
    [
      'welcome',
      'reflection',
      'essential-capture',
      'essential-organise',
      'essential-plan',
      'essential-focus',
      'essential-discover',
      'essential-ready',
    ]
  );
  assert.equal(steps[0].description, FORMA_WELCOME_COPY);
  assert.equal(steps[steps.length - 1].description, FORMA_COMPLETION_COPY);
  assert.deepEqual(buildEssentialTourSteps().map((s) => s.id), steps.map((s) => s.id));
});

test('optional full tour track orders sections consecutively and omits advanced/module views in simpleMode', () => {
  const fullSteps = buildFullTourSteps({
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
  const moduleIds = fullSteps.filter((s) => s.sectionKey === 'modules').map((s) => s.moduleId);
  assert.deepEqual(moduleIds, ['academics', 'agency', 'finance']);

  const simpleFullSteps = buildFullTourSteps({
    simpleMode: true,
    enabledModules: ['academics', 'agency', 'finance'],
  });
  assert.equal(simpleFullSteps.some((s) => s.sectionKey === 'inbox'), false);
  assert.equal(simpleFullSteps.some((s) => s.sectionKey === 'vault'), false);
  assert.equal(simpleFullSteps.some((s) => s.sectionKey === 'modules'), false);
  assert.equal(simpleFullSteps[0].id, 'welcome');
  assert.equal(simpleFullSteps[simpleFullSteps.length - 1].id, 'settings-ready');
});

test('doesActionCompleteStep enforces strict confirmed-action matching per step', () => {
  // Essentials Capture
  assert.equal(doesActionCompleteStep('essential-capture', { type: 'vault_inbox_created', id: 'v1' }), true);
  assert.equal(doesActionCompleteStep('essential-capture', { type: 'vault_note_created', id: 'v2' }), true);
  assert.equal(doesActionCompleteStep('essential-capture', { type: 'task_created', id: 't1' }), false);

  // Essentials Organise
  assert.equal(doesActionCompleteStep('essential-organise', { type: 'task_created', id: 't1' }), true);
  assert.equal(doesActionCompleteStep('essential-organise', { type: 'project_created', id: 'p1' }), true);
  assert.equal(doesActionCompleteStep('essential-organise', { type: 'vault_inbox_created', id: 'v1' }), false);

  // Essentials Plan
  assert.equal(doesActionCompleteStep('essential-plan', { type: 'event_created', id: 'e1', title: 'Focus block' }), true);
  assert.equal(doesActionCompleteStep('essential-plan', { type: 'task_created', id: 't1' }), false);

  // Essentials Focus & Full Focus
  assert.equal(doesActionCompleteStep('essential-focus', { type: 'focus_started', taskId: 't1' }), true);
  assert.equal(doesActionCompleteStep('overview-focus', { type: 'focus_started' }), true);
  assert.equal(doesActionCompleteStep('essential-focus', { type: 'task_created', id: 't1' }), false);

  // Unrelated / null step IDs never match
  assert.equal(doesActionCompleteStep('welcome', { type: 'task_created', id: 't1' }), false);
  assert.equal(doesActionCompleteStep('reflection', { type: 'task_created', id: 't1' }), false);
  assert.equal(doesActionCompleteStep(null, { type: 'task_created', id: 't1' }), false);
});

test('sanitizeReflection validates allowed values and getReflectionGuidance stays calm and constructive', () => {
  assert.equal(sanitizeReflection(null), undefined);
  assert.equal(sanitizeReflection({ organisedLevel: 'invalid', topFocus: 'bad' }), undefined);
  assert.deepEqual(
    sanitizeReflection({
      organisedLevel: 'mixed',
      ideasPlace: 'scattered',
      goalsConnected: 'somewhat',
      postponedFrequency: 'sometimes',
      topFocus: 'ideas',
      skipped: false,
      extra: 'ignored',
    }),
    {
      organisedLevel: 'mixed',
      ideasPlace: 'scattered',
      goalsConnected: 'somewhat',
      postponedFrequency: 'sometimes',
      topFocus: 'ideas',
      skipped: false,
    }
  );

  assert.equal(getReflectionGuidance({ skipped: true }), null);
  assert.ok(getReflectionGuidance({ topFocus: 'planning' })?.includes('Calendar'));
  assert.ok(getReflectionGuidance({ organisedLevel: 'overwhelmed' })?.includes('Start Simple'));
  assert.ok(getReflectionGuidance({ organisedLevel: 'mostly', ideasPlace: 'one_place' })?.includes('Explore Everything'));
});

test('createCleanOsWorkspace starts with zero fake records and Simple Focus mode', () => {
  const clean = createCleanOsWorkspace('preview');
  assert.equal(clean.focusMode, 'simple');
  assert.equal(clean.onboardingCompleted, false);
  assert.equal(clean.tasks.length, 0);
  assert.equal(clean.habits.length, 0);
  assert.equal(clean.projects.length, 0);
  assert.equal(clean.vault.length, 0);
  assert.equal(clean.events.length, 0);
  assert.equal(clean.courses.length, 0);
  assert.equal(clean.clients.length, 0);
  assert.equal(clean.finance.length, 0);
});

test('step lookup helpers resolve indices safely across tracks', () => {
  const fullSteps = buildTourSteps({ simpleMode: false, enabledModules: ['academics'], track: 'full' });
  assert.equal(findStepIndexById(fullSteps, 'work-tasks'), fullSteps.findIndex((s) => s.id === 'work-tasks'));
  assert.equal(findStepIndexById(fullSteps, 'missing-step'), 0);

  assert.equal(
    findNextUncompletedStepIndex(fullSteps, ['welcome', 'overview-today'], 0),
    fullSteps.findIndex((s) => s.id === 'overview-next')
  );
  assert.equal(
    findFeatureStepIndex(fullSteps, 'habits'),
    fullSteps.findIndex((s) => s.sectionKey === 'habits')
  );
  assert.equal(
    findFeatureStepIndex(fullSteps, 'global-controls'),
    fullSteps.findIndex((s) => s.id === 'global-controls')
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

test('tailored tour targets crm-workspace when navigating to contacts', () => {
  const tailored = buildTourSteps({
    simpleMode: false,
    enabledModules: [],
    track: 'full',
    environmentConfig: {
      version: 1,
      architectCompleted: true,
      architectSkipped: false,
      pace: 'full',
      enabledCapabilities: ['contacts'],
      defaultDestination: 'overview',
      overviewSections: ['today', 'focus', 'priorities'],
      feedbackTone: 'gentle',
      updatedAt: '2026-01-01T00:00:00.000Z',
      userLifeProfile: {
        selectedAreas: ['people_contacts'],
        primaryAreas: ['people_contacts'],
        focusTags: [],
        areaConfigs: {},
        rhythm: { checkInMoments: [] },
        seededTemplates: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    },
  });
  const peopleStep = tailored.find((s) => s.id === 'pinned-people');
  assert.ok(peopleStep);
  assert.equal(peopleStep.view, 'contacts');
  assert.equal(peopleStep.target, '[data-tour="crm-workspace"]');
});

test('buildLifeProfileFromQuickSetup persists energyWindow, bottleneck, and occupation capabilities', async () => {
  const { buildLifeProfileFromQuickSetup } = await import('./onboarding');
  const res = buildLifeProfileFromQuickSetup(
    ['work_goals', 'health_energy'],
    undefined,
    'entrepreneur',
    { energyWindow: 'late_night', bottleneck: 'shifting_schedule' }
  );
  assert.equal(res.userLifeProfile.occupation, 'entrepreneur');
  assert.equal(res.userLifeProfile.rhythm.energyWindow, 'late_night');
  assert.equal(res.userLifeProfile.bottleneck, 'shifting_schedule');
  assert.ok(res.enabledCapabilities.includes('habits'));
  assert.ok(res.enabledCapabilities.includes('health'));
  assert.ok(res.enabledCapabilities.includes('agency'));
});

test('buildLifeProfileFromQuickSetup routes Active Builder, Aspiring Builder, and Self-Improver cleanly', async () => {
  const { buildLifeProfileFromQuickSetup, buildPersonalizedLaunchSeed } = await import('./onboarding');

  const active = buildLifeProfileFromQuickSetup(['work_goals'], undefined, undefined, {
    identityTier: 'active_builder',
    dailyBudget: '3h_plus',
  });
  assert.ok(active.enabledCapabilities.includes('agency'));
  assert.ok(active.enabledCapabilities.includes('contacts'));
  assert.equal(active.pace, 'full');

  const self = buildLifeProfileFromQuickSetup(['daily_habits'], undefined, undefined, {
    identityTier: 'self_improver',
    dailyBudget: '30m',
  });
  assert.ok(self.enabledCapabilities.includes('habits'));
  assert.ok(self.enabledCapabilities.includes('health'));
  assert.equal(self.pace, 'simple');

  const seed30 = buildPersonalizedLaunchSeed({
    focusGoal: 'Launch v1 waitlist',
    identityTier: 'active_builder',
    dailyBudget: '30m',
    energyWindow: 'late_night',
    todayIso: '2026-04-10',
  });
  assert.ok(seed30);
  assert.equal(seed30.tasks.length, 1);
  assert.equal(seed30.project.domain, 'agency');
  assert.equal(seed30.focusBlock.startTime, '20:30');
  assert.equal(seed30.focusBlock.endTime, '21:00');
});

test('buildLifeProfileFromQuickSetup merges multi-select identityTiers across Builder and Self-Improver tracks', async () => {
  const { buildLifeProfileFromQuickSetup, buildPersonalizedLaunchSeed } = await import('./onboarding');

  const aspiringSelf = buildLifeProfileFromQuickSetup(['work_goals', 'daily_habits'], undefined, undefined, {
    identityTiers: ['aspiring_builder', 'self_improver'],
    dailyBudget: '90m',
  });
  assert.equal(aspiringSelf.userLifeProfile.occupation, 'side_builder');
  assert.ok(aspiringSelf.enabledCapabilities.includes('habits'));
  assert.ok(aspiringSelf.enabledCapabilities.includes('health'));

  const activeSelf = buildLifeProfileFromQuickSetup(['work_goals', 'daily_habits'], undefined, undefined, {
    identityTiers: ['active_builder', 'self_improver'],
    dailyBudget: '3h_plus',
  });
  assert.equal(activeSelf.userLifeProfile.occupation, 'entrepreneur');
  assert.equal(activeSelf.pace, 'full');
  assert.ok(activeSelf.enabledCapabilities.includes('agency'));
  assert.ok(activeSelf.enabledCapabilities.includes('contacts'));
  assert.ok(activeSelf.enabledCapabilities.includes('habits'));
  assert.ok(activeSelf.enabledCapabilities.includes('health'));

  const seedDeep = buildPersonalizedLaunchSeed({
    focusGoal: 'Launch freelance retainer studio',
    identityTiers: ['active_builder'],
    dailyBudget: '3h_plus',
    energyWindow: 'early_morning',
    todayIso: '2026-04-10',
  });
  assert.ok(seedDeep);
  assert.equal(seedDeep.tasks.length, 5);
  assert.equal(seedDeep.project.actionSteps?.length, 4);
  assert.equal(seedDeep.focusBlock.startTime, '08:30');
});
