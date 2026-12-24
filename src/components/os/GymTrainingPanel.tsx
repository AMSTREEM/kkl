import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { TaskItem, VaultEntry } from '../../types/os';
import {
  applyPresetSplit,
  calculateWeeklyTrainingAdherence,
  formatSessionLabel,
  getWeekDatesMonToSun,
  getWeekdayKeyFromIso,
  GYM_STATE_UPDATED_EVENT,
  GymTrainingState,
  readGymState,
  setWorkoutLogForDate,
  shiftSplitForwardOneDay,
  updateSplitDay,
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
import { AnimatedCheck, SlidingPillTabs, SpotlightCard } from '../MotionPrimitives';
import { MiniRing, RoomCard } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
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

  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [sessionNotesOpen, setSessionNotesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [logOptionsOpen, setLogOptionsOpen] = useState(false);
  const [logSaving, setLogSaving] = useState(false);
  const [savedHistoryMsg, setSavedHistoryMsg] = useState<string | null>(null);
  const [quickLogTitle, setQuickLogTitle] = useState('');
  const [quickLogTopic, setQuickLogTopic] = useState('Strength');
  const [quickLogBody, setQuickLogBody] = useState('');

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
  const todayLog = gymState.logs[todayIso] ?? null;
  const adherence = useMemo(
    () => calculateWeeklyTrainingAdherence(gymState, todayIso),
    [gymState, todayIso]
  );

  const selectedSlot =
    weekSlots.find((s) => s.isoDate === selectedIso) ??
    weekSlots.find((s) => s.isoDate === todayIso) ??
    weekSlots[0];
  const selectedDayPlan = gymState.split[selectedSlot.weekday];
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

  const handleSetDayStatus = (isoDate: string, status: WorkoutDayStatus) => {
    const existing = gymState.logs[isoDate];
    if (existing?.status === status) {
      commitGymState(setWorkoutLogForDate(gymState, isoDate, null));
      return;
    }
    commitGymState(
      setWorkoutLogForDate(gymState, isoDate, {
        status,
        notes: existing?.notes,
        energy: existing?.energy,
      })
    );
  };

  const handleUpdateTodayNotes = (notes: string) => {
    const existing = gymState.logs[todayIso];
    commitGymState(
      setWorkoutLogForDate(gymState, todayIso, {
        status: existing?.status ?? (todaySchedule.isRest ? 'rest' : 'done'),
        notes,
        energy: existing?.energy ?? 'good',
      })
    );
  };

  const handleUpdateTodayEnergy = (energy: WorkoutEnergyLevel) => {
    const existing = gymState.logs[todayIso];
    commitGymState(
      setWorkoutLogForDate(gymState, todayIso, {
        status: existing?.status ?? (todaySchedule.isRest ? 'rest' : 'done'),
        notes: existing?.notes ?? '',
        energy,
      })
    );
  };

  const handleSaveSessionToHistory = async () => {
    if (logSaving) return;
    const label = formatSessionLabel(todaySchedule);
    const notesText = (todayLog?.notes ?? '').trim();
    const energyLabel = todayLog?.energy ? `Energy: ${todayLog.energy}` : '';
    const body = [energyLabel, notesText].filter(Boolean).join('\n');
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

  const handlePresetClick = (presetId: WorkoutSplitPresetId) => {
    commitGymState(applyPresetSplit(gymState, presetId));
  };

  const handleDayModeChange = (weekday: WeekdayKey, mode: 'workout' | 'rest') => {
    const isRest = mode === 'rest';
    commitGymState(
      updateSplitDay(gymState, weekday, {
        isRest,
        label: isRest ? 'Rest Day' : gymState.split[weekday].isRest ? 'Workout' : gymState.split[weekday].label,
      })
    );
  };

  return (
    <div className="space-y-5">
      {/* TODAY'S WORKOUT — ZERO-FRICTION 1-TAP LOGGING */}
      <RoomCard className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              Today · {WEEKDAY_LABELS[todayWeekday]}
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
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  Session locked in. Nice work showing up today.
                </span>
              ) : todayLog?.status === 'rest' ? (
                'Rest day protected — recovery counts toward your consistency.'
              ) : todayLog?.status === 'missed' ? (
                'Busy day — zero guilt. Shift your split forward if you want to keep every session.'
              ) : todaySchedule.isRest ? (
                'Scheduled recovery. Tap Rest Day to lock in your rhythm.'
              ) : (
                'One tap to log today’s workout. Add lift notes only if you want.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="font-mono text-[10px] uppercase text-ink-muted">This Week</p>
              <p className="font-display text-lg font-semibold text-ink tabular-nums">
                {adherence.completed}/{adherence.scheduled}
              </p>
            </div>
            <MiniRing percent={adherence.pct} size={50} stroke={4.5} />
          </div>
        </div>

        {/* 1-Tap Status Actions */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleSetDayStatus(todayIso, 'done')}
            aria-pressed={todayLog?.status === 'done'}
            className={cn(
              'min-h-[50px] px-3 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-[transform,color,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer',
              todayLog?.status === 'done'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-canvas text-ink border-rule hover:border-emerald-600/50'
            )}
          >
            {todayLog?.status === 'done' ? (
              <AnimatedCheck checked className="w-4 h-4" />
            ) : (
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>Trained</span>
          </button>

          <button
            type="button"
            onClick={() => handleSetDayStatus(todayIso, 'rest')}
            aria-pressed={todayLog?.status === 'rest'}
            className={cn(
              'min-h-[50px] px-3 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-[transform,color,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer',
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
              'min-h-[50px] px-3 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-[transform,color,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer',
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
                  className="min-h-[40px] shrink-0"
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
            <span>Session notes (key lifts, sets/reps, energy)</span>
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
                    placeholder="e.g., Bench 3x8 @ 80kg, Incline DB 3x10, Triceps 3x12…"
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
                      disabled={logSaving || !(todayLog?.notes ?? '').trim()}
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

      {/* 7-DAY WORKOUT SPLIT BUILDER */}
      <RoomCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
              Weekly Workout Split
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
              Mon – Sun Timetable
            </h2>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleShiftSplit}
            className="min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Shift +1 Day
          </Button>
        </div>

        {/* 1-Tap Preset Split Selector */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Workout split presets">
          {[
            ...WORKOUT_SPLIT_PRESETS.map((p) => ({ id: p.id as WorkoutSplitPresetId, label: p.label })),
            { id: 'custom' as WorkoutSplitPresetId, label: 'Custom' },
          ].map((preset) => {
            const active = gymState.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetClick(preset.id)}
                className={cn(
                  'min-h-[36px] px-3 rounded-xl border text-xs font-medium transition-[transform,colors] active:scale-[0.98] cursor-pointer',
                  active
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* 7-Day Timetable Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {weekSlots.map((slot) => {
            const dayPlan = gymState.split[slot.weekday];
            const dayLog = gymState.logs[slot.isoDate];
            const isToday = slot.isoDate === todayIso;
            const isSelected = slot.isoDate === selectedSlot.isoDate;

            return (
              <button
                key={slot.isoDate}
                type="button"
                onClick={() => setSelectedIso(slot.isoDate)}
                aria-pressed={isSelected}
                className={cn(
                  'min-h-[82px] rounded-xl border p-3 text-left flex flex-col justify-between gap-2 transition-[transform,border-color,background-color,box-shadow] duration-150 active:scale-[0.98] cursor-pointer',
                  dayLog?.status === 'done'
                    ? 'bg-emerald-500/10 border-emerald-600/40'
                    : dayLog?.status === 'missed'
                    ? 'bg-slate-500/10 border-slate-500/35'
                    : dayPlan.isRest || dayLog?.status === 'rest'
                    ? 'bg-surface-muted/60 border-rule'
                    : 'bg-canvas border-rule hover:border-rule-strong',
                  isSelected && 'ring-2 ring-accent/70 border-accent'
                )}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={cn(
                      'font-mono text-[10px] uppercase tabular-nums',
                      isToday ? 'text-ink font-semibold' : 'text-ink-muted'
                    )}
                  >
                    {slot.shortDay} {slot.dayNum}
                  </span>
                  {dayLog?.status === 'done' ? (
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  ) : dayLog?.status === 'rest' ? (
                    <Shield className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  ) : dayLog?.status === 'missed' ? (
                    <Minus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  ) : isToday ? (
                    <span className="w-2 h-2 rounded-full bg-accent shrink-0" />
                  ) : null}
                </div>

                <span
                  className={cn(
                    'text-xs font-semibold leading-snug line-clamp-2',
                    dayPlan.isRest ? 'text-ink-muted' : 'text-ink'
                  )}
                >
                  {dayPlan.isRest ? 'Rest' : dayPlan.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Day Editor & Status Toggle */}
        <div className="rounded-xl border border-rule bg-canvas p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase text-ink-muted">
                Editing {selectedSlot.shortDay} ({selectedSlot.isoDate})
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
                { id: 'workout', label: 'Workout' },
                { id: 'rest', label: 'Rest Day' },
              ]}
            />
          </div>

          {!selectedDayPlan.isRest && (
            <div className="space-y-2">
              <Input
                value={selectedDayPlan.label}
                onChange={(e) =>
                  commitGymState(
                    updateSplitDay(gymState, selectedSlot.weekday, {
                      isRest: false,
                      label: e.target.value,
                    })
                  )
                }
                placeholder="Workout label (e.g., Push, Legs, Cardio)"
                aria-label={`${selectedSlot.shortDay} workout label`}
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
                        'min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer',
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
          )}

          <div className="pt-2.5 border-t border-rule flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-ink-muted">Log status</span>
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
                      'min-h-[36px] px-3 rounded-lg border text-xs font-medium transition-[transform,colors] active:scale-[0.97] cursor-pointer',
                      active
                        ? opt.id === 'done'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : opt.id === 'missed'
                          ? 'bg-slate-600 text-white border-slate-600'
                          : 'bg-accent text-accent-ink border-accent'
                        : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </RoomCard>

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
              className="overflow-hidden space-y-4"
            >
              <SpotlightCard className="p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <Input
                    value={quickLogTitle}
                    onChange={(e) => setQuickLogTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void handleAddQuickLog()}
                    placeholder="Quick training log (e.g., Push PR — 90kg bench)…"
                    className="flex-1"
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

              <SpotlightCard className="p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-3 gap-3 pb-4 border-b border-rule">
                  <div>
                    <p className="font-mono text-[10px] uppercase text-ink-muted">Total logs</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                      {gymLogs.length}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase text-ink-muted">Past 7 days</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                      {gymLogsThisWeek}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase text-ink-muted">Streak</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink tabular-nums">
                      {adherence.consistencyStreak}d
                    </p>
                  </div>
                </div>

                {gymLogs.length === 0 ? (
                  <p className="text-xs text-ink-muted py-3 text-center">
                    No saved workout logs yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {gymLogs.map((log) => (
                      <div
                        key={log.id}
                        className={cn(
                          'rounded-xl border border-rule bg-canvas p-4 flex items-start justify-between gap-3',
                          focusedRecordId === log.id && 'ring-2 ring-accent'
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] uppercase text-ink-muted">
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
                          <p className="font-mono text-[10px] uppercase text-ink-muted">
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
