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
  EnvironmentConfig,
  OccupationSituationId,
  OptionalModuleId,
  ProjectQuarter,
  TaskItem,
  TaskPriority,
  WorkspaceView,
} from '../../types/os';
import { OCCUPATION_OPTIONS } from '../../core/lifeProfile';
import {
  FOCUS_SUGGESTION_CHIPS,
  OnboardingArtifacts,
  OnboardingReflection,
  OnboardingTrack,
  QUICK_SETUP_AREA_OPTIONS,
  QuickSetupAreaCardId,
  TINY_HABIT_OPTIONS,
} from '../../core/onboarding';
import { readLandingSeed } from '../../lib/osLocalStore';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

export interface QuickSetupPayload {
  name: string;
  occupation?: OccupationSituationId;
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
  onClose,
  onFinishQuickSetup,
  onQuickCreateTask,
  onQuickCreateHabit,
}: OnboardingTourProps) {
  return (
    <AnimatePresence>
      {open && (
        <QuickSetupDialogBody
          key={`${initialName || 'setup'}-open`}
          initialName={initialName}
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
  onClose,
  onFinishQuickSetup,
  onQuickCreateTask,
  onQuickCreateHabit,
}: Pick<
  OnboardingTourProps,
  'initialName' | 'onClose' | 'onFinishQuickSetup' | 'onQuickCreateTask' | 'onQuickCreateHabit'
>) {
  const [seedTask] = useState<string>(() => readLandingSeed()?.customTaskText ?? '');
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [occupation, setOccupation] = useState<OccupationSituationId | undefined>(undefined);
  const [selectedAreas, setSelectedAreas] = useState<QuickSetupAreaCardId[]>([
    'work_goals',
    'daily_habits',
  ]);
  const [focusGoal, setFocusGoal] = useState(() => seedTask);
  const [selectedHabitIds, setSelectedHabitIds] = useState<string[]>(['water']);
  const [customHabit, setCustomHabit] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setStep(1);
      return;
    }
    if (step === 1) {
      if (selectedAreas.length === 0) {
        setError('Pick at least one area.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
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
          occupation,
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

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Quick setup"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
    >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.24, ease: STEP_EASE }}
            className="w-full max-w-[520px] rounded-[20px] border border-rule-strong bg-surface p-6 sm:p-8 forma-float-shadow"
          >
            {/* Top progress segments + close */}
            <div className="flex items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-1.5 flex-1" aria-label={`Step ${step + 1} of 4`}>
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    className={cn(
                      'h-1 flex-1 rounded-full transition-colors duration-200',
                      idx <= step ? 'bg-accent' : 'bg-surface-muted'
                    )}
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => onClose(false)}
                aria-label="Close setup"
                className="h-9 w-9 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.18, ease: STEP_EASE }}
                className="space-y-6"
              >
                {step === 0 && (
                  <>
                    <div className="space-y-1.5">
                      <h2 className="font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-ink text-balance">
                        What should we call you?
                      </h2>
                      <p className="text-sm text-ink-secondary">
                        Build your life. Don’t just manage it.
                      </p>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleNext();
                      }}
                      className="space-y-4"
                    >
                      <Input
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your first name"
                        aria-label="Your name"
                        className="h-12 text-base rounded-xl bg-canvas"
                      />
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-ink-muted">
                          What are you building right now? (optional)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {OCCUPATION_OPTIONS.map((opt) => {
                            const active = occupation === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setOccupation(active ? undefined : opt.id)}
                                aria-pressed={active}
                                className={cn(
                                  'min-h-[34px] px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                                  active
                                    ? 'bg-accent text-accent-ink border-accent'
                                    : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                                )}
                              >
                                {opt.label}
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
                    <div className="space-y-1.5">
                      <h2 className="font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-ink text-balance">
                        What matters most right now?
                      </h2>
                      <p className="text-sm text-ink-secondary">
                        Pick up to three areas to pin.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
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
                              'min-h-[64px] rounded-xl border px-3.5 py-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer active:scale-[0.985]',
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
                              <span className="text-sm font-medium leading-tight">{opt.label}</span>
                            </span>
                            {active && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="space-y-1.5">
                      <h2 className="font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-ink text-balance">
                        Your main 30-day focus?
                      </h2>
                      <p className="text-sm text-ink-secondary">
                        {seedTask
                          ? 'Pre-filled from your folio — edit anytime.'
                          : "This anchors Today's One Thing."}
                      </p>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleNext();
                      }}
                      className="space-y-3"
                    >
                      <Input
                        autoFocus
                        value={focusGoal}
                        onChange={(e) => setFocusGoal(e.target.value)}
                        placeholder="e.g. Ship v1 and train 4x/week"
                        aria-label="Main 30-day focus"
                        className="h-12 text-base rounded-xl bg-canvas"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        {FOCUS_SUGGESTION_CHIPS.map((chip) => {
                          const active = focusGoal.trim() === chip;
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setFocusGoal(chip)}
                              className={cn(
                                'min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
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
                    </form>
                  </>
                )}

                {step === 3 && (
                  <>
                    <div className="space-y-1.5">
                      <h2 className="font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-ink text-balance">
                        Pick 1–3 tiny habits
                      </h2>
                      <p className="text-sm text-ink-secondary">
                        Small enough for a tired day.
                      </p>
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
                              'min-h-[54px] rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer active:scale-[0.985]',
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
            <div className="mt-8 flex items-center justify-between gap-3">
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

              {step < 3 ? (
                <Button
                  onClick={handleNext}
                  className="min-h-[44px] px-5"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  disabled={saving}
                  onClick={() => void handleFinish()}
                  className="min-h-[44px] px-5"
                >
                  {saving ? 'Saving…' : 'Start Today'}
                  {!saving && <ArrowRight className="w-4 h-4" />}
                </Button>
              )}
            </div>
          </motion.div>
        </motion.div>
  );
}
