import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Moon, Pause, Play, Plus, Sun, Sunrise, ArrowUpRight } from 'lucide-react';
import { FormaMark } from './FormaMark';
import {
  LandingEnergyWindowId,
  LandingPullId,
} from '../lib/osLocalStore';
import {
  animateDraftingHairline,
  animateFolioSheetSettle,
  buildLandingBriefingPreview,
  COMPETITOR_CONTRAST_ROWS,
  LANDING_CHAPTER_META,
} from '../lib/landingChoreography';
import { cn } from '../lib/utils';

export type FolioAct = 0 | 1 | 2 | 3 | 4;
export type FolioLayerId = 'today' | 'rhythm' | 'later' | 'compare';

export interface FolioPullInfo {
  id: LandingPullId;
  label: string;
  shortLabel: string;
  payoffTitle: string;
}

export interface FolioEnergyInfo {
  id: LandingEnergyWindowId;
  label: string;
  clock: string;
  boundaries: string;
  subtitle: string;
  angleDeg: number;
  lampX: string;
  lampY: string;
  accentHexDark: string;
  accentHexLight: string;
}

export interface FolioTaskItem {
  id: string;
  text: string;
  done: boolean;
}

interface FolioPose {
  rotateX: number;
  rotateY: number;
  rotateZ: number;
  xDesktop: number;
  y: number;
  scaleDesktop: number;
  coverAngle: number;
  coverOpacity: number;
  claspShift: number;
  claspOpacity: number;
  exploded: number;
  shadowX: number;
  shadowY: number;
  shadowScale: number;
}

const ACT_POSES: Record<FolioAct, FolioPose> = {
  // 01: Serene, closed architectural monolith
  0: {
    rotateX: 10,
    rotateY: -18,
    rotateZ: 0,
    xDesktop: 0,
    y: 0,
    scaleDesktop: 1.0,
    coverAngle: 0,
    coverOpacity: 1,
    claspShift: 0,
    claspOpacity: 1,
    exploded: 0,
    shadowX: 18,
    shadowY: 34,
    shadowScale: 0.94,
  },
  // 02: Opens symmetrically into a razor-clean two-page hardcover spread
  1: {
    rotateX: 8,
    rotateY: 0,
    rotateZ: 0,
    xDesktop: 138,
    y: 0,
    scaleDesktop: 0.92,
    coverAngle: -178,
    coverOpacity: 1,
    claspShift: 18,
    claspOpacity: 0,
    exploded: 0,
    shadowX: 0,
    shadowY: 28,
    shadowScale: 1.05,
  },
  // 03: Clean aligned vertical exploded stack (click any layer to bring it forward!)
  2: {
    rotateX: 19,
    rotateY: -13,
    rotateZ: 0,
    xDesktop: 0,
    y: 26,
    scaleDesktop: 0.94,
    coverAngle: -178,
    coverOpacity: 0,
    claspShift: 18,
    claspOpacity: 0,
    exploded: 1,
    shadowX: 16,
    shadowY: 46,
    shadowScale: 1.02,
  },
  // 04: Docks flat into a perfectly centered two-page interactive rhythm spread
  3: {
    rotateX: 6,
    rotateY: 0,
    rotateZ: 0,
    xDesktop: 138,
    y: 0,
    scaleDesktop: 0.92,
    coverAngle: -178,
    coverOpacity: 1,
    claspShift: 18,
    claspOpacity: 0,
    exploded: 0,
    shadowX: 0,
    shadowY: 26,
    shadowScale: 1.04,
  },
  // 05: Settles neatly slightly ajar, ready to enter
  4: {
    rotateX: 10,
    rotateY: -16,
    rotateZ: 0,
    xDesktop: 12,
    y: 0,
    scaleDesktop: 0.98,
    coverAngle: -22,
    coverOpacity: 1,
    claspShift: 10,
    claspOpacity: 0.4,
    exploded: 0,
    shadowX: 14,
    shadowY: 32,
    shadowScale: 0.98,
  },
};

const STAGE_SPRING = {
  type: 'spring' as const,
  stiffness: 132,
  damping: 25,
  mass: 0.98,
};

const COVER_SPRING = {
  type: 'spring' as const,
  stiffness: 96,
  damping: 22,
  mass: 1.05,
};

function EnergyIcon({ id, className }: { id: LandingEnergyWindowId; className?: string }) {
  if (id === 'early_morning') return <Sunrise className={className} />;
  if (id === 'afternoon') return <Sun className={className} />;
  return <Moon className={className} />;
}

/**
 * Interactive Today layer: check off tasks, add your own custom One Thing,
 * toggle habits/boundaries, and watch the hairline progress meter fill live.
 */
