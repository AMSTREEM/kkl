import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Plus, Sparkles, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import { getWeekDaysIso, isModuleEnabled, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  buildWeeklyPlannerItems,
  formatWeekRangeLabel,
  PlannerItem,
  PlannerOverrides,
  PlannerPeriod,
  readPlannerOverrides,
  shiftWeekAnchor,
  summarizeWeekLoad,
  writePlannerOverrides,
} from '../utils/weeklyPlanner';
import { dispatchShockwaveFromElement } from './SpatialPhysicsEngine';

interface CommandCenterSchedulePanelProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  timeFormat?: '12h' | '24h';
  weekStartsOn?: 'mon' | 'sun';
  selectedDate?: string;
  onSelectDate?: (iso: string) => void;
  onNavigate?: (view: WorkspaceView) => void;
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
}

const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

const PERIOD_SORT_ORDER: Record<PlannerPeriod, number> = {
  'all-day': 0,
  morning: 1,
  afternoon: 2,
  evening: 3,
};

function itemAccentColor(item: PlannerItem): string {
  if (item.scheduleCategory === 'focus') return 'var(--accent-primary)';
  if (item.scheduleCategory === 'appointment') return 'var(--entity-agency)';
  if (item.kind === 'exam') return 'var(--semantic-danger)';
  if (item.scheduleCategory === 'event') return 'var(--entity-student)';
  if (item.domain === 'agency') return 'var(--entity-agency)';
  if (item.domain === 'student') return 'var(--entity-student)';
  return 'var(--entity-life)';
}

function itemCategoryLabel(item: PlannerItem): string {
  switch (item.scheduleCategory) {
    case 'event':
      return item.kind === 'exam' ? 'EXAM' : item.kind === 'project' ? 'MILESTONE' : 'EVENT';
    case 'appointment':
      return item.kind === 'gym' ? 'TRAINING' : 'APPT';
    case 'focus':
      return 'PLASMA';
    default:
      return 'ORB';
  }
}

