import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBranchingQuestions,
  buildLifeProfileAiContext,
  buildSeededTemplates,
  defaultUserLifeProfile,
  deriveEnvironmentFromLifeProfile,
  getDailyPriorityCap,
  resolveBottleneckTip,
  resolveRhythmCheckInCard,
  sanitizeUserLifeProfile,
} from './lifeProfile';
import {
  applyEnvironmentPatch,
  defaultEnvironmentConfig,
  migrateEnvironmentConfig,
  serializeEnvironmentConfigForCloud,
} from './environment';
import { buildLifeProfileTourSteps } from './onboarding';
import { UserLifeProfile } from '../types/os';

describe('lifeProfile engine', () => {
  it('returns safe empty defaults and sanitizes legacy/unknown values', () => {
    const def = defaultUserLifeProfile();
    assert.deepEqual(def.selectedAreas, []);
    assert.deepEqual(def.primaryAreas, []);
    assert.deepEqual(def.focusTags, []);
    assert.equal(sanitizeUserLifeProfile(undefined), undefined);

    const sanitized = sanitizeUserLifeProfile({
      selectedAreas: ['habits_health', 'invalid_area', 'creative', 'creative'],
      primaryAreas: ['creative', 'work_projects', 'habits_health'], // work_projects not selected -> filtered out
      focusTags: ['faith', 'unknown_tag'],
      areaConfigs: {
        habitsFirst: ['sleep', 'hydration', 'fake'],
        dailyHabitCount: '1_3',
        creativeMedium: 'writing',
        faithPractice: 'morning_prayer',
      },
      bottleneck: 'overwhelm',
      rhythm: { checkInMoments: ['morning', 'evening', 'noon'], energyWindow: 'early_morning' },
      seededTemplates: ['habit_sleep', 'habit_sleep'],
      updatedAt: '2026-12-23T00:00:00.000Z',
    });

    assert.ok(sanitized);
    assert.deepEqual(sanitized.selectedAreas, ['habits_health', 'creative']);
    assert.deepEqual(sanitized.primaryAreas, ['creative']);
    assert.deepEqual(sanitized.focusTags, ['faith']);
    assert.deepEqual(sanitized.areaConfigs.habitsFirst, ['sleep', 'hydration']);
    assert.deepEqual(sanitized.rhythm.checkInMoments, ['morning', 'evening']);
    assert.deepEqual(sanitized.seededTemplates, ['habit_sleep']);
  });

  it('builds Step 3 branching questions strictly for selected areas and focus tags', () => {
    const qs = buildBranchingQuestions({
      selectedAreas: ['habits_health', 'creative'],
      focusTags: ['faith'],
    });
    const ids = qs.map((q) => q.id);
    assert.deepEqual(ids, ['area-habits_health', 'area-creative', 'tag-faith']);
    assert.equal(ids.includes('area-work_projects'), false);
    assert.equal(ids.includes('area-people_contacts'), false);
    assert.equal(ids.includes('area-reflection'), false);
    assert.equal(ids.includes('area-quick_capture'), false);
    assert.equal(ids.includes('tag-study'), false);
  });

  it('derives simple pace and 3-item daily cap when overwhelm bottleneck is chosen', () => {
    const profile: UserLifeProfile = {
      selectedAreas: ['habits_health', 'work_projects', 'creative', 'people_contacts'],
      primaryAreas: ['habits_health', 'creative'],
      focusTags: ['faith', 'finances'],
      areaConfigs: {
        habitsFirst: ['sleep', 'prayer_mindfulness'],
        dailyHabitCount: '1_3',
        creativeMedium: 'design_video',
        creativeCadence: 'weekly',
      },
      bottleneck: 'overwhelm',
      rhythm: {
        checkInMoments: ['morning'],
        energyWindow: 'early_morning',
      },
      seededTemplates: [],
      updatedAt: '2026-12-23T00:00:00.000Z',
    };

    const plan = deriveEnvironmentFromLifeProfile(profile);
    assert.equal(plan.pace, 'simple');
    assert.equal(plan.dailyItemCap, 3);
    assert.equal(getDailyPriorityCap(profile), 3);
    assert.deepEqual(plan.pinnedViews, ['habits', 'create']);
    assert.ok(plan.enabledCapabilities.includes('finance'));
    assert.ok(plan.enabledCapabilities.includes('contacts'));
    assert.ok(resolveBottleneckTip(profile)?.includes('top 3'));
  });

  it('generates bounded, deduplicatable starter items tailored to Step 3 answers', () => {
    const profile: UserLifeProfile = {
      selectedAreas: ['habits_health', 'creative'],
      primaryAreas: ['habits_health', 'creative'],
      focusTags: ['faith'],
      areaConfigs: {
        habitsFirst: ['sleep', 'hydration'],
        dailyHabitCount: '1_3',
        habitsCustom: '20-min evening stretch',
        creativeMedium: 'writing',
        creativeCadence: 'weekly',
        faithPractice: 'morning_prayer',
      },
      bottleneck: 'forgetting',
      rhythm: {
        checkInMoments: ['morning', 'evening'],
        energyWindow: 'afternoon',
      },
      seededTemplates: [],
      updatedAt: '2026-12-23T00:00:00.000Z',
    };

    const templates = buildSeededTemplates(profile);
    assert.ok(templates.length >= 4 && templates.length <= 8);
    assert.ok(templates.some((t) => t.key === 'habit_sleep'));
    assert.ok(templates.some((t) => t.key === 'habit_custom' && t.title === '20-min evening stretch'));
    assert.ok(templates.some((t) => t.key === 'note_creative_writing'));
    assert.ok(templates.some((t) => t.key === 'tag_faith_habit'));
    assert.equal(templates.some((t) => t.lifeArea === 'work_projects'), false);
    const keys = templates.map((t) => t.key);
    assert.equal(new Set(keys).size, keys.length);
  });

  it('serializes full life profile inside environmentConfigJson well under 3900 bytes', () => {
    const fullProfile: UserLifeProfile = {
      selectedAreas: [
        'habits_health',
        'work_projects',
        'creative',
        'people_contacts',
        'reflection',
        'quick_capture',
      ],
      primaryAreas: ['work_projects', 'habits_health'],
      focusTags: ['faith', 'study', 'finances', 'family'],
      areaConfigs: {
        habitsFirst: ['sleep', 'movement', 'prayer_mindfulness', 'hydration'],
        dailyHabitCount: '4_plus',
        habitsCustom: 'Quiet journaling and morning sunlight walk for 15 minutes every weekday',
        workStyle: 'client_deliverables',
        workProjectLoad: '3_5',
        workCustom: 'Balancing studio retainers with personal product development',
        creativeMedium: 'writing',
        creativeCadence: 'weekly',
        creativeCustom: 'Publishing concise essays on calm productivity and systems',
        peopleFocus: ['clients', 'collaborators_mentors', 'family_community'],
        peopleCustom: 'Monthly lunch with mentors and weekly calls home',
        reflectionDepth: 'deep_weekly',
        reflectionCustom: 'Review energy drains and celebrate three small wins',
        captureHabit: 'voice_text',
        captureCustom: 'Quick phone notes while walking between meetings',
        faithPractice: 'morning_prayer',
        studyFocus: 'courses_exams',
        financesFocus: 'monthly_budget',
        familyFocus: 'check_ins',
      },
      bottleneck: 'shifting_schedule',
      rhythm: {
        checkInMoments: ['morning', 'midday', 'evening'],
        energyWindow: 'early_morning',
      },
      seededTemplates: ['habit_sleep', 'habit_movement', 'task_work_client', 'note_creative_writing'],
      updatedAt: '2026-12-23T00:00:00.000Z',
    };

    const base = defaultEnvironmentConfig();
    const patched = applyEnvironmentPatch(base, {
      userLifeProfile: fullProfile,
      summary: 'Full life setup summary.',
      understandingSummary: 'Balanced workspace across all six areas.',
      markArchitectCompleted: true,
    });
    const serialized = serializeEnvironmentConfigForCloud(patched);
    const bytes = new TextEncoder().encode(serialized).length;
    assert.ok(bytes <= 3900, `Expected <= 3900 bytes, got ${bytes}`);

    const hydrated = migrateEnvironmentConfig({ environmentConfigJson: serialized });
    assert.ok(hydrated.userLifeProfile);
    assert.deepEqual(hydrated.userLifeProfile.primaryAreas, ['work_projects', 'habits_health']);
    assert.deepEqual(hydrated.userLifeProfile.focusTags, ['faith', 'study', 'finances', 'family']);
    assert.equal(hydrated.userLifeProfile.bottleneck, 'shifting_schedule');
  });

  it('builds pinned-only tour steps referencing seeded items and rhythm check-in prompt', () => {
    const profile: UserLifeProfile = {
      selectedAreas: ['habits_health', 'creative', 'work_projects'],
      primaryAreas: ['habits_health', 'creative'],
      focusTags: [],
      areaConfigs: {
        habitsFirst: ['sleep'],
        dailyHabitCount: '1_3',
        creativeMedium: 'writing',
      },
      bottleneck: 'overwhelm',
      rhythm: {
        checkInMoments: ['morning', 'evening'],
        energyWindow: 'early_morning',
      },
      seededTemplates: [],
      updatedAt: '2026-12-23T00:00:00.000Z',
    };

    const steps = buildLifeProfileTourSteps(profile);
    const views = steps.map((s) => s.view);
    assert.ok(views.includes('habits'));
    assert.ok(views.includes('create'));
    assert.equal(views.includes('tasks'), false);
    assert.equal(views.includes('finance'), false);
    assert.ok(steps.some((s) => s.title.includes('Wind-down & sleep on time')));

    const morningCard = resolveRhythmCheckInCard(profile, 8);
    assert.equal(morningCard?.moment, 'morning');
    assert.ok(morningCard?.energyNote?.includes('Early morning'));

    const eveningCard = resolveRhythmCheckInCard(profile, 20);
    assert.equal(eveningCard?.moment, 'evening');

    const aiCtx = buildLifeProfileAiContext(profile);
    assert.ok(aiCtx.includes('Habits & Health'));
    assert.ok(aiCtx.includes('Overwhelm from long lists'));
  });
});
