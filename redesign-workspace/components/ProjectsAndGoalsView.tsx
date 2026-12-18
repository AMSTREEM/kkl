import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDashed,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { LIFE_AREAS, VISION_BOARD_CARDS } from '../data/seedData';
import {
  DomainType,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  TaskItem,
} from '../types/os';
import {
  calculateProjectProgress,
  getProjectActionStepIds,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  buildGoalConstellationLayout,
  buildGoalDependencyGraph,
  DependencyGraphNode,
  GoalConstellationOrbNode,
} from '../utils/visualDiagrams';
import {
  ActionButton,
  DatePill,
  EmptyState,
  HeroMetricsRow,
  PillSelect,
  SlideOverDrawer,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';
import { AnimatedSvgPath, CollapsiblePanel, MotionProgressBar, SegmentedControl } from './MotionPrimitives';

interface ProjectsAndGoalsViewProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  onAddProject: (project: ProjectOrGoal) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onDeleteProject: (projectId: string) => void;
  onUpdateTask?: (taskId: string, patch: Partial<TaskItem>) => void;
  onToggleTask?: (taskId: string) => void;
}

const mapProjectStatusToGlyph = (status: ProjectStatus) => {
  if (status === 'completed') return 'done' as const;
  if (status === 'in_progress') return 'doing' as const;
  return 'todo' as const;
};

const QUARTER_INDEX: Record<ProjectQuarter, number> = {
  Q1: 0,
  Q2: 1,
  Q3: 2,
  Q4: 3,
  '2027': 3,
};

