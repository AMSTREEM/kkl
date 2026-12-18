import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Check, Mail, Phone, Plus, Search, Trash2, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  dispatchShockwave,
  GlassHudDrawer,
  PhysicsBodySeed,
  RadialActionRing,
  RadialRingAction,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

interface PersonalCRMViewProps {
  contacts: VaultEntry[];
  onAddContact: (entry: VaultEntry) => void;
  onUpdateContact: (id: string, patch: Partial<VaultEntry>) => void;
  onDeleteContact: (id: string) => void;
  onAddTask: (task: TaskItem) => void;
}

type OrbitZone = 'inner' | 'upcoming' | 'overdue';

const ORBIT_ZONES: Array<{ zone: OrbitZone; label: string; radius: number; color: string }> = [
  { zone: 'inner', label: 'Inner Circle', radius: 92, color: 'var(--semantic-success)' },
  { zone: 'upcoming', label: 'Scheduled Orbit', radius: 174, color: 'var(--accent-primary)' },
  { zone: 'overdue', label: 'Drift Rim · Due', radius: 256, color: 'var(--semantic-warning)' },
];

export const PersonalCRMView: React.FC<PersonalCRMViewProps> = ({
  contacts,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onAddTask,
}) => {
  const today = useMemo(() => toLocalIsoDate(), []);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [radialTarget, setRadialTarget] = useState<{
    contact: VaultEntry;
    x: number;
    y: number;
  } | null>(null);
  const [pullInActive, setPullInActive] = useState(false);

  // New person form
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [context, setContext] = useState('');
  const [tags, setTags] = useState('');
  const [lastContacted, setLastContacted] = useState('');
  const [followUp, setFollowUp] = useState('');

  const visible = useMemo(
    () =>
      contacts
        .filter((contact) =>
          [
            contact.title,
            contact.contactOrganization,
            contact.contactRole,
            contact.body,
            ...(contact.contactTags ?? []),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .sort((a, b) =>
          (a.contactFollowUpDate || '9999').localeCompare(b.contactFollowUpDate || '9999'),
        ),
    [contacts, search],
  );

  const dueCount = contacts.filter(
    (c) => c.contactFollowUpDate && c.contactFollowUpDate <= today,
  ).length;
  const upcomingCount = contacts.filter(
    (c) => c.contactFollowUpDate && c.contactFollowUpDate > today,
  ).length;
  const selected = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId],
  );

  const zoneForContact = useCallback(
    (c: VaultEntry): OrbitZone => {
      if (c.contactFollowUpDate && c.contactFollowUpDate <= today) return 'overdue';
      if (c.contactFollowUpDate && c.contactFollowUpDate > today) return 'upcoming';
      return 'inner';
    },
    [today],
  );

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
    return visible.map((contact, idx) => {
      const zone = zoneForContact(contact);
      const ring = ORBIT_ZONES.find((r) => r.zone === zone) ?? ORBIT_ZONES[0];
      const siblings = visible.filter((c) => zoneForContact(c) === zone);
      const sIdx = Math.max(0, siblings.findIndex((c) => c.id === contact.id));
      const angle =
        -Math.PI / 2 + (sIdx / Math.max(1, siblings.length)) * Math.PI * 2 + idx * 0.22;
      const r = ring.radius * scale;
      return {
        id: contact.id,
        anchorX: cx + Math.cos(angle) * r,
        anchorY: cy + Math.sin(angle) * (r * 0.84),
        radius: 28,
        orbitRadius: zone === 'overdue' ? 10 : 6,
        orbitSpeed: 0.4 + (idx % 4) * 0.1,
        phase: idx * 1.35,
      };
    });
  }, [cx, cy, scale, visible, zoneForContact]);

  const { positions, setPointer, pinBody, releaseBody } = useSpatialPhysics({
    bodies: bodySeeds,
    width: dims.width,
    height: dims.height,
    attractCursor: true,
    magneticRadius: 155,
    magneticForce: 0.036,
  });

  const dragRef = useRef<{
    contactId: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const resetForm = () => {
    setName('');
    setOrganization('');
    setRole('');
    setEmail('');
    setPhone('');
    setContext('');
    setTags('');
    setLastContacted('');
    setFollowUp('');
    setCreateOpen(false);
  };

  const saveContact = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onAddContact({
      id: makeSafeId('contact'),
      kind: 'contact',
      title: cleanName,
      body: context.trim(),
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: today,
      contactOrganization: organization.trim(),
      contactRole: role.trim(),
      contactEmail: email.trim(),
      contactPhone: phone.trim(),
      contactLastContacted: lastContacted,
      contactFollowUpDate: followUp,
      contactTags: tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
    resetForm();
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.3,
      tone: 'accent',
      count: 14,
    });
  };

  const createFollowUp = useCallback(
    (contact: VaultEntry, origin?: { x: number; y: number }) => {
      const dueDate = contact.contactFollowUpDate || today;
      onAddTask({
        id: makeSafeId('task'),
        title: `Follow up with ${contact.title}`,
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate,
        areaId: 'relationships',
        isExam: false,
      });
      onUpdateContact(contact.id, { contactFollowUpDate: '' });
      if (origin) {
        dispatchShockwave({ x: origin.x, y: origin.y, tone: 'success', count: 14 });
      }
    },
    [onAddTask, onUpdateContact, today],
  );

  const markContactedToday = useCallback(
    (contact: VaultEntry, origin?: { x: number; y: number }) => {
      onUpdateContact(contact.id, { contactLastContacted: today, contactFollowUpDate: '' });
      if (origin) {
        dispatchShockwave({ x: origin.x, y: origin.y, tone: 'success', count: 16 });
      }
    },
    [onUpdateContact, today],
  );

  const radialActions: RadialRingAction[] = useMemo(() => {
    if (!radialTarget) return [];
    const c = radialTarget.contact;
    return [
      {
        id: 'contacted',
        label: 'Contacted',
        icon: <Check size={14} />,
        tone: 'success',
        onSelect: () => markContactedToday(c, { x: radialTarget.x, y: radialTarget.y }),
      },
      {
        id: 'followup-task',
        label: '+ Follow-Up',
        icon: <CalendarPlus size={14} />,
        tone: 'accent',
        onSelect: () => createFollowUp(c, { x: radialTarget.x, y: radialTarget.y }),
      },
      {
        id: 'inspect',
        label: 'Context',
        icon: <Users size={14} />,
        onSelect: () => setSelectedId(c.id),
      },
    ];
  }, [createFollowUp, markContactedToday, radialTarget]);

  const initialsOf = (full: string) => {
    const parts = full.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  };

  return (
    <div ref={stageRef} className="oryn-module oryn-module--contacts">
      <SpatialViewportStage
        minHeight={650}
        enablePanZoom={false}
        ariaLabel="Proximity Relationship Orbit"
        topLeftHud={
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-[rgba(10,10,15,0.7)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--entity-life)]">
                11 / RELATIONSHIP GRAVITY
              </p>
              <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Proximity Orbit
              </h1>
            </div>

            <div className="hidden md:flex items-center gap-5 rounded-2xl bg-[rgba(10,10,15,0.62)] px-4 py-2.5 backdrop-blur-xl font-mono text-[11px] tabular-nums">
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  People
                </span>
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {contacts.length}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Drifting Due
                </span>
                <span
                  className={`text-[13px] font-semibold ${
                    dueCount > 0 ? 'text-[var(--semantic-warning)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {dueCount}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Scheduled
                </span>
                <span className="text-[13px] font-semibold text-[var(--accent-primary)]">
                  {upcomingCount}
                </span>
              </div>
            </div>
          </div>
        }
        topRightHud={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Search
                size={12}
                className="pointer-events-none absolute left-3 text-[var(--text-muted)]"
              />
              <input
                type="search"
                aria-label="Search personal contacts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search orbit…"
                className="w-36 sm:w-44 rounded-full bg-[rgba(12,12,18,0.78)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] backdrop-blur-xl outline-none placeholder:text-[var(--text-faint)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              <Plus size={12} /> Add Person
            </button>
          </div>
        }
        bottomHud={
          <div className="rounded-full bg-[rgba(10,10,15,0.74)] px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)] backdrop-blur-xl">
            Drag drifting contacts inward to the core to log today&apos;s interaction · Click for quick actions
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
                const lx = event.clientX - r.left;
                const ly = event.clientY - r.top;
                setPointer(lx, ly, true);

                if (dragRef.current) {
                  const d = dragRef.current;
                  if (Math.hypot(event.clientX - d.startX, event.clientY - d.startY) > 5) {
                    d.moved = true;
                  }
                  pinBody(d.contactId, lx, ly);
                  setPullInActive(Math.hypot(lx - rcx, ly - rcy) < 74);
                }
              }}
              onPointerLeave={() => setPointer(rcx, rcy, false)}
              onPointerUp={(event) => {
                const active = dragRef.current;
                if (!active) return;
                dragRef.current = null;
                setPullInActive(false);

                const r = event.currentTarget.getBoundingClientRect();
                const lx = event.clientX - r.left;
                const ly = event.clientY - r.top;
                const contact = contacts.find((c) => c.id === active.contactId);
                releaseBody(active.contactId);

                if (active.moved && contact && Math.hypot(lx - rcx, ly - rcy) < 74) {
                  markContactedToday(contact, { x: event.clientX, y: event.clientY });
                } else if (!active.moved && contact) {
                  setRadialTarget({
                    contact,
                    x: event.clientX,
                    y: event.clientY,
                  });
                }
              }}
            >
              {/* Concentric Gravity Rings */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                {ORBIT_ZONES.map((zone) => {
                  const rx = zone.radius * scale;
                  const ry = rx * 0.84;
                  return (
                    <g key={zone.zone}>
                      <ellipse
                        cx={rcx}
                        cy={rcy}
                        rx={rx}
                        ry={ry}
                        fill="none"
                        stroke={zone.zone === 'overdue' ? 'rgba(224,138,94,0.2)' : 'rgba(255,248,238,0.08)'}
                        strokeDasharray="4 7"
                      />
                      <text
                        x={rcx}
                        y={rcy - ry - 7}
                        textAnchor="middle"
                        fill="rgba(255,248,238,0.28)"
                        className="font-mono text-[9px] uppercase tracking-[0.14em]"
                      >
                        {zone.label}
                      </text>
                    </g>
                  );
                })}

                {visible.map((c) => {
                  const pos = positions[c.id];
                  if (!pos) return null;
                  const isDue = zoneForContact(c) === 'overdue';
                  return (
                    <line
                      key={`line-${c.id}`}
                      x1={rcx}
                      y1={rcy}
                      x2={pos.x}
                      y2={pos.y}
                      stroke={isDue ? 'var(--semantic-warning)' : 'rgba(255,248,238,0.14)'}
                      strokeOpacity={isDue ? 0.36 : 0.16}
                      strokeWidth={1}
                    />
                  );
                })}
              </svg>

              {/* Center Pull-In Core */}
              <div
                style={{ left: rcx, top: rcy }}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-24 w-24 flex-col items-center justify-center rounded-full text-center backdrop-blur-2xl transition-all ${
                  pullInActive
                    ? 'scale-115 bg-[radial-gradient(circle,rgba(110,196,144,0.3)_0%,rgba(12,18,14,0.92)_76%)] shadow-[0_0_48px_rgba(110,196,144,0.4)]'
                    : 'bg-[radial-gradient(circle,rgba(255,248,238,0.08)_0%,rgba(12,12,18,0.88)_76%)] shadow-[0_0_32px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,248,238,0.1)]'
                }`}
              >
                <Users
                  size={15}
                  className={
                    pullInActive ? 'text-[var(--semantic-success)]' : 'text-[var(--text-muted)]'
                  }
                />
                <span className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  {pullInActive ? 'Drop to Log' : 'Close Core'}
                </span>
              </div>

              {/* Contact Orbs */}
              {visible.map((contact) => {
                const pos = positions[contact.id];
                if (!pos) return null;
                const zone = zoneForContact(contact);
                const isDue = zone === 'overdue';
                const isSelected = selectedId === contact.id;

                return (
                  <motion.div
                    key={contact.id}
                    data-spatial-interactive="true"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      dragRef.current = {
                        contactId: contact.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        moved: false,
                      };
                    }}
                    onDoubleClick={() => setSelectedId(contact.id)}
                    style={{ left: pos.x, top: pos.y }}
                    whileHover={{ scale: 1.09 }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 cursor-grab active:cursor-grabbing ${
                      isSelected ? 'z-30' : 'z-10'
                    }`}
                  >
                    <div
                      className={`grid h-12 w-12 place-items-center rounded-full font-mono text-[12px] font-semibold backdrop-blur-xl transition-shadow ${
                        isDue
                          ? 'oryn-plasma-pulse bg-[rgba(48,28,16,0.88)] text-[var(--semantic-warning)] shadow-[0_0_26px_rgba(224,138,94,0.34),inset_0_1px_0_rgba(224,138,94,0.38)]'
                          : zone === 'upcoming'
                            ? 'bg-[rgba(22,20,16,0.88)] text-[var(--accent-primary)] shadow-[0_0_22px_rgba(200,155,110,0.22),inset_0_1px_0_rgba(200,155,110,0.25)]'
                            : 'bg-[rgba(14,18,16,0.86)] text-[var(--text-primary)] shadow-[0_8px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,248,238,0.12)]'
                      }`}
                    >
                      {initialsOf(contact.title)}
                    </div>
                    <span className="max-w-[116px] truncate rounded-full bg-[rgba(8,8,12,0.8)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-primary)] backdrop-blur-md">
                      {contact.title}
                    </span>
                  </motion.div>
                );
              })}

              {contacts.length === 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-16 text-center">
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Add a person to populate your relationship orbit.
                  </p>
                </div>
              )}
            </div>
          );
        }}
      </SpatialViewportStage>

      <RadialActionRing
        open={Boolean(radialTarget)}
        x={radialTarget?.x ?? 0}
        y={radialTarget?.y ?? 0}
        title={radialTarget?.contact.title}
        subtitle={radialTarget?.contact.contactFollowUpDate || radialTarget?.contact.contactRole}
        actions={radialActions}
        onClose={() => setRadialTarget(null)}
      />

      {/* Contact Context Drawer */}
      <GlassHudDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        badge={
          selected
            ? [selected.contactRole, selected.contactOrganization].filter(Boolean).join(' · ') ||
              'PERSONAL CRM'
            : undefined
        }
        title={selected?.title ?? 'Person'}
        headerActions={
          selected && (
            <button
              type="button"
              onClick={() => {
                onDeleteContact(selected.id);
                setSelectedId(null);
              }}
              aria-label={`Delete ${selected.title}`}
              className="grid h-8 w-8 place-items-center rounded-full bg-[rgba(255,90,90,0.12)] text-[var(--semantic-danger)] hover:bg-[rgba(255,90,90,0.22)] cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            {selected.body && (
              <p className="rounded-2xl bg-[rgba(255,248,238,0.04)] p-4 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
                {selected.body}
              </p>
            )}

            <div className="space-y-2 rounded-2xl bg-[rgba(255,248,238,0.03)] p-4 text-xs">
              {selected.contactEmail && (
                <p className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Mail size={13} className="text-[var(--text-muted)]" />
                  <span className="break-all">{selected.contactEmail}</span>
                </p>
              )}
              {selected.contactPhone && (
                <p className="flex items-center gap-2 font-mono tabular-nums text-[var(--text-primary)]">
                  <Phone size={13} className="text-[var(--text-muted)]" />
                  <span>{selected.contactPhone}</span>
                </p>
              )}
              <div className="flex items-center justify-between pt-1 text-[var(--text-muted)]">
                <span>Last interaction</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {selected.contactLastContacted || 'Not recorded'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span>Next follow-up</span>
                <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                  {selected.contactFollowUpDate || 'Not scheduled'}
                </span>
              </div>
              {(selected.contactTags ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {(selected.contactTags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[rgba(255,248,238,0.06)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  markContactedToday(selected, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[rgba(255,248,238,0.08)] py-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-primary)] cursor-pointer"
              >
                <Check size={12} /> Log Interaction Today
              </button>
              {selected.contactFollowUpDate && (
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    createFollowUp(selected, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent-primary)] py-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
                >
                  <CalendarPlus size={12} /> Spawn Follow-Up Task
                </button>
              )}
            </div>
          </div>
        )}
      </GlassHudDrawer>

      {/* Add Person Drawer */}
      <GlassHudDrawer
        open={createOpen}
        onClose={resetForm}
        badge="RELATIONSHIP RECORD"
        title="Add Person to Orbit"
      >
        <form onSubmit={saveContact} className="space-y-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name *"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Organization"
              className="ui-input px-3 py-2 text-xs"
            />
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role / relationship"
              className="ui-input px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="ui-input px-3 py-2 text-xs"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone"
              className="ui-input px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-[10px] font-mono uppercase text-[var(--text-muted)]">
              Last interaction
              <input
                type="date"
                value={lastContacted}
                onChange={(e) => setLastContacted(e.target.value)}
                className="ui-input w-full px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
            <label className="space-y-1 text-[10px] font-mono uppercase text-[var(--text-muted)]">
              Follow-up date
              <input
                type="date"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                className="ui-input w-full px-2.5 py-1.5 font-mono text-xs"
              />
            </label>
          </div>
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags (comma separated)"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Shared context, how you met, what matters to remember…"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="rounded-full bg-[var(--accent-primary)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              Launch Contact
            </button>
          </div>
        </form>
      </GlassHudDrawer>
    </div>
  );
};
