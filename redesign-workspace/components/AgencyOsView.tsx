import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, CalendarClock, Check, Plus, Trash2 } from 'lucide-react';
import { AgencyClient, ClientStage, CurrencyCode, TaskItem } from '../types/os';
import {
  calculateAgencyMetrics,
  convertCurrencyAmount,
  formatCurrency,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
  PhysicsBodySeed,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

interface AgencyOsViewProps {
  clients: AgencyClient[];
  tasks: TaskItem[];
  currencyCode: CurrencyCode;
  onAddClient: (client: AgencyClient) => void;
  onUpdateClientStage: (clientId: string, stage: ClientStage) => void;
  onUpdateClient: (clientId: string, patch: Partial<AgencyClient>) => void;
  onDeleteClient: (clientId: string) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask: (task: TaskItem) => void;
}

const RADAR_RINGS: Array<{ stage: ClientStage; label: string; radius: number; color: string }> = [
  { stage: 'active', label: 'Active Core', radius: 74, color: 'var(--semantic-success)' },
  { stage: 'proposal', label: 'Proposal', radius: 146, color: 'var(--accent-primary)' },
  { stage: 'discovery', label: 'Discovery', radius: 218, color: 'var(--entity-student)' },
  { stage: 'lead', label: 'Lead Rim', radius: 288, color: 'var(--entity-life)' },
];

export const AgencyOsView: React.FC<AgencyOsViewProps> = ({
  clients,
  tasks,
  currencyCode,
  onAddClient,
  onUpdateClientStage,
  onUpdateClient,
  onDeleteClient,
  onToggleTask,
  onAddTask,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const metrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const mrrTarget = useMemo(() => convertCurrencyAmount(5000, 'USD', currencyCode), [currencyCode]);

  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [hoveredStage, setHoveredStage] = useState<ClientStage | null>(null);

  // Create form
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [serviceType, setServiceType] = useState('Web Design & Funnel Ops');
  const [monthlyValue, setMonthlyValue] = useState(() =>
    String(convertCurrencyAmount(1800, 'USD', currencyCode)),
  );
  const [nextAction, setNextAction] = useState('');
  const [nextActionDate, setNextActionDate] = useState(todayIso);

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

  const radarClients = useMemo(
    () => clients.filter((c) => c.stage !== 'completed'),
    [clients],
  );

  const scale = Math.min(1, Math.max(0.65, dims.width / 820));
  const cx = dims.width / 2;
  const cy = dims.height / 2;

  const bodySeeds: PhysicsBodySeed[] = useMemo(() => {
    return radarClients.map((client, idx) => {
      const ring = RADAR_RINGS.find((r) => r.stage === client.stage) ?? RADAR_RINGS[3];
      const siblings = radarClients.filter((c) => c.stage === client.stage);
      const sIdx = Math.max(0, siblings.findIndex((c) => c.id === client.id));
      const angle = -Math.PI / 2 + (sIdx / Math.max(1, siblings.length)) * Math.PI * 2 + idx * 0.25;
      const r = ring.radius * scale;
      return {
        id: client.id,
        anchorX: cx + Math.cos(angle) * r,
        anchorY: cy + Math.sin(angle) * (r * 0.84),
        radius: 28,
        orbitRadius: 7,
        orbitSpeed: 0.4 + (idx % 4) * 0.1,
        phase: idx * 1.4,
      };
    });
  }, [cx, cy, radarClients, scale]);

  const { positions, setPointer, pinBody, releaseBody } = useSpatialPhysics({
    bodies: bodySeeds,
    width: dims.width,
    height: dims.height,
    attractCursor: true,
    magneticRadius: 150,
    magneticForce: 0.036,
  });

  const dragRef = useRef<{
    clientId: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const stageAtPoint = (lx: number, ly: number): ClientStage => {
    const dist = Math.hypot(lx - cx, (ly - cy) / 0.84) / scale;
    if (dist < 108) return 'active';
    if (dist < 182) return 'proposal';
    if (dist < 252) return 'discovery';
    return 'lead';
  };

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  );

  const handleCreateClient = (event: React.FormEvent) => {
    event.preventDefault();
    if (!company.trim()) return;
    onAddClient({
      id: makeSafeId('client'),
      name: contactName.trim() || company.trim(),
      company: company.trim(),
      serviceType: serviceType.trim() || 'Retainer',
      stage: 'lead',
      monthlyValue: Math.max(0, Number(monthlyValue) || 0),
      nextAction: nextAction.trim() || 'Discovery outreach',
      nextActionDate,
    });
    setCompany('');
    setContactName('');
    setNextAction('');
    setCreateOpen(false);
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.4,
      tone: 'accent',
      count: 14,
    });
  };

  const progressPct = Math.min(100, Math.round((metrics.monthlyRecurringRevenue / Math.max(1, mrrTarget)) * 100));

  return (
    <div ref={stageRef} className="oryn-module oryn-module--agency">
      <SpatialViewportStage
        minHeight={650}
        enablePanZoom={false}
        ariaLabel="Concentric Orbital Deal Radar"
        topLeftHud={
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-[rgba(10,10,15,0.68)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                08 / ORBITAL DEAL RADAR
              </p>
              <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Retainer Gravity &amp; Pipeline
              </h1>
            </div>

            <div className="hidden sm:flex items-center gap-5 rounded-2xl bg-[rgba(10,10,15,0.62)] px-4 py-2.5 backdrop-blur-xl font-mono text-[11px] tabular-nums">
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Active MRR
                </span>
                <span className="text-[14px] font-semibold text-[var(--semantic-success)]">
                  {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Pipeline
                </span>
                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {formatCurrency(metrics.pipelineValue, currencyCode)}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Target
                </span>
                <span className="text-[14px] font-semibold text-[var(--accent-primary)]">
                  {progressPct}%
                </span>
              </div>
            </div>
          </div>
        }
        topRightHud={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            <Plus size={13} /> Launch Lead
          </button>
        }
        bottomHud={
          <div className="rounded-full bg-[rgba(10,10,15,0.72)] px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] backdrop-blur-xl">
            Drag client orbs inward across concentric rings to advance deal stages
          </div>
        }
      >
        {({ width, height }) => {
          const rcx = width / 2;
          const rcy = height / 2;

          return (
            <div
              className="relative h-full w-full"
              style={{ minHeight: height }}
              onPointerMove={(event) => {
                const r = event.currentTarget.getBoundingClientRect();
                const lx = event.clientX - r.left;
                const ly = event.clientY - r.top;
                setPointer(lx, ly, true);

                if (dragRef.current) {
                  const d = dragRef.current;
                  if (Math.hypot(event.clientX - d.startX, event.clientY - d.startY) > 5) {
                    d.moved = true;
                  }
                  pinBody(d.clientId, lx, ly);
                  setHoveredStage(stageAtPoint(lx, ly));
                }
              }}
              onPointerLeave={() => setPointer(rcx, rcy, false)}
              onPointerUp={(event) => {
                const active = dragRef.current;
                if (!active) return;
                dragRef.current = null;
                const r = event.currentTarget.getBoundingClientRect();
                const lx = event.clientX - r.left;
                const ly = event.clientY - r.top;

                if (active.moved) {
                  const nextStage = stageAtPoint(lx, ly);
                  const client = radarClients.find((c) => c.id === active.clientId);
                  if (client && client.stage !== nextStage) {
                    onUpdateClientStage(client.id, nextStage);
                    dispatchShockwave({
                      x: event.clientX,
                      y: event.clientY,
                      tone: nextStage === 'active' ? 'success' : 'accent',
                      count: 16,
                    });
                  }
                }
                releaseBody(active.clientId, 0, 0);
                setHoveredStage(null);
              }}
            >
              {/* Concentric Orbital Radar Rings */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                {RADAR_RINGS.map((ring) => {
                  const active = hoveredStage === ring.stage;
                  const rx = ring.radius * scale;
                  const ry = rx * 0.84;
                  return (
                    <g key={ring.stage}>
                      <ellipse
                        cx={rcx}
                        cy={rcy}
                        rx={rx}
                        ry={ry}
                        fill={active ? 'rgba(200,155,110,0.06)' : 'none'}
                        stroke={ring.color}
                        strokeOpacity={active ? 0.72 : 0.16}
                        strokeWidth={active ? 2 : 1}
                        strokeDasharray={ring.stage === 'active' ? undefined : '4 8'}
                      />
                      <text
                        x={rcx}
                        y={rcy - ry - 6}
                        textAnchor="middle"
                        className="fill-[var(--text-faint)] font-mono text-[9px] uppercase tracking-[0.14em]"
                      >
                        {ring.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Radar Retainer Core */}
              <div
                style={{ left: rcx, top: rcy }}
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 flex h-[92px] w-[92px] flex-col items-center justify-center rounded-full bg-[rgba(10,10,16,0.85)] backdrop-blur-xl shadow-[0_0_45px_rgba(107,158,126,0.28)]"
              >
                <Briefcase className="h-4 w-4 text-[var(--semantic-success)]" />
                <span className="mt-1 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {metrics.activeRetainers} Active
                </span>
              </div>

              {/* Client Deal Orbs */}
              {radarClients.map((client) => {
                const pos = positions[client.id] ?? { x: rcx, y: rcy };
                const ring = RADAR_RINGS.find((r) => r.stage === client.stage) ?? RADAR_RINGS[3];
                const isOverdue = Boolean(client.nextActionDate && client.nextActionDate <= todayIso);

                return (
                  <div
                    key={client.id}
                    data-spatial-interactive="true"
                    style={{ left: pos.x, top: pos.y }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      dragRef.current = {
                        clientId: client.id,
                        startX: event.clientX,
                        startY: event.clientY,
                        moved: false,
                      };
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (dragRef.current?.moved) return;
                      setSelectedClientId(client.id);
                    }}
                    className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing"
                  >
                    <div
                      className="flex h-12 w-12 flex-col items-center justify-center rounded-full backdrop-blur-xl transition-transform group-hover:scale-115"
                      style={{
                        background: `radial-gradient(circle at 30% 30%, color-mix(in oklab, ${ring.color} 35%, transparent), rgba(12,12,18,0.9))`,
                        boxShadow: isOverdue
                          ? '0 0 22px rgba(184,107,94,0.45), inset 0 1px 0 rgba(255,248,238,0.2)'
                          : '0 8px 22px rgba(0,0,0,0.72), inset 0 1px 0 rgba(255,248,238,0.16)',
                      }}
                    >
                      <span className="font-mono text-[9.5px] font-semibold tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(client.monthlyValue, currencyCode, { compact: true })}
                      </span>
                    </div>
                    <span className="mt-1 max-w-[140px] truncate rounded-full bg-[rgba(8,8,12,0.84)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--text-primary)] backdrop-blur-md">
                      {client.company}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        }}
      </SpatialViewportStage>

      {/* Client Deal HUD Inspector */}
      <GlassHudDrawer
        open={Boolean(selectedClient)}
        onClose={() => setSelectedClientId(null)}
        badge={selectedClient?.stage}
        title={selectedClient?.company ?? ''}
        subtitle={selectedClient ? `${selectedClient.name} · ${selectedClient.serviceType}` : undefined}
        headerActions={
          selectedClient ? (
            <button
              type="button"
              onClick={() => {
                onDeleteClient(selectedClient.id);
                setSelectedClientId(null);
              }}
              aria-label="Delete client"
              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          ) : null
        }
      >
        {selectedClient && (() => {
          const clientTasks = tasks.filter((t) => t.clientId === selectedClient.id);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Orbit Stage
                  </span>
                  <select
                    value={selectedClient.stage}
                    onChange={(e) =>
                      onUpdateClientStage(selectedClient.id, e.target.value as ClientStage)
                    }
                    className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
                  >
                    <option value="lead" className="bg-[#101014]">Lead</option>
                    <option value="discovery" className="bg-[#101014]">Discovery</option>
                    <option value="proposal" className="bg-[#101014]">Proposal</option>
                    <option value="active" className="bg-[#101014]">Active Retainer</option>
                    <option value="completed" className="bg-[#101014]">Completed</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Monthly Value
                  </span>
                  <input
                    type="number"
                    value={selectedClient.monthlyValue}
                    onChange={(e) =>
                      onUpdateClient(selectedClient.id, {
                        monthlyValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Next Commitment
                </span>
                <input
                  value={selectedClient.nextAction}
                  onChange={(e) =>
                    onUpdateClient(selectedClient.id, { nextAction: e.target.value })
                  }
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2 text-[13px] text-[var(--text-primary)] outline-none"
                />
              </label>

              <button
                type="button"
                onClick={(e) => {
                  onAddTask({
                    id: makeSafeId('task'),
                    title: `${selectedClient.company}: ${selectedClient.nextAction || 'Follow up'}`,
                    domain: 'agency',
                    status: 'todo',
                    priority: 'high',
                    dueDate: selectedClient.nextActionDate || todayIso,
                    areaId: 'business_agency',
                    clientId: selectedClient.id,
                    isExam: false,
                  });
                  dispatchShockwaveFromElement(e.currentTarget, { tone: 'accent', count: 12 });
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-on-accent)] cursor-pointer"
              >
                <CalendarClock size={13} /> Spawn Follow-Up Task Orb
              </button>

              {clientTasks.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Linked Deliverables
                  </p>
                  {clientTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex w-full items-center gap-2 rounded-xl bg-[rgba(255,248,238,0.04)] px-3 py-2 text-left text-[12.5px] cursor-pointer"
                    >
                      <Check
                        size={13}
                        className={
                          task.status === 'done'
                            ? 'text-[var(--semantic-success)]'
                            : 'text-[var(--text-faint)]'
                        }
                      />
                      <span
                        className={
                          task.status === 'done'
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }
                      >
                        {task.title}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </GlassHudDrawer>

      {/* Launch Lead Drawer */}
      <GlassHudDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        badge="Pipeline Radar"
        title="Launch Deal into Orbit"
      >
        <form onSubmit={handleCreateClient} className="space-y-4">
          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Company / Client
            </span>
            <input
              autoFocus
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Northstar Roasters..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Contact Name
              </span>
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Monthly Value
              </span>
              <input
                type="number"
                value={monthlyValue}
                onChange={(e) => setMonthlyValue(e.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 font-mono text-[12.5px] text-[var(--text-primary)] outline-none"
              />
            </label>
          </div>
          <input
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            placeholder="Service scope..."
            className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
            />
            <input
              type="date"
              value={nextActionDate}
              onChange={(e) => setNextActionDate(e.target.value)}
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 font-mono text-[12px] text-[var(--text-primary)] outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!company.trim()}
            className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Place on Lead Rim
          </button>
        </form>
      </GlassHudDrawer>
    </div>
  );
};
