import { useState } from 'react';

export interface LifeBalanceDatum {
  area: string;
  score: number;
}

const LEVELS = [0.25, 0.5, 0.75, 1];
const CX = 180;
const CY = 114;
const RADIUS = 74;
const LABEL_RADIUS = 92;

function pointAt(angleRad: number, radius: number) {
  return {
    x: CX + Math.cos(angleRad) * radius,
    y: CY + Math.sin(angleRad) * radius,
  };
}

function shortAreaLabel(label: string): string {
  if (label === 'Personal Growth') return 'Growth';
  if (label === 'Career & Work') return 'Work';
  if (label === 'Relationships') return 'People';
  if (label.length > 11) return `${label.slice(0, 10)}…`;
  return label;
}

export function LifeBalanceRadar({ data }: { data: LifeBalanceDatum[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const count = data.length;
  if (count === 0) return null;

  const angleStep = (Math.PI * 2) / count;
  const startAngle = -Math.PI / 2;

  const points = data.map((item, idx) => {
    const angle = startAngle + idx * angleStep;
    const score = Math.max(0, Math.min(100, item.score));
    const vertex = pointAt(angle, (score / 100) * RADIUS);
    const outer = pointAt(angle, RADIUS);
    const labelPos = pointAt(angle, LABEL_RADIUS);
    const cos = Math.cos(angle);
    const textAnchor: 'start' | 'middle' | 'end' =
      cos > 0.28 ? 'start' : cos < -0.28 ? 'end' : 'middle';

    return {
      ...item,
      score,
      vx: vertex.x,
      vy: vertex.y,
      ox: outer.x,
      oy: outer.y,
      lx: labelPos.x,
      ly: labelPos.y,
      textAnchor,
    };
  });

  const polygonPoints = points.map((p) => `${p.vx.toFixed(1)},${p.vy.toFixed(1)}`).join(' ');
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <div className="relative w-full h-[220px] select-none" data-testid="overview-area-radar">
      <svg
        viewBox="0 0 360 228"
        className="w-full h-full overflow-visible"
        role="img"
        aria-label="Life Balance across 8 domains"
      >
        {/* Concentric octagonal rings */}
        {LEVELS.map((ratio) => {
          const ringPts = points
            .map((_, idx) => {
              const p = pointAt(startAngle + idx * angleStep, RADIUS * ratio);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ratio}
              points={ringPts}
              fill="none"
              stroke="var(--forma-rule-strong)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          );
        })}

        {/* Radial spokes & domain labels */}
        {points.map((p, idx) => (
          <g key={p.area}>
            <line
              x1={CX}
              y1={CY}
              x2={p.ox.toFixed(1)}
              y2={p.oy.toFixed(1)}
              stroke="var(--forma-rule)"
              strokeWidth={1}
            />
            <text
              x={p.lx.toFixed(1)}
              y={(p.ly + 3).toFixed(1)}
              textAnchor={p.textAnchor}
              fill={hoveredIdx === idx ? 'var(--forma-ink)' : 'var(--forma-ink-secondary)'}
              fontSize="9.5"
              fontWeight={hoveredIdx === idx ? 600 : 400}
              style={{ fontFamily: 'var(--font-sans)' }}
            >
              {shortAreaLabel(p.area)}
            </text>
          </g>
        ))}

        {/* Score polygon */}
        <polygon
          points={polygonPoints}
          fill="var(--forma-chart-1)"
          fillOpacity={0.22}
          stroke="var(--forma-chart-1)"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* Interactive vertices */}
        {points.map((p, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={`${p.area}-pt`}
              tabIndex={0}
              role="button"
              aria-label={`${p.area}: ${p.score} percent`}
              className="cursor-pointer outline-none"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx((curr) => (curr === idx ? null : curr))}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx((curr) => (curr === idx ? null : curr))}
            >
              <circle cx={p.vx} cy={p.vy} r={12} fill="transparent" />
              <circle
                cx={p.vx}
                cy={p.vy}
                r={isHovered ? 4.5 : 2.75}
                fill="var(--forma-chart-1)"
                stroke="var(--forma-surface)"
                strokeWidth={1.5}
              />
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 right-2 rounded-[14px] border px-3 py-1.5 text-xs shadow-sm"
          style={{
            backgroundColor: 'var(--forma-invert-bg)',
            borderColor: 'var(--forma-invert-rule)',
            color: 'var(--forma-invert-ink)',
          }}
        >
          <span className="font-medium">{activePoint.area}</span>
          <span className="ml-2 font-mono tabular-nums">{activePoint.score}</span>
        </div>
      )}
    </div>
  );
}
