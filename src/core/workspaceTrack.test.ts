import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTrackCapabilities,
  getTrackDisplayLabel,
  getTrackExtraLinks,
  getTrackPrimaryNav,
  getTrackPreset,
  getTrackSubnavItems,
  resolveWorkspaceTrack,
} from './workspaceTrack';
import { buildLifeProfileAiContext, sanitizeUserLifeProfile } from './lifeProfile';
import type { UserLifeProfile } from '../types/os';

function makeProfile(overrides: Partial<UserLifeProfile> = {}): UserLifeProfile {
  return {
    selectedAreas: ['work_projects', 'habits_health'],
    primaryAreas: ['work_projects'],
    focusTags: [],
    areaConfigs: {},
    rhythm: { checkInMoments: ['morning'] },
    seededTemplates: [],
    updatedAt: '2026-12-26T00:00:00.000Z',
    ...overrides,
  };
}

test('resolveWorkspaceTrack prioritizes explicit workspaceTrack, then occupation fallback', () => {
  assert.equal(resolveWorkspaceTrack(undefined), 'aspiring_builder');
  assert.equal(resolveWorkspaceTrack(makeProfile({ occupation: 'side_builder' })), 'aspiring_builder');
  assert.equal(resolveWorkspaceTrack(makeProfile({ occupation: 'student' })), 'aspiring_builder');
  assert.equal(resolveWorkspaceTrack(makeProfile({ occupation: 'freelancer' })), 'solopreneur');
  assert.equal(resolveWorkspaceTrack(makeProfile({ occupation: 'entrepreneur' })), 'solopreneur');
  assert.equal(
    resolveWorkspaceTrack(makeProfile({ workspaceTrack: 'aspiring_builder', occupation: 'freelancer' })),
    'aspiring_builder'
  );
  assert.equal(
    resolveWorkspaceTrack(makeProfile({ workspaceTrack: 'solopreneur', occupation: 'side_builder' })),
    'solopreneur'
  );
});

test('getTrackPrimaryNav returns exact 4 distinct tabs for each group', () => {
  const builderNav = getTrackPrimaryNav('aspiring_builder', { enabledCapabilities: ['habits', 'health'] });
  assert.deepEqual(
    builderNav.map((i) => i.label),
    ['Today', 'Build', 'Habits', 'Inbox']
  );
  assert.deepEqual(
    builderNav.map((i) => i.view),
    ['command', 'tasks', 'habits', 'inbox']
  );

  const soloNav = getTrackPrimaryNav('solopreneur', {
    enabledCapabilities: ['habits', 'health', 'contacts', 'agency', 'finance'],
  });
  assert.deepEqual(
    soloNav.map((i) => i.label),
    ['Today', 'Work', 'Clients', 'Money']
  );
  assert.deepEqual(
    soloNav.map((i) => i.view),
    ['command', 'tasks', 'agency', 'finance']
  );
});

test('getTrackExtraLinks keeps Gym and Academics hidden unless opted in while keeping core views reachable', () => {
  const builderExtrasDefault = getTrackExtraLinks('aspiring_builder', {
    enabledCapabilities: ['habits'],
  });
  assert.equal(builderExtrasDefault.some((e) => e.view === 'student'), false);
  assert.equal(builderExtrasDefault.some((e) => e.view === 'agency'), false);
  assert.equal(builderExtrasDefault.some((e) => e.view === 'finance'), false);
  assert.equal(builderExtrasDefault.some((e) => e.view === 'health'), false);
  assert.equal(builderExtrasDefault.some((e) => e.view === 'create'), false);
  assert.equal(builderExtrasDefault.some((e) => e.view === 'reset'), true);

  const builderExtrasOptedIn = getTrackExtraLinks('aspiring_builder', {
    enabledCapabilities: ['habits', 'academics'],
  });
  assert.equal(builderExtrasOptedIn.some((e) => e.view === 'student'), true);

  const soloExtrasDefault = getTrackExtraLinks('solopreneur', {
    enabledCapabilities: ['habits', 'contacts', 'agency', 'finance'],
  });
  assert.equal(soloExtrasDefault.some((e) => e.view === 'habits'), true);
  assert.equal(soloExtrasDefault.some((e) => e.view === 'health'), false);
  assert.equal(soloExtrasDefault.some((e) => e.view === 'create'), false);
  assert.equal(soloExtrasDefault.some((e) => e.view === 'reset'), true);
  assert.equal(soloExtrasDefault.some((e) => e.view === 'student'), false);

  const soloExtrasHealthOptIn = getTrackExtraLinks('solopreneur', {
    enabledCapabilities: ['habits', 'health', 'contacts', 'agency', 'finance'],
  });
  assert.equal(soloExtrasHealthOptIn.some((e) => e.view === 'health'), true);
});

test('applyTrackCapabilities preserves optional add-ons during non-destructive mode switch', () => {
  const upgraded = applyTrackCapabilities(['habits', 'academics', 'health'], 'solopreneur');
  assert.equal(upgraded.includes('academics'), true);
  assert.equal(upgraded.includes('health'), true);
  assert.equal(upgraded.includes('agency'), true);
  assert.equal(upgraded.includes('finance'), true);
  assert.equal(upgraded.includes('contacts'), true);

  const narrowed = applyTrackCapabilities(upgraded, 'aspiring_builder');
  assert.equal(narrowed.includes('academics'), true);
  assert.equal(narrowed.includes('health'), true);
  assert.equal(narrowed.includes('agency'), false);
  assert.equal(narrowed.includes('finance'), false);
  assert.equal(narrowed.includes('habits'), true);
});

test('getTrackSubnavItems returns cohesive sibling views for each track', () => {
  const soloClients = getTrackSubnavItems(
    'solopreneur',
    'agency',
    { enabledCapabilities: ['habits', 'health', 'contacts', 'agency', 'finance'] },
    0
  );
  assert.deepEqual(
    soloClients.map((i) => i.view),
    ['agency', 'contacts']
  );

  const builderInbox = getTrackSubnavItems(
    'aspiring_builder',
    'inbox',
    { enabledCapabilities: ['habits', 'health'] },
    4
  );
  assert.deepEqual(
    builderInbox.map((i) => i.view),
    ['inbox', 'vault', 'create']
  );
  assert.equal(builderInbox[0].badge, 4);
});

test('sanitizeUserLifeProfile and buildLifeProfileAiContext preserve and expose active workspace track', () => {
  const sanitized = sanitizeUserLifeProfile({
    workspaceTrack: 'solopreneur',
    occupation: 'freelancer',
    selectedAreas: ['work_projects'],
    primaryAreas: ['work_projects'],
    focusTags: [],
    areaConfigs: {},
    rhythm: { checkInMoments: ['morning'] },
    seededTemplates: [],
    updatedAt: '2026-12-26T00:00:00.000Z',
  });
  assert.equal(sanitized?.workspaceTrack, 'solopreneur');
  assert.equal(getTrackDisplayLabel('solopreneur'), 'Solopreneur & Freelancer');
  assert.equal(getTrackPreset('aspiring_builder').pace, 'simple');

  const ctx = buildLifeProfileAiContext(sanitized);
  assert.match(ctx, /Active workspace mode: Solopreneur & Freelancer/);
});
