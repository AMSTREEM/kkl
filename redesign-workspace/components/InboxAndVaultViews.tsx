import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckSquare,
  FolderKanban,
  Inbox,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import { ProjectOrGoal, TaskItem, VaultEntry, VaultKind } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
  PhysicsBodySeed,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

interface InboxViewProps {
  entries: VaultEntry[];
  onAddVault: (entry: VaultEntry) => void;
  onPromoteToTask: (entry: VaultEntry) => void;
  onPromoteToProject: (entry: VaultEntry) => void;
  onMoveToVault: (entryId: string, nextKind: VaultKind) => void;
  onDeleteVault: (entryId: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  entries,
  onAddVault,
  onPromoteToTask,
  onPromoteToProject,
  onMoveToVault,
  onDeleteVault,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [topic, setTopic] = useState('Ideas');
  const [areaId, setAreaId] = useState('personal_dev');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoveredWell, setHoveredWell] = useState<string | null>(null);

  const inboxItems = useMemo(
    () => entries.filter((e) => e.kind === 'inbox'),
    [entries],
  );
  const selectedEntry = useMemo(
    () => inboxItems.find((e) => e.id === selectedId) ?? null,
    [inboxItems, selectedId],
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 1060, height: 560 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 120) {
        setDims({ width: Math.round(r.width), height: Math.max(540, Math.round(r.height)) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bodySeeds: PhysicsBodySeed[] = useMemo(() => {
    const cx = dims.width / 2;
    const cy = dims.height * 0.44;
    return inboxItems.slice(0, 20).map((item, idx) => {
      const angle = (idx / Math.max(1, Math.min(20, inboxItems.length))) * Math.PI * 2;
      const rx = Math.min(340, dims.width * 0.34);
      const ry = Math.min(165, dims.height * 0.28);
      return {
        id: item.id,
        anchorX: cx + Math.cos(angle) * rx,
        anchorY: cy + Math.sin(angle) * ry,
        radius: 34,
        orbitRadius: 11,
        orbitSpeed: 0.45 + (idx % 4) * 0.14,
        phase: idx * 1.3,
      };
    });
  }, [dims.height, dims.width, inboxItems]);

  const { positions, setPointer } = useSpatialPhysics({
    bodies: bodySeeds,
    width: dims.width,
    height: dims.height,
    attractCursor: true,
    magneticRadius: 180,
    magneticForce: 0.045,
  });

  const handleCapture = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onAddVault({
      id: makeSafeId('vault'),
      kind: 'inbox',
      title: clean,
      body: body.trim(),
      topic: topic.trim() || 'General',
      areaId,
      favorite: false,
      status: 'to_review',
      createdDate: toLocalIsoDate(),
    });
    setTitle('');
    setBody('');
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 3,
      tone: 'accent',
      count: 14,
    });
  };

  const triageEntry = (entry: VaultEntry, target: 'task' | 'project' | 'note' | 'resource' | 'delete', el?: HTMLElement | null) => {
    dispatchShockwaveFromElement(el, {
      tone: target === 'delete' ? 'danger' : 'success',
      count: 16,
    });
    if (target === 'task') onPromoteToTask(entry);
    else if (target === 'project') onPromoteToProject(entry);
    else if (target === 'note') onMoveToVault(entry.id, 'note');
    else if (target === 'resource') onMoveToVault(entry.id, 'resource');
    else if (target === 'delete') onDeleteVault(entry.id);
    setSelectedId(null);
  };

