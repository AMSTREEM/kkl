import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import { ANIME_EASE, prefersReducedMotion } from '../../lib/animeMotion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ActivityPoint,
  HeatmapDay,
  ShelfMetric,
  StatusSlice,
  TaskSummary,
} from '../../core/analytics';
import { Folio, LinkEdge } from '../../types/forma';
import { computeGraphLayout } from '../../core/knowledge';
import { MOTION_EASE, MOTION_SPRING } from '../MotionPrimitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--forma-invert-bg)',
  borderColor: 'var(--forma-invert-rule)',
  borderRadius: '16px',
  fontSize: '12px',
  color: 'var(--forma-invert-ink)',
  boxShadow: '0 14px 34px rgba(0,0,0,0.22)',
  padding: '8px 14px',
};

interface ActivityChartProps {
  data: ActivityPoint[];
  metric: 'words' | 'folios';
}

export function ActivityAreaChart({ data, metric }: ActivityChartProps) {
  return (
    <div className="w-full h-[220px]" data-testid="activity-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 24, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="formaMonoGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--forma-chart-1)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--forma-chart-1)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="2 6"
            vertical={false}
            stroke="var(--forma-rule-strong)"
            opacity={0.5}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            padding={{ left: 4, right: 12 }}
            tick={{ fontSize: 11, fill: 'var(--forma-ink-muted)', fontFamily: 'var(--font-mono)' }}
            minTickGap={22}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            tick={{ fontSize: 11, fill: 'var(--forma-ink-muted)', fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            cursor={{ stroke: 'var(--forma-chart-1)', strokeWidth: 1, strokeDasharray: '4 4' }}
            contentStyle={TOOLTIP_STYLE}
            itemStyle={{ color: 'var(--forma-invert-ink)', fontWeight: 600 }}
            labelStyle={{
              color: 'var(--forma-invert-muted)',
              marginBottom: 2,
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
            }}
            formatter={(val) => [
              Number(val).toLocaleString(),
              metric === 'words' ? 'Words updated' : 'Folios updated',
            ]}
          />
          <Area
            type="monotone"
            dataKey={metric}
            stroke="var(--forma-chart-1)"
            strokeWidth={2.4}
            fill="url(#formaMonoGrad)"
            isAnimationActive
            animationDuration={450}
            dot={{ r: 2.5, fill: 'var(--forma-chart-1)', strokeWidth: 0 }}
            activeDot={{
              r: 5.5,
              fill: 'var(--forma-invert-bg)',
              stroke: 'var(--forma-surface)',
              strokeWidth: 2.5,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

interface CapsuleEqualizerProps {
  data: ActivityPoint[];
  inverted?: boolean;
}

/**
 * Tactile vertical rounded-pill bar equalizer for the inverted hero monolith.
 */
export function CapsuleEqualizer({ data, inverted = true }: CapsuleEqualizerProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxWords = useMemo(
    () => Math.max(1, ...data.map((d) => d.words)),
    [data]
  );
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-3" data-testid="capsule-equalizer">
      <div className="flex items-center justify-between text-[11px] font-mono min-h-[16px]">
        <span className={inverted ? 'text-invert-muted' : 'text-ink-muted'}>
          {activePoint ? activePoint.label : `${data.length}-day cadence`}
        </span>
        <span className={inverted ? 'text-invert-ink tabular-nums' : 'text-ink tabular-nums'}>
          {activePoint
            ? `${activePoint.words.toLocaleString()} words · ${activePoint.folios} folio${
                activePoint.folios === 1 ? '' : 's'
              }`
            : `Peak ${maxWords.toLocaleString()}w`}
        </span>
      </div>

      <div
        className="h-[74px] flex items-end gap-1.5"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {data.map((pt, idx) => {
          const pct = pt.words === 0 ? 10 : Math.max(16, Math.round((pt.words / maxWords) * 100));
          const isHovered = hoveredIdx === idx;
          const isDimmed = hoveredIdx !== null && !isHovered;
          const hasData = pt.words > 0;
          return (
            <motion.button
              key={pt.isoDate}
              type="button"
              aria-label={`${pt.label}: ${pt.words} words`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onFocus={() => setHoveredIdx(idx)}
              initial={{ height: '10%', opacity: 0 }}
              animate={{
                height: `${pct}%`,
                opacity: isDimmed ? 0.35 : 1,
                scaleY: isHovered ? 1.06 : 1,
              }}
              transition={{
                height: { duration: 0.55, delay: idx * 0.025, ease: MOTION_EASE },
                opacity: { duration: 0.16 },
                scaleY: MOTION_SPRING,
              }}
              className={`flex-1 min-w-[6px] rounded-full origin-bottom transition-colors cursor-pointer ${
                inverted
                  ? hasData
                    ? 'bg-invert-ink'
                    : 'bg-invert-rule'
                  : hasData
                  ? 'bg-accent'
                  : 'bg-rule-strong'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

interface ActivityDotMatrixProps {
  days: HeatmapDay[];
  unitLabel?: string;
}

/**
 * Monochrome rounded dot heatmap inspired by precision hardware instruments.
 */
export function ActivityDotMatrix({ days, unitLabel }: ActivityDotMatrixProps) {
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);

  const bgByLevel: Record<HeatmapDay['level'], string> = {
    0: 'var(--forma-surface-muted)',
    1: 'var(--forma-chart-4)',
    2: 'var(--forma-chart-3)',
    3: 'var(--forma-chart-2)',
    4: 'var(--forma-chart-1)',
  };

  const formatAria = (day: HeatmapDay) =>
    unitLabel
      ? `${day.label}: ${day.words} ${day.words === 1 ? unitLabel.replace(/s$/, '') : unitLabel}`
      : `${day.label}: ${day.words} words, ${day.folios} folios`;

  const formatReadout = (day: HeatmapDay) =>
    unitLabel
      ? `${day.label} · ${day.words.toLocaleString()} ${day.words === 1 ? unitLabel.replace(/s$/, '') : unitLabel}`
      : `${day.label} · ${day.words.toLocaleString()}w · ${day.folios} folio${day.folios === 1 ? '' : 's'}`;

  return (
    <div className="space-y-4" data-testid="activity-dot-matrix">
      <div className="grid grid-cols-13 sm:grid-cols-[repeat(26,minmax(0,1fr))] gap-1.5">
        {days.map((day, idx) => {
          const isHovered = hovered?.isoDate === day.isoDate;
          return (
            <motion.button
              key={day.isoDate}
              type="button"
              aria-label={formatAria(day)}
              onMouseEnter={() => setHovered(day)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(day)}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{
                scale: isHovered ? 1.4 : 1,
                opacity: 1,
              }}
              transition={{
                scale: MOTION_SPRING,
                opacity: { duration: 0.22, delay: Math.min(idx * 0.003, 0.35) },
              }}
              style={{ backgroundColor: bgByLevel[day.level] }}
              className="aspect-square w-full rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-rule text-[11px] font-mono">
        <span className="text-ink-secondary tabular-nums min-h-[1rem]">
          {hovered ? formatReadout(hovered) : 'Hover any dot to inspect daily rhythm'}
        </span>

        <div className="inline-flex items-center gap-1.5 text-ink-muted">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: bgByLevel[lvl] }}
              aria-hidden="true"
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}

interface ShelfBarChartProps {
  data: ShelfMetric[];
  mode: 'words' | 'folios';
  onSelectShelf?: (shelfId: string) => void;
}

export function ShelfBarChart({ data, mode, onSelectShelf }: ShelfBarChartProps) {
  const fills = [
    'var(--forma-chart-1)',
    'var(--forma-chart-2)',
    'var(--forma-chart-3)',
    'var(--forma-chart-4)',
  ];

  if (data.length === 0) {
    return (
      <div className="h-[220px] flex items-center justify-center text-xs text-ink-muted">
        Create Shelves to track distribution here.
      </div>
    );
  }

  return (
    <div className="w-full h-[220px]" data-testid="shelf-chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 20, left: 6, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="2 6" horizontal={false} stroke="var(--forma-rule-strong)" opacity={0.45} />
          <XAxis
            type="number"
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            tick={{ fontSize: 11, fill: 'var(--forma-ink-muted)', fontFamily: 'var(--font-mono)' }}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={106}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: 'var(--forma-ink-secondary)' }}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: 'var(--forma-surface-muted)', radius: 10 }}
            itemStyle={{ color: 'var(--forma-invert-ink)', fontWeight: 600 }}
            labelStyle={{ color: 'var(--forma-invert-muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}
            formatter={(val) => [
              Number(val).toLocaleString(),
              mode === 'words' ? 'Words' : 'Folios',
            ]}
          />
          <Bar
            dataKey={mode}
            radius={[999, 999, 999, 999]}
            barSize={22}
            isAnimationActive
            animationDuration={450}
            onClick={(entry) => {
              const id = (entry as unknown as ShelfMetric)?.id;
              if (id && id !== 'unshelved') onSelectShelf?.(id);
            }}
            className="cursor-pointer"
          >
            {data.map((entry, idx) => (
              <Cell key={entry.id} fill={fills[idx % fills.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Monochrome Recharts radar plot visualizing balance across all Shelves.
 */
export function ShelfRadarChart({ data, mode }: { data: ShelfMetric[]; mode: 'words' | 'folios' }) {
  if (data.length < 3) {
    return (
      <div className="h-[220px] flex items-center justify-center text-xs text-ink-muted text-center px-6">
        Add at least 3 Shelves to plot the radar balance polygon.
      </div>
    );
  }

  return (
    <div className="w-full h-[220px]" data-testid="shelf-radar-chart">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="var(--forma-rule-strong)" strokeDasharray="3 3" />
          <PolarAngleAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: 'var(--forma-ink-secondary)', fontFamily: 'var(--font-sans)' }}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            itemStyle={{ color: 'var(--forma-invert-ink)', fontWeight: 600 }}
            formatter={(val) => [
              Number(val).toLocaleString(),
              mode === 'words' ? 'Words' : 'Folios',
            ]}
          />
          <Radar
            name={mode === 'words' ? 'Words' : 'Folios'}
            dataKey={mode}
            stroke="var(--forma-chart-1)"
            strokeWidth={2.2}
            fill="var(--forma-chart-1)"
            fillOpacity={0.22}
            isAnimationActive
            animationDuration={480}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * 5-pillar life-domain balance radar chart (Thinking, Learning, Creating, Organising, Developing).
 */
export function DomainRadarChart({
  data,
}: {
  data: { domain: string; label: string; items: number; weight: number }[];
}) {
  return (
    <div className="w-full h-[220px]" data-testid="domain-radar-chart">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="var(--forma-rule-strong)" strokeDasharray="3 3" />
          <PolarAngleAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--forma-ink-secondary)', fontFamily: 'var(--font-sans)' }}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            itemStyle={{ color: 'var(--forma-invert-ink)', fontWeight: 600 }}
            formatter={(val) => [`${val} active weight`, 'Domain']}
          />
          <Radar
            name="Items"
            dataKey="items"
            stroke="var(--forma-chart-1)"
            strokeWidth={2.3}
            fill="var(--forma-chart-1)"
            fillOpacity={0.24}
            isAnimationActive
            animationDuration={480}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface StatusDonutChartProps {
  slices: StatusSlice[];
  total: number;
  onSelectStatus?: (status: 'active' | 'draft' | 'archived') => void;
}

export function StatusDonutChart({ slices, total, onSelectStatus }: StatusDonutChartProps) {
  const nonZero = useMemo(() => slices.filter((s) => s.value > 0), [slices]);
  const colorByStatus: Record<StatusSlice['status'], string> = {
    active: 'var(--forma-chart-1)',
    draft: 'var(--forma-chart-2)',
    archived: 'var(--forma-chart-4)',
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6" data-testid="status-chart">
      <div className="relative w-[176px] h-[176px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonZero.length > 0 ? nonZero : [{ name: 'Empty', status: 'draft' as const, value: 1 }]}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={79}
              paddingAngle={nonZero.length > 1 ? 5 : 0}
              cornerRadius={10}
              stroke="none"
              isAnimationActive
              animationBegin={0}
              animationDuration={450}
              onClick={(entry) => {
                const slice = entry as unknown as Partial<StatusSlice>;
                if (nonZero.length > 0 && slice?.status) {
                  onSelectStatus?.(slice.status);
                }
              }}
            >
              {nonZero.length > 0 ? (
                nonZero.map((s) => (
                  <Cell
                    key={s.status}
                    fill={colorByStatus[s.status]}
                    className="cursor-pointer outline-none"
                  />
                ))
              ) : (
                <Cell fill="var(--forma-rule)" />
              )}
            </Pie>
            {nonZero.length > 0 && (
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={{ color: 'var(--forma-invert-ink)', fontWeight: 600 }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-semibold text-ink tracking-[-0.04em] tabular-nums">
            {total}
          </span>
          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-ink-muted">
            Folios
          </span>
        </div>
      </div>

      <ul className="flex-1 w-full space-y-2">
        {slices.map((s) => {
          const pct = total === 0 ? 0 : Math.round((s.value / total) * 100);
          return (
            <li key={s.status}>
              <motion.button
                type="button"
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onSelectStatus?.(s.status)}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-full bg-canvas hover:bg-surface-muted transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-ink">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: colorByStatus[s.status] }}
                    aria-hidden="true"
                  />
                  {s.name}
                </span>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {s.value} · {pct}%
                </span>
              </motion.button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface RadialProgressProps {
  label?: string;
  subtitle?: string;
  percent: number;
  size?: number;
  stroke?: number;
}

export function RadialProgress({
  label,
  subtitle,
  percent,
  size = 96,
  stroke = 9,
}: RadialProgressProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--forma-surface-muted)"
            strokeWidth={stroke}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--forma-chart-1)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.78, ease: MOTION_EASE }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-display text-lg font-semibold text-ink tracking-[-0.03em] tabular-nums">
            {clamped}%
          </span>
        </div>
      </div>
      {(label || subtitle) && (
        <div className="min-w-0">
          {label && <p className="text-sm font-medium text-ink">{label}</p>}
          {subtitle && (
            <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}

interface SegmentedChecklistProps {
  tasks: TaskSummary;
}

/**
 * Tactile segmented pill progress bar showing real checklist completion.
 */
export function SegmentedChecklistBar({ tasks }: SegmentedChecklistProps) {
  const segments = Math.max(6, Math.min(12, tasks.total > 0 ? tasks.total : 8));
  const filled = tasks.total === 0 ? 0 : Math.round((tasks.completionRate / 100) * segments);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5" aria-label={`${tasks.completed} of ${tasks.total} checklist tasks complete`}>
        {Array.from({ length: segments }).map((_, i) => (
          <motion.span
            key={i}
            initial={{ scaleY: 0.3, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            transition={{ duration: 0.3, delay: i * 0.035, ease: MOTION_EASE }}
            className={`h-3 flex-1 rounded-full transition-colors ${
              i < filled ? 'bg-accent' : 'bg-surface-muted'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
        <span>{tasks.completed} done</span>
        <span>{tasks.pending} remaining</span>
      </div>
    </div>
  );
}

export function TaskProgressBar({ tasks }: SegmentedChecklistProps) {
  return <SegmentedChecklistBar tasks={tasks} />;
}

interface MiniConstellationProps {
  folios: Folio[];
  edges: LinkEdge[];
  activeId?: string;
  onSelectFolio?: (id: string) => void;
  height?: number;
}

/**
 * Compact interactive live Constellation widget with pulsing links & node selection.
 */
export function MiniConstellation({
  folios,
  edges,
  activeId,
  onSelectFolio,
  height = 240,
}: MiniConstellationProps) {
  const W = 420;
  const H = height;
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const nodes = useMemo(
    () => computeGraphLayout(folios.filter((f) => !f.isTrashed), edges, W, H),
    [folios, edges, H]
  );
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const focusId = hoveredId ?? activeId ?? nodes[0]?.id ?? null;
  const focusNode = focusId ? byId.get(focusId) : null;

  return (
    <div className="relative w-full" data-testid="mini-constellation">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none overflow-visible"
        role="img"
        aria-label="Interactive mini constellation preview"
      >
        {edges.map((edge, idx) => {
          const s = byId.get(edge.sourceId);
          const t = byId.get(edge.targetId);
          if (!s || !t) return null;
          const touches = edge.sourceId === focusId || edge.targetId === focusId;
          return (
            <motion.line
              key={`${edge.sourceId}-${edge.targetId}`}
              x1={s.x}
              y1={s.y}
              x2={t.x}
              y2={t.y}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: touches ? 0.92 : 0.25 }}
              transition={{ duration: 0.6, delay: idx * 0.025, ease: MOTION_EASE }}
              stroke={touches ? 'var(--forma-accent)' : 'var(--forma-rule-strong)'}
              strokeWidth={touches ? 1.8 : 1}
            />
          );
        })}

        {nodes.map((node, idx) => {
          const isFocus = node.id === focusId;
          const r = 6.5 + Math.min(node.degree, 5) * 1.6;
          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectFolio?.(node.id)}
              role={onSelectFolio ? 'button' : undefined}
              tabIndex={onSelectFolio ? 0 : undefined}
              aria-label={node.title}
              className="cursor-pointer focus:outline-none"
            >
              {isFocus && (
                <motion.circle
                  r={r + 8}
                  fill="none"
                  stroke="var(--forma-accent)"
                  strokeWidth="1.2"
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: [1, 1.18, 1], opacity: [0.65, 0.2, 0.65] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                />
              )}
              <motion.circle
                r={r}
                initial={{ scale: 0, opacity: 0 }}
                animate={{
                  scale: isFocus ? 1.18 : 1,
                  opacity: 1,
                }}
                transition={{ delay: idx * 0.04, ...MOTION_SPRING }}
                fill={isFocus ? 'var(--forma-accent)' : 'var(--forma-surface)'}
                stroke="var(--forma-accent)"
                strokeWidth={isFocus ? 2 : 1.4}
              />
            </g>
          );
        })}
      </svg>

      <AnimatePresence mode="wait">
        {focusNode && (
          <motion.div
            key={focusNode.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="mt-2 px-3 py-1.5 rounded-full bg-surface-muted inline-flex items-center gap-2 max-w-full"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
            <span className="text-xs font-medium text-ink truncate">{focusNode.title}</span>
            <span className="text-[10px] font-mono text-ink-muted shrink-0 tabular-nums">
              {focusNode.degree} links
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface HabitHeatmap30Cell {
  isoDate: string;
  label: string;
  doneCount: number;
  totalHabits: number;
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * 30-day Habit Consistency Heatmap grid in slate-cobalt OKLCH intensity tiers.
 */
export interface HeatmapLegendItem {
  level: HabitHeatmap30Cell['level'];
  label: string;
}

export function HabitConsistencyHeatmap30({
  cells,
  formatCellLabel,
  defaultCaption = 'Last 30 days · hover any day',
  legendItems,
}: {
  cells: HabitHeatmap30Cell[];
  formatCellLabel?: (cell: HabitHeatmap30Cell) => string;
  defaultCaption?: string;
  legendItems?: HeatmapLegendItem[];
}) {
  const [hovered, setHovered] = useState<HabitHeatmap30Cell | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || prefersReducedMotion()) return;
    const btns = Array.from(grid.querySelectorAll<HTMLButtonElement>('[data-hm30-cell]'));
    if (!btns.length) return;
    const anim = animate(btns, {
      opacity: [0, 1],
      scale: [0.76, 1],
      duration: 300,
      delay: stagger(14, { grid: [10, 3], from: 'first' }),
      ease: ANIME_EASE.outQuart,
      onComplete: () => {
        for (const el of btns) {
          el.style.removeProperty('opacity');
          el.style.removeProperty('transform');
        }
      },
    });
    return () => {
      anim.cancel();
      for (const el of btns) {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      }
    };
  }, []);

  const colorByLevel: Record<HabitHeatmap30Cell['level'], string> = {
    0: 'var(--forma-surface-muted)',
    1: 'var(--forma-chart-4)',
    2: 'var(--forma-chart-3)',
    3: 'var(--forma-chart-2)',
    4: 'var(--forma-chart-1)',
  };

  const describeCell = (cell: HabitHeatmap30Cell) =>
    formatCellLabel
      ? formatCellLabel(cell)
      : `${cell.label} · ${cell.doneCount}/${cell.totalHabits} habits`;

  return (
    <div className="space-y-4" data-testid="habit-heatmap-30">
      <div ref={gridRef} className="grid grid-cols-10 gap-1.5 sm:gap-2">
        {cells.map((cell) => {
          return (
            <button
              key={cell.isoDate}
              data-hm30-cell=""
              type="button"
              aria-label={describeCell(cell)}
              onMouseEnter={() => setHovered(cell)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(cell)}
              onBlur={() => setHovered(null)}
              style={{ backgroundColor: colorByLevel[cell.level] }}
              className="aspect-square w-full rounded-lg cursor-pointer transition-transform duration-150 hover:scale-[1.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rule text-[11px] font-mono tabular-nums">
        <span className="text-ink-secondary min-h-[1rem]">
          {hovered ? describeCell(hovered) : defaultCaption}
        </span>
        {legendItems ? (
          <div className="inline-flex flex-wrap items-center gap-2.5 text-ink-muted">
            {legendItems.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-[4px]"
                  style={{ backgroundColor: colorByLevel[item.level] }}
                  aria-hidden="true"
                />
                {item.label}
              </span>
            ))}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-ink-muted">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className="w-2.5 h-2.5 rounded-[4px]"
                style={{ backgroundColor: colorByLevel[lvl] }}
                aria-hidden="true"
              />
            ))}
            <span>More</span>
          </div>
        )}
      </div>
    </div>
  );
}

export interface FocusHoursBarDatum {
  isoDate: string;
  label: string;
  focusHours: number;
  scheduledHours: number;
  totalHours: number;
  focusMinutes: number;
  scheduledMinutes: number;
}

/**
 * 7-day Focus Hours bar chart combining saved focus timer logs and scheduled calendar blocks.
 */
export function WeeklyFocusHoursChart({ data }: { data: FocusHoursBarDatum[] }) {
  const hasAny = data.some((d) => d.totalHours > 0);

  if (!hasAny) {
    return (
      <div className="h-[200px] flex items-center justify-center text-xs text-ink-muted text-center px-6 leading-relaxed">
        Complete a focus session or block time on Calendar to see your 7-day hours here.
      </div>
    );
  }

  return (
    <div className="space-y-2.5" data-testid="weekly-focus-hours-chart">
      <div className="w-full h-[196px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
            <defs>
              <linearGradient id="formaFocusGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--forma-chart-1)" stopOpacity={1} />
                <stop offset="100%" stopColor="var(--forma-chart-2)" stopOpacity={0.85} />
              </linearGradient>
              <linearGradient id="formaSchedGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--forma-chart-3)" stopOpacity={0.85} />
                <stop offset="100%" stopColor="var(--forma-chart-4)" stopOpacity={0.65} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 5" vertical={false} stroke="var(--forma-rule-strong)" opacity={0.45} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'var(--forma-ink-muted)', fontFamily: 'var(--font-mono)' }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v}h`}
              tick={{ fontSize: 11, fill: 'var(--forma-ink-muted)', fontFamily: 'var(--font-mono)' }}
            />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={{ fill: 'var(--forma-surface-muted)', radius: 8 }}
              itemStyle={{ color: 'var(--forma-invert-ink)', fontWeight: 500, fontFamily: 'var(--font-mono)' }}
              labelStyle={{
                color: 'var(--forma-invert-muted)',
                fontSize: 10,
                marginBottom: 4,
                fontFamily: 'var(--font-mono)',
              }}
              formatter={(value, name) => [`${Number(value).toFixed(1)}h`, name === 'focusHours' ? 'Focus timer' : 'Scheduled']}
            />
            <Bar
              dataKey="focusHours"
              stackId="hours"
              fill="url(#formaFocusGrad)"
              radius={[0, 0, 6, 6]}
              maxBarSize={32}
              isAnimationActive
              animationDuration={240}
            />
            <Bar
              dataKey="scheduledHours"
              stackId="hours"
              fill="url(#formaSchedGrad)"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
              isAnimationActive
              animationDuration={240}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-end gap-4 text-[11px] font-mono text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[4px]" style={{ backgroundColor: 'var(--forma-chart-1)' }} />
          Focus timer
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[4px]" style={{ backgroundColor: 'var(--forma-chart-3)' }} />
          Scheduled
        </span>
      </div>
    </div>
  );
}

