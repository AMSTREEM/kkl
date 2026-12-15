import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import {
  DomainType,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
} from '../types/os';
import { makeSafeId, toLocalIsoDate, getWeekDaysIso } from '../utils/osLogic';
import {
  buildWeeklyPlannerItems,
  createFocusBlock,
  formatWeekRangeLabel,
  PlannerItem,
  PlannerOverrides,
  readPlannerOverrides,
  shiftWeekAnchor,
  summarizeWeekLoad,
  writePlannerOverrides,
} from '../utils/weeklyPlanner';
import {
  formatHourAxisLabel,
  formatTimeRangeCompact,
  HOUR_HEIGHT_PX,
  layoutDaySchedule,
  periodFromStartMinutes,
  snapMinutesToGrid,
  TIMELINE_START_MINUTES,
  TIMELINE_TOTAL_HOURS,
} from '../utils/weeklyScheduleGrid';

interface CommandCenterSchedulePanelProps {
  data: WorkspaceData;
  enabledModules: OptionalModuleId[];
  storageScope?: string | null;
  timeFormat?: '12h' | '24h';
  weekStartsOn?: 'mon' | 'sun';
  onToggleTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, nextDueDate: string) => void;
  onAddTask: (task: TaskItem) => void;
}

const HOURS = Array.from({ length: TIMELINE_TOTAL_HOURS + 1 }, (_, index) => index);
const AREA_BY_DOMAIN: Record<DomainType, string> = {
  life: 'personal_dev',
  student: 'studies',
  agency: 'business_agency',
};

function itemKindLabel(item: PlannerItem): string {
  switch (item.scheduleCategory) {
    case 'event': return 'EVENT';
    case 'appointment': return 'APPOINTMENT';
    case 'focus': return 'FOCUS';
    default: return 'TASK';
  }
}

function itemTone(item: PlannerItem): string {
  switch (item.scheduleCategory) {
    case 'event': return 'border-l-[var(--entity-student)]';
    case 'appointment': return 'border-l-[var(--entity-agency)]';
    case 'focus': return 'border-l-[var(--accent-primary)]';
    default: return 'border-l-[var(--text-muted)]';
  }
}