  return (
    <div ref={stageRef} className="oryn-module oryn-module--inbox space-y-5">
      {/* Floating Comet Capture Bar */}
      <form
        onSubmit={handleCapture}
        className="mx-auto flex max-w-[820px] flex-wrap items-center gap-2 rounded-full bg-[rgba(12,12,18,0.74)] px-4 py-2 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,248,238,0.08)]"
      >
        <Inbox className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Launch raw thought, link, or idea into the comet belt..."
          className="min-w-[180px] flex-1 bg-transparent py-1 text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
        />
        <input
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
          placeholder="Topic"
          className="w-24 rounded-full bg-[rgba(255,248,238,0.05)] px-3 py-1 font-mono text-[10.5px] text-[var(--text-secondary)] outline-none"
        />
        <select
          value={areaId}
          onChange={(event) => setAreaId(event.target.value)}
          className="rounded-full bg-[rgba(255,248,238,0.05)] px-2.5 py-1 font-mono text-[10.5px] text-[var(--text-secondary)] outline-none cursor-pointer"
        >
          {LIFE_AREAS.map((area) => (
            <option key={area.id} value={area.id} className="bg-[#101014]">
              {area.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!title.trim()}
          className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
        >
          <Plus size={12} /> Capture
        </button>
      </form>

      {/* Zero-Gravity Comet Field & Absorption Wells */}
      <SpatialViewportStage
        minHeight={560}
        enablePanZoom={false}
        ariaLabel="Inbox Thought Comet Field"
        topLeftHud={
          <div className="rounded-2xl bg-[rgba(10,10,15,0.68)] px-4 py-2 backdrop-blur-xl">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
              01 / COMET INBOX
            </p>
            <p className="text-[13px] font-semibold text-[var(--text-primary)]">
              {inboxItems.length} floating {inboxItems.length === 1 ? 'comet' : 'comets'}
            </p>
          </div>
        }
        bottomHud={
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {[
              { id: 'task', label: 'Promote → Task', icon: <CheckSquare size={13} />, tone: 'var(--accent-primary)' },
              { id: 'project', label: 'Promote → Project', icon: <FolderKanban size={13} />, tone: 'var(--entity-life)' },
              { id: 'note', label: 'Absorb → Vault Note', icon: <BookOpen size={13} />, tone: 'var(--semantic-success)' },
              { id: 'delete', label: 'Dissolve', icon: <Trash2 size={13} />, tone: 'var(--semantic-danger)' },
            ].map((well) => (
              <div
                key={well.id}
                onDragOver={(event) => {
                  event.preventDefault();
                  setHoveredWell(well.id);
                }}
                onDragLeave={() => setHoveredWell((prev) => (prev === well.id ? null : prev))}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData('text/plain') || draggingId;
                  const entry = inboxItems.find((e) => e.id === id);
                  if (entry) {
                    triageEntry(
                      entry,
                      well.id as 'task' | 'project' | 'note' | 'delete',
                      event.currentTarget,
                    );
                  }
                  setHoveredWell(null);
                  setDraggingId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.08em] backdrop-blur-xl transition-all ${
                  hoveredWell === well.id
                    ? 'scale-110 bg-[rgba(200,155,110,0.28)] text-[var(--text-primary)] shadow-[0_0_28px_rgba(200,155,110,0.45)]'
                    : 'bg-[rgba(12,12,18,0.72)] text-[var(--text-secondary)]'
                }`}
                style={{
                  boxShadow:
                    hoveredWell === well.id
                      ? `0 0 28px ${well.tone}`
                      : 'inset 0 1px 0 rgba(255,248,238,0.07)',
                }}
              >
                <span style={{ color: well.tone }}>{well.icon}</span>
                <span>{well.label}</span>
              </div>
            ))}
          </div>
        }
      >
        {({ width, height }) => (
          <div
            className="relative h-full w-full"
            style={{ minHeight: height }}
            onPointerMove={(event) => {
              const r = event.currentTarget.getBoundingClientRect();
              setPointer(event.clientX - r.left, event.clientY - r.top, true);
            }}
            onPointerLeave={() => setPointer(width / 2, height / 2, false)}
          >
            {inboxItems.map((entry) => {
              const pos = positions[entry.id] ?? { x: width / 2, y: height / 2 };
              return (
                <div
                  key={entry.id}
                  data-spatial-interactive="true"
                  draggable
                  onDragStart={(event) => {
                    setDraggingId(entry.id);
                    event.dataTransfer.setData('text/plain', entry.id);
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setHoveredWell(null);
                  }}
                  onClick={() => setSelectedId(entry.id)}
                  style={{ left: pos.x, top: pos.y }}
                  className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 flex max-w-[190px] items-center gap-2 rounded-full bg-[rgba(14,14,22,0.82)] px-3.5 py-2 backdrop-blur-xl shadow-[0_12px_28px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,248,238,0.12)] hover:scale-105 transition-transform cursor-grab active:cursor-grabbing ${
                    draggingId === entry.id ? 'opacity-40' : ''
                  }`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)] shadow-[0_0_10px_var(--accent-primary)]" />
                  <span className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                    {entry.title}
                  </span>
                </div>
              );
            })}

            {inboxItems.length === 0 && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-faint)]">
                  Comet belt clear · Capture above
                </p>
              </div>
            )}
          </div>
        )}
      </SpatialViewportStage>

      {/* Glass HUD Triage Inspector */}
      <GlassHudDrawer
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedId(null)}
        badge={selectedEntry ? `Comet · ${selectedEntry.topic || 'General'}` : undefined}
        title={selectedEntry?.title ?? ''}
        subtitle={selectedEntry?.createdDate}
      >
        {selectedEntry && (
          <div className="space-y-4">
            {selectedEntry.body && (
              <p className="rounded-xl bg-[rgba(255,248,238,0.04)] p-3.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {selectedEntry.body}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={(e) => triageEntry(selectedEntry, 'task', e.currentTarget)}
                className="rounded-full bg-[var(--accent-primary)] py-2 font-mono text-[10.5px] font-semibold uppercase text-[var(--text-on-accent)] cursor-pointer"
              >
                → Task Orb
              </button>
              <button
                type="button"
                onClick={(e) => triageEntry(selectedEntry, 'project', e.currentTarget)}
                className="rounded-full bg-[rgba(255,248,238,0.09)] py-2 font-mono text-[10.5px] uppercase text-[var(--text-primary)] cursor-pointer"
              >
                → Project Sun
              </button>
              <button
                type="button"
                onClick={(e) => triageEntry(selectedEntry, 'note', e.currentTarget)}
                className="rounded-full bg-[rgba(107,158,126,0.2)] py-2 font-mono text-[10.5px] uppercase text-[var(--semantic-success)] cursor-pointer"
              >
                → Vault Note
              </button>
              <button
                type="button"
                onClick={(e) => triageEntry(selectedEntry, 'delete', e.currentTarget)}
                className="rounded-full bg-[var(--semantic-danger-soft)] py-2 font-mono text-[10.5px] uppercase text-[var(--semantic-danger)] cursor-pointer"
              >
                Dissolve
              </button>
            </div>
          </div>
        )}
      </GlassHudDrawer>
    </div>
  );
};

