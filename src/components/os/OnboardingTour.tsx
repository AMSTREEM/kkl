import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  Dumbbell,
  Feather,
  Inbox,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  BottleneckId,
  EnergyWindowId,
  EnvironmentConfig,
  OccupationSituationId,
  OptionalModuleId,
  ProjectQuarter,
  TaskItem,
  TaskPriority,
  WorkspaceView,
} from '../../types/os';
import {
  ENERGY_WINDOW_OPTIONS,
} from '../../core/lifeProfile';
import {
  BUILDER_IDENTITY_OPTIONS,
  BuilderIdentityTier,
  DAILY_TIME_BUDGET_OPTIONS,
  DailyTimeBudgetId,
  FOCUS_SUGGESTION_CHIPS,
  ONBOARDING_OBSTACLE_OPTIONS,
  OnboardingArtifacts,
  OnboardingReflection,
  OnboardingTrack,
  QUICK_SETUP_AREA_OPTIONS,
  QuickSetupAreaCardId,
  TINY_HABIT_OPTIONS,
} from '../../core/onboarding';
import { readLandingSeed } from '../../lib/osLocalStore';
import { useDocumentScrollLock } from '../MotionPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

export interface QuickSetupPayload {
  name: string;
  identityTier?: BuilderIdentityTier;
  identityTiers?: BuilderIdentityTier[];
  dailyBudget?: DailyTimeBudgetId;
  occupation?: OccupationSituationId;
  energyWindow?: EnergyWindowId;
  bottleneck?: BottleneckId;
  selectedCardIds: QuickSetupAreaCardId[];
  focusGoal: string;
  tinyHabits: Array<{ title: string; cue: string }>;
}

interface OnboardingTourProps {
  open: boolean;
  initialName?: string;
  onClose: (markCompleted: boolean) => void;
  onFinishQuickSetup?: (payload: QuickSetupPayload) => Promise<void>;
  // Optional legacy props kept compatible with existing shell wiring
  track?: OnboardingTrack;
  stepIndex?: number;
  onStepChange?: (nextIndex: number) => void;
  onSwitchTrack?: (nextTrack: OnboardingTrack, startIndex?: number) => void;
  onNavigate?: (view: WorkspaceView) => void;
  simpleMode?: boolean;
  onSetSimpleMode?: (simple: boolean) => void;
  enabledModules?: OptionalModuleId[];
  onToggleModule?: (mod: OptionalModuleId) => void;
  environmentConfig?: EnvironmentConfig;
  completedStepIds?: string[];
  reflection?: OnboardingReflection;
  onUpdateReflection?: (patch: OnboardingReflection) => void;
  artifacts?: OnboardingArtifacts;
  isDark?: boolean;
  onToggleTheme?: () => void;
  tasks?: TaskItem[];
  onStartFocusPreview?: (taskId?: string | null) => void;
  onQuickCreateInbox?: (title: string) => Promise<boolean>;
  onQuickCreateProject?: (title: string, quarter: ProjectQuarter) => Promise<boolean>;
  onQuickCreateTask?: (title: string, priority?: TaskPriority) => Promise<boolean>;
  onQuickCreateEvent?: (title: string, startTime: string) => Promise<boolean>;
  onQuickCreateHabit?: (title: string, cue?: string) => Promise<boolean>;
  onQuickCreateNote?: (title: string, body: string) => Promise<boolean>;
  onOpenCapture?: (kind?: 'task' | 'inbox') => void;
  onOpenSearch?: () => void;
  isWorkspaceEmpty?: boolean;
  onLoadStarterData?: () => Promise<void>;
}

const AREA_ICONS: Record<QuickSetupAreaCardId, React.ComponentType<{ className?: string }>> = {
  work_goals: CheckSquare,
  daily_habits: Sparkles,
  health_energy: Dumbbell,
  notes_inbox: Inbox,
  crm_clients: Users,
  create_ideas: Feather,
};

const HABIT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  water: Sparkles,
  stretch: Activity,
  write: Feather,
  walk: Activity,
  inbox: Inbox,
  read: BookOpen,
};