export const CommandCenterSchedulePanel: React.FC<CommandCenterSchedulePanelProps> = ({
  data,
  enabledModules,
  storageScope = null,
  timeFormat = '12h',
  weekStartsOn = 'mon',
  onToggleTask,
  onRescheduleTask,
  onAddTask,
}) => {
  const todayIso = toLocalIsoDate();
  const [weekAnchor, setWeekAnchor] = useState(todayIso);
  const [composerDate, setComposerDate] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [overridesState, setOverridesState] = useState(() => ({
    scope: storageScope,
    value: readPlannerOverrides(storageScope),
  }));

  const overrides = useMemo(
    () => overridesState.scope === storageScope
      ? overridesState.value
      : readPlannerOverrides(storageScope),
    [overridesState, storageScope],
  );

  const commitOverrides = (updater: (previous: PlannerOverrides) => PlannerOverrides) => {
    const base = overridesState.scope === storageScope
      ? overridesState.value
      : readPlannerOverrides(storageScope);
    const next = updater(base);
    writePlannerOverrides(storageScope, next);
    setOverridesState({ scope: storageScope, value: next });
  };

  const weekDays = useMemo(() => getWeekDaysIso(weekAnchor, weekStartsOn), [weekAnchor, weekStartsOn]);
  const items = useMemo(
    () => buildWeeklyPlannerItems({ data, weekDays, enabledModules, overrides }),
    [data, weekDays, enabledModules, overrides],
  );
  const summaries = useMemo(() => summarizeWeekLoad(weekDays, items), [weekDays, items]);
  const rangeLabel = useMemo(() => formatWeekRangeLabel(weekDays), [weekDays]);
  const totalDone = items.filter((item) => item.completed).length;
  const totalOpen = items.length - totalDone;
  const committedMinutes = items.reduce((sum, item) => sum + Math.max(0, item.durationMin), 0);
  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const addTaskForDay = (date: string) => {
    const title = draftTitle.trim();
    if (!title) return;
    onAddTask({
      id: makeSafeId('task'),
      title,
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate: date,
      areaId: AREA_BY_DOMAIN.life,
      isExam: false,
    });
    setDraftTitle('');
    setComposerDate(null);
  };

  const rescheduleItem = (item: PlannerItem, date: string, startMinutes?: number) => {
    const isAllDay = typeof startMinutes !== 'number';
    const snapped = isAllDay ? undefined : snapMinutesToGrid(startMinutes);
    const period = isAllDay ? 'all-day' : periodFromStartMinutes(snapped as number);
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId && item.date !== date) {
      onRescheduleTask(item.sourceId, date);
    }

    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) => block.id === item.sourceId
          ? {
              ...block,
              date,
              period: isAllDay ? 'morning' : period as Exclude<PlannerPeriod, 'all-day'>,
              startMinutes: snapped,
              isAllDay,
            }
          : block),
      }));
      return;
    }

    commitOverrides((previous) => ({
      ...previous,
      slots: {
        ...previous.slots,
        [item.id]: {
          ...previous.slots[item.id],
          period,
          startMinutes: snapped,
          durationMin: isAllDay ? 0 : Math.max(15, item.durationMin || 30),
        },
      },
    }));
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>, date: string, startMinutes?: number) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggedItemId;
    const item = id ? itemById.get(id) : undefined;
    if (item) rescheduleItem(item, date, startMinutes);
    setDraggedItemId(null);
  };

  const handleToggle = (item: PlannerItem) => {
    if ((item.kind === 'task' || item.kind === 'exam') && item.sourceId) {
      onToggleTask(item.sourceId);
      return;
    }
    if (item.kind === 'focus' && item.sourceId) {
      commitOverrides((previous) => ({
        ...previous,
        focusBlocks: previous.focusBlocks.map((block) => block.id === item.sourceId
          ? { ...block, done: !block.done }
          : block),
      }));
    }
  };

  return (
    <section className="w-full min-w-0 space-y-5" aria-label="Weekly schedule">
      <header className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--border-subtle)] py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous week" onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, -1))} className="grid h-8 w-8 place-items-center border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]">
              <ArrowLeft size={15} />
            </button>
            <button type="button" onClick={() => setWeekAnchor(todayIso)} className="h-8 border border-[var(--border-subtle)] px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]">
              Today
            </button>
            <button type="button" aria-label="Next week" onClick={() => setWeekAnchor((date) => shiftWeekAnchor(date, 1))} className="grid h-8 w-8 place-items-center border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]">
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">{rangeLabel}</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-faint)]">Weekly schedule</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          <span><strong className="font-semibold text-[var(--text-primary)]">{totalOpen}</strong> open</span>
          <span><strong className="font-semibold text-[var(--text-primary)]">{totalDone}</strong> done</span>
          <span><strong className="font-semibold text-[var(--text-primary)]">{Math.round(committedMinutes / 60)}h</strong> committed</span>
        </div>
      </header>

      <div className="overflow-x-auto overscroll-x-contain pb-2">
        <div className="grid min-w-[1260px] grid-cols-7 border-l border-t border-[var(--border-subtle)]">
          {weekDays.map((day) => {
            const dayItems = items.filter((item) => item.date === day.iso);
            const summary = summaries.find((entry) => entry.iso === day.iso);
            const isToday = day.iso === todayIso;
            const layout = layoutDaySchedule(dayItems, HOUR_HEIGHT_PX);
            const dayOpen = dayItems.filter((item) => !item.completed).length;
            const dayDone = dayItems.length - dayOpen;

            return (
              <article key={day.iso} className="min-w-0 border-r border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className={`relative min-h-[112px] border-b border-[var(--border-subtle)] px-3 pb-3 pt-4 ${isToday ? 'bg-[var(--bg-hover)]' : ''}`}>
                  {isToday && <span className="absolute inset-x-0 top-0 h-[2px] bg-[var(--accent-primary)]" />}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className={`text-[10px] font-semibold tracking-[0.18em] ${isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'}`}>{day.label.toUpperCase()}</p>
                      <p className="mt-1 font-mono text-[30px] font-semibold leading-none tracking-[-0.06em] tabular-nums text-[var(--text-primary)]">{day.dayNum}</p>
                    </div>
                    <span className="pt-1 font-mono text-[9px] tabular-nums text-[var(--text-faint)]">{dayOpen} · {dayDone}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 text-[9px] uppercase tracking-[0.1em] text-[var(--text-faint)]">
                    <span>{dayOpen} open · {dayDone} done</span>
                    <span>{summary?.committedMinutes ? `${Math.round(summary.committedMinutes / 60 * 10) / 10}h` : '—'}</span>
                  </div>
                  <div className="mt-2">
                    {composerDate === day.iso ? (
                      <form onSubmit={(event) => { event.preventDefault(); addTaskForDay(day.iso); }} className="flex items-center gap-1">
                        <input autoFocus value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder="Task title" aria-label={`New task for ${day.label}`} className="min-w-0 flex-1 border-b border-[var(--border-strong)] bg-transparent py-1 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]" />
                        <button type="submit" aria-label="Save task" className="grid h-6 w-6 place-items-center text-[var(--accent-primary)] hover:text-[var(--text-primary)]"><Check size={13} /></button>
                      </form>
                    ) : (
                      <button type="button" onClick={() => { setComposerDate(day.iso); setDraftTitle(''); }} className="inline-flex items-center gap-1 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">
                        <Plus size={12} /> Add
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className="border-b border-[var(--border-subtle)] px-3 py-3"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => handleDrop(event, day.iso)}
                >
                  <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--text-faint)]">All-day priorities</p>
                  {layout.allDayItems.length > 0 ? (
                    <div className="space-y-1.5">
                      {layout.allDayItems.map((item) => (
                        <div key={item.id} draggable onDragStart={(event) => { setDraggedItemId(item.id); event.dataTransfer.setData('text/plain', item.id); }} className={`group border border-[var(--border-subtle)] border-l-2 px-2 py-2 transition-colors hover:border-[var(--border-strong)] ${itemTone(item)} ${item.completed ? 'opacity-50' : ''}`}>
                          <button type="button" onClick={() => handleToggle(item)} className="w-full text-left">
                            <span className="block text-[8px] font-semibold tracking-[0.13em] text-[var(--text-faint)]">{itemKindLabel(item)}</span>
                            <span className={`mt-1 block break-words text-[11px] font-medium leading-snug text-[var(--text-primary)] ${item.completed ? 'line-through' : ''}`}>{item.title}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-1 text-[10px] text-[var(--text-faint)]">No all-day priorities</p>
                  )}
                </div>

                <div className="relative" style={{ height: TIMELINE_TOTAL_HOURS * HOUR_HEIGHT_PX }}>
                  {HOURS.map((hour) => {
                    const top = hour * HOUR_HEIGHT_PX;
                    return (
                      <div key={hour} className="absolute inset-x-0 border-t border-[var(--border-subtle)]" style={{ top }}>
                        <span className="absolute left-2 top-1 z-10 font-mono text-[8px] tabular-nums text-[var(--text-faint)]">{formatHourAxisLabel(6 + hour, timeFormat)}</span>
                      </div>
                    );
                  })}

                  {layout.freeWindows.map((window, index) => (
                    <div key={`free-${index}`} className="pointer-events-none absolute inset-x-2 border-y border-dashed border-[var(--border-subtle)]/70" style={{ top: window.topPx, height: Math.max(20, window.heightPx) }}>
                      <span className="absolute right-1 top-1 text-[8px] uppercase tracking-[0.12em] text-[var(--text-faint)]">Open · {Math.round(window.durationMin / 60 * 10) / 10}h</span>
                    </div>
                  ))}

                  {HOURS.slice(0, -1).map((hour) => (
                    <div key={`drop-${hour}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, day.iso, TIMELINE_START_MINUTES + hour * 60)} className="absolute inset-x-0 z-0" style={{ top: hour * HOUR_HEIGHT_PX, height: HOUR_HEIGHT_PX }} />
                  ))}

                  {layout.timedItems.map((position) => {
                    const { item } = position;
                    return (
                      <div key={item.id} draggable onDragStart={(event) => { setDraggedItemId(item.id); event.dataTransfer.setData('text/plain', item.id); }} onDragEnd={() => setDraggedItemId(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, day.iso, position.startMinutes)} className={`absolute z-10 overflow-hidden border border-[var(--border-subtle)] border-l-2 bg-[var(--bg-elevated)]/95 px-2 py-1.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] ${itemTone(item)} ${item.completed ? 'opacity-50' : ''} ${draggedItemId === item.id ? 'opacity-40' : ''}`} style={{ top: position.topPx + 2, height: Math.max(28, position.heightPx - 4), left: `calc(${position.leftPct}% + 3px)`, width: `calc(${position.widthPct}% - 6px)` }}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[8px] font-semibold tracking-[0.12em] text-[var(--text-faint)]">{itemKindLabel(item)}</span>
                          {item.canToggle && item.kind !== 'task' && item.kind !== 'exam' && <button type="button" aria-label={item.completed ? 'Mark incomplete' : 'Mark complete'} onClick={(event) => { event.stopPropagation(); handleToggle(item); }} className="grid h-4 w-4 shrink-0 place-items-center text-[var(--text-muted)] hover:text-[var(--text-primary)]">{item.completed ? <Check size={10} /> : <span className="h-2 w-2 rounded-full border border-current" />}</button>}
                          {(item.kind === 'task' || item.kind === 'exam') && <button type="button" aria-label={item.completed ? 'Mark incomplete' : 'Mark complete'} onClick={(event) => { event.stopPropagation(); handleToggle(item); }} className="grid h-4 w-4 shrink-0 place-items-center text-[var(--text-muted)] hover:text-[var(--text-primary)]">{item.completed ? <Check size={10} /> : <span className="h-2 w-2 rounded-full border border-current" />}</button>}
                        </div>
                        <p className={`mt-1 break-words text-[10px] font-medium leading-snug text-[var(--text-primary)] ${item.completed ? 'line-through' : ''}`}>{item.title}</p>
                        <p className="mt-1 truncate font-mono text-[8px] tabular-nums text-[var(--text-faint)]">{formatTimeRangeCompact(position.startMinutes, item.durationMin, timeFormat)}</p>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-[var(--text-faint)]">
        <p>Drag any block into another day or hour to reschedule it.</p>
        <div className="flex flex-wrap items-center gap-4 uppercase tracking-[0.12em]">
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 border-l-2 border-[var(--entity-student)]" /> Events</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 border-l-2 border-[var(--accent-primary)]" /> Focus</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 border-l-2 border-[var(--entity-agency)]" /> Appointments</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 border-l-2 border-[var(--text-muted)]" /> Tasks</span>
        </div>
      </div>
    </section>
  );
};