interface VaultViewProps {
  entries: VaultEntry[];
  projects: ProjectOrGoal[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault: (entryId: string, patch: Partial<VaultEntry>) => void;
  onToggleFavorite: (entryId: string) => void;
  onDeleteVault: (entryId: string) => void;
}

const VAULT_CLUSTER_META: Array<{ kind: VaultKind; label: string; color: string }> = [
  { kind: 'note', label: 'Notes', color: 'var(--accent-primary)' },
  { kind: 'idea', label: 'Ideas', color: 'var(--entity-life)' },
  { kind: 'resource', label: 'Resources', color: 'var(--entity-student)' },
  { kind: 'book', label: 'Books', color: 'var(--entity-agency)' },
  { kind: 'journal', label: 'Journal', color: 'var(--entity-finance)' },
];

export const VaultView: React.FC<VaultViewProps> = ({
  entries,
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onDeleteVault,
}) => {
  const [search, setSearch] = useState('');
  const [activeCluster, setActiveCluster] = useState<'all' | VaultKind>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draggingCometId, setDraggingCometId] = useState<string | null>(null);
  const [hoverClusterKind, setHoverClusterKind] = useState<VaultKind | null>(null);

  // Create draft
  const [draftTitle, setDraftTitle] = useState('');
  const [draftKind, setDraftKind] = useState<VaultKind>('note');
  const [draftTopic, setDraftTopic] = useState('Strategy');
  const [draftBody, setDraftBody] = useState('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 1100, height: 660 });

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

  const vaultNotes = useMemo(
    () =>
      entries.filter((e) => {
        if (e.kind === 'inbox' || e.kind === 'contact' || e.kind === 'health') return false;
        if (activeCluster !== 'all' && e.kind !== activeCluster) return false;
        if (
          search.trim() &&
          !(e.title + ' ' + e.body + ' ' + e.topic)
            .toLowerCase()
            .includes(search.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [activeCluster, entries, search],
  );

  const inboxComets = useMemo(
    () => entries.filter((e) => e.kind === 'inbox').slice(0, 8),
    [entries],
  );

  const selectedNote = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId],
  );

  // Compute cluster centers + note node anchors
  const { bodySeeds, clusterCenters } = useMemo(() => {
    const cx = dims.width / 2;
    const cy = dims.height / 2;
    const centers = new Map<VaultKind, { x: number; y: number; color: string; label: string }>();
    const rx = Math.min(310, dims.width * 0.29);
    const ry = Math.min(185, dims.height * 0.27);

    VAULT_CLUSTER_META.forEach((meta, idx) => {
      const angle = -Math.PI / 2 + (idx / VAULT_CLUSTER_META.length) * Math.PI * 2;
      centers.set(meta.kind, {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        color: meta.color,
        label: meta.label,
      });
    });

    const seeds: PhysicsBodySeed[] = vaultNotes.slice(0, 26).map((note, idx) => {
      const cluster = centers.get(note.kind) ?? { x: cx, y: cy };
      const siblings = vaultNotes.filter((n) => n.kind === note.kind);
      const sIdx = Math.max(0, siblings.findIndex((n) => n.id === note.id));
      const angle = (sIdx / Math.max(1, siblings.length)) * Math.PI * 2 + idx * 0.2;
      const dist = 58 + (sIdx % 3) * 26;
      return {
        id: note.id,
        anchorX: cluster.x + Math.cos(angle) * dist,
        anchorY: cluster.y + Math.sin(angle) * (dist * 0.8),
        radius: note.favorite ? 28 : 22,
        orbitRadius: 9,
        orbitSpeed: 0.36 + (idx % 5) * 0.08,
        phase: idx * 1.1,
      };
    });

    return { bodySeeds: seeds, clusterCenters: centers };
  }, [dims.height, dims.width, vaultNotes]);

  const { positions, setPointer } = useSpatialPhysics({
    bodies: bodySeeds,
    width: dims.width,
    height: dims.height,
    attractCursor: true,
    magneticRadius: 165,
    magneticForce: 0.04,
  });

  const handleAbsorbComet = (entryId: string, kind: VaultKind, el?: HTMLElement | null) => {
    onUpdateVault(entryId, { kind, status: 'active' });
    dispatchShockwaveFromElement(el, { tone: 'accent', count: 18 });
    setDraggingCometId(null);
    setHoverClusterKind(null);
  };

  const handleCreateNote = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = draftTitle.trim();
    if (!clean) return;
    onAddVault({
      id: makeSafeId('vault'),
      kind: draftKind,
      title: clean,
      body: draftBody.trim(),
      topic: draftTopic.trim() || 'General',
      areaId: 'knowledge',
      favorite: false,
      status: 'active',
      createdDate: toLocalIsoDate(),
    });
    setDraftTitle('');
    setDraftBody('');
    setCreateOpen(false);
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.4,
      tone: 'accent',
      count: 14,
    });
  };

