import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckSquare,
  Feather,
  FolderKanban,
  Link2,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  ProjectOrGoal,
  TaskItem,
  VaultEntry,
  WorkspaceView,
} from '../../types/os';
import { calculateProjectProgress, toLocalIsoDate } from '../../core/osEngine';
import { countWords, estimateReadingMinutes } from '../../core/knowledge';
import { MarkdownView } from '../MarkdownView';
import { SlidingPillTabs, SpotlightCard } from '../MotionPrimitives';
import { EmptyState, MiniRing, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

type CreateTab = 'studio' | 'pipeline';
type EditorMode = 'write' | 'read' | 'split';

interface CreateViewProps {
  vault: VaultEntry[];
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  focusedRecordId?: string | null;
  onCreateVault: (input: Omit<VaultEntry, 'id' | 'ownerId'>) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onUpdateVault: (next: VaultEntry, debounced?: boolean) => void;
  onCreateProject: (input: Omit<ProjectOrGoal, 'id' | 'ownerId'>) => Promise<boolean>;
  onCreateTask: (input: Omit<TaskItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onNavigate: (view: WorkspaceView) => void;
  onOpenAi: () => void;
}

export function CreateView({
  vault,
  projects,
  tasks,
  focusedRecordId,
  onCreateVault,
  onUpdateVault,
  onCreateProject,
  onCreateTask,
  onNavigate,
  onOpenAi,
}: CreateViewProps) {
  const todayIso = toLocalIsoDate();
  const [tab, setTab] = useState<CreateTab>('studio');
  const [editorMode, setEditorMode] = useState<EditorMode>('write');
  const [selectedId, setSelectedId] = useState<string | null>(focusedRecordId ?? null);
  const [mobileEditing, setMobileEditing] = useState(Boolean(focusedRecordId));
  const [prevFocusedId, setPrevFocusedId] = useState<string | null | undefined>(focusedRecordId);

  if (focusedRecordId !== prevFocusedId) {
    setPrevFocusedId(focusedRecordId);
    if (focusedRecordId) {
      setTab('studio');
      setSelectedId(focusedRecordId);
      setMobileEditing(true);
    }
  }

  const [newDraftTitle, setNewDraftTitle] = useState('');
  const [creatingDraft, setCreatingDraft] = useState(false);

  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectPurpose, setNewProjectPurpose] = useState('');
  const [creatingProject, setCreatingProject] = useState(false);

  const [taskFromDraft, setTaskFromDraft] = useState('');
  const [linkedProjectId, setLinkedProjectId] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [taskFormOpen, setTaskFormOpen] = useState(false);

  // Creative drafts prioritize notes/ideas tagged Draft/Creative/Published/Writing,
  // while gracefully allowing any non-contact, non-health note to be worked on.
  const drafts = useMemo(() => {
    const eligible = vault.filter((v) => v.kind !== 'contact' && v.kind !== 'health');
    const score = (v: VaultEntry) => {
      const topic = v.topic.toLowerCase();
      if (topic.includes('draft') || topic.includes('creative') || topic.includes('writing')) return 0;
      if (v.kind === 'idea') return 1;
      if (topic.includes('published')) return 2;
      return 3;
    };
    return [...eligible].sort((a, b) => score(a) - score(b));
  }, [vault]);

  const knowledgeIdeas = useMemo(
    () =>
      vault.filter(
        (v) =>
          v.kind === 'idea' ||
          (v.kind === 'inbox' && v.status === 'to_review')
      ),
    [vault]
  );

  const researchNotes = useMemo(
    () =>
      vault.filter(
        (v) => v.kind !== 'contact' && v.kind !== 'health' && v.id !== selectedId
      ),
    [vault, selectedId]
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== 'completed'),
    [projects]
  );

  const selectedDraft = useMemo(
    () => drafts.find((d) => d.id === selectedId) ?? drafts[0] ?? null,
    [drafts, selectedId]
  );

  const existingTitles = useMemo(
    () => new Set(vault.map((v) => v.title.trim().toLowerCase())),
    [vault]
  );

  const words = selectedDraft ? countWords(selectedDraft.body) : 0;
  const readMins = estimateReadingMinutes(words);

  const handleCreateDraft = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const title = newDraftTitle.trim();
    if (!title || creatingDraft) return;
    setCreatingDraft(true);
    try {
      const res = await onCreateVault({
        kind: 'note',
        title,
        body: `# ${title}\n\n`,
        topic: 'Draft',
        areaId: 'knowledge',
        favorite: false,
        status: 'active',
        createdDate: todayIso,
      });
      if (res.ok) {
        setNewDraftTitle('');
        setSelectedId(res.entry.id);
        setMobileEditing(true);
        setTab('studio');
      }
    } finally {
      setCreatingDraft(false);
    }
  };

  const handleStartDraftFromIdea = async (idea: VaultEntry) => {
    const updated: VaultEntry = {
      ...idea,
      topic: 'Draft',
      status: 'active',
      body: idea.body?.trim() ? idea.body : `# ${idea.title}\n\n`,
    };
    onUpdateVault(updated, false);
    setSelectedId(updated.id);
    setMobileEditing(true);
    setTab('studio');
  };

  const handlePromoteIdeaToProject = async (idea: VaultEntry) => {
    if (creatingProject) return;
    setCreatingProject(true);
    try {
      await onCreateProject({
        kind: 'project',
        title: idea.title,
        purpose: idea.body.slice(0, 220),
        successCriteria: '',
        domain: 'life',
        areaId: 'personal_dev',
        quarter: 'Q1',
        status: 'in_progress',
        actionSteps: [],
        dueDate: '',
      });
    } finally {
      setCreatingProject(false);
    }
  };

  const handleCreateCreativeProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newProjectTitle.trim();
    if (!title || creatingProject) return;
    setCreatingProject(true);
    try {
      const ok = await onCreateProject({
        kind: 'project',
        title,
        purpose: newProjectPurpose.trim(),
        successCriteria: '',
        domain: 'life',
        areaId: 'personal_dev',
        quarter: 'Q1',
        status: 'in_progress',
        actionSteps: [],
        dueDate: '',
      });
      if (ok) {
        setNewProjectTitle('');
        setNewProjectPurpose('');
      }
    } finally {
      setCreatingProject(false);
    }
  };

  const handleAddTaskFromDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = taskFromDraft.trim();
    if (!title || creatingTask) return;
    setCreatingTask(true);
    try {
      const ok = await onCreateTask({
        title,
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate: todayIso,
        areaId: 'personal_dev',
        projectId: linkedProjectId || '',
        isExam: false,
        notes: selectedDraft ? `From draft: ${selectedDraft.title}` : '',
      });
      if (ok) {
        setTaskFromDraft('');
      }
    } finally {
      setCreatingTask(false);
    }
  };

  const handleInsertResearchLink = (noteTitle: string) => {
    if (!selectedDraft) return;
    const spacer = selectedDraft.body.endsWith('\n') || !selectedDraft.body ? '' : '\n\n';
    onUpdateVault(
      { ...selectedDraft, body: `${selectedDraft.body}${spacer}Reference: [[${noteTitle}]]\n` },
      true
    );
    setLinkPickerOpen(false);
  };

  const handlePublishToKnowledge = () => {
    if (!selectedDraft) return;
    onUpdateVault(
      { ...selectedDraft, topic: 'Published', status: 'active' },
      false
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Creative Studio"
        title="Create"
        description="Turn ideas and research from Knowledge into working drafts, creative projects, and finished output linked to Organise."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SlidingPillTabs
              layoutId="forma-create-tab"
              size="sm"
              className="bg-surface border border-rule"
              value={tab}
              onChange={setTab}
              options={[
                { id: 'studio', label: 'Draft Studio' },
                { id: 'pipeline', label: 'Projects & Ideas' },
              ]}
            />
            <Button variant="outline" size="sm" onClick={onOpenAi}>
              <Sparkles className="w-3.5 h-3.5" />
              Brainstorm
            </Button>
          </div>
        }
      />

      {tab === 'studio' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left column: Draft list (hidden on mobile while actively editing) */}
          <div className={cn('lg:col-span-4 space-y-3', mobileEditing && 'hidden lg:block')}>
            <SpotlightCard className="p-4 space-y-3">
              <form onSubmit={(e) => void handleCreateDraft(e)} className="flex items-center gap-1.5">
                <Input
                  value={newDraftTitle}
                  onChange={(e) => setNewDraftTitle(e.target.value)}
                  placeholder="New draft title…"
                  aria-label="New draft title"
                  className="h-10 text-xs flex-1"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={!newDraftTitle.trim() || creatingDraft}
                  aria-label="Create draft"
                  className="h-10 w-10 rounded-full shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </form>

              {drafts.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <Feather className="w-5 h-5 text-ink-muted mx-auto" />
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Start your first working draft above, or capture an idea in Knowledge to develop it here.
                  </p>
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-[520px] overflow-y-auto forma-scroll pr-0.5">
                  {drafts.map((entry) => {
                    const active = selectedDraft?.id === entry.id;
                    const entryWords = countWords(entry.body);
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(entry.id);
                            setMobileEditing(true);
                          }}
                          className={cn(
                            'w-full rounded-2xl border px-3.5 py-3 text-left transition-colors cursor-pointer min-h-[52px]',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          <p className="text-xs font-semibold truncate">{entry.title}</p>
                          <p
                            className={cn(
                              'mt-0.5 font-mono text-[10px] uppercase',
                              active ? 'opacity-80' : 'text-ink-muted'
                            )}
                          >
                            {entry.topic || entry.kind} · {entryWords}w
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SpotlightCard>
          </div>

          {/* Right column: Spacious Draft Editor */}
          <div className={cn('lg:col-span-8 space-y-4', !mobileEditing && selectedDraft && 'hidden lg:block')}>
            {!selectedDraft ? (
              <EmptyState
                title="No draft open"
                description="Create a new draft on the left to start writing, linking research notes, and spawning action steps in Organise."
              />
            ) : (
              <SpotlightCard className="p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-rule">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setMobileEditing(false)}
                      className="lg:hidden h-9 px-3 rounded-full bg-canvas border border-rule text-xs font-medium text-ink inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Drafts
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        {selectedDraft.topic || selectedDraft.kind} · {words} words · {readMins}m read
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SlidingPillTabs
                      layoutId="forma-create-editor-mode"
                      size="sm"
                      className="bg-canvas"
                      value={editorMode}
                      onChange={setEditorMode}
                      options={[
                        { id: 'write', label: 'Write' },
                        { id: 'read', label: 'Read' },
                        { id: 'split', label: 'Split' },
                      ]}
                    />
                  </div>
                </div>

                <Input
                  value={selectedDraft.title}
                  onChange={(e) => onUpdateVault({ ...selectedDraft, title: e.target.value }, true)}
                  aria-label="Draft title"
                  className="font-display text-lg sm:text-xl font-semibold border-0 bg-transparent px-1 h-auto py-1 focus-visible:ring-0"
                />

                <div
                  className={cn(
                    'grid gap-4',
                    editorMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
                  )}
                >
                  {editorMode !== 'read' && (
                    <Textarea
                      value={selectedDraft.body}
                      onChange={(e) => onUpdateVault({ ...selectedDraft, body: e.target.value }, true)}
                      placeholder="Write freely in Markdown. Use [[Note Title]] to connect research from Knowledge…"
                      className="min-h-[340px] sm:min-h-[400px] rounded-2xl bg-canvas leading-relaxed text-sm resize-y"
                      aria-label="Draft content"
                    />
                  )}
                  {editorMode !== 'write' && (
                    <div className="min-h-[340px] sm:min-h-[400px] rounded-2xl bg-canvas border border-rule p-5 overflow-y-auto forma-scroll text-sm">
                      <MarkdownView
                        content={selectedDraft.body || '*Nothing written yet.*'}
                        existingTitles={existingTitles}
                        onNavigateLink={async (title) => {
                          const target = vault.find(
                            (v) => v.title.trim().toLowerCase() === title.trim().toLowerCase()
                          );
                          if (target) {
                            setSelectedId(target.id);
                            return;
                          }
                          const res = await onCreateVault({
                            kind: 'note',
                            title,
                            body: `# ${title}\n\n`,
                            topic: 'Research',
                            areaId: 'knowledge',
                            favorite: false,
                            status: 'active',
                            createdDate: todayIso,
                          });
                          if (res.ok) setSelectedId(res.entry.id);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Connected Workflows Strip: Link Research / Add Task / Publish to Knowledge */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-rule">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant={linkPickerOpen ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setLinkPickerOpen((v) => !v)}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Link research
                    </Button>
                    <Button
                      variant={taskFormOpen ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setTaskFormOpen((v) => !v)}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      Add task
                    </Button>
                    <Button
                      variant={selectedDraft.topic === 'Published' ? 'secondary' : 'outline'}
                      size="sm"
                      onClick={handlePublishToKnowledge}
                    >
                      {selectedDraft.topic === 'Published' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Saved in Knowledge
                        </>
                      ) : (
                        <>
                          <BookOpen className="w-3.5 h-3.5" />
                          Save as finished work
                        </>
                      )}
                    </Button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('vault')}
                    className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Open Vault <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {linkPickerOpen && (
                  <div className="rounded-2xl border border-rule bg-canvas p-3 space-y-2">
                    <p className="font-mono text-[10px] uppercase text-ink-muted">
                      Insert a [[wikilink]] to any note in Knowledge
                    </p>
                    {researchNotes.length === 0 ? (
                      <p className="text-xs text-ink-muted">No other notes in Knowledge yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto forma-scroll">
                        {researchNotes.slice(0, 20).map((rn) => (
                          <button
                            key={rn.id}
                            type="button"
                            onClick={() => handleInsertResearchLink(rn.title)}
                            className="px-3 py-1.5 rounded-full bg-surface border border-rule text-xs text-ink hover:border-rule-strong transition-colors cursor-pointer"
                          >
                            + {rn.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {taskFormOpen && (
                  <form
                    onSubmit={(e) => void handleAddTaskFromDraft(e)}
                    className="rounded-2xl bg-canvas border border-rule p-3.5 flex flex-col sm:flex-row gap-2"
                  >
                    <Input
                      value={taskFromDraft}
                      onChange={(e) => setTaskFromDraft(e.target.value)}
                      placeholder="Add a next task for this work in Organise…"
                      className="flex-1 h-10 text-xs"
                    />
                    {activeProjects.length > 0 && (
                      <select
                        value={linkedProjectId}
                        onChange={(e) => setLinkedProjectId(e.target.value)}
                        aria-label="Link task to project"
                        className="h-10 rounded-full border border-input bg-surface px-3 text-xs text-ink"
                      >
                        <option value="">No project</option>
                        {activeProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!taskFromDraft.trim() || creatingTask}
                      className="h-10 px-4 shrink-0"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      Save task
                    </Button>
                  </form>
                )}
              </SpotlightCard>
            )}
          </div>
        </div>
      ) : (
        /* PIPELINE TAB — Creative Projects & Ideas from Knowledge */
        <div className="space-y-5">
          <SpotlightCard className="p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-ink mb-3">
              Start a creative project
            </h2>
            <form
              onSubmit={(e) => void handleCreateCreativeProject(e)}
              className="grid grid-cols-1 md:grid-cols-12 gap-2.5"
            >
              <Input
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                placeholder="Project title (e.g., Essay series, Prototype, Video)…"
                className="md:col-span-5 h-10 text-xs"
              />
              <Input
                value={newProjectPurpose}
                onChange={(e) => setNewProjectPurpose(e.target.value)}
                placeholder="Why it matters or target outcome…"
                className="md:col-span-5 h-10 text-xs"
              />
              <Button
                type="submit"
                disabled={!newProjectTitle.trim() || creatingProject}
                className="md:col-span-2 h-10"
              >
                <Plus className="w-3.5 h-3.5" />
                Create
              </Button>
            </form>
          </SpotlightCard>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-ink">Active Projects</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                >
                  Open in Organise <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {activeProjects.length === 0 ? (
                <EmptyState
                  title="No active projects yet"
                  description="Start a project above or promote an idea from Knowledge to track milestones and linked tasks."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {activeProjects.map((proj) => {
                    const prog = calculateProjectProgress(proj, tasks);
                    const linkedTasks = tasks.filter((t) => t.projectId === proj.id);
                    return (
                      <SpotlightCard key={proj.id} className="p-5 flex flex-col justify-between gap-4">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                            {proj.kind} · {proj.quarter}
                          </p>
                          <p className="mt-1 font-display text-base font-semibold text-ink">
                            {proj.title}
                          </p>
                          {proj.purpose && (
                            <p className="mt-1 text-xs text-ink-secondary leading-relaxed line-clamp-2">
                              {proj.purpose}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-rule">
                          <span className="font-mono text-[10px] text-ink-muted">
                            {linkedTasks.filter((t) => t.status === 'done').length}/{linkedTasks.length} linked tasks
                          </span>
                          {prog === null ? (
                            <span className="font-mono text-[10px] text-ink-muted">No steps</span>
                          ) : (
                            <MiniRing percent={prog} size={42} stroke={4} />
                          )}
                        </div>
                      </SpotlightCard>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-ink">Ideas from Knowledge</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('inbox')}
                  className="inline-flex items-center gap-1 text-xs font-mono text-ink-muted hover:text-ink cursor-pointer"
                >
                  Open Inbox <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {knowledgeIdeas.length === 0 ? (
                <EmptyState
                  title="No waiting ideas"
                  description="Captured thoughts and ideas from Knowledge appear here when you are ready to develop them."
                />
              ) : (
                <div className="space-y-2.5">
                  {knowledgeIdeas.slice(0, 8).map((idea) => (
                    <SpotlightCard key={idea.id} className="p-4 space-y-3">
                      <div>
                        <p className="text-xs font-semibold text-ink">{idea.title}</p>
                        {idea.body && (
                          <p className="mt-0.5 text-[11px] text-ink-muted line-clamp-2">
                            {idea.body}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleStartDraftFromIdea(idea)}
                        >
                          <Feather className="w-3 h-3" />
                          Start draft
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handlePromoteIdeaToProject(idea)}
                        >
                          <FolderKanban className="w-3 h-3" />
                          To project
                        </Button>
                      </div>
                    </SpotlightCard>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
