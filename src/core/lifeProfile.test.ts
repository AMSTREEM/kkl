import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appendUsageVisit,
  buildBranchingQuestions,
  buildLifeProfileAiContext,
  buildRhythmCardKey,
  buildRoomStarterAction,
  buildSeededTemplates,
  computeWeeklyAdaptationSuggestion,
  defaultUserLifeProfile,
  deriveEnvironmentFromLifeProfile,
  getDailyPriorityCap,
  isLightDayActive,
  isRhythmCardDismissed,
  OPTIONAL_LIFE_FOCUS_TAGS,
  PRIMARY_FOCUS_TAG_CATALOG,
  pruneUsageLog,
  resolveBottleneckTip,
  resolveDailyAnchors,
  resolveGreetingForRhythm,
  resolveRhythmCheckInCard,
  resolveRhythmTimeWindow,
  sanitizeUserLifeProfile,
  shouldShowFreshStart,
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
    assert.ok(aiCtx.includes('Habits & Gym'));
    assert.ok(aiCtx.includes('Overwhelm from long lists'));
  });

  it('shifts daily rhythm boundaries by energy window and builds flexible anchors', () => {
    const earlyProfile: UserLifeProfile = {
      ...defaultUserLifeProfile(),
      selectedAreas: ['habits_health', 'work_projects'],
      primaryAreas: ['habits_health'],
      focusTags: ['faith', 'study'],
      bottleneck: 'shifting_schedule',
      rhythm: { checkInMoments: [], energyWindow: 'early_morning' },
    };
    const lateProfile: UserLifeProfile = {
      ...earlyProfile,
      focusTags: ['family'],
      bottleneck: 'low_energy',
      rhythm: { checkInMoments: [], energyWindow: 'late_night' },
    };
    const afternoonProfile: UserLifeProfile = {
      ...earlyProfile,
      rhythm: { checkInMoments: [], energyWindow: 'afternoon' },
    };

    assert.equal(resolveRhythmTimeWindow(earlyProfile, 10), 'morning');
    assert.equal(resolveRhythmTimeWindow(earlyProfile, 11), 'midday');
    assert.equal(resolveRhythmTimeWindow(earlyProfile, 16), 'evening');
    assert.equal(resolveRhythmTimeWindow(afternoonProfile, 11), 'morning');
    assert.equal(resolveRhythmTimeWindow(afternoonProfile, 17), 'midday');
    assert.equal(resolveRhythmTimeWindow(lateProfile, 12), 'morning');
    assert.equal(resolveRhythmTimeWindow(lateProfile, 19), 'midday');
    assert.equal(resolveRhythmTimeWindow(lateProfile, 21), 'evening');
    assert.equal(resolveGreetingForRhythm(11, earlyProfile), 'Good afternoon');
    assert.equal(resolveGreetingForRhythm(12, lateProfile), 'Good morning');
    assert.equal(resolveGreetingForRhythm(19, lateProfile), 'Good afternoon');
    assert.equal(resolveGreetingForRhythm(16, earlyProfile), 'Good evening');

    const earlyAnchors = resolveDailyAnchors(earlyProfile);
    assert.ok(earlyAnchors.some((a) => a.id === 'faith'));
    assert.ok(earlyAnchors.some((a) => a.id === 'study'));
    assert.ok(earlyAnchors.some((a) => a.id === 'flex'));

    const lateAnchors = resolveDailyAnchors(lateProfile);
    assert.ok(lateAnchors.some((a) => a.id === 'family'));
    assert.ok(lateAnchors.some((a) => a.id === 'rest'));
  });

  it('auto-resets Light Day on next local day and gates Fresh Start gently', () => {
    assert.equal(isLightDayActive('2026-12-23', '2026-12-23'), true);
    assert.equal(isLightDayActive('2026-12-22', '2026-12-23'), false);
    assert.equal(isLightDayActive(undefined, '2026-12-23'), false);

    assert.deepEqual(shouldShowFreshStart('2026-12-20', undefined, '2026-12-23', 4), {
      show: true,
      daysAway: 3,
    });
    assert.deepEqual(shouldShowFreshStart('2026-12-22', undefined, '2026-12-23', 4), {
      show: false,
      daysAway: 0,
    });
    assert.deepEqual(shouldShowFreshStart('2026-12-20', '2026-12-23', '2026-12-23', 4), {
      show: false,
      daysAway: 0,
    });
    assert.deepEqual(shouldShowFreshStart('2026-12-20', undefined, '2026-12-23', 0), {
      show: false,
      daysAway: 0,
    });

    const env = applyEnvironmentPatch(defaultEnvironmentConfig(), {
      lightDayIso: '2026-12-23',
      lastActiveIso: '2026-12-20',
      freshStartDismissedIso: '2026-12-23',
    });
    const hydrated = migrateEnvironmentConfig({
      environmentConfigJson: serializeEnvironmentConfigForCloud(env),
    });
    assert.equal(hydrated.lightDayIso, '2026-12-23');
    assert.equal(hydrated.lastActiveIso, '2026-12-20');
    assert.equal(hydrated.freshStartDismissedIso, '2026-12-23');

    const cleared = applyEnvironmentPatch(hydrated, { lightDayIso: null });
    assert.equal(cleared.lightDayIso, undefined);
  });

  it('builds profile-seeded room starters and detects 7-day adaptation suggestions', () => {
    const faithProfile: UserLifeProfile = {
      ...defaultUserLifeProfile(),
      selectedAreas: ['habits_health', 'creative'],
      primaryAreas: ['habits_health', 'creative'],
      focusTags: ['faith'],
      areaConfigs: { faithPractice: 'evening_gratitude' },
    };
    const habitStarter = buildRoomStarterAction('habits', faithProfile);
    assert.ok(habitStarter.ctaLabel.includes('prayer'));
    const inboxStarter = buildRoomStarterAction('inbox', faithProfile);
    assert.ok(inboxStarter.ctaLabel.includes('creative'));
    const reviewStarter = buildRoomStarterAction('review', faithProfile);
    assert.ok(reviewStarter.title.length > 0);

    // Build usage log spanning > 7 days to test pruning + promote-unpinned suggestion
    let log = { days: {} };
    log = appendUsageVisit(log, 'habits', '2026-12-10'); // older than 7 days -> pruned
    log = appendUsageVisit(log, 'tasks', '2026-12-20');
    log = appendUsageVisit(log, 'tasks', '2026-12-21');
    log = appendUsageVisit(log, 'tasks', '2026-12-22');
    log = appendUsageVisit(log, 'tasks', '2026-12-23');
    log = appendUsageVisit(log, 'vault', '2026-12-23');

    const pruned = pruneUsageLog(log, '2026-12-23');
    assert.equal('2026-12-10' in pruned.days, false);

    const promote = computeWeeklyAdaptationSuggestion(faithProfile, pruned, '2026-12-23');
    assert.ok(promote);
    assert.equal(promote.mostUsedView, 'tasks');
    assert.ok(promote.title.includes('Tasks'));

    // Simplify-quiet-pinned case when one pinned area thrived across >= 3 active days and the other stayed unused
    let pinnedLog = { days: {} };
    pinnedLog = appendUsageVisit(pinnedLog, 'habits', '2026-12-19');
    pinnedLog = appendUsageVisit(pinnedLog, 'habits', '2026-12-20');
    pinnedLog = appendUsageVisit(pinnedLog, 'habits', '2026-12-21');
    pinnedLog = appendUsageVisit(pinnedLog, 'habits', '2026-12-22');
    pinnedLog = appendUsageVisit(pinnedLog, 'habits', '2026-12-23');
    const simplify = computeWeeklyAdaptationSuggestion(faithProfile, pinnedLog, '2026-12-23');
    assert.ok(simplify);
    assert.ok(simplify.id.startsWith('simplify-creative-'));
    assert.equal(simplify.mostUsedView, 'habits');

    // Only 2 distinct active days (even with 6 total visits) -> must stay hidden
    let twoDayLog = { days: {} };
    twoDayLog = appendUsageVisit(twoDayLog, 'tasks', '2026-12-22');
    twoDayLog = appendUsageVisit(twoDayLog, 'tasks', '2026-12-22');
    twoDayLog = appendUsageVisit(twoDayLog, 'tasks', '2026-12-22');
    twoDayLog = appendUsageVisit(twoDayLog, 'tasks', '2026-12-23');
    twoDayLog = appendUsageVisit(twoDayLog, 'tasks', '2026-12-23');
    twoDayLog = appendUsageVisit(twoDayLog, 'vault', '2026-12-23');
    assert.equal(computeWeeklyAdaptationSuggestion(faithProfile, twoDayLog, '2026-12-23'), null);
  });

  it('persists and scopes dismissedRhythmKey per day+slot and missedDismissedIso per day', () => {
    const key = buildRhythmCardKey('2026-12-23', 'midday');
    assert.equal(key, '2026-12-23:midday');
    assert.equal(isRhythmCardDismissed(key, '2026-12-23', 'midday'), true);
    assert.equal(isRhythmCardDismissed(key, '2026-12-23', 'evening'), false);
    assert.equal(isRhythmCardDismissed(key, '2026-12-24', 'midday'), false);

    const env = applyEnvironmentPatch(defaultEnvironmentConfig(), {
      dismissedRhythmKey: '2026-12-23:midday',
      missedDismissedIso: '2026-12-23',
    });
    const hydrated = migrateEnvironmentConfig({
      environmentConfigJson: serializeEnvironmentConfigForCloud(env),
    });
    assert.equal(hydrated.dismissedRhythmKey, '2026-12-23:midday');
    assert.equal(hydrated.missedDismissedIso, '2026-12-23');

    const cleared = applyEnvironmentPatch(hydrated, {
      dismissedRhythmKey: null,
      missedDismissedIso: null,
    });
    assert.equal(cleared.dismissedRhythmKey, undefined);
    assert.equal(cleared.missedDismissedIso, undefined);
  });

  it('keeps faith and family in optional catalog while stripping them from primary architect focus tags', () => {
    assert.deepEqual(
      PRIMARY_FOCUS_TAG_CATALOG.map((t) => t.id),
      ['study', 'finances']
    );
    assert.deepEqual(
      OPTIONAL_LIFE_FOCUS_TAGS.map((t) => t.id),
      ['faith', 'family']
    );
    const preserved = sanitizeUserLifeProfile({
      selectedAreas: ['habits_health'],
      primaryAreas: ['habits_health'],
      focusTags: ['faith', 'family', 'study'],
      areaConfigs: {},
      rhythm: { checkInMoments: [] },
      seededTemplates: [],
      updatedAt: '2026-12-26T00:00:00.000Z',
    });
    assert.deepEqual(preserved?.focusTags, ['faith', 'family', 'study']);
  });
});