  return (
    <div ref={stageRef} className="oryn-module oryn-module--vault">
      <SpatialViewportStage
        minHeight={660}
        enablePanZoom
        ariaLabel="Zero-Gravity Thought Nebula"
        topLeftHud={
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-[rgba(10,10,15,0.68)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                05 / THOUGHT NEBULA
              </p>
              <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Zero-Gravity Knowledge Vault
              </h1>
            </div>

            <div className="flex items-center gap-2 rounded-full bg-[rgba(10,10,15,0.68)] px-3.5 py-1.5 backdrop-blur-xl">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search nebula..."
                className="w-32 sm:w-44 bg-transparent text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
              />
            </div>
          </div>
        }
        topRightHud={
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden md:inline-flex rounded-full bg-[rgba(10,10,15,0.68)] p-1 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setActiveCluster('all')}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                  activeCluster === 'all'
                    ? 'bg-[rgba(200,155,110,0.2)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                All
              </button>
              {VAULT_CLUSTER_META.map((c) => (
                <button
                  key={c.kind}
                  type="button"
                  onClick={() => setActiveCluster(c.kind)}
                  className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                    activeCluster === c.kind
                      ? 'bg-[rgba(200,155,110,0.2)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              <Plus size={13} /> New Thought
            </button>
          </div>
        }
        bottomHud={
          inboxComets.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[rgba(10,10,15,0.74)] px-4 py-2 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.08)]">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                Drag Inbox Comets into Clusters
              </span>
              {inboxComets.map((comet) => (
                <div
                  key={comet.id}
                  draggable
                  onDragStart={(event) => {
                    setDraggingCometId(comet.id);
                    event.dataTransfer.setData('text/plain', comet.id);
                  }}
                  onDragEnd={() => {
                    setDraggingCometId(null);
                    setHoverClusterKind(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(200,155,110,0.16)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] cursor-grab active:cursor-grabbing"
                >
                  <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                  <span className="max-w-[130px] truncate">{comet.title}</span>
                </div>
              ))}
            </div>
          ) : null
        }
      >
        {({ width, height }) => (
          <div
            className="relative h-full w-full"
            style={{ minHeight: height }}
            onPointerMove={(event) => {
              const r = event.currentTarget.getBoundingClientRect();
              setPointer(event.clientX - r.left, event.clientY - r.top, true);
            }}
            onPointerLeave={() => setPointer(width / 2, height / 2, false)}
          >
            {/* Nebula SVG Filaments connecting same-topic notes */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              viewBox={`0 0 ${width} ${height}`}
              aria-hidden="true"
            >
              {vaultNotes.map((note, idx) => {
                const pos = positions[note.id];
                const cluster = clusterCenters.get(note.kind);
                if (!pos || !cluster) return null;
                return (
                  <g key={`nb-${note.id}`}>
                    <line
                      x1={cluster.x}
                      y1={cluster.y}
                      x2={pos.x}
                      y2={pos.y}
                      stroke={cluster.color}
                      strokeOpacity={0.22}
                      strokeWidth={1}
                    />
                    {idx > 0 && vaultNotes[idx - 1].topic === note.topic && positions[vaultNotes[idx - 1].id] && (
                      <line
                        x1={positions[vaultNotes[idx - 1].id].x}
                        y1={positions[vaultNotes[idx - 1].id].y}
                        x2={pos.x}
                        y2={pos.y}
                        stroke="rgba(255,248,238,0.16)"
                        strokeDasharray="3 6"
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Gravity Cluster Wells (Drop targets for Inbox Comets) */}
            {VAULT_CLUSTER_META.map((meta) => {
              const center = clusterCenters.get(meta.kind);
              if (!center) return null;
              const isDropHover = hoverClusterKind === meta.kind;
              return (
                <div
                  key={meta.kind}
                  data-spatial-interactive="true"
                  onDragOver={(event) => {
                    event.preventDefault();
                    setHoverClusterKind(meta.kind);
                  }}
                  onDragLeave={() => setHoverClusterKind((prev) => (prev === meta.kind ? null : prev))}
                  onDrop={(event) => {
                    event.preventDefault();
                    const cometId = event.dataTransfer.getData('text/plain') || draggingCometId;
                    if (cometId) handleAbsorbComet(cometId, meta.kind, event.currentTarget);
                  }}
                  style={{ left: center.x, top: center.y }}
                  className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 flex h-24 w-24 flex-col items-center justify-center rounded-full transition-all ${
                    isDropHover ? 'scale-125' : ''
                  }`}
                >
                  <div
                    className="grid h-14 w-14 place-items-center rounded-full backdrop-blur-xl"
                    style={{
                      background: `radial-gradient(circle, color-mix(in oklab, ${meta.color} 28%, transparent), rgba(10,10,16,0.75))`,
                      boxShadow: isDropHover
                        ? `0 0 42px ${meta.color}`
                        : `0 0 24px color-mix(in oklab, ${meta.color} 22%, transparent)`,
                    }}
                  >
                    <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">
                      {meta.label}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Floating Thought Stars */}
            {vaultNotes.map((note) => {
              const pos = positions[note.id];
              if (!pos) return null;
              const cluster = clusterCenters.get(note.kind);
              const color = cluster?.color ?? 'var(--accent-primary)';

              return (
                <button
                  key={note.id}
                  type="button"
                  data-spatial-interactive="true"
                  onClick={() => setSelectedId(note.id)}
                  style={{ left: pos.x, top: pos.y }}
                  className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer"
                >
                  <span
                    className="grid h-9 w-9 place-items-center rounded-full backdrop-blur-xl transition-transform group-hover:scale-125"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, color-mix(in oklab, ${color} 35%, transparent), rgba(12,12,18,0.88))`,
                      boxShadow: `0 8px 20px rgba(0,0,0,0.72), inset 0 1px 0 rgba(255,248,238,0.16)`,
                    }}
                  >
                    {note.favorite ? (
                      <Star className="h-3.5 w-3.5 fill-current" style={{ color }} />
                    ) : (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: color, boxShadow: `0 0 10px ${color}` }}
                      />
                    )}
                  </span>
                  <span className="mt-1 max-w-[130px] truncate rounded-full bg-[rgba(8,8,12,0.82)] px-2 py-0.5 text-[10.5px] text-[var(--text-primary)] backdrop-blur-md">
                    {note.title}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </SpatialViewportStage>

      {/* Distraction-Free Floating Glass Note Editor */}
      <GlassHudDrawer
        open={Boolean(selectedNote)}
        onClose={() => setSelectedId(null)}
        badge={selectedNote ? `${selectedNote.kind} · ${selectedNote.topic}` : undefined}
        title={selectedNote?.title ?? ''}
        widthClassName="max-w-[520px]"
        headerActions={
          selectedNote ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleFavorite(selectedNote.id)}
                aria-label="Toggle favorite"
                className={`grid h-8 w-8 place-items-center rounded-full bg-[rgba(255,248,238,0.06)] cursor-pointer ${
                  selectedNote.favorite ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${selectedNote.favorite ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteVault(selectedNote.id);
                  setSelectedId(null);
                }}
                aria-label="Delete note"
                className="grid h-8 w-8 place-items-center rounded-full bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null
        }
      >
        {selectedNote && (
          <div className="space-y-4">
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Title
              </span>
              <input
                value={selectedNote.title}
                onChange={(event) => onUpdateVault(selectedNote.id, { title: event.target.value })}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3.5 py-2.5 text-[14px] font-medium text-[var(--text-primary)] outline-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Cluster
                </span>
                <select
                  value={selectedNote.kind}
                  onChange={(event) =>
                    onUpdateVault(selectedNote.id, { kind: event.target.value as VaultKind })
                  }
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
                >
                  {VAULT_CLUSTER_META.map((c) => (
                    <option key={c.kind} value={c.kind} className="bg-[#101014]">{c.label}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Topic Gravity
                </span>
                <input
                  value={selectedNote.topic}
                  onChange={(event) => onUpdateVault(selectedNote.id, { topic: event.target.value })}
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Thought Markdown
              </span>
              <textarea
                rows={10}
                value={selectedNote.body}
                onChange={(event) => onUpdateVault(selectedNote.id, { body: event.target.value })}
                placeholder="Write freely in open obsidian glass..."
                className="w-full rounded-2xl bg-[rgba(255,248,238,0.04)] p-4 text-[13.5px] leading-relaxed text-[var(--text-primary)] outline-none"
              />
            </label>

            {selectedNote.url && (
              <a
                href={selectedNote.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--accent-primary)] hover:underline"
              >
                Open Source Link <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </GlassHudDrawer>

      {/* New Thought Drawer */}
      <GlassHudDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        badge="Nebula Seed"
        title="Release New Thought"
      >
        <form onSubmit={handleCreateNote} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Title
            </span>
            <input
              autoFocus
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              placeholder="Mental model, synthesis, book highlight..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2.5 text-[13.5px] text-[var(--text-primary)] outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Cluster
              </span>
              <select
                value={draftKind}
                onChange={(event) => setDraftKind(event.target.value as VaultKind)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              >
                {VAULT_CLUSTER_META.map((c) => (
                  <option key={c.kind} value={c.kind} className="bg-[#101014]">{c.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Topic
              </span>
              <input
                value={draftTopic}
                onChange={(event) => setDraftTopic(event.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Body
            </span>
            <textarea
              rows={6}
              value={draftBody}
              onChange={(event) => setDraftBody(event.target.value)}
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] p-3 text-[13px] text-[var(--text-primary)] outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={!draftTitle.trim()}
            className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Release into Nebula
          </button>
        </form>
      </GlassHudDrawer>
    </div>
  );
};

export function createPromotedTaskFromInbox(entry: VaultEntry): TaskItem {
  const domain =
    entry.areaId === 'studies'
      ? 'student'
      : entry.areaId === 'business_agency'
        ? 'agency'
        : 'life';
  return {
    id: makeSafeId('task'),
    title: entry.title,
    domain,
    status: 'todo',
    priority: 'normal',
    dueDate: toLocalIsoDate(),
    areaId: entry.areaId || 'personal_dev',
    isExam: false,
  };
}

export function createPromotedProjectFromInbox(entry: VaultEntry): ProjectOrGoal {
  const domain =
    entry.areaId === 'studies'
      ? 'student'
      : entry.areaId === 'business_agency'
        ? 'agency'
        : 'life';
  return {
    id: makeSafeId('proj'),
    kind: 'project',
    title: entry.title,
    domain,
    areaId: entry.areaId || 'personal_dev',
    quarter: 'Q1',
    status: 'in_progress',
    actionSteps: entry.body ? [entry.body.slice(0, 140)] : ['Define first milestone'],
    dueDate: `${new Date().getFullYear()}-12-31`,
  };
}
