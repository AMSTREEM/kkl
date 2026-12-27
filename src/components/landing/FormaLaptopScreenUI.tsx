import { useMemo, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { LandingBriefingPreview } from '../../lib/landingChoreography';
import type { LandingEnergyWindowId, LandingPullId } from '../../lib/osLocalStore';
import { FormaMark } from '../FormaMark';
import { cn } from '../../lib/utils';

export type LaptopEnergyLevel = 'peak' | 'steady' | 'low';

export interface LaptopChapterMeta {
  index: string;
  id: 'today' | 'brief' | 'ledger' | 'shield' | 'vault';
  label: string;
  title: string;
  subtitle: string;
}

export const LAPTOP_OS_CHAPTERS: readonly LaptopChapterMeta[] = [
  {
    index: '01',
    id: 'today',
    label: 'Today Cockpit',
    title: 'Auto-Recalibrate around live energy',
    subtitle: 'Protects core non-negotiables and defers backlog noise without overdue guilt.',
  },
  {
    index: '02',
    id: 'brief',
    label: 'Morning Brief',
    title: 'Chief of Staff 3-minute briefing',
    subtitle: 'Distills cluttered backlog loops into 1 Priority Move and 1 Early Warning.',
  },
  {
    index: '03',
    id: 'ledger',
    label: '30d Ledger',
    title: 'Consistency Ratio over fragile streaks',
    subtitle: 'One busy day never erases twenty-nine days of forward momentum.',
  },
  {
    index: '04',
    id: 'shield',
    label: 'Focus Shield',
    title: 'Protect deep sprints & training splits',
    subtitle: 'Catches heavy gym sessions overlapping 90-minute client blocks early.',
  },
  {
    index: '05',
    id: 'vault',
    label: 'Tracks & Vault',
    title: 'Built for Builders & Solopreneurs',
    subtitle: 'Switch views between career growth and client delivery seamlessly.',
  },
] as const;

const LEDGER_30_DAYS = Array.from({ length: 30 }, (_, idx) => ({
  day: idx + 1,
  initialCompleted: idx !== 6 && idx !== 14 && idx !== 23 && idx < 28,
}));

const TRACK_DELIVERABLES = {
  builder: [
    { name: 'Architecture spec & portfolio push', tag: 'Craft', window: '06:30', status: 'Protected' },
    { name: 'Lower body hypertrophy split', tag: 'Training', window: '17:30', status: 'Balanced' },
    { name: 'Evening reading & journal shutdown', tag: 'Continuity', window: '21:15', status: 'Scheduled' },
  ],
  solopreneur: [
    { name: 'Nordic Advisory — Q2 Architecture Audit', tag: 'Client · $4.2k', window: '09:00', status: 'Priority' },
    { name: 'Founder onboarding flow sprint', tag: 'Product', window: '13:30', status: 'Deep Block' },
    { name: 'Weekly cashflow & invoice reconciliation', tag: 'Ops', window: '16:15', status: 'Ready' },
  ],
} as const;

export interface FormaLaptopScreenUIProps {
  overlayRef: { current: HTMLDivElement | null };
  activeChapterIdx: number;
  onSelectChapter: (idx: number) => void;
  energyLevel: LaptopEnergyLevel;
  onChangeEnergyLevel: (next: LaptopEnergyLevel) => void;
  selectedEnergyId: LandingEnergyWindowId;
  onChangeEnergyWindow: (next: LandingEnergyWindowId) => void;
  selectedPullId: LandingPullId;
  onChangePullId: (next: LandingPullId) => void;
  trackMode: 'builder' | 'solopreneur';
  onChangeTrackMode: (next: 'builder' | 'solopreneur') => void;
  customTaskText: string;
  onChangeCustomTaskText: (next: string) => void;
  liveBriefing: LandingBriefingPreview;
  shieldRunning: boolean;
  onToggleShieldRunning: () => void;
  onResetShield: () => void;
  shieldSeconds: number;
  reducedMotion?: boolean;
  onEnterFullOs?: () => void;
  onPlayClick?: () => void;
  /** Used when WebGL is lost or unavailable so the screen still mounts crisply in a static bezel */
  staticFallback?: boolean;
}

export function FormaLaptopScreenUI({
  overlayRef,
  activeChapterIdx,
  onSelectChapter,
  energyLevel,
  onChangeEnergyLevel,
  selectedEnergyId,
  onChangeEnergyWindow,
  selectedPullId,
  onChangePullId,
  trackMode,
  onChangeTrackMode,
  customTaskText,
  onChangeCustomTaskText,
  liveBriefing,
  shieldRunning,
  onToggleShieldRunning,
  onResetShield,
  shieldSeconds,
  reducedMotion = false,
  onEnterFullOs,
  onPlayClick,
  staticFallback = false,
}: FormaLaptopScreenUIProps) {
  const ledgerGridRef = useRef<HTMLDivElement | null>(null);
  const [completedDays, setCompletedDays] = useState<number[]>(() =>
    LEDGER_30_DAYS.filter((d) => d.initialCompleted).map((d) => d.day)
  );
  const [targetRatio, setTargetRatio] = useState<75 | 85 | 92>(85);
  const [collisionResolved, setCollisionResolved] = useState(false);

  const recalibrationPlan = useMemo(() => {
    if (energyLevel === 'peak') {
      return {
        protectedCount: 3,
        deferredCount: 1,
        focusMins: 90,
        tasks: [
          {
            title: customTaskText.trim() || 'Finalize core architecture & demo walkthrough',
            slot: '06:30',
            state: 'Protected',
          },
          {
            title: 'Review Founding Cohort onboarding retention',
            slot: '10:30',
            state: 'Protected',
          },
          { title: 'Upper Push Training · Track A', slot: '17:30', state: 'Protected' },
        ],
      };
    }
    if (energyLevel === 'steady') {
      return {
        protectedCount: 2,
        deferredCount: 3,
        focusMins: 60,
        tasks: [
          {
            title: customTaskText.trim() || 'Ship priority milestone v2',
            slot: '08:30',
            state: 'Protected',
          },
          { title: 'Client status summary', slot: '13:30', state: 'Protected' },
          { title: 'In-depth spec audit', slot: 'Tomorrow', state: 'Deferred' },
        ],
      };
    }
    return {
      protectedCount: 1,
      deferredCount: 6,
      focusMins: 25,
      tasks: [
        {
          title: customTaskText.trim() || '1 small non-negotiable forward step',
          slot: '10:00',
          state: 'Protected',
        },
        { title: 'Secondary admin loops (5 items)', slot: 'Tomorrow', state: 'Deferred cleanly' },
        { title: 'Light mobility recovery walk', slot: '18:00', state: 'Light Day' },
      ],
    };
  }, [energyLevel, customTaskText]);

  const activeChapter = LAPTOP_OS_CHAPTERS[activeChapterIdx] ?? LAPTOP_OS_CHAPTERS[0];
  const shieldClock = `${String(Math.floor(shieldSeconds / 60)).padStart(2, '0')}:${String(
    shieldSeconds % 60
  ).padStart(2, '0')}`;
  const consistencyRatioPct = Math.round((completedDays.length / 30) * 100);

  const handleToggleDayCell = (day: number, idx: number) => {
    onPlayClick?.();
    setCompletedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    if (!reducedMotion && ledgerGridRef.current) {
      const cells = ledgerGridRef.current.querySelectorAll<HTMLElement>('[data-ledger-cell]');
      if (cells.length > 0) {
        animate(cells, {
          scale: [
            { to: 1.24, duration: 140, ease: 'outQuad' },
            { to: 1, duration: 280, ease: 'outExpo' },
          ],
          delay: stagger(20, { grid: [10, 3], from: idx }),
        });
      }
    }
  };

  return (
    <div
      ref={overlayRef}
      style={staticFallback ? undefined : { opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
      className={cn(
        staticFallback
          ? 'mx-auto w-full max-w-[820px] aspect-[16/10] border border-white/15 bg-[#09090B] flex flex-col overflow-hidden text-[#F2EFE9]'
          : 'fixed z-20 bg-[#09090B] text-[#F2EFE9] flex flex-col overflow-hidden antialiased select-none rounded-[2px]'
      )}
    >
      {/* Top 2-Zone SaaS Workspace Header */}
      <div className="h-9 sm:h-10 px-3 sm:px-4 border-b border-white/10 bg-[#0E0E12] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2 text-[11px] font-mono text-[#8A8882] truncate">
          <FormaMark variant="chrome" isDark className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[#F2EFE9] font-medium">FORMA</span>
          <span aria-hidden="true">/</span>
          <span className="truncate">{activeChapter.label}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            onPlayClick?.();
            onEnterFullOs?.();
          }}
          className="h-6 px-2.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
        >
          <span>Open Full OS</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {/* Workspace Canvas: Crisp Sidebar + Live Interactive Viewport */}
      <div className="flex-1 grid grid-cols-12 min-h-0 overflow-hidden bg-[#09090B]">
        {/* Sidebar Navigation (Hidden on tight <640px mobile bezel) */}
        <aside className="hidden sm:flex sm:col-span-3 border-r border-white/10 bg-[#0C0C10] p-2.5 flex-col justify-between gap-2 overflow-y-auto forma-scroll">
          <div className="space-y-0.5">
            {LAPTOP_OS_CHAPTERS.map((ch, idx) => {
              const active = idx === activeChapterIdx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    onPlayClick?.();
                    onSelectChapter(idx);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-2 py-1.5 text-left text-[11px] transition-colors cursor-pointer',
                    active
                      ? 'bg-[#3B82F6]/16 text-[#F2EFE9] font-medium border border-[#3B82F6]/45'
                      : 'text-[#8A8882] hover:text-[#F2EFE9] border border-transparent'
                  )}
                >
                  <span className="truncate">{ch.label}</span>
                  <span className="font-mono text-[9px] tabular-nums opacity-65">
                    {ch.index}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-white/10 pt-2 space-y-1">
            <div className="font-mono text-[9px] text-[#7A7872] px-1">Workspace Lens</div>
            <div className="grid grid-cols-2 border border-white/12 divide-x divide-white/12">
              {(['builder', 'solopreneur'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    onPlayClick?.();
                    onChangeTrackMode(t);
                  }}
                  className={cn(
                    'py-1 text-[9px] font-medium truncate px-1 cursor-pointer transition-colors',
                    trackMode === t
                      ? 'bg-[#F2EFE9] text-[#09090B]'
                      : 'text-[#8A8882] hover:text-[#F2EFE9]'
                  )}
                >
                  {t === 'builder' ? 'Builder' : 'Solo'}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Active Interactive OS View Pane */}
        <main className="col-span-12 sm:col-span-9 p-3 sm:p-5 flex flex-col justify-between gap-2.5 overflow-y-auto forma-scroll select-text">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-2">
            <div>
              <div className="font-mono text-[10px] text-[#60A5FA] tabular-nums">
                {activeChapter.index} · {activeChapter.label}
              </div>
              <h3 className="font-display text-sm sm:text-base font-medium text-[#F2EFE9] mt-0.5 leading-snug">
                {activeChapter.title}
              </h3>
            </div>
          </div>

          {/* CHAPTER 01: Today Cockpit & Auto-Recalibrate */}
          {activeChapter.id === 'today' && (
            <div className="flex-1 flex flex-col justify-between gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#9B9992]">Select live energy state:</span>
                <div className="inline-grid grid-cols-3 border border-white/15 divide-x divide-white/15">
                  {(['peak', 'steady', 'low'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        onPlayClick?.();
                        onChangeEnergyLevel(lvl);
                      }}
                      className={cn(
                        'px-2.5 py-1 text-[10px] font-medium capitalize cursor-pointer transition-colors whitespace-nowrap',
                        energyLevel === lvl
                          ? 'bg-[#3B82F6] text-white'
                          : 'text-[#8A8882] hover:text-[#F2EFE9]'
                      )}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border border-white/10 divide-y divide-white/8">
                {recalibrationPlan.tasks.map((task) => (
                  <div
                    key={task.title}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-[#F2EFE9] truncate">{task.title}</span>
                    <span className="font-mono text-[10px] text-[#8A8882] shrink-0 tabular-nums">
                      {task.slot} · {task.state}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1 font-mono text-[10px] tabular-nums">
                <div>
                  <span className="text-[#7A7872]">Protected:</span>{' '}
                  <span className="text-[#F2EFE9] font-medium">
                    {recalibrationPlan.protectedCount} blocks
                  </span>
                </div>
                <div>
                  <span className="text-[#7A7872]">Deferred:</span>{' '}
                  <span className="text-[#F2EFE9] font-medium">
                    {recalibrationPlan.deferredCount} loops
                  </span>
                </div>
                <div>
                  <span className="text-[#7A7872]">Buffer:</span>{' '}
                  <span className="text-[#60A5FA] font-medium">
                    {recalibrationPlan.focusMins}m
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 02: Chief of Staff Morning Brief */}
          {activeChapter.id === 'brief' && (
            <div className="flex-1 flex flex-col justify-between gap-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="grid grid-cols-3 border border-white/12 divide-x divide-white/12">
                  {(
                    [
                      { id: 'early_morning', label: '06:30' },
                      { id: 'afternoon', label: '13:30' },
                      { id: 'late_night', label: '21:30' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onPlayClick?.();
                        onChangeEnergyWindow(opt.id);
                      }}
                      className={cn(
                        'py-1 font-mono text-[10px] cursor-pointer tabular-nums transition-colors',
                        selectedEnergyId === opt.id
                          ? 'bg-[#3B82F6] text-white'
                          : 'text-[#8A8882] hover:text-[#F2EFE9]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 border border-white/12 divide-x divide-white/12">
                  {(
                    [
                      { id: 'overwhelm', label: 'Stalled drafts' },
                      { id: 'work_life_blur', label: 'Client blur' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onPlayClick?.();
                        onChangePullId(opt.id);
                      }}
                      className={cn(
                        'py-1 px-2 text-[10px] cursor-pointer truncate transition-colors',
                        selectedPullId === opt.id
                          ? 'bg-[#3B82F6] text-white'
                          : 'text-[#8A8882] hover:text-[#F2EFE9]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={customTaskText}
                onChange={(e) => onChangeCustomTaskText(e.target.value)}
                placeholder="Type your #1 move into FORMA OS..."
                aria-label="Primary daily move"
                className="w-full h-8 border border-white/15 bg-white/[0.03] px-2.5 text-[11px] text-[#F2EFE9] placeholder:text-[#6A6863] focus:outline-none focus:border-[#3B82F6]"
              />

              <div className="border-t border-white/10 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div>
                  <div className="font-mono text-[9px] text-[#60A5FA]">One Priority Move</div>
                  <div className="text-[#F2EFE9] font-medium mt-0.5 truncate">
                    {liveBriefing.bigMove}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[9px] text-[#8A8882]">Early Warning</div>
                  <div className="text-[#9B9992] mt-0.5 line-clamp-2">{liveBriefing.warning}</div>
                </div>
              </div>
            </div>
          )}

          {/* CHAPTER 03: 30-Day Identity Ledger */}
          {activeChapter.id === 'ledger' && (
            <div className="flex-1 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#9B9992]">
                  Current 30d ratio:{' '}
                  <span className="font-mono text-[#F2EFE9] font-medium tabular-nums">
                    {consistencyRatioPct}%
                  </span>{' '}
                  (target {targetRatio}%)
                </span>
                <div className="inline-grid grid-cols-3 border border-white/15 divide-x divide-white/15">
                  {([75, 85, 92] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        onPlayClick?.();
                        setTargetRatio(pct);
                      }}
                      className={cn(
                        'px-2 py-0.5 font-mono text-[10px] cursor-pointer tabular-nums transition-colors',
                        targetRatio === pct
                          ? 'bg-[#3B82F6] text-white'
                          : 'text-[#8A8882] hover:text-[#F2EFE9]'
                      )}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div
                ref={ledgerGridRef}
                className="grid grid-cols-10 gap-1 sm:gap-1.5 border border-white/10 bg-white/[0.02] p-2"
                role="group"
                aria-label="Interactive 30-day continuity grid"
              >
                {LEDGER_30_DAYS.map((d, idx) => {
                  const done = completedDays.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      data-ledger-cell=""
                      onClick={() => handleToggleDayCell(d.day, idx)}
                      aria-label={`Day ${d.day}`}
                      className={cn(
                        'h-5 sm:h-6 text-[9px] font-mono tabular-nums flex items-center justify-center border cursor-pointer transition-colors',
                        done
                          ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#F2EFE9]'
                          : 'border-white/12 bg-transparent text-[#6A6863] hover:text-[#F2EFE9]'
                      )}
                    >
                      {d.day}
                    </button>
                  );
                })}
              </div>

              <p className="text-[10px] text-[#8A8882]">
                Tap any day tile to pulse continuity. Zero Monday streak resets.
              </p>
            </div>
          )}

          {/* CHAPTER 04: Focus Shield & Collision Guard */}
          {activeChapter.id === 'shield' && (
            <div className="flex-1 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-3 border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                  <div>
                    <div className="font-mono text-sm sm:text-base font-medium text-[#F2EFE9] tabular-nums">
                      {shieldClock}
                    </div>
                    <div className="text-[10px] text-[#8A8882]">Uninterrupted sprint shield</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onPlayClick?.();
                      onToggleShieldRunning();
                    }}
                    className="px-2.5 py-1 bg-[#3B82F6] text-white text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[#2563EB] transition-colors"
                  >
                    {shieldRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{shieldRunning ? 'Pause' : 'Start 25m'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onPlayClick?.();
                      onResetShield();
                    }}
                    className="px-2 py-1 border border-white/15 text-[10px] text-[#9B9992] hover:text-[#F2EFE9] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="border border-white/10 px-3 py-2 flex items-center justify-between gap-3 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                  <span className="truncate text-[#F2EFE9]">
                    {collisionResolved
                      ? 'Resolved: Client Sprint moved cleanly to 13:30 (2h buffer before Leg Split)'
                      : 'Collision detected: Heavy Leg Split overlaps 90m Client Block at 16:30'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPlayClick?.();
                    setCollisionResolved((r) => !r);
                  }}
                  className="px-2 py-1 border border-white/18 text-[10px] text-[#F2EFE9] hover:border-[#3B82F6] shrink-0 cursor-pointer"
                >
                  {collisionResolved ? 'Undo' : 'Shift 1 tap'}
                </button>
              </div>
            </div>
          )}

          {/* CHAPTER 05: Vault & Track Modes */}
          {activeChapter.id === 'vault' && (
            <div className="flex-1 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9B9992]">
                  Showing{' '}
                  <strong className="text-[#F2EFE9]">
                    {trackMode === 'builder' ? 'Aspiring Builder' : 'Solopreneur'}
                  </strong>{' '}
                  view
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#10B981]">
                  <Check className="w-3 h-3" />
                  Records intact
                </span>
              </div>

              <div className="border border-white/10 divide-y divide-white/8">
                {TRACK_DELIVERABLES[trackMode].map((row) => (
                  <div
                    key={row.name}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="text-[#F2EFE9] truncate">{row.name}</div>
                      <div className="text-[10px] text-[#7A7872]">{row.tag}</div>
                    </div>
                    <span className="font-mono text-[10px] text-[#8A8882] tabular-nums shrink-0">
                      {row.window} · {row.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-[10px] text-[#8A8882]">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#3B82F6]" />
                  Switch workspace lenses anytime without losing tasks.
                </span>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
