import { memo, useId, useMemo, useState } from 'react';
import type { DailyMomentumPoint, HabitRhythmDot } from '../../core/todayMomentum';
import type { HabitHeatmapCell } from '../../core/reviewAnalytics';
import type {
  ActiveProjectPulseItem,
  CashflowForecast90d,
  ClientPipelinePulse,
  FocusScheduleSummary,
  MonthlyCashflowSummary,
  TaskVelocitySummary,
} from '../../core/dashboardCharts';
import { formatCurrency } from '../../core/osEngine';
import type { CurrencyCode } from '../../types/os';
import { cn } from '../../lib/utils';

function buildSmoothCurvePath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/* -------------------------------------------------------------------------- */
/* 1. Glowing 14-Day Momentum Wave                                            */
/* -------------------------------------------------------------------------- */

interface GlowingMomentumWaveProps {
  points: DailyMomentumPoint[];
  average14d: number;
  todayScore: number;
}

const WAVE_W = 440;
const WAVE_H = 82;
const WAVE_PAD_X = 12;
const WAVE_PAD_TOP = 14;
const WAVE_PAD_BOT = 10;

export const GlowingMomentumWave = memo(function GlowingMomentumWave({
  points,
  average14d,
  todayScore,
}: GlowingMomentumWaveProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const coords = useMemo(() => {
    const innerW = WAVE_W - WAVE_PAD_X * 2;
    const innerH = WAVE_H - WAVE_PAD_TOP - WAVE_PAD_BOT;
    const step = points.length > 1 ? innerW / (points.length - 1) : 0;
    return points.map((p, idx) => ({
      x: WAVE_PAD_X + idx * step,
      y: WAVE_PAD_TOP + innerH - (Math.min(100, Math.max(0, p.score)) / 100) * innerH,
      point: p,
    }));
  }, [points]);

  const linePath = useMemo(() => buildSmoothCurvePath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baseY = WAVE_H - WAVE_PAD_BOT;
    return `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;
  }, [coords, linePath]);

  const activeIdx = hoveredIdx !== null ? hoveredIdx : Math.max(0, coords.length - 1);
  const active = coords[activeIdx];
  const last = coords[coords.length - 1];
  const avgY =
    WAVE_PAD_TOP +
    (WAVE_H - WAVE_PAD_TOP - WAVE_PAD_BOT) * (1 - Math.min(100, Math.max(0, average14d)) / 100);

  return (
    <div className="flex-1 min-w-0 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted whitespace-nowrap">
            14-Day Momentum
          </span>
          <span className="text-xs font-medium text-ink-secondary tabular-nums whitespace-nowrap">
            Avg {average14d}%
          </span>
        </div>
        {active && (
          <span className="font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
            {active.point.isToday ? 'Today' : active.point.shortLabel}
            <span aria-hidden="true"> · </span>
            <span
              className="font-semibold"
              style={{
                color:
                  active.point.score >= 75
                    ? 'var(--forma-chart-emerald)'
                    : 'var(--forma-chart-cobalt)',
              }}
            >
              {active.point.score}%
            </span>
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${WAVE_W} ${WAVE_H}`}
        className="w-full h-[82px] overflow-visible"
        role="img"
        aria-label={`14-day consistency wave averaging ${average14d} percent, today ${todayScore} percent`}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id={`wave-stroke-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--forma-chart-cobalt)" stopOpacity="0.65" />
            <stop offset="68%" stopColor="var(--forma-chart-cobalt)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--forma-chart-emerald)" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`wave-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--forma-chart-cobalt)" stopOpacity="0.28" />
            <stop offset="60%" stopColor="var(--forma-chart-emerald)" stopOpacity="0.08" />
            <stop offset="100%" stopColor="var(--forma-chart-emerald)" stopOpacity="0" />
          </linearGradient>
          <filter id={`wave-glow-${uid}`} x="-12%" y="-40%" width="124%" height="180%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle average reference line */}
        <line
          x1={WAVE_PAD_X}
          x2={WAVE_W - WAVE_PAD_X}
          y1={avgY}
          y2={avgY}
          stroke="var(--forma-rule-strong)"
          strokeDasharray="3 4"
          strokeWidth="1"
          opacity="0.55"
        />

        {/* Soft luminous area */}
        {areaPath && <path d={areaPath} fill={`url(#wave-fill-${uid})`} />}

        {/* Glowing stroke curve */}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={`url(#wave-stroke-${uid})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#wave-glow-${uid})`}
          />
        )}

        {/* Continuous traveling luminous tracer */}
        {linePath && (
          <path
            d={linePath}
            pathLength={100}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="16 84"
            className="forma-chart-flow pointer-events-none"
            opacity="0.72"
            filter={`url(#wave-glow-${uid})`}
          />
        )}

        {/* Active hover hairline */}
        {hoveredIdx !== null && active && (
          <line
            x1={active.x}
            x2={active.x}
            y1={WAVE_PAD_TOP - 4}
            y2={WAVE_H - WAVE_PAD_BOT}
            stroke="var(--forma-chart-cobalt)"
            strokeWidth="1"
            opacity="0.45"
          />
        )}

        {/* Endpoint glowing pulse */}
        {last && (
          <g>
            <circle
              cx={last.x}
              cy={last.y}
              r="7.5"
              fill={
                todayScore >= 75
                  ? 'var(--forma-chart-emerald-soft)'
                  : 'var(--forma-chart-cobalt-soft)'
              }
              className="forma-beacon-pulse pointer-events-none"
            />
            <circle
              cx={last.x}
              cy={last.y}
              r="8.5"
              fill={
                todayScore >= 75
                  ? 'var(--forma-chart-emerald-soft)'
                  : 'var(--forma-chart-cobalt-soft)'
              }
            />
            <circle
              cx={last.x}
              cy={last.y}
              r="4"
              fill={
                todayScore >= 75
                  ? 'var(--forma-chart-emerald)'
                  : 'var(--forma-chart-cobalt)'
              }
              filter={`url(#wave-glow-${uid})`}
            />
          </g>
        )}

        {/* Hover node highlight */}
        {hoveredIdx !== null && active && hoveredIdx !== coords.length - 1 && (
          <circle
            cx={active.x}
            cy={active.y}
            r="3.8"
            fill="var(--forma-chart-cobalt)"
            stroke="var(--forma-surface)"
            strokeWidth="1.5"
          />
        )}

        {/* Invisible hit targets */}
        {coords.map((c, idx) => (
          <rect
            key={c.point.isoDate}
            x={c.x - 14}
            y={0}
            width={28}
            height={WAVE_H}
            fill="transparent"
            className="cursor-pointer"
            onMouseEnter={() => setHoveredIdx(idx)}
          />
        ))}
      </svg>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 2. Glowing Today Completion Ring                                           */