const STEP_EASE = [0.22, 1, 0.36, 1] as const;

export function OnboardingTour({
  open,
  initialName = '',
  environmentConfig,
  onClose,
  onFinishQuickSetup,
  onQuickCreateTask,
  onQuickCreateHabit,
}: OnboardingTourProps) {
  useDocumentScrollLock(open);

  return (
    <AnimatePresence>
      {open && (
        <QuickSetupDialogBody
          key={`${initialName || 'setup'}-open`}
          initialName={initialName}
          environmentConfig={environmentConfig}
          onClose={onClose}
          onFinishQuickSetup={onFinishQuickSetup}
          onQuickCreateTask={onQuickCreateTask}
          onQuickCreateHabit={onQuickCreateHabit}
        />
      )}
    </AnimatePresence>
  );
}

function QuickSetupDialogBody({
  initialName = '',
  environmentConfig,
  onClose,
  onFinishQuickSetup,
  onQuickCreateTask,
  onQuickCreateHabit,
}: Pick<
  OnboardingTourProps,
  'initialName' | 'environmentConfig' | 'onClose' | 'onFinishQuickSetup' | 'onQuickCreateTask' | 'onQuickCreateHabit'
>) {
  const existingProfile = environmentConfig?.userLifeProfile;
  const [seedTask] = useState<string>(() => readLandingSeed()?.customTaskText ?? '');
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [selectedTiers, setSelectedTiers] = useState<BuilderIdentityTier[]>(() => {
    if (existingProfile?.occupation === 'entrepreneur' || existingProfile?.occupation === 'freelancer') {
      return ['active_builder'];
    }
    if (existingProfile?.occupation === 'side_builder') {
      return ['aspiring_builder'];
    }
    return ['aspiring_builder'];
  });
  const [dailyBudget, setDailyBudget] = useState<DailyTimeBudgetId>('90m');
  const [occupation, setOccupation] = useState<OccupationSituationId | undefined>(
    existingProfile?.occupation
  );
  const [energyWindow, setEnergyWindow] = useState<EnergyWindowId>(
    existingProfile?.rhythm?.energyWindow ?? 'early_morning'
  );
  const [selectedAreas, setSelectedAreas] = useState<QuickSetupAreaCardId[]>([
    'work_goals',
    'daily_habits',
    'health_energy',
  ]);
  const [focusGoal, setFocusGoal] = useState(() => seedTask);
  const [bottleneck, setBottleneck] = useState<BottleneckId>(
    existingProfile?.bottleneck ?? 'overwhelm'
  );
  const [selectedHabitIds, setSelectedHabitIds] = useState<string[]>(['water']);
  const [customHabit, setCustomHabit] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryTier: BuilderIdentityTier = selectedTiers.includes('active_builder')
    ? 'active_builder'
    : selectedTiers.includes('aspiring_builder')
    ? 'aspiring_builder'
    : selectedTiers[0] ?? 'self_improver';

  const handleToggleIdentityTier = (tier: BuilderIdentityTier) => {
    setError(null);
    setSelectedTiers((prev) => {
      const next = prev.includes(tier)
        ? prev.length > 1
          ? prev.filter((item) => item !== tier)
          : prev
        : [...prev, tier];
      const mergedAreas: QuickSetupAreaCardId[] = [];
      for (const t of next) {
        const meta = BUILDER_IDENTITY_OPTIONS.find((o) => o.id === t);
        if (!meta) continue;
        for (const area of meta.defaultAreas) {
          if (!mergedAreas.includes(area) && mergedAreas.length < 3) {
            mergedAreas.push(area);
          }
        }
      }
      if (mergedAreas.length > 0) {
        setSelectedAreas(mergedAreas);
      }
      const nextPrimary = next.includes('active_builder')
        ? 'active_builder'
        : next.includes('aspiring_builder')
        ? 'aspiring_builder'
        : next[0];
      const primaryMeta = BUILDER_IDENTITY_OPTIONS.find((o) => o.id === nextPrimary);
      if (primaryMeta) {
        setOccupation(primaryMeta.defaultOccupation);
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const toggleArea = (id: QuickSetupAreaCardId) => {
    setError(null);
    setSelectedAreas((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const toggleHabit = (id: string) => {
    setError(null);
    setSelectedHabitIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      const customCount = customHabit.trim() ? 1 : 0;
      if (prev.length + customCount >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleNext = () => {
    setError(null);
    if (step === 0) {
      if (selectedAreas.length === 0) {
        setError('Pick at least one area to focus on.');
        return;
      }
      setStep(1);
      return;
    }
    if (step === 1) {
      setStep(2);
    }
  };

  const handleFinish = async () => {
    setError(null);
    const chosenHabits = selectedHabitIds
      .map((id) => TINY_HABIT_OPTIONS.find((h) => h.id === id))
      .filter((h): h is (typeof TINY_HABIT_OPTIONS)[number] => Boolean(h))
      .map((h) => ({ title: h.label, cue: h.cue }));

    const trimmedCustom = customHabit.trim();
    if (trimmedCustom) {
      chosenHabits.push({ title: trimmedCustom, cue: 'Any calm moment' });
    }
    const finalHabits = chosenHabits.slice(0, 3);

    setSaving(true);
    try {
      if (onFinishQuickSetup) {
        await onFinishQuickSetup({
          name: name.trim(),
          identityTier: primaryTier,
          identityTiers: selectedTiers,
          dailyBudget,
          occupation,
          energyWindow,
          bottleneck,
          selectedCardIds: selectedAreas,
          focusGoal: focusGoal.trim(),
          tinyHabits: finalHabits,
        });
      } else {
        if (focusGoal.trim() && onQuickCreateTask) {
          await onQuickCreateTask(focusGoal.trim(), 'high');
        }
        if (onQuickCreateHabit) {
          for (const h of finalHabits) {
            await onQuickCreateHabit(h.title, h.cue);
          }
        }
      }
      onClose(true);
    } catch {
      setError('Could not save right now. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const energyLabel =
    ENERGY_WINDOW_OPTIONS.find((e) => e.id === energyWindow)?.label ?? 'Early morning';
  const budgetMeta =
    DAILY_TIME_BUDGET_OPTIONS.find((b) => b.id === dailyBudget) ?? DAILY_TIME_BUDGET_OPTIONS[1];
  const combinedIdentityLabel = selectedTiers
    .map((id) => BUILDER_IDENTITY_OPTIONS.find((i) => i.id === id)?.label)
    .filter((s): s is string => Boolean(s))
    .join(' + ');
  const areaSummaryLabels = selectedAreas
    .map((id) => QUICK_SETUP_AREA_OPTIONS.find((o) => o.id === id)?.label)
    .filter((s): s is string => Boolean(s));

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Personalized workspace setup"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px] overflow-y-auto"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.985 }}
        transition={{ duration: 0.22, ease: STEP_EASE }}
        className="w-full max-w-[560px] my-auto rounded-[22px] border border-rule-strong bg-surface p-6 sm:p-8 forma-float-shadow"
      >
        {/* Top 3-step progress segments + close */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
              <span>Question {step + 1} of 3 · ~90 sec</span>
              <span>
                {step === 0 ? 'Identity & Rhythm' : step === 1 ? '#1 Goal & Obstacle' : 'Daily Time Budget'}
              </span>
            </div>
            <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 3`}>
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className={cn(
                    'h-1 flex-1 rounded-full transition-colors duration-200',
                    idx <= step ? 'bg-accent' : 'bg-surface-muted'
                  )}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => onClose(false)}
            aria-label="Close setup"
            className="h-10 w-10 rounded-lg border border-rule bg-canvas inline-flex items-center justify-center text-ink-muted hover:text-ink hover:border-rule-strong transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.16, ease: STEP_EASE }}
            className="space-y-5"
          >
            {step === 0 && (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-[-0.03em] text-ink text-balance">
                    Tell FORMA your rhythm &amp; priorities
                  </h2>
                  <p className="text-sm text-ink-secondary">
                    Build your life. Don’t just manage it. Every choice stays editable later.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleNext();
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="setup-name" className="text-xs font-medium text-ink-muted block">
                        First name
                      </label>
                      <Input
                        id="setup-name"
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                        className="h-11 text-sm rounded-xl bg-canvas"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-ink-muted block">
                        Peak energy window
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {ENERGY_WINDOW_OPTIONS.map((opt) => {
                          const active = energyWindow === opt.id;
                          const short =
                            opt.id === 'early_morning'
                              ? 'Morning'
                              : opt.id === 'afternoon'
                              ? 'Midday'
                              : 'Night';
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEnergyWindow(opt.id)}
                              aria-pressed={active}
                              className={cn(
                                'min-h-[44px] px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                                active
                                  ? 'bg-accent text-accent-ink border-accent'
                                  : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                              )}
                            >
                              {short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-ink-muted">
                        1. Which describes what you are building right now?
                      </p>
                      <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                        {selectedTiers.length} selected
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {BUILDER_IDENTITY_OPTIONS.filter((o) => o.id !== 'self_improver').map((opt) => {
                        const active = selectedTiers.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleToggleIdentityTier(opt.id)}
                            aria-pressed={active}
                            className={cn(
                              'rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer flex flex-col justify-between',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </div>
                            <p
                              className={cn(
                                'mt-1 text-[11px] leading-snug',
                                active ? 'text-accent-ink/80' : 'text-ink-muted'
                              )}
                            >
                              {opt.id === 'aspiring_builder'
                                ? 'Start building · '
                                : opt.id === 'active_builder'
                                ? 'Already building · '
                                : ''}
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                    {BUILDER_IDENTITY_OPTIONS.filter((o) => o.id === 'self_improver').map((opt) => {
                      const active = selectedTiers.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleToggleIdentityTier(opt.id)}
                          aria-pressed={active}
                          className={cn(
                            'w-full rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas/70 text-ink-secondary border-rule hover:border-rule-strong hover:text-ink'
                          )}
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-medium">{opt.label}</span>
                            <span
                              className={cn(
                                'ml-2 text-[11px]',
                                active ? 'text-accent-ink/80' : 'text-ink-muted'
                              )}
                            >
                              Optional · {opt.description}
                            </span>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                    <p className="text-[11px] text-ink-muted">
                      Each choice configures your navigation bar and Today dashboard. Study, family &amp; faith extras live inside Settings → Optional Add-Ons.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-ink-muted">
                      Pick up to 3 areas to pin first
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {QUICK_SETUP_AREA_OPTIONS.map((opt) => {
                        const Icon = AREA_ICONS[opt.id];
                        const active = selectedAreas.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleArea(opt.id)}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[54px] rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer active:scale-[0.985]',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Icon
                                className={cn(
                                  'w-4 h-4 shrink-0',
                                  active ? 'text-accent-ink' : 'text-ink-muted'
                                )}
                              />
                              <span className="text-xs font-medium leading-tight">{opt.label}</span>
                            </span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </form>
              </>
            )}

            {step === 1 && (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-[-0.03em] text-ink text-balance">
                    Your 30-day ambition &amp; main obstacle
                  </h2>
                  <p className="text-sm text-ink-secondary">
                    {seedTask
                      ? 'Pre-filled from your folio — adjust your priority or tell FORMA what slows you down.'
                      : 'Anchors Today’s One Thing and tunes your daily priority cap.'}
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleNext();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <label htmlFor="setup-ambition" className="text-xs font-medium text-ink-muted block">
                      Main 30-day ambition (optional)
                    </label>
                    <Input
                      id="setup-ambition"
                      autoFocus
                      value={focusGoal}
                      onChange={(e) => setFocusGoal(e.target.value)}
                      placeholder="e.g. Ship v1 launch and train 4x/week"
                      className="h-11 text-sm rounded-xl bg-canvas"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      {FOCUS_SUGGESTION_CHIPS.map((chip) => {
                        const active = focusGoal.trim() === chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setFocusGoal(chip)}
                            className={cn(
                              'min-h-[40px] rounded-xl border px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                            )}
                          >
                            {chip}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-medium text-ink-muted">
                      What usually gets in the way?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ONBOARDING_OBSTACLE_OPTIONS.map((opt) => {
                        const active = bottleneck === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBottleneck(opt.id)}
                            aria-pressed={active}
                            className={cn(
                              'min-h-[64px] rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <p className="text-xs font-semibold leading-tight">{opt.label}</p>
                            <p
                              className={cn(
                                'mt-1 text-[11px] leading-snug',
                                active ? 'text-accent-ink/80' : 'text-ink-muted'
                              )}
                            >
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </form>
              </>
            )}

            {step === 2 && (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-[-0.03em] text-ink text-balance">
                    Your daily execution budget &amp; anchors
                  </h2>
                  <p className="text-sm text-ink-secondary">
                    Caps Day 1 cleanly so you finish what you start without overwhelm.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-ink-muted">
                    3. Realistic daily execution budget
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {DAILY_TIME_BUDGET_OPTIONS.map((opt) => {
                      const active = dailyBudget === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDailyBudget(opt.id)}
                          aria-pressed={active}
                          className={cn(
                            'rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          <p className="font-display text-sm font-semibold">{opt.label}</p>
                          <p
                            className={cn(
                              'mt-0.5 text-[11px] leading-snug',
                              active ? 'text-accent-ink/80' : 'text-ink-muted'
                            )}
                          >
                            {opt.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TINY_HABIT_OPTIONS.map((habit) => {
                    const Icon = HABIT_ICONS[habit.id] ?? Sparkles;
                    const active = selectedHabitIds.includes(habit.id);
                    return (
                      <button
                        key={habit.id}
                        type="button"
                        onClick={() => toggleHabit(habit.id)}
                        aria-pressed={active}
                        className={cn(
                          'min-h-[52px] rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer active:scale-[0.985]',
                          active
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={cn(
                              'w-4 h-4 shrink-0',
                              active ? 'text-accent-ink' : 'text-ink-muted'
                            )}
                          />
                          <span className="text-xs font-medium leading-tight">{habit.label}</span>
                        </span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-ink-muted shrink-0" />
                  <Input
                    value={customHabit}
                    onChange={(e) => setCustomHabit(e.target.value)}
                    placeholder="Or add your own tiny habit"
                    aria-label="Custom tiny habit"
                    className="h-11 text-sm rounded-xl bg-canvas"
                  />
                </div>

                {/* Calm tailored workspace preview */}
                <div className="rounded-2xl border border-rule bg-canvas px-4 py-3.5 space-y-1.5 text-xs">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    {combinedIdentityLabel || 'Builder'} workspace ready for {name.trim() || 'you'}
                  </p>
                  <p className="text-ink-secondary leading-relaxed">
                    <span className="font-medium text-ink">{energyLabel}</span> peak
                    <span aria-hidden="true"> · </span>
                    {budgetMeta.label} budget ({budgetMeta.taskCap} focused today {budgetMeta.taskCap === 1 ? 'task' : 'tasks'})
                    <span aria-hidden="true"> · </span>
                    {areaSummaryLabels.join(', ')}
                  </p>
                  {focusGoal.trim() && (
                    <p className="text-ink-muted truncate">
                      1 Project + {budgetMeta.blockMinutes}m calendar block: <span className="text-ink font-medium">{focusGoal.trim()}</span>
                    </p>
                  )}
                </div>
              </>
            )}

            {error && (
              <p role="alert" className="text-xs text-danger font-medium">
                {error}
              </p>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer actions */}
        <div className="mt-7 flex items-center justify-between gap-3">
          {step > 0 ? (
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setError(null);
                setStep((s) => Math.max(0, s - 1));
              }}
              className="min-h-[44px] px-3"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => onClose(true)}
              className="min-h-[44px] px-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              Skip for now
            </button>
          )}

          {step < 2 ? (
            <Button onClick={handleNext} className="min-h-[44px] px-5">
              Continue
              <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              disabled={saving}
              onClick={() => void handleFinish()}
              className="min-h-[44px] px-5"
            >
              {saving ? 'Preparing…' : 'Launch my workspace'}
              {!saving && <ArrowRight className="w-4 h-4" />}
            </Button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
