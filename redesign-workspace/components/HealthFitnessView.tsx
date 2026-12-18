import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Plus,
  Save,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { HabitItem, ProjectOrGoal, TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { GymVolumeBalanceDiagram } from './VisualCharts';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
  PhysicsBodySeed,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

const AREA_ID = 'health_fitness';
const PLAN_TOPIC = 'Gym Programme';
const SESSION_TOPIC = 'Gym Session';
type GymDay = { day: number; title: string; focus: string; exercises: string[]; rest: boolean };
type GymPlan = { days: GymDay[]; updatedAt: string };
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORT_DAY_NAMES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const DEFAULT_PLAN: GymPlan = {
  updatedAt: '',
  days: DAY_NAMES.map((_, i) => ({
    day: i,
    title: i === 6 ? 'Rest & recover' : 'Workout',
    focus: i === 6 ? 'Recovery' : 'Strength',
    exercises: [],
    rest: i === 6,
  })),
};

const parseDate = (iso: string) => new Date(iso + 'T12:00:00');
const labelDate = (
  iso: string,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) => parseDate(iso).toLocaleDateString(undefined, options);
const monthKey = (iso: string) => iso.slice(0, 7);
const monthLabel = (iso: string) =>
  parseDate(iso.slice(0, 7) + '-01').toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
const parsePlan = (entry?: VaultEntry): GymPlan => {
  if (!entry) return DEFAULT_PLAN;
  try {
    const parsed = JSON.parse(entry.body) as GymPlan;
    if (Array.isArray(parsed.days) && parsed.days.length === 7) {
      return {
        ...parsed,
        days: parsed.days.map((d, i) => ({ ...DEFAULT_PLAN.days[i], ...d, day: i })),
      };
    }
  } catch {
    /* older notes are not programme data */
  }
  return DEFAULT_PLAN;
};
const isSession = (entry: VaultEntry) =>
  entry.kind === 'health' &&
  entry.areaId === AREA_ID &&
  entry.topic === SESSION_TOPIC &&
  entry.status !== 'archived';

interface Props {
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  entries: VaultEntry[];
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onToggleHabitDate: (id: string, date: string) => void;
  onAddHealthEntry: (entry: VaultEntry) => void;
  onUpdateHealthEntry: (id: string, patch: Partial<VaultEntry>) => void;
  onNavigate: (view: 'habits' | 'projects' | 'vault') => void;
}

export const HealthFitnessView: React.FC<Props> = ({
  projects,
  entries,
  onAddHealthEntry,
  onUpdateHealthEntry,
  onNavigate,
}) => {
  const today = useMemo(() => toLocalIsoDate(), []);
  const todayDayIndex = (parseDate(today).getDay() + 6) % 7;

  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(todayDayIndex);
  const [dayDrawerOpen, setDayDrawerOpen] = useState(false);
  const [progressDrawerOpen, setProgressDrawerOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [draftPlan, setDraftPlan] = useState<GymPlan>(DEFAULT_PLAN);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionSavedFlash, setSessionSavedFlash] = useState(false);
  const [quickExercise, setQuickExercise] = useState('');

  const planEntry = entries.find(
    (e) =>
      e.kind === 'health' &&
      e.areaId === AREA_ID &&
      e.topic === PLAN_TOPIC &&
      e.status !== 'archived',
  );
  const plan = useMemo(() => parsePlan(planEntry), [planEntry]);
  const sessions = useMemo(
    () => entries.filter(isSession).sort((a, b) => b.createdDate.localeCompare(a.createdDate)),
    [entries],
  );
  const activeGoals = projects.filter((p) => p.areaId === AREA_ID && p.status !== 'completed');
  const monthDate = new Date(
    parseDate(today).getFullYear(),
    parseDate(today).getMonth() + monthOffset,
    1,
    12,
  );
  const currentMonth =
    monthDate.getFullYear() + '-' + String(monthDate.getMonth() + 1).padStart(2, '0');
  const monthSessions = sessions.filter((s) => monthKey(s.createdDate) === currentMonth);
  const previousMonthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1, 12);
  const previousMonth =
    previousMonthDate.getFullYear() +
    '-' +
    String(previousMonthDate.getMonth() + 1).padStart(2, '0');
  const previousSessions = sessions.filter((s) => monthKey(s.createdDate) === previousMonth);
  const activeDays = new Set(monthSessions.map((s) => s.createdDate)).size;
  const previousActiveDays = new Set(previousSessions.map((s) => s.createdDate)).size;
  const monthPlanned =
    (plan.days.filter((d) => !d.rest).length *
      new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()) /
    7;
  const completion =
    monthPlanned > 0 ? Math.min(100, Math.round((activeDays / monthPlanned) * 100)) : 0;

  const recentMonths = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monthDate.getFullYear(), monthDate.getMonth() - 5 + i, 1, 12);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const records = sessions.filter((s) => monthKey(s.createdDate) === key);
    return {
      key,
      label: d.toLocaleDateString(undefined, { month: 'short' }),
      count: records.length,
    };
  });
  const maxMonthly = Math.max(1, ...recentMonths.map((m) => m.count));
  const selectedDay = plan.days[selectedDayIndex] ?? plan.days[0];
  const trainingDaysCount = plan.days.filter((d) => !d.rest).length;
  const restDaysCount = 7 - trainingDaysCount;
  const loggedToday = sessions.some((s) => s.createdDate === today);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 1080, height: 650 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 120) {
        setDims({ width: Math.round(r.width), height: Math.max(640, Math.round(r.height)) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(1, Math.max(0.65, dims.width / 820));
  const cx = dims.width / 2;
  const cy = dims.height / 2 + 10;

  const bodySeeds: PhysicsBodySeed[] = useMemo(() => {
    const r = 212 * scale;
    return plan.days.map((day, idx) => {
      const angle = -Math.PI / 2 + (idx / 7) * Math.PI * 2;
      return {
        id: `day-${day.day}`,
        anchorX: cx + Math.cos(angle) * r,
        anchorY: cy + Math.sin(angle) * (r * 0.84),
        radius: idx === todayDayIndex ? 44 : 36,
        orbitRadius: 6,
        orbitSpeed: 0.36 + (idx % 3) * 0.08,
        phase: idx * 0.9,
      };
    });
  }, [cx, cy, plan.days, scale, todayDayIndex]);

  const { positions, setPointer } = useSpatialPhysics({
    bodies: bodySeeds,
    width: dims.width,
    height: dims.height,
    attractCursor: true,
    magneticRadius: 155,
    magneticForce: 0.032,
  });

  const persistPlan = (nextPlan: GymPlan) => {
    const payload: VaultEntry = {
      id: planEntry?.id || makeSafeId('gym-plan'),
      kind: 'health',
      title: 'Weekly gym split',
      body: JSON.stringify(nextPlan),
      topic: PLAN_TOPIC,
      areaId: AREA_ID,
      favorite: true,
      status: 'active',
      createdDate: planEntry?.createdDate || today,
    };
    if (planEntry) onUpdateHealthEntry(planEntry.id, payload);
    else onAddHealthEntry(payload);
  };

  const handleQuickAddExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const label = quickExercise.trim();
    if (!label) return;
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === selectedDayIndex
          ? {
              ...d,
              rest: false,
              title:
                d.rest && (d.title === 'Rest & recover' || d.title === 'Rest day')
                  ? 'Workout'
                  : d.title,
              focus: d.rest && d.focus === 'Recovery' ? 'Strength' : d.focus,
              exercises: [...d.exercises, label],
            }
          : d,
      ),
    };
    persistPlan(next);
    setQuickExercise('');
  };

  const handleQuickRemoveExercise = (exerciseIndex: number) => {
    const next: GymPlan = {
      updatedAt: today,
      days: plan.days.map((d, i) =>
        i === selectedDayIndex
          ? { ...d, exercises: d.exercises.filter((_, idx) => idx !== exerciseIndex) }
          : d,
      ),
    };
    persistPlan(next);
  };

  const handleLogSession = (
    e?: React.FormEvent,
    sourceEl?: HTMLElement | null,
    dayOverride?: GymDay,
  ) => {
    e?.preventDefault();
    const targetDay = dayOverride ?? selectedDay;
    const resolvedTitle =
      sessionTitle.trim() ||
      (targetDay.rest ? 'Active recovery session' : `${targetDay.title} session`);
    onAddHealthEntry({
      id: makeSafeId('gym-session'),
      kind: 'health',
      title: resolvedTitle,
      body: sessionNotes.trim(),
      topic: SESSION_TOPIC,
      areaId: AREA_ID,
      favorite: false,
      status: 'active',
      createdDate: today,
    });
    setSessionTitle('');
    setSessionNotes('');
    setSessionSavedFlash(true);
    window.setTimeout(() => setSessionSavedFlash(false), 1800);
    if (sourceEl) {
      dispatchShockwaveFromElement(sourceEl, { tone: 'success', count: 18 });
    } else {
      dispatchShockwave({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        tone: 'success',
        count: 18,
      });
    }
  };

  const startEditing = () => {
    setDraftPlan({
      days: plan.days.map((d) => ({ ...d, exercises: [...d.exercises] })),
      updatedAt: plan.updatedAt,
    });
    setEditingPlan(true);
  };

  const updateDay = (index: number, patch: Partial<GymDay>) =>
    setDraftPlan((prev) => ({
      ...prev,
      days: prev.days.map((d, i) =>
        i === index ? { ...d, ...patch, rest: patch.rest ?? d.rest } : d,
      ),
    }));

  const savePlan = () => {
    persistPlan({ ...draftPlan, updatedAt: today });
    setEditingPlan(false);
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.3,
      tone: 'accent',
      count: 14,
    });
  };

  return (
    <div ref={stageRef} className="oryn-module oryn-module--gym">
      <SpatialViewportStage
        minHeight={650}
        enablePanZoom={false}
        ariaLabel="Pulsing Muscle-Split Constellation"
        topLeftHud={
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-[rgba(10,10,15,0.7)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--entity-health)]">
                10 / SOMATIC TELEMETRY
              </p>
              <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Muscle-Split Constellation
              </h1>
            </div>

            <div className="hidden md:flex items-center gap-5 rounded-2xl bg-[rgba(10,10,15,0.62)] px-4 py-2.5 backdrop-blur-xl font-mono text-[11px] tabular-nums">
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Sessions
                </span>
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {sessions.length}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  This Month
                </span>
                <span className="text-[13px] font-semibold text-[var(--entity-health)]">
                  {monthSessions.length}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Split
                </span>
                <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  {trainingDaysCount}T · {restDaysCount}R
                </span>
              </div>
            </div>
          </div>
        }
        topRightHud={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(12,12,18,0.76)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] backdrop-blur-xl hover:text-[var(--text-primary)] cursor-pointer"
            >
              Habits <ArrowRight size={12} />
            </button>
            <button
              type="button"
              onClick={() => setProgressDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(12,12,18,0.76)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] backdrop-blur-xl hover:text-[var(--text-primary)] cursor-pointer"
            >
              <BarChart3 size={12} /> Volume &amp; History
            </button>
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              <Settings2 size={12} /> Edit Split
            </button>
          </div>
        }
        bottomHud={
          <div className="rounded-full bg-[rgba(10,10,15,0.74)] px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] backdrop-blur-xl">
            Click any day node to inspect exercises · Tap central core to log today&apos;s session
          </div>
        }
      >
        {({ width, height }) => {
          const rcx = width / 2;
          const rcy = height / 2 + 10;

          return (
            <div
              className="relative h-full w-full"
              style={{ minHeight: height }}
              onPointerMove={(event) => {
                const r = event.currentTarget.getBoundingClientRect();
                setPointer(event.clientX - r.left, event.clientY - r.top, true);
              }}
              onPointerLeave={() => setPointer(rcx, rcy, false)}
            >
              {/* Constellation Filaments */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                <ellipse
                  cx={rcx}
                  cy={rcy}
                  rx={212 * scale}
                  ry={212 * scale * 0.84}
                  fill="none"
                  stroke="rgba(255,248,238,0.07)"
                  strokeDasharray="3 7"
                />

                {plan.days.map((day, idx) => {
                  const p1 = positions[`day-${day.day}`];
                  const p2 = positions[`day-${(idx + 1) % 7}`];
                  if (!p1) return null;
                  const isToday = idx === todayDayIndex;
                  const isSelected = idx === selectedDayIndex;
                  return (
                    <g key={`links-${day.day}`}>
                      <line
                        x1={rcx}
                        y1={rcy}
                        x2={p1.x}
                        y2={p1.y}
                        stroke={isToday || isSelected ? 'var(--entity-health)' : 'rgba(255,248,238,0.12)'}
                        strokeOpacity={isToday || isSelected ? 0.52 : 0.16}
                        strokeWidth={isToday || isSelected ? 1.8 : 1}
                      />
                      {p2 && (
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke="rgba(255,248,238,0.08)"
                          strokeWidth={1}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Central Somatic Core */}
              <motion.button
                type="button"
                data-spatial-interactive="true"
                onClick={(e) => {
                  handleLogSession(undefined, e.currentTarget, plan.days[todayDayIndex]);
                }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                style={{ left: rcx, top: rcy }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-40 w-40 flex-col items-center justify-center rounded-full px-4 text-center backdrop-blur-2xl cursor-pointer transition-all ${
                  loggedToday || sessionSavedFlash
                    ? 'bg-[radial-gradient(circle,rgba(110,196,144,0.22)_0%,rgba(12,16,14,0.9)_75%)] shadow-[0_0_54px_rgba(110,196,144,0.28),inset_0_1px_0_rgba(110,196,144,0.3)]'
                    : 'oryn-plasma-pulse bg-[radial-gradient(circle,rgba(200,155,110,0.2)_0%,rgba(14,12,16,0.9)_75%)] shadow-[0_0_54px_rgba(200,155,110,0.24),inset_0_1px_0_rgba(255,248,238,0.16)]'
                }`}
                title="Click to log today's training session"
              >
                <Dumbbell
                  size={18}
                  className={
                    loggedToday || sessionSavedFlash
                      ? 'text-[var(--semantic-success)]'
                      : 'text-[var(--entity-health)]'
                  }
                />
                <span className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {SHORT_DAY_NAMES[todayDayIndex]} · TODAY
                </span>
                <span className="mt-0.5 line-clamp-1 text-[13px] font-semibold text-[var(--text-primary)]">
                  {plan.days[todayDayIndex].rest ? 'Recovery' : plan.days[todayDayIndex].title}
                </span>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[rgba(255,248,238,0.08)] px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--accent-primary)]">
                  {sessionSavedFlash ? (
                    <>
                      <Check size={10} /> Logged
                    </>
                  ) : loggedToday ? (
                    <>
                      <Sparkles size={10} /> + Another
                    </>
                  ) : (
                    <>
                      <Plus size={10} /> Log Session
                    </>
                  )}
                </span>
              </motion.button>

              {/* 7-Day Split Nodes */}
              {plan.days.map((day, i) => {
                const pos = positions[`day-${day.day}`];
                if (!pos) return null;
                const isToday = i === todayDayIndex;
                const isSelected = i === selectedDayIndex;
                const nodeSize = isToday ? 104 : 90;

                return (
                  <motion.button
                    key={day.day}
                    type="button"
                    data-spatial-interactive="true"
                    onClick={() => {
                      setSelectedDayIndex(i);
                      setDayDrawerOpen(true);
                    }}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                    style={{
                      left: pos.x,
                      top: pos.y,
                      width: nodeSize,
                      height: nodeSize,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center rounded-full px-2.5 text-center backdrop-blur-xl cursor-pointer transition-shadow ${
                      isToday
                        ? 'z-20 oryn-plasma-pulse bg-[rgba(18,22,20,0.9)] shadow-[0_0_34px_rgba(110,196,144,0.3),inset_0_1px_0_rgba(110,196,144,0.35)]'
                        : isSelected
                          ? 'z-20 bg-[rgba(18,18,24,0.9)] shadow-[0_0_28px_rgba(200,155,110,0.28),inset_0_1px_0_rgba(255,248,238,0.2)]'
                          : day.rest
                            ? 'z-10 bg-[rgba(12,12,16,0.68)] opacity-75 shadow-[inset_0_1px_0_rgba(255,248,238,0.06)]'
                            : 'z-10 bg-[rgba(14,15,20,0.84)] shadow-[0_12px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,248,238,0.1)]'
                    }`}
                  >
                    <span
                      className={`font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
                        isToday ? 'text-[var(--semantic-success)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {SHORT_DAY_NAMES[i]}
                      {isToday ? ' · NOW' : ''}
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-[11.5px] font-semibold leading-tight text-[var(--text-primary)]">
                      {day.rest ? 'Rest' : day.title}
                    </span>
                    <span className="mt-1 font-mono text-[9px] tabular-nums text-[var(--text-faint)]">
                      {day.rest ? 'Recovery' : `${day.exercises.length} ex`}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          );
        }}
      </SpatialViewportStage>

      {/* Day & Quick Session Drawer */}
      <GlassHudDrawer
        open={dayDrawerOpen}
        onClose={() => setDayDrawerOpen(false)}
        badge={`${DAY_NAMES[selectedDayIndex]}${selectedDayIndex === todayDayIndex ? ' · TODAY' : ''}`}
        title={selectedDay.rest ? 'Rest & Recovery' : selectedDay.title}
        subtitle={`Focus: ${selectedDay.focus}`}
        headerActions={
          <button
            type="button"
            onClick={() => {
              setDayDrawerOpen(false);
              startEditing();
            }}
            className="rounded-full bg-[rgba(255,248,238,0.06)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Edit Split
          </button>
        }
      >
        <div className="space-y-3">
          <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Prescribed Movements
          </span>
          {selectedDay.exercises.length === 0 ? (
            <p className="rounded-xl bg-[rgba(255,248,238,0.03)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
              {selectedDay.rest
                ? 'Scheduled recovery day. Keep mobility, hydration, and light steps steady.'
                : 'No exercises recorded for this training day yet. Add one inline below.'}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {selectedDay.exercises.map((ex, idx) => (
                <li
                  key={idx}
                  className="group flex items-center justify-between gap-2 rounded-xl bg-[rgba(255,248,238,0.04)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate font-medium text-[var(--text-primary)]">{ex}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickRemoveExercise(idx)}
                    aria-label={`Remove ${ex}`}
                    className="p-1 text-[var(--text-faint)] hover:text-[var(--semantic-danger)] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleQuickAddExercise} className="flex gap-2">
            <input
              type="text"
              aria-label="Quick add exercise"
              value={quickExercise}
              onChange={(e) => setQuickExercise(e.target.value)}
              placeholder={`Add exercise to ${SHORT_DAY_NAMES[selectedDayIndex]}…`}
              className="ui-input flex-1 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-full bg-[rgba(255,248,238,0.1)] px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-primary)] cursor-pointer"
            >
              Add
            </button>
          </form>
        </div>

        <form
          onSubmit={(e) => handleLogSession(e)}
          className="space-y-3 rounded-2xl bg-[rgba(255,248,238,0.04)] p-4"
        >
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--entity-health)]">
              Log Training Session ({labelDate(today)})
            </p>
          </div>
          <input
            type="text"
            aria-label="Session title"
            value={sessionTitle}
            onChange={(e) => setSessionTitle(e.target.value)}
            placeholder={
              selectedDay.rest ? 'Active recovery / mobility' : `${selectedDay.title} session`
            }
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            aria-label="Session notes"
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="Top sets, PRs, RPE, or energy notes…"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-primary)] py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            {sessionSavedFlash ? (
              <>
                <Check size={13} /> Logged Today
              </>
            ) : (
              <>
                <Plus size={13} /> Log Session
              </>
            )}
          </button>
        </form>

        {activeGoals.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Active Health Goals
              </span>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="font-mono text-[10px] text-[var(--accent-primary)] cursor-pointer"
              >
                Solar View →
              </button>
            </div>
            {activeGoals.slice(0, 3).map((goal) => (
              <div
                key={goal.id}
                className="flex items-center justify-between rounded-xl bg-[rgba(255,248,238,0.03)] px-3 py-2 text-xs"
              >
                <span className="truncate text-[var(--text-primary)]">{goal.title}</span>
                <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                  {goal.dueDate}
                </span>
              </div>
            ))}
          </div>
        )}
      </GlassHudDrawer>

      {/* Progress & Volume Telemetry Drawer */}
      <GlassHudDrawer
        open={progressDrawerOpen}
        onClose={() => setProgressDrawerOpen(false)}
        badge="SOMATIC VOLUME"
        title="Monthly Rhythm & Sessions"
        subtitle="Recorded Gym Session history only."
        widthClassName="max-w-[560px]"
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonthOffset((v) => v - 1)}
            className="inline-flex items-center gap-1 rounded-full bg-[rgba(255,248,238,0.06)] px-3 py-1 font-mono text-[10.5px] text-[var(--text-secondary)] cursor-pointer"
          >
            <ChevronLeft size={13} /> Prev
          </button>
          <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
            {monthLabel(currentMonth + '-01')}
          </span>
          <button
            type="button"
            onClick={() => setMonthOffset((v) => v + 1)}
            disabled={monthOffset >= 0}
            className="inline-flex items-center gap-1 rounded-full bg-[rgba(255,248,238,0.06)] px-3 py-1 font-mono text-[10.5px] text-[var(--text-secondary)] disabled:opacity-35 cursor-pointer"
          >
            Next <ChevronRight size={13} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 font-mono text-center">
          <div className="rounded-xl bg-[rgba(255,248,238,0.04)] p-3">
            <span className="block text-[9.5px] uppercase text-[var(--text-muted)]">Month</span>
            <span className="mt-1 block text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {monthSessions.length}
            </span>
          </div>
          <div className="rounded-xl bg-[rgba(255,248,238,0.04)] p-3">
            <span className="block text-[9.5px] uppercase text-[var(--text-muted)]">Active Days</span>
            <span className="mt-1 block text-lg font-semibold tabular-nums text-[var(--entity-health)]">
              {activeDays}
            </span>
          </div>
          <div className="rounded-xl bg-[rgba(255,248,238,0.04)] p-3">
            <span className="block text-[9.5px] uppercase text-[var(--text-muted)]">Adherence</span>
            <span className="mt-1 block text-lg font-semibold tabular-nums text-[var(--accent-primary)]">
              {completion}%
            </span>
          </div>
        </div>

        <GymVolumeBalanceDiagram
          planDays={plan.days}
          sessions={sessions}
          selectedDayIndex={selectedDayIndex}
          onSelectDay={(idx) => {
            setSelectedDayIndex(idx);
            setProgressDrawerOpen(false);
            setDayDrawerOpen(true);
          }}
        />

        <div className="space-y-2 rounded-2xl bg-[rgba(255,248,238,0.03)] p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              6-Month Cadence
            </span>
            <span className="font-mono text-[10px] text-[var(--text-faint)]">
              vs {previousActiveDays}d prev
            </span>
          </div>
          <div className="grid h-28 grid-cols-6 items-end gap-2 pt-2">
            {recentMonths.map((m) => (
              <div key={m.key} className="flex h-full flex-col items-center justify-end gap-1">
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                  {m.count}
                </span>
                <div className="flex h-16 w-full items-end overflow-hidden rounded bg-[rgba(255,248,238,0.05)]">
                  <div
                    className="w-full rounded bg-[var(--entity-health)] transition-all"
                    style={{
                      height: `${m.count ? Math.max(10, (m.count / maxMonthly) * 100) : 4}%`,
                      opacity: m.count ? 0.9 : 0.25,
                    }}
                  />
                </div>
                <span className="font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                  {m.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Recent Sessions
            </span>
            <button
              type="button"
              onClick={() => onNavigate('vault')}
              className="font-mono text-[10px] text-[var(--accent-primary)] cursor-pointer"
            >
              View in Vault
            </button>
          </div>
          {sessions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No gym sessions recorded yet.</p>
          ) : (
            <div className="space-y-1.5">
              {sessions.slice(0, 8).map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-[rgba(255,248,238,0.03)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {s.title}
                    </p>
                    {s.body && (
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                        {s.body}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                    {labelDate(s.createdDate)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </GlassHudDrawer>

      {/* 7-Day Split Editor Drawer */}
      <GlassHudDrawer
        open={editingPlan}
        onClose={() => setEditingPlan(false)}
        badge="PROGRAMME ARCHITECTURE"
        title="Configure 7-Day Split"
        widthClassName="max-w-[560px]"
      >
        <div className="space-y-3">
          {draftPlan.days.map((day, i) => (
            <div
              key={i}
              className="space-y-2 rounded-2xl bg-[rgba(255,248,238,0.03)] p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {DAY_NAMES[i]}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={day.rest}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateDay(i, {
                        rest: checked,
                        title: checked
                          ? 'Rest & recover'
                          : day.title === 'Rest & recover' || day.title === 'Rest day'
                            ? 'Workout'
                            : day.title,
                        focus: checked
                          ? 'Recovery'
                          : day.focus === 'Recovery'
                            ? 'Strength'
                            : day.focus,
                      });
                    }}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>Rest day</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  disabled={day.rest}
                  value={day.title}
                  onChange={(e) => updateDay(i, { title: e.target.value })}
                  placeholder="Session name"
                  className="ui-input px-2.5 py-1.5 text-xs disabled:opacity-40"
                />
                <input
                  value={day.focus}
                  onChange={(e) => updateDay(i, { focus: e.target.value })}
                  placeholder="Focus (e.g. Hypertrophy)"
                  className="ui-input px-2.5 py-1.5 text-xs"
                />
              </div>
              <textarea
                disabled={day.rest}
                rows={2}
                value={day.exercises.join('\n')}
                onChange={(e) =>
                  updateDay(i, {
                    exercises: e.target.value
                      .split('\n')
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="Exercises (one per line)"
                className="ui-input w-full px-2.5 py-1.5 text-xs disabled:opacity-40"
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setEditingPlan(false)}
            className="rounded-full px-4 py-2 font-mono text-[11px] text-[var(--text-muted)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={savePlan}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-4 py-2 font-mono text-[11px] font-semibold text-[var(--text-on-accent)] cursor-pointer"
          >
            <Save size={12} /> Save Split
          </button>
        </div>
      </GlassHudDrawer>
    </div>
  );
};
