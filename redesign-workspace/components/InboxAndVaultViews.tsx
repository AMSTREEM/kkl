import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckSquare,
  ExternalLink,
  FolderKanban,
  Inbox,
  Network,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import { ProjectOrGoal, TaskItem, VaultEntry, VaultKind } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { KnowledgeConstellationMap } from './VisualCharts';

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
  const [topic, setTopic] = useState('Inbox');
  const [areaId, setAreaId] = useState('personal_dev');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showBodyDraft, setShowBodyDraft] = useState(false);

  const inboxItems = useMemo(
    () => entries.filter((e) => e.kind === 'inbox'),
    [entries],
  );

  const selectedEntry = useMemo(
    () => inboxItems.find((e) => e.id === selectedId) ?? inboxItems[0] ?? null,
    [inboxItems, selectedId],
  );

  // J / K keyboard triage navigation when not inside form controls
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (inboxItems.length === 0) return;

      const currentIdx = selectedEntry
        ? inboxItems.findIndex((item) => item.id === selectedEntry.id)
        : 0;

      if (event.key === 'j' || event.key === 'ArrowDown') {
        event.preventDefault();
        const nextIdx = Math.min(inboxItems.length - 1, currentIdx + 1);
        setSelectedId(inboxItems[nextIdx].id);
      } else if (event.key === 'k' || event.key === 'ArrowUp') {
        event.preventDefault();
        const prevIdx = Math.max(0, currentIdx - 1);
        setSelectedId(inboxItems[prevIdx].id);
      } else if (selectedEntry && (event.key === 't' || event.key === 'T')) {
        event.preventDefault();
        onPromoteToTask(selectedEntry);
      } else if (selectedEntry && (event.key === 'p' || event.key === 'P')) {
        event.preventDefault();
        onPromoteToProject(selectedEntry);
      } else if (selectedEntry && (event.key === 'n' || event.key === 'N')) {
        event.preventDefault();
        onMoveToVault(selectedEntry.id, 'note');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inboxItems, onMoveToVault, onPromoteToProject, onPromoteToTask, selectedEntry]);

  const handleCapture = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const newId = makeSafeId('vault');
    onAddVault({
      id: newId,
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
    setShowBodyDraft(false);
    setSelectedId(newId);
  };

  const triageEntry = (
    entry: VaultEntry,
    target: 'task' | 'project' | 'note' | 'resource' | 'delete',
  ) => {
    const idx = inboxItems.findIndex((item) => item.id === entry.id);
    const fallbackNext = inboxItems[idx + 1]?.id ?? inboxItems[idx - 1]?.id ?? null;

    if (target === 'task') onPromoteToTask(entry);
    else if (target === 'project') onPromoteToProject(entry);
    else if (target === 'note') onMoveToVault(entry.id, 'note');
    else if (target === 'resource') onMoveToVault(entry.id, 'resource');
    else if (target === 'delete') onDeleteVault(entry.id);

    setSelectedId(fallbackNext);
  };

  const areaNameOf = (id: string) =>
    LIFE_AREAS.find((area) => area.id === id)?.name ?? 'General';

  return (
    <div className="oryn-module oryn-module--inbox space-y-6">
      <ViewHeader
        entity="accent"
        icon={<Inbox className="h-5 w-5" strokeWidth={1.6} />}
        title="Inbox"
        subtitle="Rapid capture queue and keyboard-first triage into tasks, projects, or the knowledge vault."
        rightSlot={
          <div className="flex items-center gap-2 font-mono text-[10.5px] text-[var(--text-muted)]">
            <span className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 tabular-nums">
              {inboxItems.length} waiting
            </span>
            <span className="hidden sm:inline text-[var(--text-faint)]">
              J / K navigate · T task · P project · N note
            </span>
          </div>
        }
      />

      {/* Quick Capture Bar */}
      <form
        onSubmit={handleCapture}
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Capture a raw thought, task seed, link, or follow-up..."
            className="ui-input min-w-[220px] flex-1 px-3 py-1.5 text-[13px]"
          />
          <input
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Topic"
            className="ui-input w-28 px-2.5 py-1.5 font-mono text-[11px]"
          />
          <select
            value={areaId}
            onChange={(event) => setAreaId(event.target.value)}
            className="ui-input px-2.5 py-1.5 font-mono text-[11px] bg-[var(--bg-sunken)] cursor-pointer"
          >
            {LIFE_AREAS.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowBodyDraft((prev) => !prev)}
            className="h-8 rounded-[4px] border border-[var(--border-subtle)] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {showBodyDraft ? 'Hide Notes' : '+ Details'}
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3.5 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Capture
          </button>
        </div>

        {showBodyDraft && (
          <textarea
            rows={2}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Optional context, source URL, or notes..."
            className="ui-input w-full px-3 py-2 text-[12.5px]"
          />
        )}
      </form>

      {/* Split-Pane Triage Reader */}
      <section
        aria-label="Inbox split-pane triage reader"
        className="grid grid-cols-1 lg:grid-cols-12 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden min-h-[460px]"
      >
        {/* Left Queue */}
        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Capture Queue
            </span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
              {inboxItems.length} items
            </span>
          </div>

          {inboxItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">Inbox clear</p>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                Capture anything above to stage it for triage.
              </p>
            </div>
          ) : (
            <div className="oryn-stagger-rows divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[540px]">
              {inboxItems.map((entry, idx) => {
                const isSelected = selectedEntry?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedId(entry.id)}
                    style={{ '--index': idx } as React.CSSProperties}
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-active)] border-l-2 border-l-[var(--accent-primary)]'
                        : 'hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                        {entry.title}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)] shrink-0">
                        {entry.createdDate}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                      <span>{entry.topic || 'General'}</span>
                      <span>·</span>
                      <span>{areaNameOf(entry.areaId)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Triage Reader */}
        <div className="lg:col-span-7 flex flex-col justify-between p-6">
          {!selectedEntry ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center py-12">
              <p className="text-[13px] text-[var(--text-muted)]">
                Select an inbox item on the left to inspect and triage it.
              </p>
            </div>
          ) : (
            <div key={selectedEntry.id} className="oryn-view-enter space-y-6">
              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    {selectedEntry.topic || 'General'} · {areaNameOf(selectedEntry.areaId)}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-faint)]">
                    Captured {selectedEntry.createdDate}
                  </span>
                </div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  {selectedEntry.title}
                </h2>
              </div>

              <div className="min-h-[140px] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-4">
                {selectedEntry.body ? (
                  <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                    {selectedEntry.body}
                  </p>
                ) : (
                  <p className="text-[12.5px] text-[var(--text-faint)]">
                    No extended notes attached to this capture.
                  </p>
                )}
                {selectedEntry.url && (
                  <a
                    href={selectedEntry.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-primary)] hover:underline"
                  >
                    {selectedEntry.url} <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Triage Actions
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => triageEntry(selectedEntry, 'task')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> Promote → Task
                  </button>
                  <button
                    type="button"
                    onClick={() => triageEntry(selectedEntry, 'project')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <FolderKanban className="h-3.5 w-3.5" /> Promote → Project
                  </button>
                  <button
                    type="button"
                    onClick={() => triageEntry(selectedEntry, 'note')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" /> Save → Vault Note
                  </button>
                  <button
                    type="button"
                    onClick={() => triageEntry(selectedEntry, 'resource')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--border-subtle)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    Save → Resource
                  </button>
                  <button
                    type="button"
                    onClick={() => triageEntry(selectedEntry, 'delete')}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--border-subtle)] px-3 text-[12px] text-[var(--text-muted)] hover:border-[var(--semantic-danger)] hover:text-[var(--semantic-danger)] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Discard
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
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

const VAULT_CLUSTER_META: Array<{ kind: VaultKind; label: string }> = [
  { kind: 'note', label: 'Notes' },
  { kind: 'idea', label: 'Ideas' },
  { kind: 'resource', label: 'Resources' },
  { kind: 'book', label: 'Books' },
  { kind: 'journal', label: 'Journal' },
];

export const VaultView: React.FC<VaultViewProps> = ({
  entries,
  projects,
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onDeleteVault,
}) => {
  const [search, setSearch] = useState('');
  const [activeCluster, setActiveCluster] = useState<'all' | 'favorites' | VaultKind>('all');
  const [viewMode, setViewMode] = useState<'list' | 'constellation'>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create draft
  const [draftTitle, setDraftTitle] = useState('');
  const [draftKind, setDraftKind] = useState<VaultKind>('note');
  const [draftTopic, setDraftTopic] = useState('Strategy');
  const [draftAreaId, setDraftAreaId] = useState('personal_dev');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftBody, setDraftBody] = useState('');

  const allKnowledgeNotes = useMemo(
    () =>
      entries.filter(
        (e) => e.kind !== 'inbox' && e.kind !== 'contact' && e.kind !== 'health',
      ),
    [entries],
  );

  const vaultNotes = useMemo(
    () =>
      allKnowledgeNotes.filter((e) => {
        if (activeCluster === 'favorites' && !e.favorite) return false;
        if (
          activeCluster !== 'all' &&
          activeCluster !== 'favorites' &&
          e.kind !== activeCluster
        ) {
          return false;
        }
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
    [activeCluster, allKnowledgeNotes, search],
  );

  const selectedNote = useMemo(
    () => vaultNotes.find((e) => e.id === selectedId) ?? vaultNotes[0] ?? null,
    [selectedId, vaultNotes],
  );

  // Compute connected backlinks (same topic or same life area, excluding self)
  const backlinks = useMemo(() => {
    if (!selectedNote) return { relatedNotes: [] as VaultEntry[], relatedProjects: [] as ProjectOrGoal[] };
    const topicLower = selectedNote.topic.trim().toLowerCase();
    const relatedNotes = allKnowledgeNotes
      .filter(
        (n) =>
          n.id !== selectedNote.id &&
          ((topicLower && n.topic.trim().toLowerCase() === topicLower) ||
            (selectedNote.areaId && n.areaId === selectedNote.areaId)),
      )
      .slice(0, 5);
    const relatedProjects = projects
      .filter((p) => selectedNote.areaId && p.areaId === selectedNote.areaId && p.status !== 'completed')
      .slice(0, 3);
    return { relatedNotes, relatedProjects };
  }, [allKnowledgeNotes, projects, selectedNote]);

  const handleCreateNote = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = draftTitle.trim();
    if (!clean) return;
    const newId = makeSafeId('vault');
    onAddVault({
      id: newId,
      kind: draftKind,
      title: clean,
      body: draftBody.trim(),
      topic: draftTopic.trim() || 'General',
      url: draftUrl.trim() || undefined,
      areaId: draftAreaId,
      favorite: false,
      status: 'active',
      createdDate: toLocalIsoDate(),
    });
    setDraftTitle('');
    setDraftBody('');
    setDraftUrl('');
    setCreateOpen(false);
    setSelectedId(newId);
  };

  const favoritesCount = useMemo(
    () => allKnowledgeNotes.filter((n) => n.favorite).length,
    [allKnowledgeNotes],
  );

  return (
    <div className="oryn-module oryn-module--vault space-y-6">
      <ViewHeader
        entity="vault"
        icon={<BookOpen className="h-5 w-5" strokeWidth={1.6} />}
        title="Knowledge Vault"
        subtitle="Split-pane editorial knowledge base, topic taxonomy, and solid-line project backlinks."
        rightSlot={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12.5px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} /> New Entry
          </button>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Entries', value: allKnowledgeNotes.length },
          { label: 'Favorites', value: favoritesCount },
          {
            label: 'Topics',
            value: new Set(allKnowledgeNotes.map((n) => n.topic.trim()).filter(Boolean)).size,
          },
          {
            label: 'Inbox Waiting',
            value: entries.filter((e) => e.kind === 'inbox').length,
          },
        ]}
      />

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'favorites', label: 'Favorites' },
              ...VAULT_CLUSTER_META.map((c) => ({ id: c.kind, label: c.label })),
            ] as Array<{ id: 'all' | 'favorites' | VaultKind; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCluster(tab.id)}
              className={`h-7 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                activeCluster === tab.id
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            {(['list', 'constellation'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`h-7 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  viewMode === mode
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes, topics..."
              className="ui-input h-8 w-56 pl-8 pr-3 text-[12px]"
            />
          </div>
        </div>
      </div>

      <div key={viewMode} className="oryn-view-enter">
        {viewMode === 'constellation' ? (
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <KnowledgeConstellationMap
              entries={vaultNotes}
              projects={projects}
              onToggleFavorite={onToggleFavorite}
              onUpdateVault={onUpdateVault}
              onStartEdit={(entry) => {
                setSelectedId(entry.id);
                setViewMode('list');
              }}
            />
          </div>
        ) : (
          /* Split-Pane Editorial Reader */
          <section
            aria-label="Knowledge vault editorial reader"
            className="grid grid-cols-1 lg:grid-cols-12 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden min-h-[540px]"
          >
        {/* Left Navigation Index */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Index
            </span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
              {vaultNotes.length} matching
            </span>
          </div>

          {vaultNotes.length === 0 ? (
            <div className="p-8 text-center text-[12.5px] text-[var(--text-muted)]">
              No vault entries match this filter.
            </div>
          ) : (
            <div className="oryn-stagger-rows divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[600px]">
              {vaultNotes.map((note, idx) => {
                const isSelected = selectedNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedId(note.id)}
                    style={{ '--index': idx } as React.CSSProperties}
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-active)] border-l-2 border-l-[var(--accent-primary)]'
                        : 'hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                        {note.title}
                      </span>
                      {note.favorite && (
                        <Star className="h-3 w-3 shrink-0 fill-current text-[var(--accent-primary)]" />
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                      <span className="truncate">
                        {note.kind} · {note.topic}
                      </span>
                      <span className="tabular-nums shrink-0">{note.createdDate}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Live Editor + Solid-Line Backlink Tree */}
        <div className="lg:col-span-8 flex flex-col divide-y divide-[var(--border-subtle)]">
          {!selectedNote ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <p className="text-[13px] text-[var(--text-muted)]">
                Select an entry on the left or create a new knowledge record.
              </p>
            </div>
          ) : (
            <div key={selectedNote.id} className="oryn-view-enter divide-y divide-[var(--border-subtle)]">
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    <span>{selectedNote.kind}</span>
                    <span>·</span>
                    <span>Created {selectedNote.createdDate}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(selectedNote.id)}
                      aria-label="Toggle favorite"
                      className={`grid h-7 w-7 place-items-center rounded-[4px] border border-[var(--border-subtle)] cursor-pointer ${
                        selectedNote.favorite
                          ? 'bg-[var(--bg-active)] text-[var(--accent-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
                      aria-label="Delete entry"
                      className="grid h-7 w-7 place-items-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--semantic-danger)] hover:text-[var(--semantic-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <input
                  value={selectedNote.title}
                  onChange={(event) => onUpdateVault(selectedNote.id, { title: event.target.value })}
                  className="w-full border-b border-transparent bg-transparent pb-1 text-[19px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] outline-none focus:border-[var(--border-default)]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={selectedNote.kind}
                    onChange={(event) =>
                      onUpdateVault(selectedNote.id, { kind: event.target.value as VaultKind })
                    }
                    className="ui-input px-2.5 py-1.5 font-mono text-[11px] bg-[var(--bg-sunken)] cursor-pointer"
                  >
                    {VAULT_CLUSTER_META.map((c) => (
                      <option key={c.kind} value={c.kind}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={selectedNote.topic}
                    onChange={(event) => onUpdateVault(selectedNote.id, { topic: event.target.value })}
                    placeholder="Topic"
                    className="ui-input px-2.5 py-1.5 font-mono text-[11px]"
                  />
                  <select
                    value={selectedNote.areaId}
                    onChange={(event) => onUpdateVault(selectedNote.id, { areaId: event.target.value })}
                    className="ui-input px-2.5 py-1.5 font-mono text-[11px] bg-[var(--bg-sunken)] cursor-pointer"
                  >
                    {LIFE_AREAS.map((area) => (
                      <option key={area.id} value={area.id}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                </div>

                <textarea
                  rows={11}
                  value={selectedNote.body}
                  onChange={(event) => onUpdateVault(selectedNote.id, { body: event.target.value })}
                  placeholder="Write structured notes, synthesis, or reference summaries..."
                  className="ui-input w-full p-3.5 text-[13.5px] leading-relaxed"
                />

                {selectedNote.url && (
                  <a
                    href={selectedNote.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-primary)] hover:underline"
                  >
                    Open Source URL <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              {/* Solid-Line Backlink Tree */}
              <div className="bg-[var(--bg-sunken)] px-5 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    <Network className="h-3.5 w-3.5" /> Backlink Context Tree
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                    {backlinks.relatedNotes.length} notes · {backlinks.relatedProjects.length} projects
                  </span>
                </div>

                {backlinks.relatedNotes.length === 0 && backlinks.relatedProjects.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-faint)]">
                    No matching topic or area backlinks yet.
                  </p>
                ) : (
                  <div className="relative pl-4">
                    {/* Solid 1px vertical stem */}
                    <div className="absolute left-1.5 top-2 bottom-2 w-px bg-[var(--border-default)]" />
                    <div className="space-y-1.5">
                      {backlinks.relatedProjects.map((proj) => (
                        <div key={proj.id} className="relative flex items-center gap-2 text-[12px]">
                          <span className="absolute -left-2.5 top-1/2 h-px w-2.5 bg-[var(--border-default)]" />
                          <span className="font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                            Project
                          </span>
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {proj.title}
                          </span>
                        </div>
                      ))}
                      {backlinks.relatedNotes.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setSelectedId(rel.id)}
                          className="relative flex w-full items-center gap-2 text-left text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <span className="absolute -left-2.5 top-1/2 h-px w-2.5 bg-[var(--border-default)]" />
                          <span className="font-mono text-[9.5px] uppercase text-[var(--text-faint)]">
                            {rel.kind}
                          </span>
                          <span className="truncate hover:underline">{rel.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
        )}
      </div>

      {/* New Knowledge Entry Drawer */}
      <SlideOverDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Knowledge Entry"
      >
        <form onSubmit={handleCreateNote} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Title
            </span>
            <input
              autoFocus
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              placeholder="Mental model, architecture synthesis, book highlight..."
              className="ui-input w-full px-3 py-2 text-[13.5px]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Type
              </span>
              <select
                value={draftKind}
                onChange={(event) => setDraftKind(event.target.value as VaultKind)}
                className="ui-input w-full px-2.5 py-2 text-[12px] bg-[var(--bg-floating)]"
              >
                {VAULT_CLUSTER_META.map((c) => (
                  <option key={c.kind} value={c.kind}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Topic
              </span>
              <input
                value={draftTopic}
                onChange={(event) => setDraftTopic(event.target.value)}
                className="ui-input w-full px-2.5 py-2 text-[12px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Area
              </span>
              <select
                value={draftAreaId}
                onChange={(event) => setDraftAreaId(event.target.value)}
                className="ui-input w-full px-2.5 py-2 text-[12px] bg-[var(--bg-floating)]"
              >
                {LIFE_AREAS.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Source URL (optional)
            </span>
            <input
              value={draftUrl}
              onChange={(event) => setDraftUrl(event.target.value)}
              placeholder="https://..."
              className="ui-input w-full px-3 py-2 font-mono text-[12px]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Body
            </span>
            <textarea
              rows={7}
              value={draftBody}
              onChange={(event) => setDraftBody(event.target.value)}
              className="ui-input w-full p-3 text-[13px]"
            />
          </label>

          <button
            type="submit"
            disabled={!draftTitle.trim()}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Save to Vault
          </button>
        </form>
      </SlideOverDrawer>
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
