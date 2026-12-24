import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { TaskItem, VaultEntry } from '../../types/os';
import {
  addExerciseToDay,
  applyPresetSplit,
  calculateWeeklyTrainingAdherence,
  formatSessionLabel,
  getExerciseProgressForDate,
  getWeekDatesMonToSun,
  getWeekdayKeyFromIso,
  GYM_STATE_UPDATED_EVENT,
  GymTrainingState,
  readGymState,
  removeExerciseFromDay,
  reorderExerciseInDay,
  setWorkoutLogForDate,
  shiftSplitForwardOneDay,
  startCustomSplit,
  toggleExerciseCompletion,
  updateExerciseInDay,
  updateExerciseWeightForDate,
  updateSplitDay,
  updateSplitName,
  WEEKDAY_LABELS,
  WeekdayKey,
  WORKOUT_QUICK_LABELS,
  WORKOUT_SPLIT_PRESETS,
  WorkoutDayStatus,
  WorkoutEnergyLevel,
  WorkoutSplitPresetId,
  writeGymState,
} from '../../core/gymTraining';
import { addDaysIso } from '../../core/osEngine';
import { evaluateGoalGradient } from '../../core/todayMomentum';
import { AnimatedCheck, SlidingPillTabs, SpotlightCard } from '../MotionPrimitives';
import { EmptyState, MiniRing, RoomCard } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { TactileSelect } from '../ui/tactile-select';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

interface GymTrainingPanelProps {
  ownerId: string;
  todayIso: string;
  focusedRecordId?: string | null;
  vault: VaultEntry[];
  tasks: TaskItem[];
  onCreateVaultEntry: (
    input: Omit<VaultEntry, 'id' | 'ownerId'>
  ) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onRequestDeleteLog: (id: string, title: string) => void;
}

const DRAWER_TRANSITION = { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };

const TEMPLATE_OPTIONS = [
  ...WORKOUT_SPLIT_PRESETS.map((p) => ({
    value: p.id,
    label: p.label,
    description: `${p.daysPerWeek} training days · includes starter lifts`,
  })),
  {
    value: 'custom',
    label: 'Custom Split',
    description: 'Your own split name, days, and exercises',
  },
];

