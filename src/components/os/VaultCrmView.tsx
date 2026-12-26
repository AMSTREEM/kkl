import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, FolderKanban, Link2, ListTodo, Pencil, Plus, Search, SlidersHorizontal, Sparkles, Star, Trash2, Users, X } from 'lucide-react';
import type { IntelligenceEngineId } from '../../core/billingPlans';
import {
  CollectionPageState,
  EditorFontPreference,
  VaultEntry,
  VaultKind,
  VaultStatus,
} from '../../types/os';
import { LIFE_AREAS, toLocalIsoDate } from '../../core/osEngine';
import { countWords, estimateReadingMinutes, extractWikilinks } from '../../core/knowledge';
import { MarkdownView } from '../MarkdownView';
import { SlidingPillTabs, SpotlightCard } from '../MotionPrimitives';
import { ConfirmActionDialog, EmptyState, LoadMoreBar, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

const wikilinkCache = new WeakMap<VaultEntry, string[]>();

function getCachedWikilinks(entry: VaultEntry): string[] {
  const cached = wikilinkCache.get(entry);
  if (cached) return cached;
  const links = extractWikilinks(entry.body);
  wikilinkCache.set(entry, links);
  return links;
}

type VaultTab = 'vault' | 'contacts';
type EditorMode = 'write' | 'read' | 'split';

interface VaultCrmViewProps {
  activeTab: VaultTab;
  onChangeTab: (tab: VaultTab) => void;
  hideTabs?: boolean;
  focusedRecordId?: string | null;
  vault: VaultEntry[];
  editorFont: EditorFontPreference;
  pageState: CollectionPageState;
  onLoadMore: () => void;
  onCreateVault: (input: Omit<VaultEntry, 'id' | 'ownerId'>) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onUpdateVault: (next: VaultEntry, debounced?: boolean) => void;
  onDeleteVault: (id: string) => Promise<boolean>;
  onPromoteNoteToTask?: (entry: VaultEntry) => Promise<void>;
  onPromoteNoteToProject?: (entry: VaultEntry) => Promise<void>;
  onOpenAiEngine?: (engine: IntelligenceEngineId, prompt: string) => void;
}

export function VaultCrmView({
  activeTab,
  onChangeTab,
  hideTabs = false,
  focusedRecordId,
  vault,
  editorFont,
  pageState,
  onLoadMore,
  onCreateVault,
  onUpdateVault,
  onDeleteVault,
  onPromoteNoteToTask,
  onPromoteNoteToProject,
  onOpenAiEngine,
}: VaultCrmViewProps) {
  const todayIso = toLocalIsoDate();

  // Vault state
  const [kindFilter, setKindFilter] = useState<VaultKind | 'all'>('all');
  const [favOnly, setFavOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(focusedRecordId ?? null);
  const [editorMode, setEditorMode] = useState<EditorMode>('write');
  const [propsOpen, setPropsOpen] = useState(false);
  const [mobileEditing, setMobileEditing] = useState(Boolean(focusedRecordId));
  const [prevFocusedId, setPrevFocusedId] = useState<string | null | undefined>(focusedRecordId);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string; label: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  if (focusedRecordId !== prevFocusedId) {
    setPrevFocusedId(focusedRecordId);
    if (focusedRecordId) {
      setSelectedId(focusedRecordId);
      setMobileEditing(true);
    }
  }

  // CRM contact state
  const [crmSearch, setCrmSearch] = useState('');
  const [crmDueOnly, setCrmDueOnly] = useState(false);
  const [cName, setCName] = useState('');
  const [cOrg, setCOrg] = useState('');
  const [cRole, setCRole] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cFollowUp, setCFollowUp] = useState('');
  const [cTags, setCTags] = useState('');
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({
    title: '',
    org: '',
    role: '',
    email: '',
    phone: '',
    followUp: '',
    tags: '',
    notes: '',
  });

  const allNotes = useMemo(() => vault.filter((v) => v.kind !== 'contact'), [vault]);

  const notes = useMemo(
    () =>
      allNotes
        .filter((v) => (kindFilter === 'all' ? true : v.kind === kindFilter))
        .filter((v) => (favOnly ? v.favorite : true))
        .filter((v) =>
          search.trim()
            ? v.title.toLowerCase().includes(search.toLowerCase()) ||
              v.body.toLowerCase().includes(search.toLowerCase()) ||
              v.topic.toLowerCase().includes(search.toLowerCase())
            : true
        ),
    [allNotes, kindFilter, favOnly, search]
  );

  const selectedEntry = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? notes[0] ?? null,
    [notes, selectedId]
  );

  const existingTitles = useMemo(
    () => new Set(vault.map((v) => v.title.trim().toLowerCase())),
    [vault]
  );

  // Word count, reading time, outgoing wikilinks & backlinks for selected note
  const noteMeta = useMemo(() => {
    if (!selectedEntry) return { words: 0, readMins: 0, outgoing: [] as string[], backlinks: [] as VaultEntry[] };
    const words = countWords(selectedEntry.body);
    const readMins = estimateReadingMinutes(words);
    const outgoing = getCachedWikilinks(selectedEntry);
    const targetLower = selectedEntry.title.trim().toLowerCase();
    const backlinks = targetLower
      ? allNotes.filter(
          (n) =>
            n.id !== selectedEntry.id &&
            getCachedWikilinks(n).some((l) => l.trim().toLowerCase() === targetLower)
        )
      : [];
    return { words, readMins, outgoing, backlinks };
  }, [selectedEntry, allNotes]);

  const contacts = useMemo(
    () =>
      vault
        .filter((v) => v.kind === 'contact')
        .filter((p) =>
          crmDueOnly
            ? Boolean(p.contactFollowUpDate) && p.contactFollowUpDate! <= todayIso
            : true
        )
        .filter((p) =>
          crmSearch.trim()
            ? p.title.toLowerCase().includes(crmSearch.toLowerCase()) ||
              (p.contactOrganization ?? '').toLowerCase().includes(crmSearch.toLowerCase()) ||
              (p.contactTags ?? []).some((t) => t.toLowerCase().includes(crmSearch.toLowerCase()))
            : true
        )
        .sort((a, b) => (a.contactFollowUpDate || '9999').localeCompare(b.contactFollowUpDate || '9999')),
    [vault, crmDueOnly, crmSearch, todayIso]
  );

  const dueFollowUpsCount = useMemo(
    () =>
      vault.filter(
        (v) => v.kind === 'contact' && Boolean(v.contactFollowUpDate) && v.contactFollowUpDate! <= todayIso
      ).length,
    [vault, todayIso]
  );

  const handleNewNote = async (title = 'Untitled note') => {
    const res = await onCreateVault({
      kind: 'note',
      title,
      body: `# ${title}\n\nStart writing in Markdown…`,
      topic: 'General',
      areaId: 'knowledge',
      favorite: false,
      status: 'active',
      createdDate: todayIso,
    });
    if (!res.ok) return;
    setSelectedId(res.entry.id);
    setEditorMode('write');
    setMobileEditing(true);
  };

  const handleNavigateWikilink = async (title: string) => {
    const existing = allNotes.find((n) => n.title.trim().toLowerCase() === title.trim().toLowerCase());
    if (existing) {
      setSelectedId(existing.id);
      setMobileEditing(true);
    } else {
      await handleNewNote(title.trim());
    }
  };

  const handleAddContact = async () => {
    const clean = cName.trim();
    if (!clean) return;
    const res = await onCreateVault({
      kind: 'contact',
      title: clean,
      body: '',
      topic: 'Contact',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: todayIso,
      contactOrganization: cOrg.trim(),
      contactRole: cRole.trim(),
      contactEmail: cEmail.trim(),
      contactPhone: cPhone.trim(),
      contactLastContacted: todayIso,
      contactFollowUpDate: cFollowUp,
      contactTags: cTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12),
    });
    if (!res.ok) return;
    setCName('');
    setCOrg('');
    setCRole('');
    setCEmail('');
    setCPhone('');
    setCFollowUp('');
    setCTags('');
  };

  const startEditContact = (person: VaultEntry) => {
    setEditingContactId(person.id);
    setEditDraft({
      title: person.title,
      org: person.contactOrganization ?? '',
      role: person.contactRole ?? '',
      email: person.contactEmail ?? '',
      phone: person.contactPhone ?? '',
      followUp: person.contactFollowUpDate ?? '',
      tags: (person.contactTags ?? []).join(', '),
      notes: person.body ?? '',
    });
  };

  const saveEditContact = (person: VaultEntry) => {
    const clean = editDraft.title.trim();
    if (!clean) return;
    onUpdateVault({
      ...person,
      title: clean,
      contactOrganization: editDraft.org.trim(),
      contactRole: editDraft.role.trim(),
      contactEmail: editDraft.email.trim(),
      contactPhone: editDraft.phone.trim(),
      contactFollowUpDate: editDraft.followUp,
      contactTags: editDraft.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12),
      body: editDraft.notes,
    });
    setEditingContactId(null);
  };

  return (
    <div>
      <SectionHeading
        eyebrow="Knowledge"
        title={activeTab === 'vault' ? 'Knowledge Vault' : 'People & Relationships'}
        description={
          activeTab === 'vault'
            ? 'Long-form Markdown notes with [[wikilinks]], automatic backlinks, reading estimates, and debounced cloud autosave.'
            : 'Structured contacts with organizations, follow-up cadence, urgency filtering, and last-contact tracking.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenAiEngine && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onOpenAiEngine(
                    'knowledge',
                    'Help me connect notes, triage open items, and convert ideas into actionable tasks or drafts.'
                  )
                }
              >
                <Sparkles className="w-3.5 h-3.5" />
                Connect &amp; convert
              </Button>
            )}
            {!hideTabs && (
              <SlidingPillTabs
                layoutId="forma-vault-tab-pill"
                value={activeTab}
                onChange={onChangeTab}
                options={[
                  { id: 'vault', label: 'Vault', icon: BookOpen },
                  { id: 'contacts', label: 'Personal CRM', icon: Users, badge: dueFollowUpsCount > 0 ? dueFollowUpsCount : undefined },
                ]}
              />
            )}
          </div>
        }
      />

      {activeTab === 'vault' && (
          <div>
            <div data-tour="vault-workspace" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* List column */}
              <SpotlightCard
                className={cn(
                  'lg:col-span-4 p-4 flex flex-col gap-3 max-h-[740px]',
                  mobileEditing && selectedEntry ? 'hidden lg:flex' : 'flex'
                )}
              >
                <div className="flex items-center gap-2">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter vault…"
                    className="flex-1 h-9 text-xs"
                    aria-label="Search vault entries"
                  />
                  <Button size="sm" onClick={() => void handleNewNote()}>
                    <Plus className="w-3.5 h-3.5" />
                    New
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={kindFilter}
                    onChange={(e) => setKindFilter(e.target.value as VaultKind | 'all')}
                    className="h-8 rounded-full border border-rule bg-canvas px-3 text-[11px] text-ink"
                    aria-label="Filter by kind"
                  >
                    <option value="all">All kinds</option>
                    <option value="note">Notes</option>
                    <option value="resource">Resources</option>
                    <option value="idea">Ideas</option>
                    <option value="book">Books</option>
                    <option value="journal">Journal</option>
                    <option value="health">Gym</option>
                    <option value="inbox">Inbox</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setFavOnly((v) => !v)}
                    className={cn(
                      'h-8 px-3 rounded-full border text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors',
                      favOnly ? 'bg-accent text-accent-ink border-accent' : 'bg-canvas text-ink-secondary border-rule'
                    )}
                  >
                    <Star className="w-3 h-3" />
                    Starred
                  </button>
                </div>

                <div className="space-y-1.5 overflow-y-auto forma-scroll flex-1 pr-1">
                  {notes.length === 0 ? (
                    <p className="text-xs text-ink-muted py-6 text-center">No matching entries.</p>
                  ) : (
                    notes.map((entry) => {
                      const active = selectedEntry?.id === entry.id;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(entry.id);
                            setMobileEditing(true);
                          }}
                          className={cn(
                            'w-full text-left rounded-2xl px-3.5 py-3 min-h-[52px] transition-[colors,transform] duration-150 active:scale-[0.985] cursor-pointer border',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold truncate">{entry.title}</p>
                            {entry.favorite && <Star className="w-3 h-3 shrink-0 fill-current" />}
                          </div>
                          <p className={cn('mt-1 font-mono text-[10px] uppercase', active ? 'opacity-80' : 'text-ink-muted')}>
                            {entry.kind} · {entry.topic || 'General'} · {entry.createdDate}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </SpotlightCard>

              {/* Editor column */}
              <SpotlightCard
                className={cn(
                  'lg:col-span-8 p-4 sm:p-5 md:p-6 flex flex-col min-h-[520px]',
                  !mobileEditing && selectedEntry ? 'hidden lg:flex' : 'flex'
                )}
              >
                {!selectedEntry ? (
                  <EmptyState
                    title="Select or create a note"
                    description="Write markdown notes, book digests, or evergreen research with automatic debounced cloud saving."
                    action={<Button onClick={() => void handleNewNote()}>New Note</Button>}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-rule">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMobileEditing(false)}
                          className="lg:hidden inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full border border-rule bg-canvas text-xs font-medium text-ink cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Notes
                        </button>
                        <SlidingPillTabs
                          layoutId="forma-vault-editor-mode"
                          size="sm"
                          className="bg-canvas"
                          value={editorMode}
                          onChange={setEditorMode}
                          options={[
                            { id: 'write', label: 'Write' },
                            { id: 'split', label: 'Split' },
                            { id: 'read', label: 'Read' },
                          ]}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="hidden sm:inline font-mono text-[10px] text-ink-muted pr-1.5 tabular-nums">
                          {noteMeta.words} words · ~{noteMeta.readMins}m read
                        </span>
                        {onPromoteNoteToTask && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void onPromoteNoteToTask(selectedEntry)}
                            className="h-8 px-2.5 text-[11px]"
                            title="Create a linked task in Work from this note"
                          >
                            <ListTodo className="w-3 h-3" />
                            <span className="hidden md:inline">To Task</span>
                          </Button>
                        )}
                        {onPromoteNoteToProject && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void onPromoteNoteToProject(selectedEntry)}
                            className="h-8 px-2.5 text-[11px]"
                            title="Promote this note into an active Project in Work"
                          >
                            <FolderKanban className="w-3 h-3" />
                            <span className="hidden md:inline">To Project</span>
                          </Button>
                        )}
                        <Button
                          variant={propsOpen ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setPropsOpen((v) => !v)}
                          className="h-8 px-2.5 text-[11px]"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span className="hidden sm:inline">Details</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label="Toggle favorite"
                          onClick={() => onUpdateVault({ ...selectedEntry, favorite: !selectedEntry.favorite })}
                        >
                          <Star className={cn('w-4 h-4', selectedEntry.favorite && 'fill-current')} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-ink-muted hover:text-danger"
                          aria-label="Delete note"
                          onClick={() =>
                            setDeleteTarget({
                              id: selectedEntry.id,
                              title: selectedEntry.title,
                              label: 'Delete note?',
                            })
                          }
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4">
                      <Input
                        value={selectedEntry.title}
                        onChange={(e) => onUpdateVault({ ...selectedEntry, title: e.target.value }, true)}
                        placeholder="Note title"
                        className="font-display text-lg font-semibold border-0 bg-transparent px-1 h-auto py-1 focus-visible:ring-0"
                        aria-label="Note title"
                      />
                    </div>

                    {propsOpen && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl bg-canvas border border-rule p-3">
                        <select
                          value={selectedEntry.kind}
                          aria-label="Entry kind"
                          onChange={(e) => onUpdateVault({ ...selectedEntry, kind: e.target.value as VaultKind })}
                          className="h-9 rounded-full border border-rule bg-surface px-3 text-xs text-ink"
                        >
                          <option value="note">Note</option>
                          <option value="resource">Resource</option>
                          <option value="idea">Idea</option>
                          <option value="book">Book</option>
                          <option value="journal">Journal</option>
                          <option value="health">Gym</option>
                          <option value="inbox">Inbox</option>
                        </select>
                        <select
                          value={selectedEntry.status}
                          aria-label="Entry status"
                          onChange={(e) => onUpdateVault({ ...selectedEntry, status: e.target.value as VaultStatus })}
                          className="h-9 rounded-full border border-rule bg-surface px-3 text-xs text-ink"
                        >
                          <option value="active">Active</option>
                          <option value="to_review">To Review</option>
                          <option value="archived">Archived</option>
                        </select>
                        <select
                          value={selectedEntry.areaId}
                          aria-label="Life area"
                          onChange={(e) => onUpdateVault({ ...selectedEntry, areaId: e.target.value })}
                          className="h-9 rounded-full border border-rule bg-surface px-3 text-xs text-ink"
                        >
                          {LIFE_AREAS.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className={cn('mt-4 flex-1 grid gap-4', editorMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1')}>
                      {editorMode !== 'read' && (
                        <Textarea
                          value={selectedEntry.body}
                          onChange={(e) => onUpdateVault({ ...selectedEntry, body: e.target.value }, true)}
                          placeholder="Write in Markdown… Use [[Note Title]] to link ideas."
                          className="min-h-[340px] rounded-2xl bg-canvas font-mono text-xs leading-relaxed resize-none"
                          aria-label="Note markdown editor"
                        />
                      )}
                      {editorMode !== 'write' && (
                        <div className="min-h-[340px] rounded-2xl border border-rule bg-surface-elevated p-5 overflow-y-auto forma-scroll">
                          <MarkdownView
                            content={selectedEntry.body || '*Nothing written yet.*'}
                            existingTitles={existingTitles}
                            onNavigateLink={(t) => void handleNavigateWikilink(t)}
                            font={editorFont}
                          />
                        </div>
                      )}
                    </div>

                    {/* Outgoing Wikilinks & Backlinks Strip */}
                    {(noteMeta.outgoing.length > 0 || noteMeta.backlinks.length > 0) && (
                      <div className="mt-4 pt-3 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px]">
                        {noteMeta.outgoing.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-ink-muted">
                              <Link2 className="w-3 h-3" /> Links:
                            </span>
                            {noteMeta.outgoing.map((target) => {
                              const exists = existingTitles.has(target.trim().toLowerCase());
                              return (
                                <button
                                  key={target}
                                  type="button"
                                  onClick={() => void handleNavigateWikilink(target)}
                                  className={cn(
                                    'px-2.5 py-0.5 rounded-full border font-mono text-[10px] cursor-pointer transition-colors',
                                    exists
                                      ? 'bg-canvas border-rule-strong text-ink hover:bg-accent hover:text-accent-ink'
                                      : 'bg-surface border-dashed border-rule-strong text-ink-muted hover:text-ink'
                                  )}
                                >
                                  {exists ? `[[${target}]]` : `+ ${target}`}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {noteMeta.backlinks.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] uppercase text-ink-muted">Referenced by:</span>
                            {noteMeta.backlinks.map((bl) => (
                              <button
                                key={bl.id}
                                type="button"
                                onClick={() => {
                                  setSelectedId(bl.id);
                                  setMobileEditing(true);
                                }}
                                className="px-2.5 py-0.5 rounded-full bg-surface-muted text-ink font-mono text-[10px] hover:bg-accent hover:text-accent-ink transition-colors cursor-pointer"
                              >
                                {bl.title}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </SpotlightCard>
            </div>

            <LoadMoreBar label="vault entries" loadedCount={vault.length} pageState={pageState} onLoadMore={onLoadMore} />
          </div>
        )}

        {activeTab === 'contacts' && (
          <div className="space-y-5">
            <div data-tour="crm-workspace">
              <SpotlightCard className="p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <Input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Full name *" />
                  <Input value={cOrg} onChange={(e) => setCOrg(e.target.value)} placeholder="Organization" />
                  <Input value={cRole} onChange={(e) => setCRole(e.target.value)} placeholder="Role / title" />
                  <Input value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="Email" type="email" />
                  <Input value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="Phone" />
                  <Input value={cFollowUp} onChange={(e) => setCFollowUp(e.target.value)} type="date" aria-label="Follow-up date" />
                  <Input value={cTags} onChange={(e) => setCTags(e.target.value)} placeholder="Tags (comma-separated)" />
                  <Button onClick={() => void handleAddContact()} disabled={!cName.trim()}>
                    <Plus className="w-3.5 h-3.5" />
                    Add Contact
                  </Button>
                </div>
              </SpotlightCard>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px] sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={crmSearch}
                  onChange={(e) => setCrmSearch(e.target.value)}
                  placeholder="Search contacts or tags…"
                  className="h-10 sm:h-9 pl-8 w-full sm:w-56 text-xs"
                  aria-label="Search contacts"
                />
              </div>
              <button
                type="button"
                onClick={() => setCrmDueOnly((v) => !v)}
                className={cn(
                  'h-9 px-3.5 rounded-full border text-xs font-medium cursor-pointer transition-colors',
                  crmDueOnly ? 'bg-accent text-accent-ink border-accent' : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                )}
              >
                Follow-ups due ({dueFollowUpsCount})
              </button>
            </div>

            {contacts.length === 0 ? (
              <EmptyState
                title="No matching contacts"
                description="Track mentors, clients, professors, and collaborators with explicit follow-up dates."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {contacts.map((person) => {
                  const isDue = Boolean(person.contactFollowUpDate) && person.contactFollowUpDate! <= todayIso;
                  const isEditing = editingContactId === person.id;
                  return (
                    <div key={person.id}>
                      <SpotlightCard
                        hoverLift={!isEditing}
                        className={cn(
                          'h-full p-5 flex flex-col justify-between gap-4',
                          focusedRecordId === person.id && 'ring-2 ring-accent'
                        )}
                      >
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[10px] uppercase text-ink-muted">Edit contact</span>
                              <button
                                type="button"
                                onClick={() => setEditingContactId(null)}
                                aria-label="Cancel editing contact"
                                className="h-7 w-7 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-canvas cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <Input value={editDraft.title} onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))} placeholder="Full name *" className="h-9 text-xs" />
                            <div className="grid grid-cols-2 gap-2">
                              <Input value={editDraft.org} onChange={(e) => setEditDraft((d) => ({ ...d, org: e.target.value }))} placeholder="Organization" className="h-9 text-xs" />
                              <Input value={editDraft.role} onChange={(e) => setEditDraft((d) => ({ ...d, role: e.target.value }))} placeholder="Role" className="h-9 text-xs" />
                            </div>
                            <Input value={editDraft.email} onChange={(e) => setEditDraft((d) => ({ ...d, email: e.target.value }))} placeholder="Email" type="email" className="h-9 text-xs" />
                            <div className="grid grid-cols-2 gap-2">
                              <Input value={editDraft.phone} onChange={(e) => setEditDraft((d) => ({ ...d, phone: e.target.value }))} placeholder="Phone" className="h-9 text-xs" />
                              <Input value={editDraft.followUp} onChange={(e) => setEditDraft((d) => ({ ...d, followUp: e.target.value }))} type="date" aria-label="Follow-up date" className="h-9 text-xs" />
                            </div>
                            <Input value={editDraft.tags} onChange={(e) => setEditDraft((d) => ({ ...d, tags: e.target.value }))} placeholder="Tags (comma-separated)" className="h-9 text-xs" />
                            <Textarea value={editDraft.notes} onChange={(e) => setEditDraft((d) => ({ ...d, notes: e.target.value }))} placeholder="Relationship notes & context…" rows={2} className="text-xs rounded-xl" />
                            <div className="flex justify-end gap-2 pt-1">
                              <Button variant="ghost" size="sm" onClick={() => setEditingContactId(null)}>Cancel</Button>
                              <Button size="sm" disabled={!editDraft.title.trim()} onClick={() => saveEditContact(person)}>Save</Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="font-display text-lg font-semibold text-ink">{person.title}</h3>
                                  <p className="text-xs text-ink-secondary">
                                    {[person.contactRole, person.contactOrganization].filter(Boolean).join(' · ') || 'Personal Contact'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-ink-muted hover:text-ink"
                                    aria-label={`Edit ${person.title}`}
                                    onClick={() => startEditContact(person)}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-ink-muted hover:text-danger"
                                    aria-label={`Delete ${person.title}`}
                                    onClick={() =>
                                      setDeleteTarget({
                                        id: person.id,
                                        title: person.title,
                                        label: 'Remove contact?',
                                      })
                                    }
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                              </div>

                              <div className="mt-3 space-y-1 text-xs text-ink-secondary">
                                {person.contactEmail && <p className="font-mono text-[11px] truncate">{person.contactEmail}</p>}
                                {person.contactPhone && <p className="font-mono text-[11px]">{person.contactPhone}</p>}
                                {person.body && <p className="pt-1 text-xs text-ink-muted line-clamp-2">{person.body}</p>}
                              </div>

                              {(person.contactTags?.length ?? 0) > 0 && (
                                <p className="mt-3 font-mono text-[10px] text-ink-muted truncate">
                                  {(person.contactTags ?? []).map((tag) => `#${tag}`).join(' · ')}
                                </p>
                              )}
                            </div>

                            <div className="pt-3 border-t border-rule flex items-center justify-between gap-2">
                              <div className="font-mono text-[10px] text-ink-muted">
                                <p>Last: {person.contactLastContacted || '—'}</p>
                                <p className={cn(isDue && 'text-danger font-semibold')}>
                                  Next: {person.contactFollowUpDate || '—'}{isDue ? ' (Due)' : ''}
                                </p>
                              </div>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onUpdateVault({ ...person, contactLastContacted: todayIso })}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Log Today
                              </Button>
                            </div>
                          </>
                        )}
                      </SpotlightCard>
                    </div>
                  );
                })}
              </div>
            )}

            <LoadMoreBar label="contacts & vault" loadedCount={vault.length} pageState={pageState} onLoadMore={onLoadMore} />
          </div>
        )}

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.label || 'Delete item?'}
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Knowledge?` : ''}
        busy={deletingBusy}
        onConfirm={async () => {
          if (!deleteTarget || deletingBusy) return;
          setDeletingBusy(true);
          try {
            const ok = await onDeleteVault(deleteTarget.id);
            if (ok) setDeleteTarget(null);
          } finally {
            setDeletingBusy(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