/* -------------------------------------------------------------------------- */

interface GlowingProgressRingProps {
  percent: number;
  label?: string;
  subLabel?: string;
}

const HALO_SIZE = 92;
const HALO_STROKE = 6.5;
const HALO_R = (HALO_SIZE - HALO_STROKE) / 2;
const HALO_CIRC = 2 * Math.PI * HALO_R;

export const GlowingProgressRing = memo(function GlowingProgressRing({
  percent,
  label = 'Today',
  subLabel,
}: GlowingProgressRingProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const dashOffset = HALO_CIRC - (clamped / 100) * HALO_CIRC;
  const isStrong = clamped >= 75;
  const colorVar = isStrong ? 'var(--forma-chart-emerald)' : 'var(--forma-chart-cobalt)';
  const haloVar = isStrong ? 'var(--forma-chart-emerald-halo)' : 'var(--forma-chart-cobalt-halo)';

  return (
    <div className="flex items-center gap-3.5 shrink-0">
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: HALO_SIZE, height: HALO_SIZE }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-1 rounded-full forma-ring-halo pointer-events-none blur-md"
          style={{
            background: `radial-gradient(circle, ${haloVar} 0%, transparent 72%)`,
          }}
        />
        <svg
          width={HALO_SIZE}
          height={HALO_SIZE}
          viewBox={`0 0 ${HALO_SIZE} ${HALO_SIZE}`}
          className="relative -rotate-90 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <filter id={`ring-glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <circle
            cx={HALO_SIZE / 2}
            cy={HALO_SIZE / 2}
            r={HALO_R}
            fill="none"
            stroke="var(--forma-surface-muted)"
            strokeWidth={HALO_STROKE}
          />
          <circle
            cx={HALO_SIZE / 2}
            cy={HALO_SIZE / 2}
            r={HALO_R}
            fill="none"
            stroke={colorVar}
            strokeWidth={HALO_STROKE}
            strokeLinecap="round"
            strokeDasharray={HALO_CIRC}
            strokeDashoffset={dashOffset}
            filter={`url(#ring-glow-${uid})`}
            style={{
              transition: 'stroke-dashoffset 480ms cubic-bezier(0.22, 1, 0.36, 1), stroke 320ms ease',
              filter: `drop-shadow(0 0 8px ${haloVar})`,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-xl font-semibold tracking-[-0.03em] text-ink tabular-nums leading-none">
            {clamped}%
          </span>
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-muted mt-1">
            {label}
          </span>
        </div>
      </div>
      {subLabel && (
        <div className="hidden sm:block max-w-[130px]">
          <p className="text-xs font-medium text-ink leading-snug">{subLabel}</p>
          <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
            {isStrong ? 'Luminous pace' : 'Live active pillars'}
          </p>
        </div>
      )}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 3. Build Projects & 14-Day Task Velocity Chart                             */
/* -------------------------------------------------------------------------- */

interface BuildVelocityChartProps {
  velocity: TaskVelocitySummary;
  projects: ActiveProjectPulseItem[];
}

const VEL_W = 360;
const VEL_H = 88;
const VEL_PAD_X = 8;
const VEL_PAD_TOP = 14;
const VEL_PAD_BOT = 10;

export const BuildVelocityChart = memo(function BuildVelocityChart({
  velocity,
  projects,
}: BuildVelocityChartProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(1, velocity.peakCount);
  const coords = useMemo(() => {
    const innerW = VEL_W - VEL_PAD_X * 2;
    const innerH = VEL_H - VEL_PAD_TOP - VEL_PAD_BOT;
    const step = velocity.points.length > 1 ? innerW / (velocity.points.length - 1) : 0;
    return velocity.points.map((p, idx) => ({
      x: VEL_PAD_X + idx * step,
      y: VEL_PAD_TOP + innerH - (p.completedCount / maxVal) * innerH,
      barH: (p.completedCount / maxVal) * innerH,
      point: p,
    }));
  }, [velocity.points, maxVal]);

  const linePath = useMemo(() => buildSmoothCurvePath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baseY = VEL_H - VEL_PAD_BOT;
    return `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;
  }, [coords, linePath]);

  const active = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
            {velocity.totalCompleted14d}
          </span>
          <span className="text-xs text-ink-muted tabular-nums">
            tasks shipped (14d) · {velocity.openCount} open
          </span>
        </div>
        {active && (
          <span className="font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
            {active.point.isToday ? 'Today' : active.point.shortLabel}:{' '}
            <span className="font-semibold" style={{ color: 'var(--forma-chart-cobalt)' }}>
              {active.point.completedCount}
            </span>
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${VEL_W} ${VEL_H}`}
        className="w-full h-[88px] overflow-visible"
        role="img"
        aria-label={`14-day task velocity showing ${velocity.totalCompleted14d} tasks shipped`}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id={`vel-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--forma-chart-cobalt)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--forma-chart-cobalt)" stopOpacity="0.01" />
          </linearGradient>
          <filter id={`vel-glow-${uid}`} x="-12%" y="-40%" width="124%" height="180%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle vertical velocity bars */}
        {coords.map((c, idx) => (
          <rect
            key={`bar-${c.point.isoDate}`}
            x={c.x - 4}
            y={VEL_H - VEL_PAD_BOT - Math.max(c.barH, c.point.completedCount > 0 ? 3 : 0)}
            width={8}
            height={Math.max(c.barH, c.point.completedCount > 0 ? 3 : 0)}
            rx={3}
            fill="var(--forma-chart-cobalt)"
            opacity={hoveredIdx === idx || c.point.isToday ? 0.55 : 0.22}
          />
        ))}

        {/* Luminous curve overlay */}
        {areaPath && <path d={areaPath} fill={`url(#vel-fill-${uid})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--forma-chart-cobalt)"
            strokeWidth="2.1"
            strokeLinecap="round"
            filter={`url(#vel-glow-${uid})`}
          />
        )}
        {linePath && (
          <path
            d={linePath}
            pathLength={100}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeDasharray="18 82"
            className="forma-chart-flow-slow pointer-events-none"
            opacity="0.68"
            filter={`url(#vel-glow-${uid})`}
          />
        )}

        {/* Active dot */}
        {active && (
          <g>
            <circle
              cx={active.x}
              cy={active.y}
              r="6.5"
              fill="var(--forma-chart-cobalt-soft)"
              className="forma-beacon-pulse pointer-events-none"
            />
            <circle
              cx={active.x}
              cy={active.y}
              r="3.8"
              fill="var(--forma-chart-cobalt)"
              filter={`url(#vel-glow-${uid})`}
            />
          </g>
        )}

        {/* Hit rects */}
        {coords.map((c, idx) => (
          <rect
            key={`hit-${c.point.isoDate}`}
            x={c.x - 12}
            y={0}
            width={24}
            height={VEL_H}
            fill="transparent"
            className="cursor-pointer"
            onMouseEnter={() => setHoveredIdx(idx)}
          />
        ))}
      </svg>

      {/* Active Projects Glowing Bars */}
      {projects.length > 0 && (
        <div className="pt-3 border-t border-rule space-y-2.5">
          {projects.map((p) => (
            <div key={p.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-ink truncate">{p.title}</span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap shrink-0">
                  {p.progress}% · {p.openTasks} open
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-[width] duration-300',
                    p.progress > 0 && 'forma-bar-shimmer'
                  )}
                  style={{
                    width: `${Math.max(p.progress, p.progress > 0 ? 4 : 0)}%`,
                    background:
                      p.progress >= 75
                        ? 'var(--forma-chart-emerald)'
                        : 'var(--forma-chart-cobalt)',
                    boxShadow:
                      p.progress >= 75
                        ? '0 0 10px var(--forma-chart-emerald-halo)'
                        : '0 0 10px var(--forma-chart-cobalt-halo)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 4. Clients Pipeline & Monthly Cashflow Chart                               */
/* -------------------------------------------------------------------------- */

interface PipelineCashflowChartProps {
  pipeline: ClientPipelinePulse;
  cashflow: MonthlyCashflowSummary;
  forecast?: CashflowForecast90d;
  currencyCode: CurrencyCode;
}

const CF_W = 360;
const CF_H = 76;
const CF_PAD_X = 12;
const CF_PAD_TOP = 12;
const CF_PAD_BOT = 10;

export const PipelineCashflowChart = memo(function PipelineCashflowChart({
  pipeline,
  cashflow,
  forecast,
  currencyCode,
}: PipelineCashflowChartProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const coords = useMemo(() => {
    const innerW = CF_W - CF_PAD_X * 2;
    const innerH = CF_H - CF_PAD_TOP - CF_PAD_BOT;
    const step = cashflow.points.length > 1 ? innerW / (cashflow.points.length - 1) : 0;
    const maxMag = Math.max(1, cashflow.maxMagnitude);
    return cashflow.points.map((p, idx) => ({
      x: CF_PAD_X + idx * step,
      yIncome: CF_PAD_TOP + innerH - (p.income / maxMag) * innerH,
      yExpense: CF_PAD_TOP + innerH - (p.expense / maxMag) * innerH,
      point: p,
    }));
  }, [cashflow.points, cashflow.maxMagnitude]);

  const incomePath = useMemo(
    () => buildSmoothCurvePath(coords.map((c) => ({ x: c.x, y: c.yIncome }))),
    [coords]
  );
  const incomeArea = useMemo(() => {
    if (coords.length === 0) return '';
    const baseY = CF_H - CF_PAD_BOT;
    return `${incomePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;
  }, [coords, incomePath]);

  const expensePath = useMemo(
    () => buildSmoothCurvePath(coords.map((c) => ({ x: c.x, y: c.yExpense }))),
    [coords]
  );

  const activeMonth =
    hoveredMonthIdx !== null ? coords[hoveredMonthIdx] : coords[coords.length - 1];
  const isPositiveNet = cashflow.currentMonthNet >= 0;

  return (
    <div className="space-y-4">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 divide-x divide-rule">
        <div className="pr-3">
          <p className="text-[11px] text-ink-muted">Active retainers</p>
          <p className="mt-0.5 font-display text-xl font-semibold tracking-[-0.025em] text-ink tabular-nums">
            {formatCurrency(pipeline.monthlyRecurringRevenue, currencyCode, { compact: true })}
          </p>
          <p className="text-[11px] text-ink-muted tabular-nums">
            {pipeline.activeRetainers} active · {pipeline.totalPipelineClients} total
          </p>
        </div>
        <div className="pl-3">
          <p className="text-[11px] text-ink-muted">This month net</p>
          <p
            className="mt-0.5 font-display text-xl font-semibold tracking-[-0.025em] tabular-nums"
            style={{
              color: isPositiveNet ? 'var(--forma-chart-emerald)' : 'var(--forma-chart-rose)',
            }}
          >
            {formatCurrency(cashflow.currentMonthNet, currencyCode, {
              compact: true,
              signed: true,
            })}
          </p>
          <p className="text-[11px] text-ink-muted tabular-nums">
            {formatCurrency(cashflow.currentMonthIncome, currencyCode, { compact: true })} in
          </p>
        </div>
      </div>

      {/* Glowing 6-month Cashflow Wave */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink-muted tabular-nums">
          <span>6-month cashflow</span>
          <div className="flex items-center gap-2.5">
            {forecast && (forecast.monthlyRecurringIncome > 0 || forecast.monthlyAvgExpense > 0) && (
              <span>
                90d:{' '}
                <span
                  className="font-semibold"
                  style={{
                    color:
                      forecast.projected90dNet >= 0
                        ? 'var(--forma-chart-emerald)'
                        : 'var(--forma-chart-rose)',
                  }}
                >
                  {formatCurrency(forecast.projected90dNet, currencyCode, {
                    compact: true,
                    signed: true,
                  })}
                </span>
              </span>
            )}
            {activeMonth && (
              <span>
                {activeMonth.point.shortLabel}:{' '}
                <span
                  className="font-semibold"
                  style={{
                    color:
                      activeMonth.point.net >= 0
                        ? 'var(--forma-chart-emerald)'
                        : 'var(--forma-chart-rose)',
                  }}
                >
                  {formatCurrency(activeMonth.point.net, currencyCode, {
                    compact: true,
                    signed: true,
                  })}
                </span>
              </span>
            )}
          </div>
        </div>

        <svg
          viewBox={`0 0 ${CF_W} ${CF_H}`}
          className="w-full h-[76px] overflow-visible"
          role="img"
          aria-label="6-month income and expense cashflow wave"
          onMouseLeave={() => setHoveredMonthIdx(null)}
        >
          <defs>
            <linearGradient id={`cf-fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--forma-chart-emerald)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--forma-chart-emerald)" stopOpacity="0.01" />
            </linearGradient>
            <filter id={`cf-glow-${uid}`} x="-12%" y="-40%" width="124%" height="180%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {incomeArea && <path d={incomeArea} fill={`url(#cf-fill-${uid})`} />}
          {expensePath && (
            <path
              d={expensePath}
              fill="none"
              stroke="var(--forma-chart-rose)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              className="forma-dash-drift"
              opacity="0.72"
            />
          )}
          {incomePath && (
            <path
              d={incomePath}
              fill="none"
              stroke="var(--forma-chart-emerald)"
              strokeWidth="2.2"
              strokeLinecap="round"
              filter={`url(#cf-glow-${uid})`}
            />
          )}
          {incomePath && (
            <path
              d={incomePath}
              pathLength={100}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeDasharray="18 82"
              className="forma-chart-flow pointer-events-none"
              opacity="0.7"
              filter={`url(#cf-glow-${uid})`}
            />
          )}
          {activeMonth && (
            <g>
              <circle
                cx={activeMonth.x}
                cy={activeMonth.yIncome}
                r="6.5"
                fill="var(--forma-chart-emerald-soft)"
                className="forma-beacon-pulse pointer-events-none"
              />
              <circle
                cx={activeMonth.x}
                cy={activeMonth.yIncome}
                r="3.8"
                fill="var(--forma-chart-emerald)"
                filter={`url(#cf-glow-${uid})`}
              />
            </g>
          )}
          {coords.map((c, idx) => (
            <rect
              key={c.point.monthKey}
              x={c.x - 26}
              y={0}
              width={52}
              height={CF_H}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredMonthIdx(idx)}
            />
          ))}
        </svg>
      </div>

      {/* Cobalt Glowing Pipeline Stage Bars */}
      <div className="pt-3 border-t border-rule grid grid-cols-4 gap-2">
        {pipeline.stages.map((st) => (
          <div key={st.stage} className="space-y-1.5 min-w-0">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-ink-muted truncate">
                {st.label}
              </span>
              <span className="text-xs font-semibold text-ink tabular-nums">{st.count}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-300',
                  st.stage === 'active' && st.count > 0 && 'forma-bar-shimmer'
                )}
                style={{
                  width: `${st.count > 0 ? Math.max(18, st.sharePct) : 0}%`,
                  background:
                    st.stage === 'active'
                      ? 'var(--forma-chart-emerald)'
                      : 'var(--forma-chart-cobalt)',
                  boxShadow:
                    st.count > 0
                      ? st.stage === 'active'
                        ? '0 0 8px var(--forma-chart-emerald-halo)'
                        : '0 0 8px var(--forma-chart-cobalt-halo)'
                      : 'none',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 5. Habits 30-Day Glowing Emerald Consistency Heatmap                       */
/* -------------------------------------------------------------------------- */

interface HabitConsistencyHeatmapProps {
  cells: HabitHeatmapCell[];
  consistencyPct: number;
}

export const HabitConsistencyHeatmap = memo(function HabitConsistencyHeatmap({
  cells,
  consistencyPct,
}: HabitConsistencyHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<HabitHeatmapCell | null>(null);
  const active = hoveredCell ?? cells[cells.length - 1] ?? null;

  const getCellStyle = (level: HabitHeatmapCell['level']) => {
    if (level === 0) return { background: 'var(--forma-surface-muted)', boxShadow: 'none' };
    if (level === 1) {
      return {
        background: 'var(--forma-chart-emerald-soft)',
        boxShadow: 'none',
      };
    }
    if (level === 2) {
      return {
        background: 'color-mix(in srgb, var(--forma-chart-emerald) 48%, transparent)',
        boxShadow: '0 0 6px var(--forma-chart-emerald-soft)',
      };
    }
    if (level === 3) {
      return {
        background: 'color-mix(in srgb, var(--forma-chart-emerald) 78%, transparent)',
        boxShadow: '0 0 8px var(--forma-chart-emerald-halo)',
      };
    }
    return {
      background: 'var(--forma-chart-emerald)',
      boxShadow: '0 0 11px var(--forma-chart-emerald-halo)',
    };
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
            {consistencyPct}%
          </span>
          <span className="text-xs text-ink-muted">30-day consistency</span>
        </div>
        {active && (
          <span className="font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
            {active.label}:{' '}
            <span className="font-semibold" style={{ color: 'var(--forma-chart-emerald)' }}>
              {active.doneCount}/{active.totalHabits}
            </span>
          </span>
        )}
      </div>

      <div
        className="grid grid-cols-10 gap-1.5"
        role="img"
        aria-label={`30-day habit heatmap averaging ${consistencyPct} percent consistency`}
        onMouseLeave={() => setHoveredCell(null)}
      >
        {cells.map((cell, idx) => {
          const isTodayCell = idx === cells.length - 1;
          return (
            <button
              key={cell.isoDate}
              type="button"
              onMouseEnter={() => setHoveredCell(cell)}
              onFocus={() => setHoveredCell(cell)}
              aria-label={`${cell.label}: ${cell.doneCount} of ${cell.totalHabits} habits`}
              className={cn(
                'h-6 rounded-[6px] transition-[transform,box-shadow] duration-150 hover:scale-110 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent',
                isTodayCell && cell.level > 0 && 'forma-ring-halo'
              )}
              style={getCellStyle(cell.level)}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-ink-muted">
        <span>30 days ago</span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className="w-2.5 h-2.5 rounded-[3px] inline-block"
              style={getCellStyle(lvl as HabitHeatmapCell['level'])}
              aria-hidden="true"
            />
          ))}
          <span>More</span>
        </div>
        <span>Today</span>
      </div>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 6. Mini 7-Day Habit Glowing Sparkline                                      */
/* -------------------------------------------------------------------------- */

export const HabitMiniSparkline = memo(function HabitMiniSparkline({
  dots,
}: {
  dots: HabitRhythmDot[];
}) {
  return (
    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
      {dots.map((d) => (
        <span
          key={d.isoDate}
          title={`${d.shortDay}: ${d.state}`}
          className={cn(
            'rounded-full transition-[transform,background-color,box-shadow] duration-200',
            d.isToday ? 'w-2 h-3.5' : 'w-1.5 h-2.5',
            d.isToday && d.state === 'done' && 'forma-ring-halo'
          )}
          style={
            d.state === 'done'
              ? {
                  background: 'var(--forma-chart-emerald)',
                  boxShadow: d.isToday
                    ? '0 0 8px var(--forma-chart-emerald-halo)'
                    : '0 0 4px var(--forma-chart-emerald-soft)',
                }
              : {
                  background: 'var(--forma-surface-muted)',
                  opacity: d.state === 'missed' ? 0.55 : 0.85,
                }
          }
        />
      ))}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* 7. 7-Day Focus & Schedule Pulse Chart                                      */
/* -------------------------------------------------------------------------- */

interface FocusSchedulePulseChartProps {
  pulse: FocusScheduleSummary;
}

export const FocusSchedulePulseChart = memo(function FocusSchedulePulseChart({
  pulse,
}: FocusSchedulePulseChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxMins = Math.max(30, ...pulse.points.map((p) => p.focusMinutes));
  const active = hoveredIdx !== null ? pulse.points[hoveredIdx] : pulse.points[pulse.points.length - 1];

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <span className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink tabular-nums">
            {pulse.totalFocusMinutes7d}m
          </span>
          <span className="text-xs text-ink-muted tabular-nums">
            focus (7d) · {pulse.eventsToday} today
          </span>
        </div>
        {active && (
          <span className="font-mono text-[11px] text-ink-muted tabular-nums whitespace-nowrap">
            {active.isToday ? 'Today' : active.shortDay}:{' '}
            <span className="font-semibold" style={{ color: 'var(--forma-chart-cobalt)' }}>
              {active.focusMinutes}m
            </span>
            <span aria-hidden="true"> · </span>
            {active.eventCount} blk
          </span>
        )}
      </div>

      <div
        className="grid grid-cols-7 gap-2 items-end h-[88px] pt-2"
        onMouseLeave={() => setHoveredIdx(null)}
        role="img"
        aria-label={`7-day focus minutes totaling ${pulse.totalFocusMinutes7d} minutes`}
      >
        {pulse.points.map((p, idx) => {
          const heightPct = p.focusMinutes > 0 ? Math.max(14, (p.focusMinutes / maxMins) * 100) : 8;
          const isHot = hoveredIdx === idx || p.isToday;
          return (
            <button
              key={p.isoDate}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onFocus={() => setHoveredIdx(idx)}
              aria-label={`${p.shortDay}: ${p.focusMinutes} focus minutes, ${p.eventCount} scheduled blocks`}
              className="flex flex-col items-center justify-end gap-1.5 h-full cursor-pointer group focus-visible:outline-none"
            >
              <div className="w-full flex-1 flex items-end justify-center relative">
                <div
                  className={cn(
                    'w-full max-w-[26px] rounded-md transition-[height,box-shadow,opacity] duration-200',
                    p.focusMinutes > 0 && isHot && 'forma-bar-shimmer'
                  )}
                  style={{
                    height: `${heightPct}%`,
                    background:
                      p.focusMinutes > 0
                        ? isHot
                          ? 'var(--forma-chart-emerald)'
                          : 'var(--forma-chart-cobalt)'
                        : 'var(--forma-surface-muted)',
                    opacity: p.focusMinutes > 0 ? (isHot ? 1 : 0.72) : 0.65,
                    boxShadow:
                      p.focusMinutes > 0
                        ? isHot
                          ? '0 0 12px var(--forma-chart-emerald-halo)'
                          : '0 0 8px var(--forma-chart-cobalt-soft)'
                        : 'none',
                  }}
                />
              </div>
              <span
                className={cn(
                  'font-mono text-[10px] tabular-nums',
                  p.isToday ? 'text-ink font-semibold' : 'text-ink-muted'
                )}
              >
                {p.shortDay.slice(0, 2)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-ink-muted pt-1 border-t border-rule tabular-nums">
        <span>{pulse.totalEvents7d} scheduled blocks this week</span>
        <span style={{ color: 'var(--forma-chart-cobalt)' }}>Protected focus</span>
      </div>
    </div>
  );
});