function InteractiveTodaySheet({
  pull,
  energy,
  isDark,
  tasks,
  onToggleTask,
  onAddTask,
  onClickSound,
  onJumpToLater,
  laterCount,
}: {
  pull: FolioPullInfo;
  energy: FolioEnergyInfo;
  isDark: boolean;
  tasks: FolioTaskItem[];
  onToggleTask: (id: string) => void;
  onAddTask: (text: string) => void;
  onClickSound: () => void;
  onJumpToLater: () => void;
  laterCount: number;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [anchors, setAnchors] = useState([true, false, true]);
  const [lightDay, setLightDay] = useState(false);
  const [pickedStep, setPickedStep] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (adding) {
      inputRef.current?.focus();
    }
  }, [adding]);

  const accent = isDark ? energy.accentHexDark : energy.accentHexLight;
  const divider = isDark ? 'border-white/10' : 'border-black/10';
  const ink = isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]';
  const muted = isDark ? 'text-[#92929D]' : 'text-[#595960]';
  const rowClass = isDark
    ? 'border-white/9 bg-white/[0.03] hover:border-white/22'
    : 'border-black/9 bg-black/[0.02] hover:border-black/22';

  const visibleTasks = tasks.slice(0, 3);
  const doneCount = visibleTasks.filter((t) => t.done).length;
  const progress =
    pull.id === 'overwhelm'
      ? visibleTasks.length === 0
        ? 0
        : doneCount / visibleTasks.length
      : pull.id === 'consistency'
      ? anchors.filter(Boolean).length / anchors.length
      : pull.id === 'work_life_blur'
      ? lightDay
        ? 1
        : 0.5
      : pickedStep
      ? 1
      : 0.25;

  const commitDraft = () => {
    const clean = draft.trim();
    if (clean) {
      onClickSound();
      onAddTask(clean);
    }
    setDraft('');
    setAdding(false);
  };

  const renderCheck = (done: boolean) => (
    <span
      className="h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors"
      style={
        done
          ? { backgroundColor: accent, borderColor: accent, color: isDark ? '#08080A' : '#FFFFFF' }
          : { borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(11,11,12,0.26)' }
      }
    >
      {done && <Check className="w-2.5 h-2.5" />}
    </span>
  );

  return (
    <div className="h-full flex flex-col justify-between p-5 select-none">
      <div className={cn('flex items-center justify-between pb-3 border-b', divider)}>
        <span className={cn('font-display text-xs font-semibold tracking-[-0.01em]', ink)}>
          Today
        </span>
        <span className={cn('font-mono text-[10px] tabular-nums', muted)}>
          {energy.clock}
        </span>
      </div>

      <div className="my-auto py-2.5 space-y-1.5">
        {pull.id === 'overwhelm' && (
          <>
            {visibleTasks.map((task) => (
              <motion.button
                key={task.id}
                layout
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onClickSound();
                  onToggleTask(task.id);
                }}
                className={cn(
                  'w-full flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer',
                  rowClass
                )}
              >
                {renderCheck(task.done)}
                <span
                  className={cn(
                    'text-[11px] font-medium truncate flex-1',
                    task.done && 'line-through opacity-45',
                    ink
                  )}
                >
                  {task.text}
                </span>
              </motion.button>
            ))}

            {adding ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  commitDraft();
                }}
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-2 rounded-lg border px-3 py-1.5"
                style={{ borderColor: accent }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  maxLength={44}
                  placeholder="Write your main task..."
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') {
                      setDraft('');
                      setAdding(false);
                    }
                  }}
                  onBlur={commitDraft}
                  className={cn(
                    'flex-1 bg-transparent text-[11px] outline-none placeholder:opacity-45',
                    ink
                  )}
                />
              </form>
            ) : (
              <div className="pt-1 flex items-center justify-between gap-2 text-[10px]">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClickSound();
                    setAdding(true);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 transition-colors cursor-pointer font-medium',
                    muted,
                    isDark ? 'hover:text-white' : 'hover:text-black'
                  )}
                >
                  <Plus className="w-3 h-3" />
                  <span>Add yours</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClickSound();
                    onJumpToLater();
                  }}
                  className={cn(
                    'font-mono text-[9px] tabular-nums transition-colors cursor-pointer',
                    muted,
                    isDark ? 'hover:text-white' : 'hover:text-black'
                  )}
                >
                  {laterCount} in Later
                </button>
              </div>
            )}
          </>
        )}

        {pull.id === 'consistency' &&
          [
            { label: 'Morning walk', cue: 'After coffee' },
            { label: 'Read 20 pages', cue: 'Midday' },
            { label: 'Evening reset', cue: 'Before sleep' },
          ].map((item, idx) => {
            const done = anchors[idx];
            return (
              <motion.button
                key={item.label}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onClickSound();
                  setAnchors((prev) => prev.map((v, i) => (i === idx ? !v : v)));
                }}
                className={cn(
                  'w-full rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer',
                  rowClass
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {renderCheck(done)}
                  <span
                    className={cn(
                      'text-[11px] font-medium truncate',
                      done && 'line-through opacity-45',
                      ink
                    )}
                  >
                    {item.label}
                  </span>
                </span>
                <span className={cn('font-mono text-[9px] shrink-0', muted)}>{item.cue}</span>
              </motion.button>
            );
          })}

        {pull.id === 'work_life_blur' && (
          <div className="space-y-2.5">
            <div className={cn('flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5', rowClass)}>
              <div className="min-w-0">
                <p className={cn('text-[11px] font-medium', ink)}>Evening boundary</p>
                <p className={cn('font-mono text-[9px] tabular-nums truncate mt-0.5', muted)}>
                  {lightDay ? 'Light Day · Close 16:00' : energy.boundaries}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={lightDay}
                onClick={(e) => {
                  e.stopPropagation();
                  onClickSound();
                  setLightDay((v) => !v);
                }}
                className="px-2.5 py-1 rounded-md text-[10px] font-medium border transition-colors cursor-pointer shrink-0"
                style={
                  lightDay
                    ? { backgroundColor: accent, borderColor: accent, color: isDark ? '#08080A' : '#FFFFFF' }
                    : {
                        borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(11,11,12,0.18)',
                        color: isDark ? '#F5F5F3' : '#0B0B0C',
                      }
                }
              >
                {lightDay ? 'On' : 'Light'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(lightDay ? ['1 focus', 'Walk', 'Close'] : ['Deep work', 'Admin', 'Close']).map(
                (block, idx) => (
                  <div key={block} className={cn('rounded-md border px-2 py-2.5 text-center', rowClass)}>
                    <p className={cn('font-mono text-[8px] tabular-nums', muted)}>0{idx + 1}</p>
                    <p className={cn('text-[10px] font-medium truncate mt-0.5', ink)}>{block}</p>
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {pull.id === 'restart' && (
          <div className="space-y-2.5">
            <p className={cn('text-[11px] leading-relaxed', muted)}>
              Six older items stepped aside quietly. Nothing is marked overdue.
            </p>
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={(e) => {
                e.stopPropagation();
                onClickSound();
                setPickedStep((v) => !v);
              }}
              className={cn(
                'w-full rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer',
                rowClass
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {renderCheck(pickedStep)}
                <span
                  className={cn(
                    'text-[11px] font-medium truncate',
                    pickedStep && 'line-through opacity-45',
                    ink
                  )}
                >
                  One 10-minute start step
                </span>
              </span>
              <span className={cn('font-mono text-[9px] shrink-0', muted)}>
                {pickedStep ? 'Done' : 'Begin'}
              </span>
            </motion.button>
          </div>
        )}
      </div>

      <div className={cn('pt-3 border-t space-y-2', divider)}>
        <div
          className={cn(
            'h-[2px] w-full rounded-full overflow-hidden',
            isDark ? 'bg-white/10' : 'bg-black/10'
          )}
        >
          <motion.div
            className="h-full origin-left rounded-full"
            style={{ backgroundColor: accent }}
            initial={false}
            animate={{ scaleX: progress }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
        <div className={cn('flex items-center justify-between font-mono text-[9px] tabular-nums', muted)}>
          <span>{pull.shortLabel}</span>
          <span>{Math.round(progress * 100)}%</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive Rhythm sheet with a working 25-minute Focus countdown preview.
 */
function InteractiveRhythmSheet({
  energy,
  isDark,
  onClickSound,
}: {
  energy: FolioEnergyInfo;
  isDark: boolean;
  onClickSound: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 25 * 60));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const accent = isDark ? energy.accentHexDark : energy.accentHexLight;
  const ink = isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]';
  const muted = isDark ? 'text-[#92929D]' : 'text-[#595960]';
  const divider = isDark ? 'border-white/10' : 'border-black/10';
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="h-full flex flex-col justify-between p-5 select-none">
      <div className={cn('flex items-center justify-between pb-3 border-b', divider)}>
        <span className={cn('font-display text-xs font-semibold', ink)}>Rhythm</span>
        <span className={cn('font-mono text-[10px] tabular-nums', muted)}>{energy.label}</span>
      </div>

      <div className="my-auto flex flex-col items-center gap-3 text-center">
        <p className={cn('font-mono text-3xl sm:text-4xl font-medium tracking-[-0.04em] tabular-nums', ink)}>
          {mins}:{secs}
        </p>
        <p className={cn('font-mono text-[9px] tabular-nums', muted)}>{energy.boundaries}</p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={(e) => {
            e.stopPropagation();
            onClickSound();
            setRunning((v) => !v);
          }}
          className="mt-1 min-h-[34px] px-4 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
          style={{
            backgroundColor: accent,
            color: isDark ? '#08080A' : '#FFFFFF',
          }}
        >
          {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>{running ? 'Pause block' : 'Preview focus'}</span>
        </motion.button>
      </div>

      <div className={cn('flex items-center justify-between pt-3 border-t font-mono text-[9px]', divider, muted)}>
        <span>Identity Ledger · zero guilt</span>
        <span>02</span>
      </div>
    </div>
  );
}

/**
 * Interactive Compare sheet inside Act 03 — contrasts FORMA against Notion, Motion & TickTick ($64/mo).
 */
function InteractiveCompareSheet({
  isDark,
  accent,
  proMonthlyUsd,
  onShowToday,
  onClickSound,
}: {
  isDark: boolean;
  accent: string;
  proMonthlyUsd: number;
  onShowToday: () => void;
  onClickSound: () => void;
}) {
  const ink = isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]';
  const muted = isDark ? 'text-[#92929D]' : 'text-[#595960]';
  const divider = isDark ? 'border-white/10' : 'border-black/10';
  const rowBorder = isDark ? 'border-white/8' : 'border-black/8';

  return (
    <div className="h-full flex flex-col justify-between p-5 select-none">
      <div className={cn('flex items-center justify-between pb-3 border-b', divider)}>
        <span className={cn('font-display text-xs font-semibold', ink)}>FORMA vs Stack</span>
        <span className="font-mono text-[10px] tabular-nums" style={{ color: accent }}>
          ${proMonthlyUsd} vs $64/mo
        </span>
      </div>

      <div className="my-auto space-y-2">
        {COMPETITOR_CONTRAST_ROWS.map((row) => (
          <div key={row.capability} className={cn('pb-1.5 border-b', rowBorder)}>
            <p className={cn('font-mono text-[8px] uppercase tracking-[0.12em]', muted)}>
              {row.capability}
            </p>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[10px]">
              <span className={cn('font-medium truncate', ink)}>{row.forma}</span>
              <span className={cn('font-mono text-[9px] truncate opacity-60 line-through', muted)}>
                {row.legacyStack}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className={cn('flex items-center justify-between pt-3 border-t font-mono text-[9px]', divider, muted)}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClickSound();
            onShowToday();
          }}
          className={cn('cursor-pointer transition-colors', isDark ? 'hover:text-white' : 'hover:text-black')}
        >
          Back to Today →
        </button>
        <span>VS</span>
      </div>
    </div>
  );
}

/**
 * Interactive Later sheet — click any parked item to promote it straight onto Today.
 */
function InteractiveLaterSheet({
  items,
  isDark,
  accent,
  onPromote,
  onClickSound,
}: {
  items: string[];
  isDark: boolean;
  accent: string;
  onPromote: (item: string) => void;
  onClickSound: () => void;
}) {
  const ink = isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]';
  const muted = isDark ? 'text-[#92929D]' : 'text-[#595960]';
  const divider = isDark ? 'border-white/10' : 'border-black/10';

  return (
    <div className="h-full flex flex-col justify-between p-5 select-none">
      <div className={cn('flex items-center justify-between pb-3 border-b', divider)}>
        <span className={cn('font-display text-xs font-semibold', ink)}>Later</span>
        <span className={cn('font-mono text-[10px] tabular-nums', muted)}>{items.length} parked</span>
      </div>

      <div className="my-auto space-y-1.5">
        {items.length === 0 ? (
          <p className={cn('text-xs text-center py-6', muted)}>Everything moved to Today.</p>
        ) : (
          items.map((line) => (
            <motion.button
              key={line}
              layout
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={(e) => {
                e.stopPropagation();
                onClickSound();
                onPromote(line);
              }}
              className={cn(
                'w-full flex items-center justify-between gap-2 pb-2 pt-1 border-b text-left group cursor-pointer transition-colors',
                isDark ? 'border-white/8 hover:border-white/24' : 'border-black/8 hover:border-black/24'
              )}
            >
              <span className={cn('font-mono text-[10px] truncate transition-colors', muted, isDark ? 'group-hover:text-white' : 'group-hover:text-black')}>
                {line}
              </span>
              <span
                className="font-mono text-[9px] inline-flex items-center gap-0.5 shrink-0 opacity-60 group-hover:opacity-100 transition-opacity"
                style={{ color: accent }}
              >
                Move <ArrowUpRight className="w-2.5 h-2.5" />
              </span>
            </motion.button>
          ))
        )}
      </div>

      <div className={cn('flex items-center justify-between pt-3 border-t font-mono text-[9px]', divider, muted)}>
        <span>Click to promote</span>
        <span>01</span>
      </div>
    </div>
  );
}

/**
 * Scrubbable interactive Daylight Arc dial — drag or click along the arc
 * to shift the studio lamp, clock, and active energy window in real time!
 */
function ScrubbableDaylightDial({
  energy,
  isDark,
  onSelectEnergyId,
  onClickSound,
}: {
  energy: FolioEnergyInfo;
  isDark: boolean;
  onSelectEnergyId: (id: LandingEnergyWindowId) => void;
  onClickSound: () => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const lastSnappedRef = useRef<LandingEnergyWindowId>(energy.id);

  const accent = isDark ? energy.accentHexDark : energy.accentHexLight;
  const track = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(20,18,16,0.12)';
  const rad = ((energy.angleDeg - 180) * Math.PI) / 180;
  const cx = 100;
  const cy = 86;
  const r = 64;
  const nx = cx + r * Math.cos(rad);
  const ny = cy + r * Math.sin(rad);

  const mapPointerToEnergy = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 200;
    const y = ((clientY - rect.top) / rect.height) * 104;
    const dx = x - cx;
    const dy = Math.min(0, y - cy);
    const theta = Math.atan2(dy, dx); // -PI (left) to 0 (right)
    const pct = Math.max(0, Math.min(1, (theta + Math.PI) / Math.PI));
    const nextId: LandingEnergyWindowId =
      pct < 0.34 ? 'early_morning' : pct < 0.67 ? 'afternoon' : 'late_night';
    if (nextId !== lastSnappedRef.current) {
      lastSnappedRef.current = nextId;
      onClickSound();
      onSelectEnergyId(nextId);
    }
  };

  useEffect(() => {
    lastSnappedRef.current = energy.id;
  }, [energy.id]);

  return (
    <div className="h-full flex flex-col justify-between p-5 select-none">
      <div
        className={cn(
          'flex items-center justify-between pb-3 border-b',
          isDark ? 'border-white/10' : 'border-black/10'
        )}
      >
        <span
          className={cn(
            'font-display text-xs font-semibold tracking-[-0.01em]',
            isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]'
          )}
        >
          Rhythm
        </span>
        <span
          className="font-mono text-[10px] tabular-nums inline-flex items-center gap-1"
          style={{ color: accent }}
        >
          <EnergyIcon id={energy.id} className="w-3 h-3" />
          {energy.clock}
        </span>
      </div>

      <div className="my-auto flex flex-col items-center gap-4">
        <svg
          ref={svgRef}
          viewBox="0 0 200 104"
          className="w-full max-w-[216px] overflow-visible cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={(e) => {
            e.stopPropagation();
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            mapPointerToEnergy(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            e.stopPropagation();
            mapPointerToEnergy(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
        >
          <line x1="16" y1={cy} x2="184" y2={cy} stroke={track} strokeWidth="1" />
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={track}
            strokeWidth="2"
          />
          <motion.path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={false}
            animate={{ pathLength: energy.angleDeg / 180 }}
            transition={STAGE_SPRING}
          />
          {/* Generous invisible hit halo for smooth scrubbing */}
          <motion.circle
            animate={{ cx: nx, cy: ny }}
            transition={STAGE_SPRING}
            r="14"
            fill={accent}
            fillOpacity="0.14"
          />
          <motion.circle
            animate={{ cx: nx, cy: ny }}
            transition={STAGE_SPRING}
            r="5.5"
            fill={accent}
          />
          <text x={cx - r} y="101" textAnchor="middle" className="font-mono text-[8px]" fill={isDark ? '#92929D' : '#595960'}>
            06:00
          </text>
          <text x={cx} y="101" textAnchor="middle" className="font-mono text-[8px]" fill={isDark ? '#92929D' : '#595960'}>
            13:30
          </text>
          <text x={cx + r} y="101" textAnchor="middle" className="font-mono text-[8px]" fill={isDark ? '#92929D' : '#595960'}>
            21:30
          </text>
        </svg>

        <div className="text-center space-y-1">
          <p className={cn('font-display text-sm font-medium', isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]')}>
            {energy.label}
          </p>
          <p className={cn('font-mono text-[9px] tabular-nums', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
            {energy.boundaries}
          </p>
        </div>
      </div>

      <div
        className={cn(
          'flex items-center justify-between pt-3 border-t font-mono text-[9px]',
          isDark ? 'border-white/10 text-[#92929D]' : 'border-black/10 text-[#595960]'
        )}
      >
        <span>Drag arc</span>
        <span>04</span>
      </div>
    </div>
  );
}

/**
 * Monolithic, ultra-neat, deeply interactive 3D Animated FORMA Folio.
 */
export function FolioStage({
  act,
  isDark,
  pull,
  energy,
  activeLayer,
  onSelectLayer,
  onSelectEnergyId,
  tasks,
  onToggleTask,
  onAddTask,
  laterItems,
  onPromoteLater,
  pointerOffset,
  onClickSound,
  onAdvance,
  proMonthlyUsd = 9,
}: {
  act: FolioAct;
  isDark: boolean;
  pull: FolioPullInfo;
  energy: FolioEnergyInfo;
  activeLayer: FolioLayerId;
  onSelectLayer: (layer: FolioLayerId) => void;
  onSelectEnergyId: (id: LandingEnergyWindowId) => void;
  tasks: FolioTaskItem[];
  onToggleTask: (id: string) => void;
  onAddTask: (text: string) => void;
  laterItems: string[];
  onPromoteLater: (item: string) => void;
  pointerOffset: { x: number; y: number };
  onClickSound: () => void;
  onAdvance?: () => void;
  proMonthlyUsd?: number;
}) {
  const reduced = Boolean(useReducedMotion());
  const [viewportMode, setViewportMode] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');
  const [coverHovered, setCoverHovered] = useState(false);
  const leaderLineRef = useRef<HTMLDivElement | null>(null);
  const frontSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const update = () => {
      if (window.innerWidth >= 1024) setViewportMode('desktop');
      else if (window.innerWidth >= 640) setViewportMode('tablet');
      else setViewportMode('mobile');
    };
    update();
    window.addEventListener('resize', update, { passive: true });
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (act === 1) {
      return animateDraftingHairline(leaderLineRef.current);
    }
    return undefined;
  }, [act]);

  useEffect(() => {
    if (act === 2 && activeLayer) {
      animateFolioSheetSettle(frontSheetRef.current);
    }
  }, [act, activeLayer]);

  const pose = ACT_POSES[act];
  const chapterMeta = LANDING_CHAPTER_META[act] ?? LANDING_CHAPTER_META[0];
  const briefingPreview = buildLandingBriefingPreview(pull.id, energy.id, tasks[0]?.text);
  const accent = isDark ? energy.accentHexDark : energy.accentHexLight;
  const isSpreadOpen = pose.coverAngle < -80 && act !== 2;

  // On Slide 01, hovering gently cracks the cover open to invite the click!
  const computedCoverAngle =
    act === 0 && coverHovered && !reduced ? -12 : pose.coverAngle;

  const responsiveX =
    viewportMode === 'desktop'
      ? pose.xDesktop
      : viewportMode === 'tablet'
      ? isSpreadOpen
        ? 110
        : 0
      : isSpreadOpen
      ? 68
      : 0;

  const responsiveScale =
    viewportMode === 'desktop'
      ? pose.scaleDesktop
      : viewportMode === 'tablet'
      ? isSpreadOpen
        ? 0.78
        : 0.9
      : isSpreadOpen
      ? 0.59
      : act === 2
      ? 0.78
      : 0.84;

  const tiltX = reduced ? 0 : pose.rotateX + pointerOffset.y * -3.2;
  const tiltY = reduced ? 0 : pose.rotateY + pointerOffset.x * 4.0;
  const tiltZ = reduced ? 0 : pose.rotateZ;
  const glareX = 50 + pointerOffset.x * 34;
  const glareY = 34 + pointerOffset.y * 28;

  const coverSurface = isDark
    ? 'linear-gradient(155deg, #17171A 0%, #111113 60%, #060607 100%)'
    : 'linear-gradient(155deg, #FFFFFF 0%, #F8F8F6 62%, #ECECE8 100%)';
  const pageSurface = isDark
    ? 'linear-gradient(160deg, #141416 0%, #111113 100%)'
    : 'linear-gradient(160deg, #FFFFFF 0%, #F8F8F6 100%)';
  const edgeBorder = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(11,11,12,0.10)';
  const plateColor = isDark ? '#17171A' : '#E3E3DE';
  const plateColorDeep = isDark ? '#111113' : '#D6D6D0';

  // Dynamic stack slot ordering for Act 03: whichever layer is active rises cleanly to slot 2 (front)!
  const layerOrder: Record<'today' | 'rhythm' | 'later', number> =
    activeLayer === 'today' || activeLayer === 'compare'
      ? { later: 0, rhythm: 1, today: 2 }
      : activeLayer === 'rhythm'
      ? { later: 0, today: 1, rhythm: 2 }
      : { today: 0, rhythm: 1, later: 2 };

  const slotTransform = (slot: number) => {
    if (act !== 2) return { z: 0, y: 0 };
    if (reduced) return { z: 0, y: slot === 2 ? -10 : slot === 1 ? 0 : 10 };
    return {
      z: slot === 2 ? 116 : slot === 1 ? 58 : 0,
      y: slot === 2 ? -34 : slot === 1 ? 0 : 34,
    };
  };

  const todaySlot = layerOrder.today;
  const rhythmSlot = layerOrder.rhythm;
  const laterSlot = layerOrder.later;
  const boundaryParts = energy.boundaries.split(' · ');

  return (
    <div
      className="relative flex items-center justify-center w-full h-[265px] sm:h-[380px] lg:h-[470px] select-none"
      style={{ perspective: '1800px' }}
    >
      {/* Subtle 1px studio drafting coordinates & horizontal guide */}
      <div
        aria-hidden="true"
        className={cn(
          'hidden lg:flex absolute inset-x-4 top-3 items-center justify-between font-mono text-[9px] tracking-[0.16em] uppercase pointer-events-none',
          isDark ? 'text-white/24' : 'text-black/26'
        )}
      >
        <span>{chapterMeta.coordLabel}</span>
        <span>34°N · STUDIO GRID</span>
      </div>
      {act === 1 && (
        <div
          ref={leaderLineRef}
          aria-hidden="true"
          className="hidden lg:block absolute left-0 top-1/2 -translate-y-1/2 w-12 h-[1px] origin-left pointer-events-none"
          style={{ backgroundColor: accent, opacity: 0.28 }}
        />
      )}

      {/* Single clean ambient contact shadow */}
      <motion.div
        aria-hidden="true"
        animate={{
          x: pose.shadowX,
          y: pose.shadowY,
          scale: pose.shadowScale,
          opacity: isDark ? 0.62 : 0.2,
        }}
        transition={reduced ? { duration: 0.01 } : STAGE_SPRING}
        className="absolute w-[240px] sm:w-[290px] lg:w-[320px] h-[300px] sm:h-[360px] rounded-[24px] blur-[44px] pointer-events-none"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at center, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.3) 60%, transparent 82%)'
            : 'radial-gradient(ellipse at center, rgba(24,20,16,0.5) 0%, rgba(24,20,16,0.14) 60%, transparent 82%)',
        }}
      />

      {/* Primary flush 3D Folio assembly */}
      <motion.div
        onClick={act === 0 && onAdvance ? onAdvance : undefined}
        onPointerEnter={() => act === 0 && setCoverHovered(true)}
        onPointerLeave={() => setCoverHovered(false)}
        animate={{
          rotateX: tiltX,
          rotateY: tiltY,
          rotateZ: tiltZ,
          x: reduced ? 0 : responsiveX,
          y: reduced ? 0 : pose.y,
          scale: reduced ? Math.min(responsiveScale, 0.9) : responsiveScale,
        }}
        transition={reduced ? { duration: 0.01 } : STAGE_SPRING}
        className={cn(
          'relative w-[224px] h-[300px] sm:w-[256px] sm:h-[344px] lg:w-[276px] lg:h-[368px] will-change-transform',
          act === 0 && 'cursor-pointer'
        )}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Clean stepped page-block thickness plates */}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: act === 2 ? 0 : 1 }}
          transition={{ duration: 0.25 }}
          className="absolute inset-0 rounded-r-[16px] rounded-l-[4px] border pointer-events-none"
          style={{
            background: plateColorDeep,
            borderColor: edgeBorder,
            transform: 'translate3d(10px, 6px, -16px)',
          }}
        />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: act === 2 ? 0 : 1 }}
          transition={{ duration: 0.25 }}
          className="absolute inset-0 rounded-r-[16px] rounded-l-[4px] border pointer-events-none"
          style={{
            background: plateColor,
            borderColor: edgeBorder,
            transform: 'translate3d(5px, 3px, -8px)',
          }}
        />

        {/* STATIC OPEN RIGHT PAGE (Acts 02, 04, 05 — hidden during exploded Act 03 stack) */}
        <motion.div
          animate={{ opacity: act === 2 ? 0 : 1 }}
          transition={{ duration: 0.22 }}
          className={cn(
            'absolute inset-0 rounded-r-[16px] rounded-l-[4px] border overflow-hidden',
            act === 3 ? 'pointer-events-auto' : 'pointer-events-none'
          )}
          style={{
            background: pageSurface,
            borderColor: edgeBorder,
            transformStyle: 'preserve-3d',
          }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-6 pointer-events-none transition-opacity duration-300"
            style={{
              opacity: isSpreadOpen ? 1 : 0,
              background: isDark
                ? 'linear-gradient(90deg, rgba(0,0,0,0.48) 0%, transparent 100%)'
                : 'linear-gradient(90deg, rgba(20,16,12,0.1) 0%, transparent 100%)',
            }}
          />

          <AnimatePresence mode="wait">
            {act === 3 ? (
              <motion.div
                key="scrubbable-dial"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="h-full"
              >
                <ScrubbableDaylightDial
                  energy={energy}
                  isDark={isDark}
                  onSelectEnergyId={onSelectEnergyId}
                  onClickSound={onClickSound}
                />
              </motion.div>
            ) : (
              <motion.div
                key={`open-right-${pull.id}-${act}`}
                initial={reduced ? false : { opacity: 0, x: 6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
                className="h-full flex flex-col justify-between p-5"
              >
                <div
                  className={cn(
                    'flex items-center justify-between pb-3 border-b',
                    isDark ? 'border-white/10' : 'border-black/10'
                  )}
                >
                  <span className={cn('font-display text-xs font-semibold', isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]')}>
                    {act === 1 ? 'Briefing · 1-2-1' : 'Ready'}
                  </span>
                  <span className={cn('font-mono text-[10px] tabular-nums', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
                    {energy.clock}
                  </span>
                </div>

                {act === 1 ? (
                  <div className="my-auto space-y-2.5">
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: accent }}>
                        1 Big Move
                      </p>
                      <p className={cn('text-[11px] font-medium leading-snug mt-0.5 line-clamp-2', isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]')}>
                        {briefingPreview.bigMove}
                      </p>
                    </div>
                    <div className={cn('pt-2 border-t space-y-1', isDark ? 'border-white/8' : 'border-black/8')}>
                      <p className={cn('font-mono text-[9px] uppercase tracking-[0.14em]', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
                        2 Quick Wins
                      </p>
                      {briefingPreview.quickWins.map((win) => (
                        <p key={win} className={cn('text-[10px] truncate', isDark ? 'text-[#C4C4CC]' : 'text-[#343439]')}>
                          · {win}
                        </p>
                      ))}
                    </div>
                    <div className={cn('pt-2 border-t', isDark ? 'border-white/8' : 'border-black/8')}>
                      <p className={cn('font-mono text-[9px] uppercase tracking-[0.14em]', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
                        1 Warning
                      </p>
                      <p className={cn('text-[10px] leading-snug mt-0.5 line-clamp-2', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
                        {briefingPreview.warning}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="my-auto space-y-3">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: accent }}>
                      {pull.shortLabel}
                    </p>
                    <p className={cn('font-display text-base font-medium leading-snug tracking-[-0.02em]', isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]')}>
                      {pull.payoffTitle}
                    </p>
                    {tasks[0] && (
                      <div
                        className={cn(
                          'pt-2 border-t text-[11px] truncate',
                          isDark ? 'border-white/8 text-[#92929D]' : 'border-black/8 text-[#595960]'
                        )}
                      >
                        First: {tasks[0].text}
                      </div>
                    )}
                  </div>
                )}

                <div
                  className={cn(
                    'flex items-center justify-between pt-3 border-t font-mono text-[9px] tabular-nums',
                    isDark ? 'border-white/10 text-[#92929D]' : 'border-black/10 text-[#595960]'
                  )}
                >
                  <span>{energy.label}</span>
                  <span>0{act + 1}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ACT 03 INTERACTIVE EXPLODED STACK — 3 clickable, promotable physical sheets */}
        {/* Sheet 1: Later */}
        <motion.div
          onClick={
            act === 2 && activeLayer !== 'later'
              ? (e) => {
                  e.stopPropagation();
                  onClickSound();
                  onSelectLayer('later');
                }
              : undefined
          }
          animate={{
            z: slotTransform(laterSlot).z,
            y: slotTransform(laterSlot).y,
            opacity: act === 2 ? (laterSlot === 2 ? 1 : laterSlot === 1 ? 0.88 : 0.72) : 0,
          }}
          transition={reduced ? { duration: 0.01 } : STAGE_SPRING}
          className={cn(
            'absolute inset-0 rounded-r-[16px] rounded-l-[4px] border backdrop-blur-md overflow-hidden',
            act === 2 ? 'pointer-events-auto' : 'pointer-events-none',
            act === 2 && activeLayer !== 'later' && 'cursor-pointer',
            isDark
              ? 'border-white/16 bg-[#111113]/94 shadow-[0_26px_54px_-18px_rgba(0,0,0,0.88)]'
              : 'border-black/12 bg-white/95 shadow-[0_24px_48px_-18px_rgba(11,11,12,0.18)]'
          )}
          style={{
            transformStyle: 'preserve-3d',
            borderColor: act === 2 && activeLayer === 'later' ? accent : edgeBorder,
          }}
        >
          <InteractiveLaterSheet
            items={laterItems}
            isDark={isDark}
            accent={accent}
            onPromote={onPromoteLater}
            onClickSound={onClickSound}
          />
        </motion.div>

        {/* Sheet 2: Rhythm */}
        <motion.div
          onClick={
            act === 2 && activeLayer !== 'rhythm'
              ? (e) => {
                  e.stopPropagation();
                  onClickSound();
                  onSelectLayer('rhythm');
                }
              : undefined
          }
          animate={{
            z: slotTransform(rhythmSlot).z,
            y: slotTransform(rhythmSlot).y,
            opacity: act === 2 ? (rhythmSlot === 2 ? 1 : rhythmSlot === 1 ? 0.9 : 0.74) : 0,
          }}
          transition={reduced ? { duration: 0.01 } : STAGE_SPRING}
          className={cn(
            'absolute inset-0 rounded-r-[16px] rounded-l-[4px] border backdrop-blur-md overflow-hidden',
            act === 2 ? 'pointer-events-auto' : 'pointer-events-none',
            act === 2 && activeLayer !== 'rhythm' && 'cursor-pointer',
            isDark
              ? 'border-white/18 bg-[#141416]/94 shadow-[0_28px_58px_-18px_rgba(0,0,0,0.9)]'
              : 'border-black/13 bg-white/96 shadow-[0_26px_52px_-18px_rgba(11,11,12,0.2)]'
          )}
          style={{
            transformStyle: 'preserve-3d',
            borderColor: act === 2 && activeLayer === 'rhythm' ? accent : edgeBorder,
          }}
        >
          <InteractiveRhythmSheet
            energy={energy}
            isDark={isDark}
            onClickSound={onClickSound}
          />
        </motion.div>

        {/* Sheet 3: Today / Compare */}
        <motion.div
          ref={frontSheetRef}
          onClick={
            act === 2 && activeLayer !== 'today' && activeLayer !== 'compare'
              ? (e) => {
                  e.stopPropagation();
                  onClickSound();
                  onSelectLayer('today');
                }
              : undefined
          }
          animate={{
            z: slotTransform(todaySlot).z,
            y: slotTransform(todaySlot).y,
            opacity: act === 2 ? (todaySlot === 2 ? 1 : todaySlot === 1 ? 0.9 : 0.74) : 0,
          }}
          transition={reduced ? { duration: 0.01 } : STAGE_SPRING}
          className={cn(
            'absolute inset-0 rounded-r-[16px] rounded-l-[4px] border backdrop-blur-xl overflow-hidden',
            act === 2 ? 'pointer-events-auto' : 'pointer-events-none',
            act === 2 && activeLayer !== 'today' && activeLayer !== 'compare' && 'cursor-pointer',
            isDark
              ? 'border-white/22 bg-[#111113]/96 shadow-[0_32px_68px_-22px_rgba(0,0,0,0.94)]'
              : 'border-black/14 bg-white/98 shadow-[0_28px_60px_-22px_rgba(11,11,12,0.22)]'
          )}
          style={{
            transformStyle: 'preserve-3d',
            borderColor:
              act === 2 && (activeLayer === 'today' || activeLayer === 'compare')
                ? accent
                : edgeBorder,
          }}
        >
          {activeLayer === 'compare' ? (
            <InteractiveCompareSheet
              isDark={isDark}
              accent={accent}
              proMonthlyUsd={proMonthlyUsd}
              onShowToday={() => onSelectLayer('today')}
              onClickSound={onClickSound}
            />
          ) : (
            <InteractiveTodaySheet
              pull={pull}
              energy={energy}
              isDark={isDark}
              tasks={tasks}
              onToggleTask={onToggleTask}
              onAddTask={onAddTask}
              onClickSound={onClickSound}
              onJumpToLater={() => onSelectLayer('later')}
              laterCount={laterItems.length}
            />
          )}
        </motion.div>

        {/* HINGED FRONT COVER (gently peeks open on hover on Slide 01!) */}
        <motion.div
          animate={{
            rotateY: reduced ? (pose.coverAngle < -80 ? -178 : pose.coverAngle) : computedCoverAngle,
            opacity: pose.coverOpacity,
          }}
          transition={reduced ? { duration: 0.01 } : COVER_SPRING}
          className="absolute inset-0 origin-left pointer-events-none"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Outer matte cover face */}
          <div
            className="absolute inset-0 rounded-r-[16px] rounded-l-[4px] border overflow-hidden"
            style={{
              background: coverSurface,
              borderColor: edgeBorder,
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              boxShadow: isDark
                ? 'inset 1px 1px 0 rgba(255,255,255,0.1)'
                : 'inset 1px 1px 0 rgba(255,255,255,0.95)',
            }}
          >
            <div
              className="absolute inset-y-0 left-[18px] w-[1px]"
              style={{ background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(20,18,16,0.09)' }}
            />

            {!reduced && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: isDark
                    ? `radial-gradient(62% 52% at ${glareX}% ${glareY}%, rgba(255,244,228,0.08) 0%, transparent 65%)`
                    : `radial-gradient(62% 52% at ${glareX}% ${glareY}%, rgba(255,255,255,0.62) 0%, transparent 65%)`,
                }}
              />
            )}

            <div className="h-full flex flex-col items-center justify-center gap-3.5 text-center">
              <FormaMark
                className={cn(
                  'w-8 h-8 transition-transform duration-300',
                  coverHovered && act === 0 && 'scale-105',
                  isDark ? 'text-[#F5F5F3]/92' : 'text-[#0B0B0C]/92'
                )}
              />
              <span
                className={cn(
                  'font-display text-xs font-semibold tracking-[0.34em]',
                  isDark ? 'text-[#F5F5F3]/92' : 'text-[#0B0B0C]/92'
                )}
              >
                FORMA
              </span>
              <span
                className="block h-[1px] w-8 transition-all duration-300"
                style={{
                  backgroundColor: accent,
                  opacity: coverHovered && act === 0 ? 1 : 0.65,
                  width: coverHovered && act === 0 ? '44px' : '32px',
                }}
              />
            </div>

            <motion.div
              aria-hidden="true"
              animate={{
                x: act === 0 && coverHovered ? 8 : pose.claspShift,
                opacity: pose.claspOpacity,
              }}
              transition={reduced ? { duration: 0.01 } : STAGE_SPRING}
              className="absolute right-0 top-1/2 -translate-y-1/2 w-[5px] h-[54px] rounded-l-full"
              style={{ backgroundColor: accent }}
            />
          </div>

          {/* Inner LEFT page */}
          <div
            className="absolute inset-0 rounded-l-[16px] rounded-r-[4px] border overflow-hidden p-5 flex flex-col justify-between"
            style={{
              background: pageSurface,
              borderColor: edgeBorder,
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-6 pointer-events-none"
              style={{
                background: isDark
                  ? 'linear-gradient(270deg, rgba(0,0,0,0.48) 0%, transparent 100%)'
                  : 'linear-gradient(270deg, rgba(20,16,12,0.1) 0%, transparent 100%)',
              }}
            />

            <div
              className={cn(
                'flex items-center justify-between pb-3 border-b',
                isDark ? 'border-white/10' : 'border-black/10'
              )}
            >
              <FormaMark className={cn('w-3.5 h-3.5', isDark ? 'text-white/55' : 'text-black/55')} />
              <span className={cn('font-mono text-[10px] tabular-nums', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
                0{act + 1}
              </span>
            </div>

            {act === 3 ? (
              <div className="my-auto space-y-3">
                {boundaryParts.map((part, idx) => (
                  <div
                    key={part}
                    className={cn(
                      'flex items-center justify-between pb-2.5 border-b text-xs',
                      isDark ? 'border-white/8' : 'border-black/8'
                    )}
                  >
                    <span className={cn('font-mono text-[10px]', isDark ? 'text-[#92929D]' : 'text-[#595960]')}>
                      0{idx + 1}
                    </span>
                    <span className={cn('font-mono text-[11px] tabular-nums font-medium', isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]')}>
                      {part}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="my-auto space-y-2.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: accent }}>
                  Active focus
                </p>
                <AnimatePresence mode="wait">
                  <motion.p
                    key={pull.id}
                    initial={reduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className={cn('font-display text-base font-medium leading-snug tracking-[-0.02em]', isDark ? 'text-[#F5F5F3]' : 'text-[#0B0B0C]')}
                  >
                    {pull.label}
                  </motion.p>
                </AnimatePresence>
              </div>
            )}

            <div
              className={cn(
                'pt-3 border-t font-mono text-[9px] tabular-nums',
                isDark ? 'border-white/10 text-[#92929D]' : 'border-black/10 text-[#595960]'
              )}
            >
              {energy.label} · {energy.clock}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