function computeYearSpan(project: ProjectOrGoal, year: number): { leftPct: number; widthPct: number } {
  const qStart = Math.min(3, QUARTER_INDEX[project.quarter]) * 25;
  let endPct = qStart + 25;
  if (project.dueDate && project.dueDate.startsWith(String(year))) {
    const parsed = new Date(`${project.dueDate}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const startOfYear = new Date(year, 0, 1).getTime();
      const endOfYear = new Date(year, 11, 31).getTime();
      const ratio = (parsed.getTime() - startOfYear) / Math.max(1, endOfYear - startOfYear);
      endPct = Math.max(qStart + 6, Math.min(100, ratio * 100));
    }
  }
  return {
    leftPct: qStart,
    widthPct: Math.max(10, Math.min(100 - qStart, endPct - qStart)),
  };
}

export const ProjectsAndGoalsView: React.FC<ProjectsAndGoalsViewProps> = ({
  projects,
  tasks,
  onAddProject,
  onUpdateProjectStatus,
  onUpdateProject,
  onDeleteProject,
  onUpdateTask,
  onToggleTask,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | ProjectKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<'due' | 'recent' | 'title'>('due');
  const [viewMode, setViewMode] = useState<'diagram' | 'goals' | 'board'>('diagram');
  const [workflowView, setWorkflowView] = useState<'matrix' | 'kanban'>('kanban');
  const [draggingProjectId, setDraggingProjectId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Interactive Tree / Orbital Constellation & Inspector Drawer state
  const [dependencyLayout, setDependencyLayout] = useState<'orbital' | 'tree'>('orbital');
  const orbitalSvgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<DependencyGraphNode | null>(null);
  const [inspectProjectId, setInspectProjectId] = useState<string | null>(null);
  const [connectDrag, setConnectDrag] = useState<{
    sourceNode: GoalConstellationOrbNode;
    originX: number;
    originY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  // Inline / Drawer edit state
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editSuccessCriteria, setEditSuccessCriteria] = useState('');
  const [editQuarter, setEditQuarter] = useState<ProjectQuarter>('Q1');
  const [editDueDate, setEditDueDate] = useState('');
  const [editStepsText, setEditStepsText] = useState('');

  // Create form state
  const currentYear = new Date().getFullYear();
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [successCriteria, setSuccessCriteria] = useState('');
  const [kind, setKind] = useState<ProjectKind>('project');
  const [domain, setDomain] = useState<DomainType>('agency');
  const [quarter, setQuarter] = useState<ProjectQuarter>('Q1');
  const [dueDate, setDueDate] = useState(`${currentYear}-12-31`);
  const [areaId, setAreaId] = useState('business_agency');
  const [firstStep, setFirstStep] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Enter a title for the project or annual goal.');
      return;
    }
    setErrorMsg('');
    const actionSteps = firstStep.trim() ? [firstStep.trim()] : [];
    onAddProject({
      id: makeSafeId('proj'),
      kind,
      title: title.trim(),
      purpose: purpose.trim() || undefined,
      successCriteria: successCriteria.trim() || undefined,
      domain,
      areaId,
      quarter,
      status: 'in_progress',
      actionSteps,
      actionStepIds: actionSteps.map(() => makeSafeId('step')),
      completedActionStepIds: [],
      dueDate,
    });
    setTitle('');
    setPurpose('');
    setSuccessCriteria('');
    setFirstStep('');
    setShowCreateForm(false);
  };

  const quarters: ProjectQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const todayIso = toLocalIsoDate();

  const visible = useMemo(
    () =>
      projects
        .filter((p) => {
          if (filterKind !== 'all' && p.kind !== filterKind) return false;
          if (areaFilter !== 'all' && p.areaId !== areaFilter) return false;
          if (statusFilter !== 'all' && p.status !== statusFilter) return false;
          const hasNextAction =
            p.actionSteps.length > 0 ||
            tasks.some((task) => task.projectId === p.id && task.status !== 'done');
          const needsAttention =
            p.status !== 'completed' && (p.dueDate < todayIso || !hasNextAction);
          if (attentionOnly && !needsAttention) return false;
          if (
            searchQuery.trim() &&
            `${p.title} ${p.areaId} ${p.kind} ${p.purpose ?? ''} ${p.successCriteria ?? ''}`
              .toLowerCase()
              .indexOf(searchQuery.trim().toLowerCase()) === -1
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (sortOrder === 'title') return a.title.localeCompare(b.title);
          const comparison = a.dueDate.localeCompare(b.dueDate);
          return sortOrder === 'due' ? comparison : -comparison;
        }),
    [areaFilter, attentionOnly, filterKind, projects, searchQuery, sortOrder, statusFilter, tasks, todayIso],
  );

  const activeCount = projects.filter((p) => p.status === 'in_progress').length;
  const completedCount = projects.filter((p) => p.status === 'completed').length;
  const dueSoonDate = new Date(`${todayIso}T12:00:00`);
  dueSoonDate.setDate(dueSoonDate.getDate() + 14);
  const dueSoonIso = `${dueSoonDate.getFullYear()}-${String(dueSoonDate.getMonth() + 1).padStart(2, '0')}-${String(dueSoonDate.getDate()).padStart(2, '0')}`;
  const overdueCount = projects.filter(
    (p) => p.status !== 'completed' && p.dueDate < todayIso,
  ).length;
  const dueSoonCount = projects.filter(
    (p) => p.status !== 'completed' && p.dueDate >= todayIso && p.dueDate <= dueSoonIso,
  ).length;

  const dependencyGraph = useMemo(
    () => buildGoalDependencyGraph({ projects: visible, tasks, todayIso }),
    [visible, tasks, todayIso],
  );

  const goalConstellation = useMemo(
    () => buildGoalConstellationLayout({ projects: visible, tasks, todayIso }),
    [visible, tasks, todayIso],
  );

  const nodeById = useMemo(
    () => new Map(dependencyGraph.nodes.map((n) => [n.id, n] as const)),
    [dependencyGraph.nodes],
  );

  const activeConnectTarget = useMemo(() => {
    if (!connectDrag || !connectDrag.moved) return null;
    let best: GoalConstellationOrbNode | null = null;
    let bestDist = 34;
    for (const candidate of goalConstellation.nodes) {
      if (candidate.id === connectDrag.sourceNode.id || !candidate.projectRef) continue;
      const dist = Math.hypot(candidate.orbX - connectDrag.curX, candidate.orbY - connectDrag.curY);
      if (dist <= bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    return best;
  }, [connectDrag, goalConstellation.nodes]);

  const connectedSet = useMemo(() => {
    if (!hoveredNodeId) return null;
    const related =
      dependencyLayout === 'orbital'
        ? goalConstellation.connectedByNodeId[hoveredNodeId] ?? []
        : dependencyGraph.connectedByNodeId[hoveredNodeId] ?? [];
    return new Set([hoveredNodeId, ...related]);
  }, [dependencyGraph.connectedByNodeId, dependencyLayout, goalConstellation.connectedByNodeId, hoveredNodeId]);

  const inspectedProject = useMemo(() => {
    const id = inspectProjectId ?? selectedNode?.projectRef?.id ?? null;
    return id ? projects.find((p) => p.id === id) ?? null : null;
  }, [inspectProjectId, projects, selectedNode]);

  const inspectedTask = useMemo(() => {
    if (inspectedProject || !selectedNode?.taskRef) return null;
    return tasks.find((t) => t.id === selectedNode.taskRef?.id) ?? selectedNode.taskRef;
  }, [inspectedProject, selectedNode, tasks]);

  const openProjectEditor = (proj: ProjectOrGoal) => {
    setInspectProjectId(proj.id);
    setEditingProjectId(proj.id);
    setEditTitle(proj.title);
    setEditPurpose(proj.purpose ?? '');
    setEditSuccessCriteria(proj.successCriteria ?? '');
    setEditQuarter(proj.quarter);
    setEditDueDate(proj.dueDate);
    setEditStepsText(proj.actionSteps.join('\n'));
  };

  return (
    <div className="oryn-module oryn-module--projects space-y-6">
      <ViewHeader
        entity="life"
        icon={<FolderKanban className="h-5 w-5" strokeWidth={1.6} />}
        title="Projects & Goals"
        subtitle="Quarterly milestone roadmap, solid dependency architecture, and execution boards."
        rightSlot={
          <ActionButton
            variant="primary"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
            aria-expanded={showCreateForm}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showCreateForm ? 'Close' : 'New Goal'}</span>
          </ActionButton>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Active', value: activeCount },
          { label: 'Completed', value: completedCount, deltaTone: 'positive' },
          { label: 'Due in 14d', value: dueSoonCount },
          {
            label: 'Overdue',
            value: overdueCount,
            deltaTone: overdueCount > 0 ? 'negative' : 'neutral',
          },
        ]}
      />

      {/* Mode Switcher & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <SegmentedControl<'diagram' | 'goals' | 'board'>
          layoutId="projects-mode-switch"
          ariaLabel="Projects workspace mode"
          controlsPanels
          panelIdPrefix="projects-view"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { id: 'diagram', label: 'Roadmap & Tree' },
            { id: 'goals', label: 'Goals & Milestones' },
            { id: 'board', label: 'Matrix & Board' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              aria-label="Search projects and goals"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="ui-input h-7 w-36 sm:w-44 pl-8 pr-2.5 text-[12px]"
            />
          </div>
          <PillSelect
            aria-label="Filter projects by kind"
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value as 'all' | ProjectKind)}
            options={[
              { value: 'all', label: 'All types' },
              { value: 'project', label: 'Projects' },
              { value: 'goal', label: 'Goals' },
              { value: 'milestone', label: 'Milestones' },
            ]}
          />
          <PillSelect
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'in_progress', label: 'In progress' },
              { value: 'not_started', label: 'Not started' },
              { value: 'on_hold', label: 'On hold' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
          <PillSelect
            aria-label="Filter by life area"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All areas' },
              ...LIFE_AREAS.map((a) => ({ value: a.id, label: a.name })),
            ]}
          />
          <button
            type="button"
            aria-pressed={attentionOnly}
            onClick={() => setAttentionOnly((v) => !v)}
            className={`inline-flex h-7 items-center rounded-[4px] border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              attentionOnly
                ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            Attention
          </button>
        </div>
      </div>

      {/* Collapsible New Project/Goal Form */}
      <CollapsiblePanel open={showCreateForm}>
        <form
          onSubmit={handleCreate}
          className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid grid-cols-1 md:grid-cols-12 gap-2.5"
        >
          <input
            type="text"
            aria-label="Project or goal title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Launch Agency Portfolio & Outbound System"
            className="ui-input h-8 md:col-span-4 px-2.5 text-[13px]"
          />
          <PillSelect
            aria-label="Project kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as ProjectKind)}
            containerClassName="h-8 md:col-span-2 w-full"
            options={[
              { value: 'project', label: 'Project' },
              { value: 'goal', label: 'Goal' },
              { value: 'milestone', label: 'Milestone' },
            ]}
          />
          <PillSelect
            aria-label="Project quarter"
            value={quarter}
            onChange={(e) => setQuarter(e.target.value as ProjectQuarter)}
            containerClassName="h-8 md:col-span-2 w-full"
            options={quarters.map((q) => ({ value: q, label: `${q} ${currentYear}` }))}
          />
          <div className="md:col-span-2 flex items-center">
            <DatePill
              value={dueDate}
              onChange={setDueDate}
              ariaLabel="Project due date"
              className="w-full"
            />
          </div>
          <PillSelect
            aria-label="Project life area"
            value={areaId}
            onChange={(e) => {
              const id = e.target.value;
              setAreaId(id);
              setDomain(
                id === 'studies' ? 'student' : id === 'business_agency' ? 'agency' : 'life',
              );
            }}
            containerClassName="h-8 md:col-span-2 w-full"
            options={LIFE_AREAS.map((a) => ({ value: a.id, label: a.name }))}
          />
          <input
            type="text"
            aria-label="Why this matters"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Why does this matter? (optional)"
            className="ui-input h-8 md:col-span-6 px-2.5 text-[12px]"
          />
          <input
            type="text"
            aria-label="Definition of success"
            value={successCriteria}
            onChange={(e) => setSuccessCriteria(e.target.value)}
            placeholder="What will success look like? (optional)"
            className="ui-input h-8 md:col-span-6 px-2.5 text-[12px]"
          />
          <input
            type="text"
            aria-label="First actionable step"
            value={firstStep}
            onChange={(e) => setFirstStep(e.target.value)}
            placeholder="First actionable step (optional)"
            className="ui-input h-8 md:col-span-10 px-2.5 text-[12px]"
          />
          <ActionButton type="submit" variant="primary" size="md" className="md:col-span-2">
            <Plus className="h-3.5 w-3.5" />
            <span>Create</span>
          </ActionButton>
          {errorMsg && (
            <p role="alert" className="md:col-span-12 text-[12px] text-[var(--semantic-danger)]">
              {errorMsg}
            </p>
          )}
        </form>
      </CollapsiblePanel>

      {/* Active Mode View */}
      <div
        key={viewMode}
        role="tabpanel"
        id={`projects-view-panel-${viewMode}`}
        aria-labelledby={`projects-view-tab-${viewMode}`}
        className="oryn-view-enter space-y-6"
      >
        {viewMode === 'diagram' ? (
          visible.length === 0 ? (
            <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8">
              <EmptyState
                artwork="projects"
                title="No matching goals or projects"
                description="Create a project or clear active filters to inspect the Gantt roadmap and dependency tree."
              />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Interactive Gantt-Style Milestone Roadmap */}
              <section
                aria-label="Milestone Gantt Roadmap"
                className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
                  <div>
                    <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {currentYear} Milestone Roadmap
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Quarterly spans and completion pacing across active goals and milestones
                    </p>
                  </div>
                  <div className="grid grid-cols-4 gap-4 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-faint)]">
                    <span>Q1</span>
                    <span>Q2</span>
                    <span>Q3</span>
                    <span>Q4</span>
                  </div>
                </div>

                <div className="oryn-stagger-rows divide-y divide-[var(--border-subtle)]">
                  {visible.slice(0, 12).map((proj, idx) => {
                    const pct = calculateProjectProgress(proj, tasks) ?? 0;
                    const { leftPct, widthPct } = computeYearSpan(proj, currentYear);
                    const isSelected = inspectedProject?.id === proj.id;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => setInspectProjectId(proj.id)}
                        style={{ '--index': idx } as React.CSSProperties}
                        className={`grid w-full grid-cols-1 items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] md:grid-cols-12 cursor-pointer ${
                          isSelected ? 'bg-[var(--bg-elevated)]' : ''
                        }`}
                      >
                        <div className="md:col-span-5 flex items-center gap-2.5 min-w-0">
                          <StatusGlyph status={mapProjectStatusToGlyph(proj.status)} />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {proj.title}
                            </p>
                            <p className="font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                              {proj.quarter} · Due {proj.dueDate}
                            </p>
                          </div>
                        </div>

                        <div className="md:col-span-6 relative h-6 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] overflow-hidden">
                          {/* Quarter hairlines */}
                          <span className="pointer-events-none absolute inset-y-0 left-[25%] w-px bg-[var(--border-subtle)]" />
                          <span className="pointer-events-none absolute inset-y-0 left-[50%] w-px bg-[var(--border-subtle)]" />
                          <span className="pointer-events-none absolute inset-y-0 left-[75%] w-px bg-[var(--border-subtle)]" />

                          {/* Timeline Span Bar */}
                          <div
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            className="oryn-progress-fill absolute inset-y-1 rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-active)] overflow-hidden"
                          >
                            <div
                              style={{ width: `${pct}%` }}
                              className="oryn-progress-fill h-full bg-[var(--accent-primary)]/45"
                            />
                          </div>
                        </div>

                        <div className="md:col-span-1 text-right font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                          {pct}%
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Interactive Dependency Constellation (Orbital | Tree) */}
              <section
                aria-label="Goal dependency constellation"
                className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Dependency Architecture
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {dependencyLayout === 'orbital'
                        ? 'Drag any task or milestone onto a goal ring to link · Click any node to inspect'
                        : 'Hover a node to trace downstream deliverables · Click to inspect in drawer'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="hidden sm:flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <span>Goals ({dependencyGraph.goalCount})</span>
                      <span>Milestones ({dependencyGraph.milestoneCount})</span>
                      <span>Tasks ({dependencyGraph.taskCount})</span>
                    </div>

                    <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
                      {(['orbital', 'tree'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setDependencyLayout(mode)}
                          className={`h-6 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                            dependencyLayout === mode
                              ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {dependencyGraph.nodes.length === 0 ? (
                  <p className="py-6 text-[12.5px] text-[var(--text-muted)]">
                    No dependency links to render yet.
                  </p>
                ) : dependencyLayout === 'orbital' ? (
                  <div className="overflow-x-auto">
                    <div className="relative min-w-[760px]">
                      <svg
                        ref={orbitalSvgRef}
                        viewBox={`0 0 ${goalConstellation.width} ${goalConstellation.height}`}
                        className="h-[340px] w-full select-none touch-none overflow-visible"
                        role="img"
                        aria-label="Orbital goal to milestone to task constellation"
                        onPointerMove={(e) => {
                          if (!connectDrag || !orbitalSvgRef.current) return;
                          const rect = orbitalSvgRef.current.getBoundingClientRect();
                          if (!rect.width || !rect.height) return;
                          const curX = ((e.clientX - rect.left) / rect.width) * goalConstellation.width;
                          const curY = ((e.clientY - rect.top) / rect.height) * goalConstellation.height;
                          const moved =
                            connectDrag.moved ||
                            Math.hypot(curX - connectDrag.originX, curY - connectDrag.originY) > 5;
                          setConnectDrag({ ...connectDrag, curX, curY, moved });
                        }}
                        onPointerUp={() => {
                          if (!connectDrag) return;
                          const current = connectDrag;
                          const target = activeConnectTarget;
                          setConnectDrag(null);
                          if (current.moved && target?.projectRef) {
                            if (current.sourceNode.taskRef && onUpdateTask) {
                              onUpdateTask(current.sourceNode.taskRef.id, {
                                projectId: target.projectRef.id,
                              });
                            } else if (
                              current.sourceNode.projectRef &&
                              current.sourceNode.projectRef.id !== target.projectRef.id
                            ) {
                              const stepLabel = current.sourceNode.projectRef.title;
                              if (!target.projectRef.actionSteps.includes(stepLabel)) {
                                onUpdateProject(target.projectRef.id, {
                                  actionSteps: [...target.projectRef.actionSteps, stepLabel],
                                });
                              }
                            }
                          } else if (!current.moved) {
                            setSelectedNode(current.sourceNode);
                            if (current.sourceNode.projectRef) {
                              setInspectProjectId(current.sourceNode.projectRef.id);
                            } else {
                              setInspectProjectId(null);
                            }
                          }
                        }}
                        onPointerCancel={() => setConnectDrag(null)}
                      >
                        <defs>
                          <linearGradient id="oryn-orbital-edge" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="var(--text-primary)" stopOpacity="0.5" />
                            <stop offset="100%" stopColor="var(--text-secondary)" stopOpacity="0.22" />
                          </linearGradient>
                        </defs>

                        {/* Concentric 1px Architectural Orbital Tracks + Crosshairs */}
                        <line
                          x1={goalConstellation.cx - 260}
                          y1={goalConstellation.cy}
                          x2={goalConstellation.cx + 260}
                          y2={goalConstellation.cy}
                          stroke="var(--border-subtle)"
                          strokeWidth={0.75}
                          opacity={0.38}
                        />
                        <line
                          x1={goalConstellation.cx}
                          y1={16}
                          x2={goalConstellation.cx}
                          y2={goalConstellation.height - 16}
                          stroke="var(--border-subtle)"
                          strokeWidth={0.75}
                          opacity={0.38}
                        />
                        {[78, 128, 162].map((radius, rIdx) => (
                          <circle
                            key={radius}
                            cx={goalConstellation.cx}
                            cy={goalConstellation.cy}
                            r={radius}
                            fill="none"
                            stroke="var(--border-subtle)"
                            strokeWidth={1}
                            opacity={0.55 - rIdx * 0.1}
                          />
                        ))}

                        {/* Solid Cubic-Bezier Constellation Filaments + Traveling Light Pulses */}
                        {goalConstellation.edges.map((edge, edgeIdx) => {
                          const active =
                            connectedSet !== null &&
                            connectedSet.has(edge.sourceId) &&
                            connectedSet.has(edge.targetId);
                          const dimmed = connectedSet !== null && !active;
                          return (
                            <g key={edge.id}>
                              <AnimatedSvgPath
                                revealKey={`orbital-${filterKind}-${statusFilter}-${areaFilter}-${edge.id}`}
                                delay={Math.min(edgeIdx * 0.02, 0.24)}
                                d={edge.pathD}
                                fill="none"
                                stroke={active ? 'var(--accent-primary)' : 'url(#oryn-orbital-edge)'}
                                strokeWidth={active ? 1.45 : 1}
                                strokeOpacity={dimmed ? 0.12 : active ? 0.92 : 0.62}
                                style={{ transition: 'stroke 180ms ease-out, stroke-opacity 180ms ease-out' }}
                              />
                              <path
                                d={edge.pathD}
                                pathLength={1}
                                fill="none"
                                stroke="var(--accent-primary)"
                                strokeWidth={active ? 1.9 : 1.25}
                                strokeLinecap="round"
                                strokeDasharray="0.16 0.84"
                                strokeOpacity={active ? 0.95 : dimmed ? 0.06 : 0.42}
                                className="oryn-edge-pulse pointer-events-none"
                                style={{ animationDelay: `${(edgeIdx % 5) * 260}ms` }}
                              />
                            </g>
                          );
                        })}

                        {/* Live Drag-to-Connect Filament */}
                        {connectDrag && connectDrag.moved && (
                          <line
                            x1={connectDrag.sourceNode.orbX}
                            y1={connectDrag.sourceNode.orbY}
                            x2={activeConnectTarget ? activeConnectTarget.orbX : connectDrag.curX}
                            y2={activeConnectTarget ? activeConnectTarget.orbY : connectDrag.curY}
                            stroke={activeConnectTarget ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                            strokeWidth={1.35}
                            opacity={activeConnectTarget ? 0.95 : 0.6}
                          />
                        )}

                        {/* Precision Machined Constellation Nodes */}
                        {goalConstellation.nodes.map((node) => {
                          const isHighlighted = connectedSet === null || connectedSet.has(node.id);
                          const isSelected =
                            selectedNode?.id === node.id || inspectedProject?.id === node.sourceId;
                          const isDropTarget = activeConnectTarget?.id === node.id;
                          const markerRadius =
                            node.kind === 'goal' ? 6.5 : node.kind === 'milestone' ? 4.8 : 3.6;

                          return (
                            <g
                              key={node.id}
                              transform={`translate(${node.orbX}, ${node.orbY})`}
                              role="button"
                              tabIndex={0}
                              aria-label={`${node.title} (${node.kind})`}
                              onMouseEnter={() => setHoveredNodeId(node.id)}
                              onMouseLeave={() => setHoveredNodeId(null)}
                              onPointerDown={(e) => {
                                if (!orbitalSvgRef.current) return;
                                e.preventDefault();
                                const rect = orbitalSvgRef.current.getBoundingClientRect();
                                if (!rect.width || !rect.height) return;
                                const curX = ((e.clientX - rect.left) / rect.width) * goalConstellation.width;
                                const curY = ((e.clientY - rect.top) / rect.height) * goalConstellation.height;
                                (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                                setConnectDrag({
                                  sourceNode: node,
                                  originX: node.orbX,
                                  originY: node.orbY,
                                  curX,
                                  curY,
                                  moved: false,
                                });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedNode(node);
                                  if (node.projectRef) setInspectProjectId(node.projectRef.id);
                                  else setInspectProjectId(null);
                                }
                              }}
                              className="cursor-grab active:cursor-grabbing focus:outline-none"
                              style={{ opacity: isHighlighted ? 1 : 0.24, transition: 'opacity 150ms ease' }}
                            >
                              <circle cx={0} cy={0} r={14} fill="transparent" />
                              {(isSelected || isDropTarget) && (
                                <circle
                                  cx={0}
                                  cy={0}
                                  r={markerRadius + 4.5}
                                  fill="none"
                                  stroke="var(--accent-primary)"
                                  strokeWidth={1.1}
                                />
                              )}
                              <circle
                                cx={0}
                                cy={0}
                                r={markerRadius}
                                fill={
                                  node.kind === 'goal'
                                    ? 'var(--accent-primary)'
                                    : node.kind === 'milestone'
                                      ? 'var(--text-primary)'
                                      : 'var(--bg-canvas)'
                                }
                                stroke={
                                  node.kind === 'task' ? 'var(--text-secondary)' : 'var(--bg-canvas)'
                                }
                                strokeWidth={1.35}
                              />
                              <text
                                x={0}
                                y={markerRadius + 11}
                                textAnchor="middle"
                                fill={isSelected || hoveredNodeId === node.id ? 'var(--text-primary)' : 'var(--text-secondary)'}
                                fontSize={node.kind === 'goal' ? '10.5' : '9.5'}
                                fontWeight={node.kind === 'goal' ? 600 : 500}
                              >
                                {node.title.length > 22 ? `${node.title.slice(0, 21)}…` : node.title}
                              </text>
                              {node.progressPct !== null && (
                                <text
                                  x={markerRadius + 5}
                                  y={3}
                                  fill="var(--text-faint)"
                                  fontSize="9"
                                  fontFamily="var(--font-mono)"
                                >
                                  {node.progressPct}%
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <div
                      className="relative min-w-[820px]"
                      style={{ height: dependencyGraph.height }}
                    >
                      <svg
                        viewBox={`0 0 ${dependencyGraph.width} ${dependencyGraph.height}`}
                        className="h-full w-full"
                        role="img"
                        aria-label="Goal to milestone to task dependency tree"
                      >
                        <defs>
                          <linearGradient id="oryn-edge-fade" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="var(--text-primary)" stopOpacity="0.45" />
                            <stop offset="100%" stopColor="var(--text-secondary)" stopOpacity="0.2" />
                          </linearGradient>
                        </defs>

                        {/* Column Labels */}
                        <text x={16} y={16} fill="var(--text-faint)" fontSize="10" fontFamily="var(--font-mono)">
                          GOALS
                        </text>
                        <text x={328} y={16} fill="var(--text-faint)" fontSize="10" fontFamily="var(--font-mono)">
                          MILESTONES & PROJECTS
                        </text>
                        <text x={640} y={16} fill="var(--text-faint)" fontSize="10" fontFamily="var(--font-mono)">
                          LINKED TASKS
                        </text>

                        {/* Solid 1px Cubic-Bezier Connectors + Continuous Traveling Light Pulses */}
                        {dependencyGraph.edges.map((edge, edgeIdx) => {
                          const src = nodeById.get(edge.sourceId);
                          const dst = nodeById.get(edge.targetId);
                          if (!src || !dst) return null;
                          const x1 = src.x + src.width;
                          const y1 = src.y + src.height / 2;
                          const x2 = dst.x;
                          const y2 = dst.y + dst.height / 2;
                          const mx = (x1 + x2) / 2;
                          const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
                          const active =
                            connectedSet !== null &&
                            connectedSet.has(edge.sourceId) &&
                            connectedSet.has(edge.targetId);
                          const dimmed = connectedSet !== null && !active;

                          return (
                            <g key={edge.id}>
                              <AnimatedSvgPath
                                revealKey={`${viewMode}-${filterKind}-${statusFilter}-${areaFilter}-${edge.id}`}
                                delay={Math.min(edgeIdx * 0.025, 0.25)}
                                d={d}
                                fill="none"
                                stroke={active ? 'var(--accent-primary)' : 'url(#oryn-edge-fade)'}
                                strokeWidth={active ? 1.5 : 1}
                                strokeOpacity={dimmed ? 0.14 : active ? 0.92 : 0.65}
                                style={{ transition: 'stroke 180ms ease-out, stroke-opacity 180ms ease-out' }}
                              />
                              <path
                                d={d}
                                pathLength={1}
                                fill="none"
                                stroke="var(--accent-primary)"
                                strokeWidth={active ? 2 : 1.35}
                                strokeLinecap="round"
                                strokeDasharray="0.16 0.84"
                                strokeOpacity={active ? 0.95 : dimmed ? 0.06 : 0.42}
                                className="oryn-edge-pulse pointer-events-none"
                                style={{ animationDelay: `${(edgeIdx % 5) * 280}ms` }}
                              />
                            </g>
                          );
                        })}

                        {/* Architectural Node Cards */}
                        {dependencyGraph.nodes.map((node) => {
                          const isHighlighted = connectedSet === null || connectedSet.has(node.id);
                          const isSelected = selectedNode?.id === node.id || inspectedProject?.id === node.sourceId;
                          return (
                            <g
                              key={node.id}
                              transform={`translate(${node.x}, ${node.y})`}
                              onMouseEnter={() => setHoveredNodeId(node.id)}
                              onMouseLeave={() => setHoveredNodeId(null)}
                              onClick={() => {
                                setSelectedNode(node);
                                if (node.projectRef) setInspectProjectId(node.projectRef.id);
                                else setInspectProjectId(null);
                              }}
                              className="cursor-pointer"
                              style={{ opacity: isHighlighted ? 1 : 0.28, transition: 'opacity 150ms ease' }}
                            >
                              <rect
                                x={0}
                                y={0}
                                width={node.width}
                                height={node.height}
                                rx={4}
                                fill={isSelected ? 'var(--bg-active)' : 'var(--bg-canvas)'}
                                stroke={isSelected ? 'var(--accent-primary)' : 'var(--border-default)'}
                                strokeWidth={1}
                              />
                              <text
                                x={10}
                                y={17}
                                fill="var(--text-primary)"
                                fontSize="11.5"
                                fontWeight="500"
                              >
                                {node.title.length > 31 ? `${node.title.slice(0, 30)}…` : node.title}
                              </text>
                              <text
                                x={10}
                                y={32}
                                fill="var(--text-faint)"
                                fontSize="9.5"
                                fontFamily="var(--font-mono)"
                              >
                                {node.subtitle}
                              </text>
                              {node.progressPct !== null && (
                                <text
                                  x={node.width - 10}
                                  y={25}
                                  textAnchor="end"
                                  fill="var(--text-secondary)"
                                  fontSize="10"
                                  fontFamily="var(--font-mono)"
                                >
                                  {node.progressPct}%
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )
        ) : viewMode === 'goals' ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Goals, Projects & Milestones
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {visible.length}
                </span>
              </div>
              <PillSelect
                aria-label="Sort goals and projects"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'due' | 'recent' | 'title')}
                options={[
                  { value: 'due', label: 'Nearest due' },
                  { value: 'recent', label: 'Furthest due' },
                  { value: 'title', label: 'Title A–Z' },
                ]}
              />
            </div>

            {visible.length === 0 ? (
              <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8">
                <EmptyState
                  artwork="projects"
                  title="No matching goals or projects"
                  description="Create a new project or goal above to map out your milestones."
                />
              </div>
            ) : (
              <div className="oryn-stagger-rows grid grid-cols-1 lg:grid-cols-2 gap-4">
                {visible.map((proj, idx) => {
                  const pct = calculateProjectProgress(proj, tasks);
                  const stepIds = getProjectActionStepIds(proj);
                  const completedSteps = stepIds.filter((id) =>
                    proj.completedActionStepIds?.includes(id),
                  ).length;
                  const linkedTasks = tasks.filter((task) => task.projectId === proj.id);

                  return (
                    <article
                      key={proj.id}
                      style={{ '--index': idx } as React.CSSProperties}
                      className="oryn-magnetic-lift flex h-full flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 group hover:border-[var(--border-default)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setInspectProjectId(proj.id)}
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left cursor-pointer"
                        >
                          <StatusGlyph status={mapProjectStatusToGlyph(proj.status)} className="mt-0.5" />
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-[14px] font-semibold text-[var(--text-primary)] leading-snug">
                              {proj.title}
                            </h3>
                            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                              <span className="capitalize">{proj.kind}</span>
                              <span>·</span>
                              <span>{proj.quarter}</span>
                              <span>·</span>
                              <span>{LIFE_AREAS.find((a) => a.id === proj.areaId)?.name ?? proj.areaId}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <CalendarClock className="h-3 w-3" />
                                {proj.dueDate}
                              </span>
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <PillSelect
                            aria-label={`Status for ${proj.title}`}
                            value={proj.status}
                            onChange={(e) =>
                              onUpdateProjectStatus(proj.id, e.target.value as ProjectStatus)
                            }
                            options={[
                              { value: 'not_started', label: 'Not started' },
                              { value: 'in_progress', label: 'In progress' },
                              { value: 'on_hold', label: 'On hold' },
                              { value: 'completed', label: 'Completed' },
                            ]}
                          />
                          <button
                            type="button"
                            onClick={() => openProjectEditor(proj)}
                            aria-label={`Edit project ${proj.title}`}
                            className="grid h-7 w-7 place-items-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(proj.id)}
                            aria-label={`Delete project ${proj.title}`}
                            className="grid h-7 w-7 place-items-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {proj.purpose && (
                        <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                          {proj.purpose}
                        </p>
                      )}

                      <div className="mt-auto space-y-2 border-t border-[var(--border-subtle)] pt-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>
                            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                              {completedSteps}/{stepIds.length}
                            </span>{' '}
                            steps ·{' '}
                            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                              {linkedTasks.filter((t) => t.status === 'done').length}/{linkedTasks.length}
                            </span>{' '}
                            tasks
                          </span>
                          <span className="font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                            {pct === null ? '—' : `${pct}%`}
                          </span>
                        </div>
                        {pct !== null && <MotionProgressBar percent={pct} accent="neutral" />}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Strategic Pillars */}
            <section aria-label="Strategic Pillars" className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {currentYear} Strategic Pillars
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Core focus across Agency, Academics, and Discipline
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
                {VISION_BOARD_CARDS.map((card, index) => (
                  <div key={card.id} className="px-4 py-3.5 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <span className="truncate">{card.subtitle}</span>
                      <span className="tabular-nums text-[var(--text-faint)]">0{index + 1}</span>
                    </div>
                    <h3 className="text-[13.5px] font-medium text-[var(--text-primary)] leading-snug">
                      {card.title}
                    </h3>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Execution Workspace
                </h2>
                <p className="text-[11.5px] text-[var(--text-muted)]">
                  Priority matrix and milestone stage swimlanes
                </p>
              </div>
              <SegmentedControl
                layoutId="project-execution-view"
                ariaLabel="Project execution view"
                value={workflowView}
                onChange={setWorkflowView}
                options={[
                  { id: 'matrix', label: 'Priority matrix' },
                  { id: 'kanban', label: 'Milestone board' },
                ]}
              />
            </div>

            {workflowView === 'matrix' ? (
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2">
                {[
                  { title: 'Do now', detail: 'Urgent · Important', urgent: true, important: true },
                  { title: 'Schedule', detail: 'Important · Not urgent', urgent: false, important: true },
                  { title: 'Handle quickly', detail: 'Urgent · Supporting', urgent: true, important: false },
                  { title: 'Backlog', detail: 'Low urgency', urgent: false, important: false },
                ].map((quadrant) => {
                  const qItems = projects.filter((project) => {
                    const urgent = project.status !== 'completed' && project.dueDate <= dueSoonIso;
                    const important = project.kind !== 'milestone';
                    return urgent === quadrant.urgent && important === quadrant.important;
                  });
                  return (
                    <div key={quadrant.title} className="min-h-[160px] space-y-2 bg-[var(--bg-surface)] p-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                          {quadrant.title}
                        </h3>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {quadrant.detail} · {qItems.length}
                        </span>
                      </div>
                      {qItems.length ? (
                        qItems.map((project) => (
                          <div
                            key={project.id}
                            className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2"
                          >
                            <button
                              type="button"
                              onClick={() => setInspectProjectId(project.id)}
                              className="min-w-0 text-left cursor-pointer"
                            >
                              <p className="truncate text-[12.5px] text-[var(--text-primary)]">
                                {project.title}
                              </p>
                              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                                {project.dueDate} · {project.status.replace('_', ' ')}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProjectStatus(
                                  project.id,
                                  project.status === 'completed' ? 'in_progress' : 'completed',
                                )
                              }
                              className="shrink-0 font-mono text-[10.5px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                            >
                              {project.status === 'completed' ? 'Reopen' : 'Complete'}
                            </button>
                          </div>
                        ))
                      ) : (
                        <p className="pt-2 text-[11.5px] text-[var(--text-faint)]">
                          No items in quadrant.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                {(
                  [
                    { id: 'not_started', label: 'Planned' },
                    { id: 'in_progress', label: 'In progress' },
                    { id: 'on_hold', label: 'On hold' },
                    { id: 'completed', label: 'Completed' },
                  ] as const
                ).map((lane) => {
                  const laneItems = projects.filter(
                    (project) => project.kind === 'milestone' && project.status === lane.id,
                  );
                  return (
                    <div
                      key={lane.id}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (draggingProjectId) onUpdateProjectStatus(draggingProjectId, lane.id);
                        setDraggingProjectId(null);
                      }}
                      className={`min-h-[180px] rounded-[6px] border bg-[var(--bg-surface)] transition-colors ${
                        draggingProjectId ? 'border-[var(--accent-primary)]' : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                        <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">
                          {lane.label}
                        </h3>
                        <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                          {laneItems.length}
                        </span>
                      </div>
                      <div className="oryn-stagger-rows space-y-2 p-2.5">
                        {laneItems.length ? (
                          laneItems.map((project, idx) => {
                            const pct = calculateProjectProgress(project, tasks) ?? 0;
                            const nextStatus: ProjectStatus =
                              lane.id === 'not_started'
                                ? 'in_progress'
                                : lane.id === 'in_progress'
                                  ? 'completed'
                                  : 'in_progress';
                            return (
                              <article
                                key={project.id}
                                draggable
                                onDragStart={() => setDraggingProjectId(project.id)}
                                onDragEnd={() => setDraggingProjectId(null)}
                                style={{ '--index': idx } as React.CSSProperties}
                                className="oryn-magnetic-lift space-y-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 hover:border-[var(--border-default)] cursor-grab active:cursor-grabbing"
                              >
                                <button
                                  type="button"
                                  onClick={() => setInspectProjectId(project.id)}
                                  className="text-left text-[12.5px] font-medium text-[var(--text-primary)] cursor-pointer"
                                >
                                  {project.title}
                                </button>
                                <div className="flex items-center gap-2">
                                  <div className="h-1 flex-1 overflow-hidden bg-[var(--border-subtle)]">
                                    <div
                                      className="oryn-progress-fill h-full bg-[var(--accent-primary)]"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                                    {pct}%
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onUpdateProjectStatus(project.id, nextStatus)}
                                  className="font-mono text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  {lane.id === 'completed'
                                    ? 'Reopen'
                                    : lane.id === 'on_hold'
                                      ? 'Resume'
                                      : 'Advance →'}
                                </button>
                              </article>
                            );
                          })
                        ) : (
                          <p className="py-4 text-center text-[11.5px] text-[var(--text-faint)]">
                            No milestones
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Slide-Over Detail & Edit Inspector */}
      <SlideOverDrawer
        open={Boolean(inspectedProject || inspectedTask)}
        onClose={() => {
          setInspectProjectId(null);
          setSelectedNode(null);
          setEditingProjectId(null);
        }}
        title={inspectedProject?.title ?? inspectedTask?.title ?? 'Inspector'}
        subtitle={
          inspectedProject
            ? `${inspectedProject.kind.toUpperCase()} · ${inspectedProject.quarter} · Due ${inspectedProject.dueDate}`
            : inspectedTask
              ? `Task · Due ${inspectedTask.dueDate}`
              : undefined
        }
        footer={
          inspectedProject ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onDeleteProject(inspectedProject.id);
                  setInspectProjectId(null);
                  setSelectedNode(null);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  if (editingProjectId === inspectedProject.id) {
                    setEditingProjectId(null);
                  } else {
                    openProjectEditor(inspectedProject);
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3.5 text-[12px] font-medium text-[var(--text-on-accent)] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                {editingProjectId === inspectedProject.id ? 'Done Editing' : 'Edit Fields'}
              </button>
            </>
          ) : null
        }
      >
        {inspectedProject && editingProjectId === inspectedProject.id ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editTitle.trim()) return;
              const nextSteps = editStepsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 15);
              const remSteps = [...inspectedProject.actionSteps];
              const remIds = getProjectActionStepIds(inspectedProject);
              const nextStepIds = nextSteps.map((step) => {
                const idx = remSteps.indexOf(step);
                if (idx < 0) return makeSafeId('step');
                remSteps.splice(idx, 1);
                return remIds.splice(idx, 1)[0];
              });
              onUpdateProject(inspectedProject.id, {
                title: editTitle.trim(),
                purpose: editPurpose.trim() || undefined,
                successCriteria: editSuccessCriteria.trim() || undefined,
                quarter: editQuarter,
                dueDate: editDueDate || inspectedProject.dueDate,
                actionSteps: nextSteps,
                actionStepIds: nextStepIds,
                completedActionStepIds: (inspectedProject.completedActionStepIds ?? []).filter((id) =>
                  nextStepIds.includes(id),
                ),
              });
              setEditingProjectId(null);
            }}
            className="space-y-4"
          >
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Title
              </span>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="ui-input w-full px-3 py-2 text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Purpose
              </span>
              <input
                value={editPurpose}
                onChange={(e) => setEditPurpose(e.target.value)}
                className="ui-input w-full px-3 py-2 text-[13px]"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Success Criteria
              </span>
              <input
                value={editSuccessCriteria}
                onChange={(e) => setEditSuccessCriteria(e.target.value)}
                className="ui-input w-full px-3 py-2 text-[13px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Quarter
                </span>
                <select
                  value={editQuarter}
                  onChange={(e) => setEditQuarter(e.target.value as ProjectQuarter)}
                  className="ui-input w-full px-3 py-2 text-[13px] bg-[var(--bg-floating)]"
                >
                  {quarters.map((q) => (
                    <option key={q} value={q}>{q} {currentYear}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Due Date
                </span>
                <input
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Action Steps (one per line)
              </span>
              <textarea
                rows={4}
                value={editStepsText}
                onChange={(e) => setEditStepsText(e.target.value)}
                className="ui-input w-full px-3 py-2 text-[12.5px]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <ActionButton variant="ghost" size="sm" onClick={() => setEditingProjectId(null)}>
                <X className="h-3.5 w-3.5" /> Cancel
              </ActionButton>
              <ActionButton type="submit" variant="primary" size="sm">
                Save Changes
              </ActionButton>
            </div>
          </form>
        ) : inspectedProject ? (
          (() => {
            const stepIds = getProjectActionStepIds(inspectedProject);
            const linkedTasks = tasks.filter((t) => t.projectId === inspectedProject.id);
            const pct = calculateProjectProgress(inspectedProject, tasks);
            return (
              <div className="space-y-5">
                {pct !== null && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[12px]">
                      <span className="text-[var(--text-muted)]">Completion</span>
                      <span className="font-mono font-semibold tabular-nums">{pct}%</span>
                    </div>
                    <MotionProgressBar percent={pct} accent="accent" />
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Status
                  </span>
                  <select
                    value={inspectedProject.status}
                    onChange={(e) =>
                      onUpdateProjectStatus(inspectedProject.id, e.target.value as ProjectStatus)
                    }
                    className="ui-input w-full px-3 py-2 text-[13px] bg-[var(--bg-floating)]"
                  >
                    <option value="not_started">Not started</option>
                    <option value="in_progress">In progress</option>
                    <option value="on_hold">On hold</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>

                {inspectedProject.purpose && (
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Purpose
                    </span>
                    <p className="text-[13px] text-[var(--text-secondary)]">{inspectedProject.purpose}</p>
                  </div>
                )}

                {inspectedProject.successCriteria && (
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Success Criteria
                    </span>
                    <p className="text-[13px] text-[var(--text-secondary)]">
                      {inspectedProject.successCriteria}
                    </p>
                  </div>
                )}

                {inspectedProject.actionSteps.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Action Steps
                    </span>
                    <ul className="space-y-1.5">
                      {inspectedProject.actionSteps.map((step, i) => {
                        const stepId = stepIds[i];
                        const isDone = inspectedProject.completedActionStepIds?.includes(stepId) ?? false;
                        return (
                          <li key={stepId}>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProject(inspectedProject.id, {
                                  actionStepIds: stepIds,
                                  completedActionStepIds: isDone
                                    ? (inspectedProject.completedActionStepIds ?? []).filter(
                                        (id) => id !== stepId,
                                      )
                                    : [...(inspectedProject.completedActionStepIds ?? []), stepId],
                                })
                              }
                              className="flex w-full items-start gap-2 rounded-[4px] px-1.5 py-1 text-left text-[12.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
                            >
                              {isDone ? (
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                              ) : (
                                <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                              )}
                              <span className={isDone ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                                {step}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {linkedTasks.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Linked Tasks ({linkedTasks.filter((t) => t.status === 'done').length}/{linkedTasks.length})
                    </span>
                    <ul className="space-y-1.5">
                      {linkedTasks.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                          <button
                            type="button"
                            disabled={!onToggleTask}
                            onClick={() => onToggleTask?.(t.id)}
                            className="flex min-w-0 items-center gap-2 text-left cursor-pointer disabled:cursor-default"
                          >
                            <span
                              className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                                t.status === 'done'
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                                  : 'border-[var(--border-strong)] text-transparent'
                              }`}
                            >
                              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </span>
                            <span className={`truncate ${t.status === 'done' ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                              {t.title}
                            </span>
                          </button>
                          <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-faint)] shrink-0">
                            {t.dueDate}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()
        ) : inspectedTask ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-[12px]">
              <div>
                <span className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">Priority</span>
                <span className="capitalize text-[13px] text-[var(--text-primary)]">{inspectedTask.priority}</span>
              </div>
              <div>
                <span className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">Due Date</span>
                <span className="font-mono text-[13px] text-[var(--text-primary)]">{inspectedTask.dueDate}</span>
              </div>
            </div>
            {inspectedTask.notes && (
              <p className="text-[13px] text-[var(--text-secondary)]">{inspectedTask.notes}</p>
            )}
            {onToggleTask && (
              <ActionButton
                variant="primary"
                size="sm"
                onClick={() => onToggleTask(inspectedTask.id)}
              >
                {inspectedTask.status === 'done' ? 'Reopen Task' : 'Mark Completed'}
              </ActionButton>
            )}
          </div>
        ) : null}
      </SlideOverDrawer>
    </div>
  );
};
