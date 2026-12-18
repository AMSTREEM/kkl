import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import {
  AgencyClient,
  ClientStage,
  CurrencyCode,
  DomainType,
  HabitItem,
  TaskItem,
  VaultEntry,
} from '../types/os';
import { formatCurrency } from '../utils/osLogic';
import { EASE_SETTLE, isReducedMotionActive } from '../utils/motionConfig';
import { buildOrbitalFocusCoreModel, OrbitalSatelliteNode } from '../utils/visualDiagrams';
import { LivePulseDot } from './MotionPrimitives';

function domainMarkerColor(domain: DomainType): string {
  if (domain === 'student') return 'var(--domain-student)';
  if (domain === 'agency') return 'var(--domain-agency)';
  return 'var(--accent-primary)';
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function toSvgCoords(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } | null {
  if (!svg) return null;
  const rect = svg.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * viewW,
    y: ((clientY - rect.top) / rect.height) * viewH,
  };
}

// ============================================================================
// 1. PRECISION ORBITAL FOCUS CORE (OVERVIEW INSTRUMENT)
// ============================================================================

export interface OrbitalFocusInstrumentProps {
  tasks: TaskItem[];
  habits: HabitItem[];
  todayIso: string;
  focusTask: TaskItem | null;
  focusDurationMin: number;
  secondsLeft: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onSelectDuration: (minutes: number) => void;
  onClearFocusTask: () => void;
  onStartTaskFocus: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onInspectTask?: (taskId: string) => void;
}