function formatItemTime(item: PlannerItem, timeFormat: '12h' | '24h'): string {
  if (item.period === 'all-day') return 'ANYTIME';
  if (typeof item.startMinutes !== 'number') {
    const periodLabel =
      item.period === 'morning' ? 'AM' : item.period === 'afternoon' ? 'PM' : 'EVE';
    return item.durationMin > 0 ? `${periodLabel} · ${item.durationMin}m` : periodLabel;
  }
  const formatClock = (minutes: number) => {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    if (timeFormat === '24h') {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
  };
  return item.durationMin > 0
    ? `${formatClock(item.startMinutes)} · ${item.durationMin}m`
    : formatClock(item.startMinutes);
}

export const CommandCenterSchedulePanel: React.FC<CommandCenterSchedulePanelProps> = ({
  data,
  enabledModules,
  storageScope = null,
  timeFormat = '12h',
  weekStartsOn = 'mon',
  selectedDate,
  onSelectDate,
  onNavigate,
  onToggleTask,
  onRescheduleTask,
  onAddTask,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [composerDate, setComposerDate] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDomain, setDraftDomain] = useState<DomainType>('life');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [overridesState, setOverridesState] = useState(() => ({
    scope: storageScope,
    value: readPlannerOverrides(storageScope),
  }));

  const overrides = useMemo(
    () =>
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope),
    [overridesState, storageScope],
  );

  const commitOverrides = (updater: (previous: PlannerOverrides) => PlannerOverrides) => {
    const base =
      overridesState.scope === storageScope
        ? overridesState.value
        : readPlannerOverrides(storageScope);
    const next = updater(base);
    writePlannerOverrides(storageScope, next);
    setOverridesState({ scope: storageScope, value: next });
  };

  const academicsEnabled = isModuleEnabled(enabledModules, 'academics');
  const agencyEnabled = isModuleEnabled(enabledModules, 'agency');

  const weekDays = useMemo(
    () => getWeekDaysIso(weekAnchor, weekStartsOn),
    [weekAnchor, weekStartsOn],
  );
  const items = useMemo(
    () => buildWeeklyPlannerItems({ data, weekDays, enabledModules, overrides }),
    [data, weekDays, enabledModules, overrides],
  );
  const summaries = useMemo(() => summarizeWeekLoad(weekDays, items), [weekDays, items]);
  const rangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);

  const activeGoals = useMemo(
    () =>
      data.projects
        .filter((project) => {
          if (project.status === 'completed') return false;
          if (project.domain === 'student' && !academicsEnabled) return false;
          if (project.domain === 'agency' && !agencyEnabled) return false;
          return true;
        })
        .slice()
        .sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'))
        .slice(0, 3),
    [data.projects, academicsEnabled, agencyEnabled],
  );

  const totalDone = items.filter((item) => item.completed).length;
  const totalOpen = items.length - totalDone;
  const committedHours =
    Math.round((items.reduce((sum, item) => sum + Math.max(0, item.durationMin), 0) / 60) * 10) / 10;

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item] as const)), [items]);

  const effectiveDraftDomain: DomainType =
    draftDomain === 'student' && !academicsEnabled
      ? 'life'
      : draftDomain === 'agency' && !agencyEnabled
        ? 'life'
        : draftDomain;

  const addTaskForDay = (date: string) => {
    const title = draftTitle.trim();
    if (!title) return;
    onAddTask({
      id: makeSafeId('task'),
      title,
      domain: effectiveDraftDomain,
      status: 'todo',
      priority: 'normal',
      dueDate: date,
      areaId: AREA_BY_DOMAIN[effectiveDraftDomain],
      isExam: false,
    });
    setDraftTitle('');
    setComposerDate(null);
  };

  const rescheduleItem = (item: PlannerItem, date: string) => {
    if (!item.canReschedule) return;
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId && item.date !== date) {
      onRescheduleTask(item.sourceId, date);
    }

    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) =>
          block.id === item.sourceId ? { ...block, date } : block,
        ),
      }));
      return;
    }

    commitOverrides((previous) => ({
      ...previous,
      slots: {
        ...previous.slots,
        [item.id]: {
          ...previous.slots[item.id],
          period: item.period,
          startMinutes: item.startMinutes,
          durationMin: item.durationMin,
        },
      },
    }));
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>, date: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggedItemId;
    const item = id ? itemById.get(id) : undefined;
    if (item) {
      rescheduleItem(item, date);
      dispatchShockwaveFromElement(event.currentTarget, { tone: 'accent', count: 10 });
    }
    setDraggedItemId(null);
    setDragOverDateIso(null);
  };

  const handleToggle = (item: PlannerItem, el: HTMLElement | null) => {
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId) {
      onToggleTask(item.sourceId);
      if (!item.completed) {
        dispatchShockwaveFromElement(el, { tone: 'success', count: 12 });
      }
      return;
    }
    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) =>
          block.id === item.sourceId ? { ...block, done: !block.done } : block,
        ),
      }));
      if (!item.completed) {
        dispatchShockwaveFromElement(el, { tone: 'accent', count: 12 });
      }
    }
  };

  // Laser beam vertical offset across 06:00 -> 23:00
  const beamRatio = Math.max(0, Math.min(1, (nowMinutes - 6 * 60) / (17 * 60)));

  return (
    <section className="w-full min-w-0 space-y-4 pt-2" aria-label="7-Day Horizon Stream">
      {/* Floating Translucent Stream HUD */}
      <header className="flex flex-col gap-3 rounded-2xl bg-[rgba(12,12,18,0.52)] px-4 py-3 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.06)] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3.5">
          <div className="inline-flex items-center rounded-full bg-[rgba(255,248,238,0.05)] p-0.5">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, -1))}
              className="grid h-7 w-7 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor(todayIso)}
              className="h-7 rounded-full px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, 1))}
              className="grid h-7 w-7 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowRight size={13} />
            </button>
          </div>

          <div>
            <p className="font-mono text-[13px] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
              7-Day Horizon · {rangeLabel}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Drag orbs across horizon streams to shift execution dates
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {activeGoals.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
              {activeGoals.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => onNavigate?.('projects')}
                  className="inline-flex max-w-[170px] items-center gap-1 rounded-full bg-[rgba(255,248,238,0.04)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[rgba(255,248,238,0.09)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <span className="truncate">{goal.title}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" />
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-5 font-mono text-[11px] tabular-nums">
            <span className="text-[var(--text-muted)]">
              OPEN <strong className="ml-1 text-[var(--text-primary)]">{totalOpen}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              DONE <strong className="ml-1 text-[var(--semantic-success)]">{totalDone}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              LOAD <strong className="ml-1 text-[var(--accent-primary)]">{committedHours}h</strong>
            </span>
          </div>
        </div>
      </header>

      {/* Borderless 7-Day Horizon Streams */}
      <div className="overflow-x-auto overscroll-x-contain pb-2">
        <div className="grid min-w-[1040px] grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayItems = items
              .filter((item) => item.date === day.iso)
              .slice()
              .sort((a, b) => {
                if (a.period !== b.period) {
                  return PERIOD_SORT_ORDER[a.period] - PERIOD_SORT_ORDER[b.period];
                }
                if (a.startMinutes !== undefined && b.startMinutes !== undefined) {
                  return a.startMinutes - b.startMinutes;
                }
                if (a.startMinutes !== undefined) return -1;
                if (b.startMinutes !== undefined) return 1;
                if (a.completed !== b.completed) return a.completed ? 1 : -1;
                return a.title.localeCompare(b.title);
              });

            const summary = summaries.find((entry) => entry.iso === day.iso);
            const isToday = day.iso === todayIso;
            const isSelected = selectedDate === day.iso;
            const isDragTarget = dragOverDateIso === day.iso && Boolean(draggedItemId);
            const dayOpen = dayItems.filter((item) => !item.completed).length;
            const dayDone = dayItems.length - dayOpen;
            const hoursForDay = summary?.committedMinutes
              ? Math.round((summary.committedMinutes / 60) * 10) / 10
              : 0;

            return (
              <article
                key={day.iso}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (draggedItemId && dragOverDateIso !== day.iso) {
                    setDragOverDateIso(day.iso);
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                    setDragOverDateIso((prev) => (prev === day.iso ? null : prev));
                  }
                }}
                onDrop={(event) => handleDrop(event, day.iso)}
                className={`group/day relative flex min-h-[340px] min-w-0 flex-col rounded-2xl px-2.5 py-3 transition-all ${
                  isDragTarget
                    ? 'bg-[rgba(200,155,110,0.12)] shadow-[0_0_40px_rgba(200,155,110,0.2)]'
                    : isToday
                      ? 'bg-[rgba(18,18,26,0.56)] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(200,155,110,0.28)]'
                      : isSelected
                        ? 'bg-[rgba(14,14,20,0.48)] backdrop-blur-lg'
                        : 'bg-[rgba(10,10,15,0.28)] hover:bg-[rgba(14,14,20,0.45)]'
                }`}
              >
                {/* Live Laser Time Beam on Today */}
                {isToday && (
                  <div
                    aria-hidden="true"
                    style={{ top: `${Math.round(14 + beamRatio * 74)}%` }}
                    className="pointer-events-none absolute inset-x-1 z-0 flex items-center"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]" />
                    <span className="h-px flex-1 bg-gradient-to-r from-[var(--accent-primary)]/70 via-[var(--accent-primary)]/25 to-transparent" />
                  </div>
                )}

                {/* Day Header */}
                <button
                  type="button"
                  onClick={() => onSelectDate?.(day.iso)}
                  className="relative z-10 flex items-start justify-between gap-2 px-1 pb-2.5 text-left cursor-pointer"
                >
                  <div>
                    <span
                      className={`block font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] ${
                        isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'
                      }`}
                    >
                      {day.label}
                    </span>
                    <span className="mt-0.5 block font-mono text-[22px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--text-primary)]">
                      {day.dayNum}
                    </span>
                  </div>
                  <div className="text-right font-mono text-[9.5px] tabular-nums">
                    {isToday && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(200,155,110,0.16)] px-2 py-0.5 text-[var(--accent-primary)]">
                        LIVE
                      </span>
                    )}
                    {hoursForDay > 0 && !isToday && (
                      <span className="text-[var(--text-faint)]">{hoursForDay}h</span>
                    )}
                    <p className="mt-1 text-[var(--text-muted)]">
                      {dayOpen}·{dayDone}
                    </p>
                  </div>
                </button>

                {/* Stream Nodes */}
                <div className="relative z-10 flex-1 space-y-2">
                  {dayItems.length > 0 ? (
                    dayItems.map((item) => {
                      const accent = itemAccentColor(item);
                      const timeText = formatItemTime(item, timeFormat);
                      const catLabel = itemCategoryLabel(item);
                      return (
                        <motion.div
                          key={item.id}
                          layout
                          draggable={item.canReschedule}
                          onDragStart={
                            item.canReschedule
                              ? (event) => {
                                  const dragEvent = event as unknown as React.DragEvent<HTMLDivElement>;
                                  setDraggedItemId(item.id);
                                  dragEvent.dataTransfer?.setData('text/plain', item.id);
                                }
                              : undefined
                          }
                          onDragEnd={() => {
                            setDraggedItemId(null);
                            setDragOverDateIso(null);
                          }}
                          className={`group/item relative rounded-xl bg-[rgba(18,18,26,0.68)] px-2.5 py-2 backdrop-blur-md transition-all hover:bg-[rgba(26,26,38,0.82)] ${
                            item.canReschedule ? 'cursor-grab active:cursor-grabbing' : ''
                          } ${item.completed ? 'opacity-45' : ''} ${
                            draggedItemId === item.id ? 'opacity-30 scale-95' : ''
                          }`}
                          style={{
                            boxShadow: `inset 2px 0 0 ${accent}, 0 6px 16px -8px rgba(0,0,0,0.65)`,
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.12em]"
                              style={{ color: accent }}
                            >
                              {catLabel}
                            </span>
                            {item.canToggle && (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={item.completed}
                                aria-label={
                                  item.completed
                                    ? `Mark ${item.title} incomplete`
                                    : `Mark ${item.title} complete`
                                }
                                onClick={(event) => handleToggle(item, event.currentTarget)}
                                className={`grid h-4 w-4 shrink-0 place-items-center rounded-full transition-all cursor-pointer ${
                                  item.completed
                                    ? 'bg-[var(--semantic-success)] text-[var(--text-on-accent)]'
                                    : 'bg-[rgba(255,248,238,0.08)] text-transparent hover:bg-[rgba(200,155,110,0.28)]'
                                }`}
                              >
                                <Check size={9} strokeWidth={2.5} />
                              </button>
                            )}
                          </div>
                          <p
                            className={`mt-1 break-words text-[12px] font-medium leading-snug text-[var(--text-primary)] ${
                              item.completed ? 'line-through text-[var(--text-muted)]' : ''
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.06em] tabular-nums text-[var(--text-faint)]">
                            {timeText}
                          </p>
                        </motion.div>
                      );
                    })
                  ) : (
                    <div className="py-10 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-faint)]/60">
                      Open trajectory
                    </div>
                  )}
                </div>

                {/* Inline Stream Spawner */}
                <div className="relative z-10 mt-3 pt-1">
                  {composerDate === day.iso ? (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        addTaskForDay(day.iso);
                      }}
                      className="space-y-2 rounded-xl bg-[rgba(10,10,16,0.9)] p-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.08)]"
                    >
                      <input
                        autoFocus
                        value={draftTitle}
                        onChange={(event) => setDraftTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            setComposerDate(null);
                            setDraftTitle('');
                          }
                        }}
                        placeholder="Spawn orb..."
                        aria-label={`New task for ${day.label}`}
                        className="w-full bg-transparent py-1 text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <select
                          aria-label={`Domain for ${day.label} task`}
                          value={effectiveDraftDomain}
                          onChange={(event) => setDraftDomain(event.target.value as DomainType)}
                          className="bg-transparent font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-muted)] outline-none cursor-pointer"
                        >
                          <option value="life" className="bg-[#101014]">
                            Personal
                          </option>
                          {academicsEnabled && (
                            <option value="student" className="bg-[#101014]">
                              Study
                            </option>
                          )}
                          {agencyEnabled && (
                            <option value="agency" className="bg-[#101014]">
                              Agency
                            </option>
                          )}
                        </select>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setComposerDate(null);
                              setDraftTitle('');
                            }}
                            aria-label="Cancel new task"
                            className="grid h-6 w-6 place-items-center rounded-full text-[var(--text-faint)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                          <button
                            type="submit"
                            disabled={!draftTitle.trim()}
                            aria-label="Save task"
                            className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--accent-primary)] px-2.5 font-mono text-[9.5px] font-semibold uppercase text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
                          >
                            <Check size={10} /> Add
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setComposerDate(day.iso);
                        setDraftTitle('');
                      }}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-full py-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)] opacity-0 group-hover/day:opacity-100 group-focus-within/day:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-[rgba(255,248,238,0.06)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
                    >
                      <Plus size={11} /> Add orb
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