export function GymTrainingPanel({
  ownerId,
  todayIso,
  focusedRecordId,
  vault,
  tasks,
  onCreateVaultEntry,
  onRequestDeleteLog,
}: GymTrainingPanelProps) {
  const [gymStateBundle, setGymStateBundle] = useState<{
    ownerId: string;
    state: GymTrainingState;
  }>(() => ({
    ownerId,
    state: readGymState(ownerId),
  }));

  const gymState =
    gymStateBundle.ownerId === ownerId ? gymStateBundle.state : readGymState(ownerId);

  const splitNameInputRef = useRef<HTMLInputElement>(null);
  const splitBuilderRef = useRef<HTMLDivElement>(null);
  const quickLogInputRef = useRef<HTMLInputElement>(null);

  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [sessionNotesOpen, setSessionNotesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [logOptionsOpen, setLogOptionsOpen] = useState(false);
  const [logSaving, setLogSaving] = useState(false);
  const [savedHistoryMsg, setSavedHistoryMsg] = useState<string | null>(null);
  const [quickLogTitle, setQuickLogTitle] = useState('');
  const [quickLogTopic, setQuickLogTopic] = useState('Strength');
  const [quickLogBody, setQuickLogBody] = useState('');
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseTarget, setNewExerciseTarget] = useState('');
  const [openWeightId, setOpenWeightId] = useState<string | null>(null);

  useEffect(() => {
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ uid?: string }>).detail;
      if (detail?.uid && detail.uid !== ownerId) return;
      setGymStateBundle({ ownerId, state: readGymState(ownerId) });
    };
    window.addEventListener(GYM_STATE_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(GYM_STATE_UPDATED_EVENT, onUpdated);
  }, [ownerId]);

  const commitGymState = (next: GymTrainingState) => {
    setGymStateBundle({ ownerId, state: next });
    writeGymState(ownerId, next);
  };

  const weekSlots = useMemo(() => getWeekDatesMonToSun(todayIso), [todayIso]);
  const todayWeekday = useMemo(() => getWeekdayKeyFromIso(todayIso), [todayIso]);
  const todaySchedule = gymState.split[todayWeekday];
  const todayExercises = todaySchedule.isRest ? [] : todaySchedule.exercises ?? [];
  const todayLog = gymState.logs[todayIso] ?? null;
  const todayDoneSet = useMemo(
    () => new Set(todayLog?.completedExerciseIds ?? []),
    [todayLog?.completedExerciseIds]
  );
  const todayExerciseProgress = useMemo(
    () => getExerciseProgressForDate(gymState, todayIso),
    [gymState, todayIso]
  );
  const adherence = useMemo(
    () => calculateWeeklyTrainingAdherence(gymState, todayIso),
    [gymState, todayIso]
  );

  const gymGoalGradient = useMemo(
    () =>
      evaluateGoalGradient({
        momentumPct: adherence.pct,
        todayHasActivePillar: adherence.scheduled > 0,
        habitsDone: 0,
        habitsTotal: 0,
        oneThingDone: true,
        hasOneThing: false,
        gymDoneToday: todayLog?.status === 'done',
        gymScheduledToday: !todaySchedule.isRest,
        gymIsRestDayToday: todaySchedule.isRest || todayLog?.status === 'rest',
        gymCompletedWeek: adherence.completed,
        gymScheduledWeek: adherence.scheduled,
      }),
    [adherence, todayLog?.status, todaySchedule.isRest]
  );

  const selectedSlot =
    weekSlots.find((s) => s.isoDate === selectedIso) ??
    weekSlots.find((s) => s.isoDate === todayIso) ??
    weekSlots[0];
  const selectedDayPlan = gymState.split[selectedSlot.weekday];
  const selectedDayExercises = selectedDayPlan.isRest ? [] : selectedDayPlan.exercises ?? [];
  const selectedDayLog = gymState.logs[selectedSlot.isoDate] ?? null;

  const gymLogs = useMemo(
    () => vault.filter((v) => v.kind === 'health' || v.areaId === 'health_fitness'),
    [vault]
  );
  const gymTasks = useMemo(
    () => tasks.filter((t) => t.areaId === 'health_fitness'),
    [tasks]
  );
  const gymLogsThisWeek = useMemo(() => {
    const cutoff = addDaysIso(todayIso, -6);
    return gymLogs.filter((l) => Boolean(l.createdDate) && l.createdDate >= cutoff).length;
  }, [gymLogs, todayIso]);

  const activeSplitTitle =
    gymState.splitName?.trim() ||
    WORKOUT_SPLIT_PRESETS.find((p) => p.id === gymState.presetId)?.label ||
    'My Custom Split';

  const handleSetDayStatus = (isoDate: string, status: WorkoutDayStatus) => {
    const existing = gymState.logs[isoDate];
    if (existing?.status === status) {
      const hasExtras =
        Boolean(existing.notes?.trim()) ||
        Boolean(existing.completedExerciseIds?.length) ||
        Boolean(existing.exerciseWeights && Object.keys(existing.exerciseWeights).length > 0);
      commitGymState(
        setWorkoutLogForDate(
          gymState,
          isoDate,
          hasExtras
            ? {
                notes: existing.notes,
                energy: existing.energy,
                completedExerciseIds: existing.completedExerciseIds,
                exerciseWeights: existing.exerciseWeights,
              }
            : null
        )
      );
      return;
    }
    commitGymState(
      setWorkoutLogForDate(gymState, isoDate, {
        status,
        notes: existing?.notes,
        energy: existing?.energy,
        completedExerciseIds: existing?.completedExerciseIds,
        exerciseWeights: existing?.exerciseWeights,
      })
    );
  };

  const handleUpdateTodayNotes = (notes: string) => {
    const existing = gymState.logs[todayIso];
    commitGymState(
      setWorkoutLogForDate(gymState, todayIso, {
        status: existing?.status,
        notes,
        energy: existing?.energy ?? 'good',
        completedExerciseIds: existing?.completedExerciseIds,
        exerciseWeights: existing?.exerciseWeights,
      })
    );
  };

  const handleUpdateTodayEnergy = (energy: WorkoutEnergyLevel) => {
    const existing = gymState.logs[todayIso];
    commitGymState(
      setWorkoutLogForDate(gymState, todayIso, {
        status: existing?.status,
        notes: existing?.notes ?? '',
        energy,
        completedExerciseIds: existing?.completedExerciseIds,
        exerciseWeights: existing?.exerciseWeights,
      })
    );
  };

  const handleSaveSessionToHistory = async () => {
    if (logSaving) return;
    const label = formatSessionLabel(todaySchedule);
    const notesText = (todayLog?.notes ?? '').trim();
    const energyLabel = todayLog?.energy ? `Energy: ${todayLog.energy}` : '';
    const checkedLines = todayExercises
      .filter((item) => todayDoneSet.has(item.id))
      .map((item) => {
        const w = todayLog?.exerciseWeights?.[item.id]?.trim();
        return `✓ ${item.name}${item.target ? ` (${item.target})` : ''}${w ? ` — ${w}` : ''}`;
      });
    const body = [
      energyLabel,
      checkedLines.length > 0 ? checkedLines.join('\n') : '',
      notesText,
    ]
      .filter(Boolean)
      .join('\n\n');

    setLogSaving(true);
    try {
      const res = await onCreateVaultEntry({
        kind: 'health',
        title: `${label} — ${todayIso}`,
        body,
        topic: todaySchedule.isRest ? 'Recovery' : todaySchedule.label || 'Gym',
        areaId: 'health_fitness',
        favorite: false,
        status: 'active',
        createdDate: todayIso,
      });
      if (res.ok) {
        setSavedHistoryMsg('Saved to training history.');
        window.setTimeout(() => setSavedHistoryMsg(null), 2400);
      }
    } finally {
      setLogSaving(false);
    }
  };

  const handleAddQuickLog = async () => {
    const clean = quickLogTitle.trim();
    if (!clean || logSaving) return;
    setLogSaving(true);
    try {
      const res = await onCreateVaultEntry({
        kind: 'health',
        title: clean,
        body: quickLogBody.trim(),
        topic: quickLogTopic.trim() || 'Gym',
        areaId: 'health_fitness',
        favorite: false,
        status: 'active',
        createdDate: todayIso,
      });
      if (!res.ok) return;
      setQuickLogTitle('');
      setQuickLogBody('');
    } finally {
      setLogSaving(false);
    }
  };

  const handleShiftSplit = () => {
    commitGymState(shiftSplitForwardOneDay(gymState, todayIso));
  };

  const handleCreateCustomSplit = () => {
    commitGymState(startCustomSplit(gymState, gymState.presetId === 'custom' ? gymState.splitName : ''));
    splitBuilderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    window.setTimeout(() => {
      splitNameInputRef.current?.focus();
      splitNameInputRef.current?.select();
    }, 80);
  };

  const handleTemplateSelect = (val: string) => {
    const presetId = val as WorkoutSplitPresetId;
    commitGymState(applyPresetSplit(gymState, presetId));
    if (presetId === 'custom') {
      window.setTimeout(() => splitNameInputRef.current?.focus(), 60);
    }
  };

  const handleDayModeChange = (weekday: WeekdayKey, mode: 'workout' | 'rest') => {
    const isRest = mode === 'rest';
    commitGymState(
      updateSplitDay(gymState, weekday, {
        isRest,
        label: isRest
          ? 'Rest Day'
          : gymState.split[weekday].isRest
          ? 'Training Day'
          : gymState.split[weekday].label,
      })
    );
  };

  const handleAddExercise = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = newExerciseName.trim();
    if (!clean) return;
    commitGymState(
      addExerciseToDay(gymState, selectedSlot.weekday, clean, newExerciseTarget.trim())
    );
    setNewExerciseName('');
    setNewExerciseTarget('');
  };

  const canSaveHistory =
    Boolean((todayLog?.notes ?? '').trim()) || todayExerciseProgress.done > 0;

  return (
    <div className="space-y-6">
      {/* TODAY'S WORKOUT — PRE-LOADED EXERCISE CHECKLIST + 1-TAP FALLBACK */}
      <RoomCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs text-ink-muted tabular-nums">
              Today
              <span aria-hidden="true"> · </span>
              {WEEKDAY_LABELS[todayWeekday]}
              <span aria-hidden="true"> · </span>
              <span className="truncate">{activeSplitTitle}</span>
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-ink flex items-center gap-2.5">
              {todaySchedule.isRest ? (
                <Shield className="w-5 h-5 text-ink-muted shrink-0" />
              ) : (
                <Dumbbell className="w-5 h-5 text-ink shrink-0" />
              )}
              <span className="truncate">{formatSessionLabel(todaySchedule)}</span>
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary">
              {todayLog?.status === 'done' ? (
                <span className="font-medium" style={{ color: 'var(--forma-emerald)' }}>
                  Session locked in. Nice work showing up today.
                </span>
              ) : todayLog?.status === 'rest' ? (
                'Rest day protected — recovery counts toward your consistency.'
              ) : todayLog?.status === 'missed' ? (
                'Busy day — zero guilt. Shift your split forward if you want to keep every session.'
              ) : todaySchedule.isRest ? (
                'Scheduled recovery. Tap Rest Day to lock in your rhythm.'
              ) : todayExercises.length > 0 ? (
                'Check off exercises as you go, or mark the whole workout done in one tap.'
              ) : (
                'One tap to log today’s workout. Add exercises below anytime.'
              )}
            </p>
            {gymGoalGradient.gymWeeklyCue && (
              <p
                className="text-xs font-medium tabular-nums pt-0.5"
                style={{
                  color:
                    adherence.pct >= 100 ? 'var(--forma-emerald)' : 'var(--forma-cobalt)',
                }}
              >
                {gymGoalGradient.gymWeeklyCue}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-[11px] text-ink-muted">This week</p>
              <p className="font-display text-lg font-semibold text-ink tabular-nums">
                {adherence.completed}/{adherence.scheduled}
              </p>
            </div>
            <MiniRing percent={adherence.pct} size={50} stroke={4.5} brighten />
          </div>
        </div>

        {/* Pre-loaded Daily Exercise Checklist */}
        {!todaySchedule.isRest && todayExercises.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-ink-secondary">Today&apos;s exercises</span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {todayExerciseProgress.done}/{todayExerciseProgress.total} checked ·{' '}
                {todayExerciseProgress.pct}%
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-[width,background-color] duration-200 ease-out"
                style={{
                  width: `${todayExerciseProgress.pct}%`,
                  backgroundColor:
                    todayExerciseProgress.pct >= 100
                      ? 'var(--forma-emerald)'
                      : 'var(--forma-cobalt)',
                }}
              />
            </div>

            <ul className="divide-y divide-rule rounded-2xl border border-rule bg-canvas/55 overflow-hidden">
              {todayExercises.map((item) => {
                const checked = todayDoneSet.has(item.id);
                const weightVal = todayLog?.exerciseWeights?.[item.id] ?? '';
                const weightExpanded = openWeightId === item.id;

                return (
                  <li key={item.id} className="px-3.5 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          commitGymState(toggleExerciseCompletion(gymState, todayIso, item.id))
                        }
                        aria-pressed={checked}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left py-1 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forma-cobalt)] rounded-lg"
                      >
                        <span
                          className={cn(
                            'w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-[colors,background-color,border-color] duration-150',
                            checked
                              ? 'text-white border-transparent'
                              : 'border-rule-strong bg-surface group-hover:border-[var(--forma-cobalt-border)]'
                          )}
                          style={checked ? { backgroundColor: 'var(--forma-emerald)' } : undefined}
                        >
                          <AnimatedCheck checked={checked} className="w-3.5 h-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              'block text-sm font-medium truncate transition-colors',
                              checked ? 'text-ink-muted line-through' : 'text-ink'
                            )}
                          >
                            {item.name}
                          </span>
                          {(item.target || weightVal.trim()) && (
                            <span className="block text-xs font-mono text-ink-muted tabular-nums mt-0.5 truncate">
                              {item.target}
                              {item.target && weightVal.trim() ? ' · ' : ''}
                              {weightVal.trim()}
                            </span>
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenWeightId((curr) => (curr === item.id ? null : item.id))
                        }
                        aria-label={`Log weight or note for ${item.name}`}
                        aria-expanded={weightExpanded}
                        className={cn(
                          'min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                          weightExpanded || weightVal.trim()
                            ? 'bg-surface text-ink border border-rule'
                            : 'text-ink-muted hover:text-ink hover:bg-surface/80'
                        )}
                      >
                        <Pencil className="w-3 h-3" />
                        {weightVal.trim() ? 'Edit' : 'Weight'}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {weightExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={DRAWER_TRANSITION}
                          className="overflow-hidden"
                        >
                          <div className="pl-9 pt-0.5 pb-1">
                            <Input
                              value={weightVal}
                              onChange={(e) =>
                                commitGymState(
                                  updateExerciseWeightForDate(
                                    gymState,
                                    todayIso,
                                    item.id,
                                    e.target.value
                                  )
                                )
                              }
                              onKeyDown={(e) => e.key === 'Enter' && setOpenWeightId(null)}
                              placeholder="Optional weight / note (e.g., 60kg × 10, felt strong)"
                              aria-label={`${item.name} weight or note`}
                              className="h-9 bg-surface text-xs"
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* 1-Tap Status Actions (with clear Mark Workout Done fallback) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleSetDayStatus(todayIso, 'done')}
            aria-pressed={todayLog?.status === 'done'}
            className={cn(
              'min-h-[48px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-[transform,color,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer',
              todayLog?.status === 'done'
                ? 'text-white border-transparent'
                : 'bg-canvas text-ink border-rule hover:border-[var(--forma-emerald-border)]'
            )}
            style={
              todayLog?.status === 'done'
                ? { backgroundColor: 'var(--forma-emerald)' }
                : undefined
            }
          >
            {todayLog?.status === 'done' ? (
              <AnimatedCheck checked className="w-4 h-4" />
            ) : (
              <Check className="w-4 h-4" style={{ color: 'var(--forma-emerald)' }} />
            )}
            <span>
              {todayLog?.status === 'done' ? 'Workout Done' : 'Mark Workout Done'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSetDayStatus(todayIso, 'rest')}
            aria-pressed={todayLog?.status === 'rest'}
            className={cn(
              'min-h-[48px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-[transform,color,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer',
              todayLog?.status === 'rest'
                ? 'bg-accent text-accent-ink border-accent'
                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
            )}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Rest Day</span>
          </button>

          <button
            type="button"
            onClick={() => handleSetDayStatus(todayIso, 'missed')}
            aria-pressed={todayLog?.status === 'missed'}
            className={cn(
              'min-h-[48px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-[transform,color,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer',
              todayLog?.status === 'missed'
                ? 'bg-slate-600 text-white border-slate-600 dark:bg-slate-500 dark:border-slate-500'
                : 'bg-canvas text-ink-secondary border-rule hover:border-rule-strong hover:text-ink'
            )}
          >
            <Minus className="w-4 h-4 shrink-0" />
            <span>Missed</span>
          </button>
        </div>

        {/* Zero-guilt Shift Split Forward action when Missed */}
        <AnimatePresence initial={false}>
          {todayLog?.status === 'missed' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={DRAWER_TRANSITION}
              className="overflow-hidden"
            >
              <div className="rounded-xl bg-surface-muted/70 border border-rule px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-ink-secondary">
                  Keep your weekly split intact by moving today&apos;s session to tomorrow.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleShiftSplit}
                  className="min-h-[40px] shrink-0 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Shift Split Forward 1 Day
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Optional Collapsed Session Log Drawer */}
        <div className="pt-2 border-t border-rule">
          <button
            type="button"
            onClick={() => setSessionNotesOpen((v) => !v)}
            aria-expanded={sessionNotesOpen}
            className="w-full min-h-[40px] flex items-center justify-between text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            <span>Session notes (overall feel, energy, extra notes)</span>
            <span className="inline-flex items-center gap-1.5 text-ink-muted">
              {todayLog?.notes?.trim() && <span className="font-mono text-[10px]">Draft saved</span>}
              {sessionNotesOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          <AnimatePresence initial={false}>
            {sessionNotesOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={DRAWER_TRANSITION}
                className="overflow-hidden"
              >
                <div className="pt-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-ink-muted">Energy level</span>
                    <SlidingPillTabs
                      layoutId="forma-gym-energy-pill"
                      size="sm"
                      className="bg-canvas"
                      value={todayLog?.energy ?? 'good'}
                      onChange={handleUpdateTodayEnergy}
                      options={[
                        { id: 'low', label: 'Low' },
                        { id: 'good', label: 'Good' },
                        { id: 'high', label: 'High' },
                      ]}
                    />
                  </div>
                  <Textarea
                    value={todayLog?.notes ?? ''}
                    onChange={(e) => handleUpdateTodayNotes(e.target.value)}
                    placeholder="Optional notes about pace, form, pump, or recovery…"
                    rows={3}
                    className="rounded-xl bg-canvas text-xs sm:text-sm"
                    aria-label="Today's workout session notes"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-ink-muted">
                      {savedHistoryMsg ?? 'Autosaved locally for today'}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={logSaving || !canSaveHistory}
                      onClick={() => void handleSaveSessionToHistory()}
                      className="min-h-[38px]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {logSaving ? 'Saving…' : 'Save to history'}
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </RoomCard>

      {/* 7-DAY CUSTOM SPLIT & EXERCISE BUILDER */}
      <div ref={splitBuilderRef}>
        <RoomCard className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                Weekly Split Builder
              </p>
              <h2 className="mt-0.5 font-display text-lg sm:text-xl font-semibold text-ink">
                {activeSplitTitle}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant={gymState.presetId === 'custom' ? 'default' : 'outline'}
                size="sm"
                onClick={handleCreateCustomSplit}
                className="min-h-[38px] whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                {gymState.presetId === 'custom' ? 'Custom Split Active' : 'Create Custom Split'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleShiftSplit}
                className="min-h-[38px] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Shift +1 Day
              </Button>
            </div>
          </div>

          {/* Split Name + Optional Starter Template Selector */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-7 space-y-1.5">
              <label
                htmlFor="gym-split-name"
                className="text-xs font-medium text-ink-secondary"
              >
                Split name
              </label>
              <Input
                ref={splitNameInputRef}
                id="gym-split-name"
                value={gymState.splitName ?? ''}
                onChange={(e) => commitGymState(updateSplitName(gymState, e.target.value))}
                placeholder="e.g., My 2027 Strength Split"
                className="bg-canvas"
              />
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="gym-template-select"
                className="text-xs font-medium text-ink-secondary"
              >
                Quick-start template (optional)
              </label>
              <TactileSelect
                id="gym-template-select"
                value={gymState.presetId}
                onValueChange={handleTemplateSelect}
                options={TEMPLATE_OPTIONS}
                ariaLabel="Choose optional starter split template"
                className="w-full"
              />
            </div>
          </div>

          {/* 7-Day Timetable Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {weekSlots.map((slot) => {
              const dayPlan = gymState.split[slot.weekday];
              const dayLog = gymState.logs[slot.isoDate];
              const isToday = slot.isoDate === todayIso;
              const isSelected = slot.isoDate === selectedSlot.isoDate;
              const exCount = dayPlan.isRest ? 0 : (dayPlan.exercises ?? []).length;

              return (
                <button
                  key={slot.isoDate}
                  type="button"
                  onClick={() => {
                    setSelectedIso(slot.isoDate);
                    setNewExerciseName('');
                    setNewExerciseTarget('');
                  }}
                  aria-pressed={isSelected}
                  className={cn(
                    'min-h-[88px] rounded-xl border p-3 text-left flex flex-col justify-between gap-2 transition-[transform,border-color,background-color,box-shadow] duration-150 active:scale-[0.98] cursor-pointer',
                    dayLog?.status === 'done'
                      ? 'border-[var(--forma-emerald-border)] bg-[var(--forma-emerald-soft)]'
                      : dayLog?.status === 'missed'
                      ? 'bg-surface-muted/70 border-rule'
                      : dayPlan.isRest || dayLog?.status === 'rest'
                      ? 'bg-canvas/60 border-rule'
                      : isToday
                      ? 'bg-[var(--forma-cobalt-soft)] border-[var(--forma-cobalt-border)]'
                      : 'bg-canvas border-rule hover:border-rule-strong',
                    isSelected && 'ring-2 ring-[var(--forma-cobalt)] border-[var(--forma-cobalt-border)]'
                  )}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={cn(
                        'text-[11px] tabular-nums',
                        isToday ? 'text-ink font-semibold' : 'text-ink-muted'
                      )}
                    >
                      {slot.shortDay} {slot.dayNum}
                    </span>
                    {dayLog?.status === 'done' ? (
                      <span
                        className="w-4 h-4 rounded-full text-white inline-flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--forma-emerald)' }}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    ) : dayLog?.status === 'rest' ? (
                      <Shield className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    ) : dayLog?.status === 'missed' ? (
                      <Minus className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    ) : null}
                  </div>

                  <div className="min-w-0">
                    <span
                      className={cn(
                        'block text-xs font-semibold leading-snug line-clamp-2',
                        dayPlan.isRest ? 'text-ink-muted' : 'text-ink'
                      )}
                    >
                      {dayPlan.isRest ? 'Rest' : dayPlan.label || 'Training Day'}
                    </span>
                    {!dayPlan.isRest && (
                      <span className="block font-mono text-[10px] text-ink-muted tabular-nums mt-0.5">
                        {exCount} lift{exCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Day Editor + Custom Exercise Builder */}
          <div className="rounded-2xl border border-rule bg-canvas p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-ink-muted tabular-nums">
                  Editing {selectedSlot.shortDay} · {selectedSlot.isoDate}
                  {selectedSlot.isoDate === todayIso ? ' · Today' : ''}
                </p>
                <p className="text-sm font-semibold text-ink">
                  {formatSessionLabel(selectedDayPlan)}
                </p>
              </div>
              <SlidingPillTabs
                layoutId="forma-gym-day-mode"
                size="sm"
                className="bg-surface"
                value={selectedDayPlan.isRest ? 'rest' : 'workout'}
                onChange={(mode) => handleDayModeChange(selectedSlot.weekday, mode)}
                options={[
                  { id: 'workout', label: 'Training Day' },
                  { id: 'rest', label: 'Rest Day' },
                ]}
              />
            </div>

            {!selectedDayPlan.isRest && (
              <>
                {/* Day Name Input + Quick Suggestions */}
                <div className="space-y-2">
                  <label
                    htmlFor="gym-day-title-input"
                    className="text-xs font-medium text-ink-secondary"
                  >
                    Day title
                  </label>
                  <Input
                    id="gym-day-title-input"
                    value={selectedDayPlan.label}
                    onChange={(e) =>
                      commitGymState(
                        updateSplitDay(gymState, selectedSlot.weekday, {
                          isRest: false,
                          label: e.target.value,
                        })
                      )
                    }
                    placeholder="e.g., Chest & Shoulders, Back & Biceps, Legs & Abs"
                    aria-label={`${selectedSlot.shortDay} custom day title`}
                    className="bg-surface"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {WORKOUT_QUICK_LABELS.map((chip) => {
                      const active = selectedDayPlan.label.toLowerCase() === chip.toLowerCase();
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            commitGymState(
                              updateSplitDay(gymState, selectedSlot.weekday, {
                                isRest: false,
                                label: chip,
                              })
                            )
                          }
                          className={cn(
                            'min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-surface text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                          )}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Exercise Builder */}
                <div className="pt-3 border-t border-rule space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">
                      Exercises for {selectedSlot.shortDay}
                    </p>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {selectedDayExercises.length} programmed
                    </span>
                  </div>

                  {selectedDayExercises.length === 0 ? (
                    <p className="text-xs text-ink-muted py-2">
                      No exercises yet. Add lifts below to pre-load a checklist whenever this day arrives.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selectedDayExercises.map((item, idx) => (
                        <li
                          key={item.id}
                          className="rounded-xl border border-rule bg-surface p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
                        >
                          <Input
                            value={item.name}
                            onChange={(e) =>
                              commitGymState(
                                updateExerciseInDay(gymState, selectedSlot.weekday, item.id, {
                                  name: e.target.value,
                                })
                              )
                            }
                            aria-label={`Exercise ${idx + 1} name`}
                            placeholder="Exercise name"
                            className="h-9 text-xs bg-canvas flex-1 min-w-[140px]"
                          />
                          <Input
                            value={item.target ?? ''}
                            onChange={(e) =>
                              commitGymState(
                                updateExerciseInDay(gymState, selectedSlot.weekday, item.id, {
                                  target: e.target.value,
                                })
                              )
                            }
                            aria-label={`Exercise ${idx + 1} sets and reps`}
                            placeholder="3 × 10"
                            className="h-9 text-xs font-mono tabular-nums bg-canvas w-[108px] shrink-0"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                commitGymState(
                                  reorderExerciseInDay(
                                    gymState,
                                    selectedSlot.weekday,
                                    item.id,
                                    'up'
                                  )
                                )
                              }
                              aria-label={`Move ${item.name} up`}
                              className="h-8 w-8 rounded-lg border border-rule bg-canvas inline-flex items-center justify-center text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === selectedDayExercises.length - 1}
                              onClick={() =>
                                commitGymState(
                                  reorderExerciseInDay(
                                    gymState,
                                    selectedSlot.weekday,
                                    item.id,
                                    'down'
                                  )
                                )
                              }
                              aria-label={`Move ${item.name} down`}
                              className="h-8 w-8 rounded-lg border border-rule bg-canvas inline-flex items-center justify-center text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                commitGymState(
                                  removeExerciseFromDay(gymState, selectedSlot.weekday, item.id)
                                )
                              }
                              aria-label={`Remove ${item.name}`}
                              className="h-8 w-8 rounded-lg border border-rule bg-canvas inline-flex items-center justify-center text-ink-muted hover:text-danger cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Add Exercise Row */}
                  <form
                    onSubmit={handleAddExercise}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1"
                  >
                    <Input
                      value={newExerciseName}
                      onChange={(e) => setNewExerciseName(e.target.value)}
                      placeholder="Add exercise (e.g., Incline Dumbbell Press)"
                      aria-label="New exercise name"
                      className="h-10 text-xs sm:text-sm bg-surface flex-1 min-w-[160px]"
                    />
                    <Input
                      value={newExerciseTarget}
                      onChange={(e) => setNewExerciseTarget(e.target.value)}
                      placeholder="Sets × reps (3 × 10)"
                      aria-label="New exercise sets and reps"
                      className="h-10 text-xs font-mono tabular-nums bg-surface w-[132px] shrink-0"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!newExerciseName.trim()}
                      className="h-10 px-4 shrink-0 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </Button>
                  </form>
                </div>
              </>
            )}

            {/* Status toggle for selected calendar day */}
            <div className="pt-3 border-t border-rule flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-ink-muted">Log status for {selectedSlot.shortDay}</span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'done', label: 'Trained' },
                    { id: 'rest', label: 'Rest' },
                    { id: 'missed', label: 'Missed' },
                  ] as const
                ).map((opt) => {
                  const active = selectedDayLog?.status === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSetDayStatus(selectedSlot.isoDate, opt.id)}
                      className={cn(
                        'min-h-[36px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap transition-[transform,colors] active:scale-[0.97] cursor-pointer',
                        active
                          ? opt.id === 'done'
                            ? 'text-white border-transparent'
                            : opt.id === 'missed'
                            ? 'bg-slate-600 text-white border-slate-600'
                            : 'bg-accent text-accent-ink border-accent'
                          : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                      )}
                      style={
                        active && opt.id === 'done'
                          ? { backgroundColor: 'var(--forma-emerald)' }
                          : undefined
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </RoomCard>
      </div>

      {/* EXPANDABLE TRAINING HISTORY & LINKED ACTIONS DRAWER */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          aria-expanded={historyOpen}
          className="w-full min-h-[48px] rounded-xl border border-rule bg-surface px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-rule-strong hover:bg-surface-elevated transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Dumbbell className="w-4 h-4 text-ink-muted shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-ink">
              {historyOpen ? 'Hide training history & linked actions' : 'Training history & linked actions'}
            </span>
          </span>
          <span className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-ink-muted tabular-nums">
            <span className="hidden sm:inline">
              {gymLogs.length} log{gymLogs.length === 1 ? '' : 's'}
            </span>
            {historyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        <AnimatePresence initial={false}>
          {historyOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={DRAWER_TRANSITION}
              className="overflow-hidden space-y-6"
            >
              <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-2.5">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <Input
                    ref={quickLogInputRef}
                    value={quickLogTitle}
                    onChange={(e) => setQuickLogTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void handleAddQuickLog()}
                    placeholder="Quick training log (e.g., Push PR — 90kg bench)…"
                    className="flex-1 bg-canvas"
                    aria-label="New training log title"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setLogOptionsOpen((v) => !v)}
                      className="h-10 px-3.5"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Details
                    </Button>
                    <Button
                      onClick={() => void handleAddQuickLog()}
                      disabled={!quickLogTitle.trim() || logSaving}
                      className="h-10"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {logSaving ? 'Saving…' : 'Save Log'}
                    </Button>
                  </div>
                </div>
                {logOptionsOpen && (
                  <div className="pt-2.5 border-t border-rule space-y-2.5">
                    <Input
                      value={quickLogTopic}
                      onChange={(e) => setQuickLogTopic(e.target.value)}
                      placeholder="Tag (Strength, Hypertrophy, Cardio, Recovery…)"
                      aria-label="Training log tag"
                    />
                    <Textarea
                      value={quickLogBody}
                      onChange={(e) => setQuickLogBody(e.target.value)}
                      placeholder="Optional lifts, sets, reps, duration, or notes…"
                      rows={2}
                    />
                  </div>
                )}
              </SpotlightCard>

              <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-3 gap-3 pb-4 border-b border-rule">
                  <div>
                    <p className="text-[11px] text-ink-muted">Total logs</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                      {gymLogs.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-muted">Past 7 days</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                      {gymLogsThisWeek}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-muted">Streak</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                      {adherence.consistencyStreak}d
                    </p>
                  </div>
                </div>

                {gymLogs.length === 0 ? (
                  <EmptyState
                    variant="gym"
                    title="No workout logs yet"
                    description="Save a completed session from today’s checklist or add a quick log above to start your training journal."
                    action={
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-[40px] rounded-full px-5"
                        onClick={() => quickLogInputRef.current?.focus()}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Log first workout
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-2.5">
                    {gymLogs.map((log) => (
                      <div
                        key={log.id}
                        className={cn(
                          'rounded-xl border border-rule bg-canvas p-4 flex items-start justify-between gap-3',
                          focusedRecordId === log.id && 'ring-2 ring-[var(--forma-cobalt)]'
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-ink-muted tabular-nums">
                            {log.topic || 'Gym'} {log.createdDate ? `· ${log.createdDate}` : ''}
                          </p>
                          <p className="text-sm font-semibold text-ink mt-0.5">{log.title}</p>
                          {log.body && (
                            <p className="text-xs text-ink-secondary mt-1 whitespace-pre-line">
                              {log.body}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-ink-muted hover:text-danger shrink-0"
                          aria-label={`Delete ${log.title}`}
                          onClick={() => onRequestDeleteLog(log.id, log.title)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {gymTasks.length > 0 && (
                  <div className="pt-3 border-t border-rule">
                    <h3 className="font-display text-base font-semibold text-ink mb-2.5">
                      Linked Gym Actions
                    </h3>
                    <ul className="space-y-2">
                      {gymTasks.map((t) => (
                        <li
                          key={t.id}
                          className="rounded-xl bg-canvas border border-rule px-3.5 py-2.5"
                        >
                          <p className="text-xs font-medium text-ink">{t.title}</p>
                          <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                            {t.status} {t.dueDate ? `· ${t.dueDate}` : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </SpotlightCard>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