export const OrbitalFocusInstrument: React.FC<OrbitalFocusInstrumentProps> = ({
  tasks,
  habits,
  todayIso,
  focusTask,
  focusDurationMin,
  secondsLeft,
  timerRunning,
  onToggleTimer,
  onResetTimer,
  onSelectDuration,
  onClearFocusTask,
  onStartTaskFocus,
  onToggleTask,
  onInspectTask,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [orbitPhaseDeg, setOrbitPhaseDeg] = useState(0);
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [htmlDropHot, setHtmlDropHot] = useState(false);
  const [rippleAt, setRippleAt] = useState<{ id: string; x: number; y: number; key: number } | null>(null);

  const [dragState, setDragState] = useState<{
    task: TaskItem;
    originX: number;
    originY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const model = useMemo(
    () => buildOrbitalFocusCoreModel({ tasks, habits, todayIso }),
    [tasks, habits, todayIso],
  );

  const viewW = 360;
  const viewH = 264;
  const cx = viewW / 2;
  const cy = viewH / 2;
  const innerRadius = 74;
  const outerRadius = 110;
  const coreRadius = 40;

  // Serene watchmaker orbital sweep (~1.2 deg/s), paused on hover/drag or reduced motion
  useEffect(() => {
    if (isReducedMotionActive() || hoveredTaskId || dragState) return;
    let frameId = 0;
    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = now - lastTs;
      if (dt >= 40) {
        lastTs = now;
        setOrbitPhaseDeg((prev) => (prev + dt * 0.0022) % 360);
      }
      frameId = window.requestAnimationFrame(step);
    };
    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [dragState, hoveredTaskId]);

  const positionedSatellites = useMemo(() => {
    return model.satellites.map((sat: OrbitalSatelliteNode) => {
      const r = sat.ring === 'inner' ? innerRadius : outerRadius;
      const dir = sat.ring === 'inner' ? 1 : -0.68;
      const angleDeg = sat.angleDeg + orbitPhaseDeg * dir;
      const rad = (angleDeg * Math.PI) / 180;
      return {
        ...sat,
        r,
        x: Number((cx + r * Math.cos(rad)).toFixed(2)),
        y: Number((cy + r * Math.sin(rad)).toFixed(2)),
      };
    });
  }, [cx, cy, model.satellites, orbitPhaseDeg]);

  const totalSec = Math.max(60, focusDurationMin * 60);
  const progressRatio = Math.max(0, Math.min(1, (totalSec - secondsLeft) / totalSec));
  const sweepCircumference = 2 * Math.PI * (coreRadius - 4);
  const sweepOffset = sweepCircumference * (1 - progressRatio);

  const isPointerOverCore = useMemo(() => {
    if (!dragState || !dragState.moved) return false;
    return Math.hypot(dragState.curX - cx, dragState.curY - cy) <= coreRadius + 10;
  }, [cx, cy, dragState]);

  const hoveredSatellite = useMemo(
    () => positionedSatellites.find((s) => s.taskId === hoveredTaskId) ?? null,
    [hoveredTaskId, positionedSatellites],
  );

  // Calibrated outer degree ticks (36 crisp 1px watch ticks)
  const bezelTicks = useMemo(() => {
    return Array.from({ length: 36 }, (_, idx) => {
      const deg = idx * 10;
      const rad = (deg * Math.PI) / 180;
      const major = idx % 3 === 0;
      const r1 = outerRadius + 8;
      const r2 = outerRadius + (major ? 13 : 10);
      return {
        id: idx,
        major,
        x1: cx + r1 * Math.cos(rad),
        y1: cy + r1 * Math.sin(rad),
        x2: cx + r2 * Math.cos(rad),
        y2: cy + r2 * Math.sin(rad),
      };
    });
  }, [cx, cy]);

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-oryn-task-id')) {
          e.preventDefault();
          if (!htmlDropHot) setHtmlDropHot(true);
        }
      }}
      onDragLeave={() => setHtmlDropHot(false)}
      onDrop={(e) => {
        setHtmlDropHot(false);
        const taskId = e.dataTransfer.getData('application/x-oryn-task-id');
        if (!taskId) return;
        e.preventDefault();
        const found = tasks.find((t) => t.id === taskId);
        if (found) onStartTaskFocus(found);
      }}
      className="flex flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Orbital Focus Core
            </span>
            {timerRunning && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--accent-primary)]">
                <LivePulseDot size="xs" />
                Live
              </span>
            )}
          </div>
          <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
            {focusTask ? focusTask.title : 'Drag a node to center core · Click node to complete'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {[15, 25, 45, 60].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSelectDuration(m)}
              className={`rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors cursor-pointer ${
                focusDurationMin === m
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-faint)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
      </div>

      {/* Concentric Hairline Orbital Instrument */}
      <div className="relative my-2 flex items-center justify-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="h-[236px] w-full max-w-[380px] select-none overflow-visible touch-none"
          role="region"
          aria-label="Orbital Focus Core priority instrument"
          onPointerMove={(e) => {
            if (!dragState) return;
            const pt = toSvgCoords(svgRef.current, e.clientX, e.clientY, viewW, viewH);
            if (!pt) return;
            const moved =
              dragState.moved || Math.hypot(pt.x - dragState.originX, pt.y - dragState.originY) > 5;
            setDragState({ ...dragState, curX: pt.x, curY: pt.y, moved });
          }}
          onPointerUp={() => {
            if (!dragState) return;
            const current = dragState;
            setDragState(null);
            if (current.moved) {
              if (Math.hypot(current.curX - cx, current.curY - cy) <= coreRadius + 10) {
                onStartTaskFocus(current.task);
              }
            } else {
              setRippleAt({
                id: current.task.id,
                x: current.originX,
                y: current.originY,
                key: Date.now(),
              });
              onToggleTask(current.task.id);
            }
          }}
          onPointerCancel={() => setDragState(null)}
        >
          {/* Orthogonal Axis Crosshairs */}
          <line
            x1={cx - outerRadius - 20}
            y1={cy}
            x2={cx + outerRadius + 20}
            y2={cy}
            stroke="var(--border-subtle)"
            strokeWidth={0.75}
            opacity={0.45}
          />
          <line
            x1={cx}
            y1={cy - outerRadius - 14}
            x2={cx}
            y2={cy + outerRadius + 14}
            stroke="var(--border-subtle)"
            strokeWidth={0.75}
            opacity={0.45}
          />

          {/* Calibrated Degree Ticks */}
          {bezelTicks.map((t) => (
            <line
              key={t.id}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.major ? 'var(--border-strong)' : 'var(--border-subtle)'}
              strokeWidth={t.major ? 1 : 0.75}
              opacity={t.major ? 0.65 : 0.35}
            />
          ))}

          {/* Solid 1px Concentric Orbital Tracks */}
          <circle
            cx={cx}
            cy={cy}
            r={outerRadius}
            fill="none"
            stroke="var(--border-default)"
            strokeWidth={1}
            opacity={0.65}
          />
          <circle
            cx={cx}
            cy={cy}
            r={innerRadius}
            fill="none"
            stroke="var(--border-default)"
            strokeWidth={1}
            opacity={0.85}
          />

          {/* Drag Tether Filament */}
          {dragState && dragState.moved && (
            <line
              x1={dragState.curX}
              y1={dragState.curY}
              x2={cx}
              y2={cy}
              stroke={isPointerOverCore ? 'var(--accent-primary)' : 'var(--text-secondary)'}
              strokeWidth={1.2}
              opacity={isPointerOverCore ? 0.9 : 0.45}
            />
          )}

          {/* Central Focus Core Dial */}
          <g>
            <circle
              cx={cx}
              cy={cy}
              r={coreRadius + 6}
              fill="none"
              stroke={isPointerOverCore || htmlDropHot ? 'var(--accent-primary)' : 'var(--border-subtle)'}
              strokeWidth={isPointerOverCore || htmlDropHot ? 1.5 : 1}
              opacity={isPointerOverCore || htmlDropHot ? 0.95 : 0.55}
              style={{ transition: 'stroke 180ms ease, opacity 180ms ease' }}
            />
            <circle
              cx={cx}
              cy={cy}
              r={coreRadius}
              fill={isPointerOverCore || htmlDropHot ? 'var(--bg-active)' : 'var(--bg-canvas)'}
              stroke={timerRunning || focusTask ? 'var(--accent-primary)' : 'var(--border-strong)'}
              strokeWidth={1.25}
            />
            {/* Radial Progress Track */}
            <circle
              cx={cx}
              cy={cy}
              r={coreRadius - 4}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth={2.5}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
            {/* Animated Radial Progress Sweep */}
            <motion.circle
              cx={cx}
              cy={cy}
              r={coreRadius - 4}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeDasharray={sweepCircumference}
              initial={false}
              animate={{ strokeDashoffset: sweepOffset }}
              transition={{ duration: 0.4, ease: EASE_SETTLE }}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
            {timerRunning && (
              <motion.circle
                cx={cx}
                cy={cy}
                r={coreRadius - 4}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeOpacity={0.45}
                strokeDasharray={`10 ${Math.max(10, sweepCircumference - 10)}`}
                style={{ transformOrigin: `${cx}px ${cy}px` }}
                animate={{ rotate: 360 }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'linear' }}
              />
            )}
            <text
              x={cx}
              y={cy + 3}
              textAnchor="middle"
              fill="var(--text-primary)"
              fontSize="13.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatClock(secondsLeft)}
            </text>
            <text
              x={cx}
              y={cy + 16}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="8.5"
              fontFamily="var(--font-mono)"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {focusTask ? 'FOCUSED' : `${model.overallPercent}% DAY`}
            </text>
          </g>

          {/* 220ms Crisp Completion Ripple */}
          {rippleAt && (
            <circle
              key={rippleAt.key}
              cx={rippleAt.x}
              cy={rippleAt.y}
              r={7}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth={1.5}
              className="oryn-ripple-pop pointer-events-none"
            />
          )}

          {/* Orbiting Machined Priority Nodes (8px–10px markers + clean floating labels) */}
          {positionedSatellites.map((sat) => {
            const isDraggingThis = dragState?.task.id === sat.taskId && dragState.moved;
            const nodeX = isDraggingThis && dragState ? dragState.curX : sat.x;
            const nodeY = isDraggingThis && dragState ? dragState.curY : sat.y;
            const isHovered = hoveredTaskId === sat.taskId;
            const isFocused = focusTask?.id === sat.taskId;
            const markerColor = domainMarkerColor(sat.domain);
            const markerRadius = sat.ring === 'inner' ? 5 : 4.25; // 10px & 8.5px machined nodes
            const rightSide = nodeX >= cx;

            return (
              <g
                key={sat.id}
                role="button"
                tabIndex={0}
                aria-label={`${sat.title}. Click to toggle completion, drag to center core to focus`}
                className="cursor-grab active:cursor-grabbing focus:outline-none"
                onMouseEnter={() => setHoveredTaskId(sat.taskId)}
                onMouseLeave={() => setHoveredTaskId((cur) => (cur === sat.taskId ? null : cur))}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const pt = toSvgCoords(svgRef.current, e.clientX, e.clientY, viewW, viewH);
                  if (!pt) return;
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  setDragState({
                    task: sat.task,
                    originX: sat.x,
                    originY: sat.y,
                    curX: pt.x,
                    curY: pt.y,
                    moved: false,
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    onStartTaskFocus(sat.task);
                  } else if (e.key === ' ') {
                    e.preventDefault();
                    onToggleTask(sat.task.id);
                  }
                }}
              >
                <circle cx={nodeX} cy={nodeY} r={14} fill="transparent" />
                {(isFocused || isHovered) && (
                  <circle
                    cx={nodeX}
                    cy={nodeY}
                    r={markerRadius + 4}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={1}
                    opacity={0.75}
                  />
                )}
                <circle
                  cx={nodeX}
                  cy={nodeY}
                  r={markerRadius}
                  fill={sat.done ? 'var(--bg-canvas)' : isFocused ? 'var(--accent-primary)' : markerColor}
                  stroke={sat.done ? 'var(--border-strong)' : 'var(--bg-canvas)'}
                  strokeWidth={1.3}
                  opacity={sat.done ? 0.55 : 1}
                />
                <text
                  x={rightSide ? nodeX + 9 : nodeX - 9}
                  y={nodeY + 3}
                  textAnchor={rightSide ? 'start' : 'end'}
                  fontSize="10"
                  fontWeight={isHovered || isFocused ? 600 : 500}
                  fill={
                    sat.done
                      ? 'var(--text-faint)'
                      : isHovered || isFocused
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)'
                  }
                  textDecoration={sat.done ? 'line-through' : undefined}
                >
                  {sat.title.length > 16 ? `${sat.title.slice(0, 15)}…` : sat.title}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bottom Precision Instrument Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
        <div className="min-w-0 flex-1 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
          {hoveredSatellite ? (
            <span className="truncate block text-[var(--text-primary)]">
              {hoveredSatellite.title} · {hoveredSatellite.priority.toUpperCase()}
              {hoveredSatellite.task.durationMinutes ? ` · ${hoveredSatellite.task.durationMinutes}m` : ''}
            </span>
          ) : (
            <span className="truncate block">
              {model.satellites.length} orbital nodes · {model.tasksDoneToday}/{model.tasksTotalToday} done
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {focusTask && (
            <>
              {onInspectTask && (
                <button
                  type="button"
                  onClick={() => onInspectTask(focusTask.id)}
                  className="h-7 rounded-[4px] border border-[var(--border-subtle)] px-2 font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Inspect
                </button>
              )}
              <button
                type="button"
                onClick={onClearFocusTask}
                className="h-7 rounded-[4px] border border-[var(--border-subtle)] px-2 font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleTimer}
            aria-label={timerRunning ? 'Pause focus timer' : 'Start focus timer'}
            className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-2.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{timerRunning ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={onResetTimer}
            aria-label="Reset focus timer"
            className="grid h-7 w-7 place-items-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. AGENCY CRM — CONCENTRIC 1PX ORBITAL PIPELINE RADAR
// ============================================================================

const AGENCY_RINGS: Array<{
  stage: ClientStage;
  label: string;
  radius: number;
}> = [
  { stage: 'active', label: 'Active Retainer', radius: 42 },
  { stage: 'proposal', label: 'Proposal', radius: 82 },
  { stage: 'discovery', label: 'Discovery', radius: 118 },
  { stage: 'lead', label: 'Lead', radius: 154 },
];

export interface AgencyOrbitalRadarProps {
  clients: AgencyClient[];
  currencyCode: CurrencyCode;
  onMoveStage: (clientId: string, nextStage: ClientStage) => void;
  onSelectClient: (clientId: string) => void;
}

export const AgencyOrbitalRadar: React.FC<AgencyOrbitalRadarProps> = ({
  clients,
  currencyCode,
  onMoveStage,
  onSelectClient,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredClientId, setHoveredClientId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    client: AgencyClient;
    originX: number;
    originY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const viewW = 720;
  const viewH = 360;
  const cx = viewW / 2;
  const cy = viewH / 2;

  const activeClients = useMemo(
    () => clients.filter((c) => c.stage !== 'completed'),
    [clients],
  );

  const nodes = useMemo(() => {
    const byStage = new Map<ClientStage, AgencyClient[]>();
    for (const r of AGENCY_RINGS) byStage.set(r.stage, []);
    for (const c of activeClients) {
      const list = byStage.get(c.stage);
      if (list) list.push(c);
    }

    const result: Array<{ client: AgencyClient; x: number; y: number; ringRadius: number }> = [];
    AGENCY_RINGS.forEach((ring, ringIdx) => {
      const list = byStage.get(ring.stage) ?? [];
      list.forEach((client, idx) => {
        const angle = -Math.PI / 2 + ringIdx * 0.45 + (idx / Math.max(1, list.length)) * Math.PI * 2;
        result.push({
          client,
          ringRadius: ring.radius,
          x: Number((cx + ring.radius * Math.cos(angle)).toFixed(1)),
          y: Number((cy + ring.radius * Math.sin(angle)).toFixed(1)),
        });
      });
    });
    return result;
  }, [activeClients, cx, cy]);

  const targetStageFromDistance = (dist: number): ClientStage => {
    let closest = AGENCY_RINGS[0];
    let bestDiff = Math.abs(dist - closest.radius);
    for (const ring of AGENCY_RINGS) {
      const diff = Math.abs(dist - ring.radius);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = ring;
      }
    }
    return closest.stage;
  };

  const dragTargetStage = useMemo(() => {
    if (!dragState || !dragState.moved) return null;
    const dist = Math.hypot(dragState.curX - cx, dragState.curY - cy);
    return targetStageFromDistance(dist);
  }, [cx, cy, dragState]);

  const hoveredNode = nodes.find((n) => n.client.id === hoveredClientId) ?? null;

  return (
    <section
      aria-label="Agency orbital pipeline radar"
      className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Orbital Pipeline Radar
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Drag client nodes inward or outward across rings to advance stages · Click to inspect
          </p>
        </div>
        <div className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
          {hoveredNode ? (
            <span>
              {hoveredNode.client.company} ·{' '}
              <strong className="text-[var(--text-primary)]">
                {formatCurrency(hoveredNode.client.monthlyValue, currencyCode)}/mo
              </strong>
            </span>
          ) : (
            <span className="text-[var(--text-faint)]">
              {activeClients.length} active accounts
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="mx-auto block h-[340px] w-full max-w-[740px] select-none touch-none overflow-visible"
          onPointerMove={(e) => {
            if (!dragState) return;
            const pt = toSvgCoords(svgRef.current, e.clientX, e.clientY, viewW, viewH);
            if (!pt) return;
            const moved =
              dragState.moved || Math.hypot(pt.x - dragState.originX, pt.y - dragState.originY) > 5;
            setDragState({ ...dragState, curX: pt.x, curY: pt.y, moved });
          }}
          onPointerUp={() => {
            if (!dragState) return;
            const current = dragState;
            setDragState(null);
            if (current.moved) {
              const dist = Math.hypot(current.curX - cx, current.curY - cy);
              const nextStage = targetStageFromDistance(dist);
              if (nextStage !== current.client.stage) {
                onMoveStage(current.client.id, nextStage);
              }
            } else {
              onSelectClient(current.client.id);
            }
          }}
          onPointerCancel={() => setDragState(null)}
        >
          {/* Orthogonal Hairline Axes */}
          <line
            x1={cx - 178}
            y1={cy}
            x2={cx + 178}
            y2={cy}
            stroke="var(--border-subtle)"
            strokeWidth={0.75}
            opacity={0.45}
          />
          <line
            x1={cx}
            y1={cy - 170}
            x2={cx}
            y2={cy + 170}
            stroke="var(--border-subtle)"
            strokeWidth={0.75}
            opacity={0.45}
          />

          {/* 4 Concentric Solid 1px Stage Rings */}
          {AGENCY_RINGS.map((ring) => {
            const isTarget = dragTargetStage === ring.stage;
            return (
              <g key={ring.stage}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={ring.radius}
                  fill={ring.stage === 'active' ? 'var(--bg-sunken)' : 'none'}
                  fillOpacity={ring.stage === 'active' ? 0.55 : 0}
                  stroke={isTarget ? 'var(--accent-primary)' : 'var(--border-default)'}
                  strokeWidth={isTarget ? 1.5 : 1}
                  opacity={isTarget ? 0.95 : 0.65}
                  style={{ transition: 'stroke 180ms ease, stroke-width 180ms ease, opacity 180ms ease' }}
                />
                <text
                  x={cx}
                  y={cy - ring.radius + 11}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fill={isTarget ? 'var(--accent-primary)' : 'var(--text-faint)'}
                >
                  {ring.label.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Client Machined Nodes with Spring Snap */}
          {nodes.map((n) => {
            const isDragging = dragState?.client.id === n.client.id && dragState.moved;
            const px = isDragging && dragState ? dragState.curX : n.x;
            const py = isDragging && dragState ? dragState.curY : n.y;
            const isHovered = hoveredClientId === n.client.id;
            const rightSide = px >= cx;

            return (
              <motion.g
                key={n.client.id}
                initial={false}
                animate={{ x: px, y: py }}
                transition={
                  isDragging
                    ? { duration: 0 }
                    : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
                }
                role="button"
                tabIndex={0}
                aria-label={`${n.client.company}, ${n.client.stage}`}
                className="cursor-grab active:cursor-grabbing focus:outline-none"
                onMouseEnter={() => setHoveredClientId(n.client.id)}
                onMouseLeave={() => setHoveredClientId((c) => (c === n.client.id ? null : c))}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const pt = toSvgCoords(svgRef.current, e.clientX, e.clientY, viewW, viewH);
                  if (!pt) return;
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  setDragState({
                    client: n.client,
                    originX: n.x,
                    originY: n.y,
                    curX: pt.x,
                    curY: pt.y,
                    moved: false,
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectClient(n.client.id);
                  }
                }}
              >
                <circle cx={0} cy={0} r={14} fill="transparent" />
                {isHovered && (
                  <circle
                    cx={0}
                    cy={0}
                    r={9}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={1}
                  />
                )}
                <circle
                  cx={0}
                  cy={0}
                  r={n.client.stage === 'active' ? 5.5 : 4.5}
                  fill={n.client.stage === 'active' ? 'var(--accent-primary)' : 'var(--text-primary)'}
                  stroke="var(--bg-canvas)"
                  strokeWidth={1.3}
                />
                <text
                  x={rightSide ? 10 : -10}
                  y={3.5}
                  textAnchor={rightSide ? 'start' : 'end'}
                  fontSize="10.5"
                  fontWeight={isHovered ? 600 : 500}
                  fill={isHovered ? 'var(--text-primary)' : 'var(--text-secondary)'}
                >
                  {n.client.company}
                </text>
              </motion.g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

// ============================================================================
// 3. PERSONAL CRM — CONCENTRIC PROXIMITY ORBITAL RADAR
// ============================================================================

type ContactRingId = 'inner' | 'upcoming' | 'overdue';

const CRM_RINGS: Array<{ id: ContactRingId; label: string; radius: number }> = [
  { id: 'inner', label: 'Steady Core', radius: 46 },
  { id: 'upcoming', label: 'Scheduled', radius: 98 },
  { id: 'overdue', label: 'Needs Touchpoint', radius: 146 },
];

export interface PersonalCrmOrbitalRadarProps {
  contacts: VaultEntry[];
  todayIso: string;
  onMarkContactedToday: (contact: VaultEntry) => void;
  onScheduleFollowUp: (contact: VaultEntry) => void;
  onSelectContact: (contactId: string) => void;
}

export const PersonalCrmOrbitalRadar: React.FC<PersonalCrmOrbitalRadarProps> = ({
  contacts,
  todayIso,
  onMarkContactedToday,
  onScheduleFollowUp,
  onSelectContact,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    contact: VaultEntry;
    currentRing: ContactRingId;
    originX: number;
    originY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const viewW = 720;
  const viewH = 340;
  const cx = viewW / 2;
  const cy = viewH / 2;

  const ringOf = (contact: VaultEntry): ContactRingId => {
    if (contact.contactFollowUpDate && contact.contactFollowUpDate <= todayIso) return 'overdue';
    if (contact.contactFollowUpDate && contact.contactFollowUpDate > todayIso) return 'upcoming';
    return 'inner';
  };

  const nodes = useMemo(() => {
    const groups: Record<ContactRingId, VaultEntry[]> = {
      inner: [],
      upcoming: [],
      overdue: [],
    };
    for (const c of contacts) groups[ringOf(c)].push(c);

    const out: Array<{ contact: VaultEntry; ring: ContactRingId; x: number; y: number }> = [];
    CRM_RINGS.forEach((ringDef, rIdx) => {
      const list = groups[ringDef.id];
      list.forEach((contact, idx) => {
        const angle = -Math.PI / 2 + rIdx * 0.52 + (idx / Math.max(1, list.length)) * Math.PI * 2;
        out.push({
          contact,
          ring: ringDef.id,
          x: Number((cx + ringDef.radius * Math.cos(angle)).toFixed(1)),
          y: Number((cy + ringDef.radius * Math.sin(angle)).toFixed(1)),
        });
      });
    });
    return out;
  }, [contacts, cx, cy, todayIso]);

  const closestRing = (dist: number): ContactRingId => {
    let best = CRM_RINGS[0];
    let diff = Math.abs(dist - best.radius);
    for (const r of CRM_RINGS) {
      const d = Math.abs(dist - r.radius);
      if (d < diff) {
        diff = d;
        best = r;
      }
    }
    return best.id;
  };

  const dragTargetRing = useMemo(() => {
    if (!dragState || !dragState.moved) return null;
    return closestRing(Math.hypot(dragState.curX - cx, dragState.curY - cy));
  }, [cx, cy, dragState]);

  const hovered = nodes.find((n) => n.contact.id === hoveredId) ?? null;

  return (
    <section
      aria-label="Personal CRM proximity orbital radar"
      className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Relationship Proximity Radar
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Drag any contact inward to Steady Core to mark contacted today · Click node to inspect
          </p>
        </div>
        <div className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
          {hovered ? (
            <span>
              {hovered.contact.title}
              {hovered.contact.contactFollowUpDate
                ? ` · Follow-up ${hovered.contact.contactFollowUpDate}`
                : ' · Steady cadence'}
            </span>
          ) : (
            <span className="text-[var(--text-faint)]">{contacts.length} contacts</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="mx-auto block h-[320px] w-full max-w-[740px] select-none touch-none overflow-visible"
          onPointerMove={(e) => {
            if (!dragState) return;
            const pt = toSvgCoords(svgRef.current, e.clientX, e.clientY, viewW, viewH);
            if (!pt) return;
            const moved =
              dragState.moved || Math.hypot(pt.x - dragState.originX, pt.y - dragState.originY) > 5;
            setDragState({ ...dragState, curX: pt.x, curY: pt.y, moved });
          }}
          onPointerUp={() => {
            if (!dragState) return;
            const current = dragState;
            setDragState(null);
            if (current.moved) {
              const target = closestRing(Math.hypot(current.curX - cx, current.curY - cy));
              if (target === 'inner' && current.currentRing !== 'inner') {
                onMarkContactedToday(current.contact);
              } else if (target !== 'inner' && target !== current.currentRing) {
                onScheduleFollowUp(current.contact);
              }
            } else {
              onSelectContact(current.contact.id);
            }
          }}
          onPointerCancel={() => setDragState(null)}
        >
          <line
            x1={cx - 168}
            y1={cy}
            x2={cx + 168}
            y2={cy}
            stroke="var(--border-subtle)"
            strokeWidth={0.75}
            opacity={0.45}
          />
          <line
            x1={cx}
            y1={cy - 160}
            x2={cx}
            y2={cy + 160}
            stroke="var(--border-subtle)"
            strokeWidth={0.75}
            opacity={0.45}
          />

          {CRM_RINGS.map((ring) => {
            const isTarget = dragTargetRing === ring.id;
            return (
              <g key={ring.id}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={ring.radius}
                  fill={ring.id === 'inner' ? 'var(--bg-sunken)' : 'none'}
                  fillOpacity={ring.id === 'inner' ? 0.55 : 0}
                  stroke={isTarget ? 'var(--accent-primary)' : 'var(--border-default)'}
                  strokeWidth={isTarget ? 1.5 : 1}
                  opacity={isTarget ? 0.95 : 0.65}
                  style={{ transition: 'stroke 180ms ease, stroke-width 180ms ease' }}
                />
                <text
                  x={cx}
                  y={cy - ring.radius + 11}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fill={isTarget ? 'var(--accent-primary)' : 'var(--text-faint)'}
                >
                  {ring.label.toUpperCase()}
                </text>
              </g>
            );
          })}

          {nodes.map((n) => {
            const isDragging = dragState?.contact.id === n.contact.id && dragState.moved;
            const px = isDragging && dragState ? dragState.curX : n.x;
            const py = isDragging && dragState ? dragState.curY : n.y;
            const isHovered = hoveredId === n.contact.id;
            const rightSide = px >= cx;
            const fill =
              n.ring === 'overdue'
                ? 'var(--semantic-danger)'
                : n.ring === 'upcoming'
                  ? 'var(--text-secondary)'
                  : 'var(--accent-primary)';

            return (
              <motion.g
                key={n.contact.id}
                initial={false}
                animate={{ x: px, y: py }}
                transition={
                  isDragging
                    ? { duration: 0 }
                    : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
                }
                role="button"
                tabIndex={0}
                aria-label={`${n.contact.title}, ${n.ring}`}
                className="cursor-grab active:cursor-grabbing focus:outline-none"
                onMouseEnter={() => setHoveredId(n.contact.id)}
                onMouseLeave={() => setHoveredId((c) => (c === n.contact.id ? null : c))}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const pt = toSvgCoords(svgRef.current, e.clientX, e.clientY, viewW, viewH);
                  if (!pt) return;
                  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                  setDragState({
                    contact: n.contact,
                    currentRing: n.ring,
                    originX: n.x,
                    originY: n.y,
                    curX: pt.x,
                    curY: pt.y,
                    moved: false,
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectContact(n.contact.id);
                  }
                }}
              >
                <circle cx={0} cy={0} r={14} fill="transparent" />
                {isHovered && (
                  <circle
                    cx={0}
                    cy={0}
                    r={9}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={1}
                  />
                )}
                <circle cx={0} cy={0} r={4.5} fill={fill} stroke="var(--bg-canvas)" strokeWidth={1.3} />
                <text
                  x={rightSide ? 10 : -10}
                  y={3.5}
                  textAnchor={rightSide ? 'start' : 'end'}
                  fontSize="10.5"
                  fontWeight={isHovered ? 600 : 500}
                  fill={isHovered ? 'var(--text-primary)' : 'var(--text-secondary)'}
                >
                  {n.contact.title}
                </text>
              </motion.g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

// ============================================================================
// 4. HABITS — ANIMATED NODE-CHAIN STREAK PULSE TELEMETRY
// ============================================================================

export interface HabitStreakNodeChainProps {
  habits: HabitItem[];
  daysWindow: string[];
  todayIso: string;
  onToggleDate: (habitId: string, iso: string) => void;
}

export const HabitStreakNodeChain: React.FC<HabitStreakNodeChainProps> = ({
  habits,
  daysWindow,
  todayIso,
  onToggleDate,
}) => {
  const buildHabits = useMemo(
    () => habits.filter((h) => h.polarity === 'good').slice(0, 6),
    [habits],
  );
  const dates = useMemo(() => daysWindow.slice(-14), [daysWindow]);

  if (buildHabits.length === 0 || dates.length === 0) return null;

  const svgW = 860;
  const rowH = 30;
  const padTop = 18;
  const padLeft = 176;
  const padRight = 24;
  const svgH = padTop + buildHabits.length * rowH + 10;
  const spanW = svgW - padLeft - padRight;

  return (
    <section
      aria-label="Habit node-chain streak pulses"
      className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Node-Chain Streak Pulses
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Solid streak filaments linking consecutive 14-day completions · Click any node to toggle
          </p>
        </div>
        <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-faint)]">
          {dates[0]?.slice(5)} → {todayIso.slice(5)}
        </span>
      </div>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="min-w-[640px] w-full block select-none">
          {buildHabits.map((habit, rowIdx) => {
            const cy = padTop + rowIdx * rowH + 8;
            const pts = dates.map((iso, colIdx) => {
              const x = padLeft + (colIdx / Math.max(1, dates.length - 1)) * spanW;
              return { iso, x, done: habit.completedDates.includes(iso) };
            });

            // Build contiguous active streak segments for traveling pulses
            const segments: Array<{ d: string; key: string }> = [];
            let run: Array<{ x: number; y: number }> = [];
            for (const p of pts) {
              if (p.done) {
                run.push({ x: p.x, y: cy });
              } else {
                if (run.length >= 2) {
                  segments.push({
                    key: `${habit.id}-${run[0].x}`,
                    d: run.map((r, i) => `${i === 0 ? 'M' : 'L'} ${r.x.toFixed(1)} ${r.y}`).join(' '),
                  });
                }
                run = [];
              }
            }
            if (run.length >= 2) {
              segments.push({
                key: `${habit.id}-${run[0].x}-end`,
                d: run.map((r, i) => `${i === 0 ? 'M' : 'L'} ${r.x.toFixed(1)} ${r.y}`).join(' '),
              });
            }

            return (
              <g key={habit.id}>
                <text
                  x={4}
                  y={cy + 3.5}
                  fontSize="11.5"
                  fontWeight={500}
                  fill="var(--text-secondary)"
                >
                  {habit.title.length > 22 ? `${habit.title.slice(0, 21)}…` : habit.title}
                </text>

                {/* Base 1px solid chain wire */}
                <line
                  x1={padLeft}
                  y1={cy}
                  x2={svgW - padRight}
                  y2={cy}
                  stroke="var(--border-subtle)"
                  strokeWidth={1}
                />

                {/* Active streak filaments + traveling light pulse */}
                {segments.map((seg, sIdx) => (
                  <g key={seg.key}>
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth={1.5}
                      strokeOpacity={0.65}
                    />
                    <path
                      d={seg.d}
                      pathLength={1}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeDasharray="0.18 0.82"
                      className="oryn-edge-pulse pointer-events-none"
                      style={{ animationDelay: `${((rowIdx + sIdx) % 5) * 240}ms` }}
                    />
                  </g>
                ))}

                {/* Interactive machined nodes */}
                {pts.map((p) => {
                  const isToday = p.iso === todayIso;
                  return (
                    <g
                      key={p.iso}
                      role="button"
                      tabIndex={0}
                      aria-label={`${habit.title} ${p.iso} ${p.done ? 'completed' : 'open'}`}
                      onClick={() => onToggleDate(habit.id, p.iso)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onToggleDate(habit.id, p.iso);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <circle cx={p.x} cy={cy} r={10} fill="transparent" />
                      <circle
                        cx={p.x}
                        cy={cy}
                        r={p.done ? 4.25 : isToday ? 3.75 : 3}
                        fill={p.done ? 'var(--accent-primary)' : 'var(--bg-canvas)'}
                        stroke={
                          p.done
                            ? 'var(--accent-primary)'
                            : isToday
                              ? 'var(--text-secondary)'
                              : 'var(--border-default)'
                        }
                        strokeWidth={1.2}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};
