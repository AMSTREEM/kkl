import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Inbox, Search, Sparkles } from 'lucide-react';
import {
  AgencyClient,
  CurrencyCode,
  DomainType,
  EnvironmentConfig,
  FinanceEntry,
  HabitItem,
  OptionalModuleId,
  OsCalendarEvent,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  TaskPriority,
  TaskRecurrence,
  VaultEntry,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled } from '../../core/environment';
import { TASK_RECURRENCE_OPTIONS, toLocalIsoDate } from '../../core/osEngine';
import {
  CaptureKind,
  getCaptureKindLabel,
  SearchViewItem,
  searchWorkspaceRecords,
  suggestCaptureKind,
} from '../../core/smartCapture';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { TactileSelect } from '../ui/tactile-select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

type CaptureType = CaptureKind;

export function UnifiedCaptureDialog({
  open,
  initialKind = 'inbox',
  currencyCode,
  environmentConfig,
  onClose,
  onCreateTask,
  onCreateVault,
  onCreateHabit,
  onCreateProject,
  onCreateEvent,
  onCreateFinance,
}: {
  open: boolean;
  initialKind?: CaptureType;
  currencyCode: CurrencyCode;
  environmentConfig?: EnvironmentConfig;
  onClose: () => void;
  onCreateTask: (input: Omit<TaskItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onCreateVault: (input: Omit<VaultEntry, 'id' | 'ownerId'>) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onCreateHabit: (input: Omit<HabitItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onCreateProject: (input: Omit<ProjectOrGoal, 'id' | 'ownerId'>) => Promise<boolean>;
  onCreateEvent: (input: Omit<OsCalendarEvent, 'id' | 'ownerId'>) => Promise<boolean>;
  onCreateFinance: (input: Omit<FinanceEntry, 'id' | 'ownerId'>) => Promise<boolean>;
}) {
  const todayIso = toLocalIsoDate();
  const habitsEnabled = !environmentConfig || isCapabilityEnabled(environmentConfig, 'habits');
  const financeEnabled = !environmentConfig || isCapabilityEnabled(environmentConfig, 'finance');
  const availableKinds = useMemo<CaptureType[]>(() => {
    const base: CaptureType[] = ['inbox', 'task', 'note', 'project', 'event'];
    if (habitsEnabled) base.splice(4, 0, 'habit');
    if (financeEnabled) base.push('expense');
    return base;
  }, [habitsEnabled, financeEnabled]);

  const [kind, setKind] = useState<CaptureType>(
    availableKinds.includes(initialKind) ? initialKind : 'inbox'
  );
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState('');
  const [date, setDate] = useState(todayIso);
  const [domain, setDomain] = useState<DomainType>('life');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [amount, setAmount] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const suggestion = useMemo(
    () => suggestCaptureKind(title, availableKinds),
    [title, availableKinds]
  );

  const handleSave = async () => {
    const clean = title.trim();
    if (!clean || saving) return;
    setSaving(true);
    setSaveError(null);
    let ok = false;
    try {
      if (kind === 'task') {
        ok = await onCreateTask({
          title: clean,
          domain,
          status: 'todo',
          priority,
          dueDate: date,
          recurrence,
          areaId: domain === 'agency' ? 'business_agency' : domain === 'student' ? 'studies' : 'personal_dev',
          isExam: false,
          notes: meta.trim(),
        });
      } else if (kind === 'inbox' || kind === 'note') {
        const res = await onCreateVault({
          kind: kind === 'inbox' ? 'inbox' : 'note',
          title: clean,
          body: meta.trim(),
          topic: kind === 'inbox' ? 'Inbox' : 'General',
          areaId: 'knowledge',
          favorite: false,
          status: kind === 'inbox' ? 'to_review' : 'active',
          createdDate: todayIso,
        });
        ok = res.ok;
      } else if (kind === 'habit') {
        ok = await onCreateHabit({
          title: clean,
          category: meta.trim() || 'Personal',
          polarity: 'good',
          targetDaysPerMonth: 20,
          completedDates: [],
          missedDates: [],
          scheduleDays: [1, 2, 3, 4, 5],
          trackingStartDate: todayIso,
        });
      } else if (kind === 'project') {
        ok = await onCreateProject({
          kind: 'project',
          title: clean,
          purpose: meta.trim(),
          domain,
          areaId: domain === 'agency' ? 'business_agency' : domain === 'student' ? 'studies' : 'personal_dev',
          quarter: 'Q1',
          status: 'in_progress',
          actionSteps: [],
          dueDate: date,
        });
      } else if (kind === 'event') {
        ok = await onCreateEvent({
          title: clean,
          notes: meta.trim(),
          kind: 'event',
          domain,
          date,
          allDay: true,
          startTime: '',
          endTime: '',
        });
      } else if (kind === 'expense') {
        const val = Number(amount) || 0;
        ok = await onCreateFinance({
          entryType: 'transaction',
          title: clean,
          amount: val,
          originalAmount: val,
          originalCurrencyCode: currencyCode,
          txType: 'expense',
          category: meta.trim() || 'General',
          accountName: 'Main',
          date,
          cadence: '',
        });
      }
      if (!ok) {
        setSaveError(`Could not save ${getCaptureKindLabel(kind)}. Please check your connection and retry.`);
        return;
      }
      setTitle('');
      setMeta('');
      setAmount('');
      setRecurrence('none');
      setDetailsOpen(false);
      setSaveError(null);
      setDate(toLocalIsoDate());
      onClose();
    } catch {
      setSaveError(`Could not save ${getCaptureKindLabel(kind)}. Please try again.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="p-6 md:p-7">
        <DialogHeader>
          <DialogTitle>Quick Capture</DialogTitle>
          <DialogDescription>
            Capture a thought first — send to Inbox to sort later, or pick a specific destination.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5 mt-3">
          {availableKinds.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setKind(t)}
              className={cn(
                'px-3 py-1.5 min-h-[34px] rounded-full text-xs border cursor-pointer transition-colors',
                kind === t
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-canvas text-ink-secondary border-rule hover:text-ink'
              )}
            >
              {t === 'event' ? 'Event' : getCaptureKindLabel(t)}
            </button>
          ))}
        </div>

        <div className="space-y-3 mt-4">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSave()}
            placeholder={
              kind === 'inbox'
                ? 'Type anything on your mind and press Enter…'
                : `Title for ${getCaptureKindLabel(kind).toLowerCase()}…`
            }
            autoFocus
          />

          {suggestion && suggestion.kind !== kind && suggestion.kind !== 'inbox' && (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-canvas border border-rule px-3.5 py-2 text-xs">
              <span className="text-ink-secondary truncate">
                <strong className="font-medium text-ink">{suggestion.reason}.</strong> Save as{' '}
                {suggestion.label}?
              </span>
              <button
                type="button"
                onClick={() => setKind(suggestion.kind)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-accent text-accent-ink text-[11px] font-medium cursor-pointer"
              >
                Use {suggestion.label}
              </button>
            </div>
          )}

          {kind === 'expense' && (
            <Input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              type="number"
              step="0.01"
              placeholder={`Amount (${currencyCode})`}
            />
          )}

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              {detailsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {detailsOpen ? 'Hide details' : 'Add details (optional)'}
            </button>
          </div>

          {detailsOpen && (
            <div className="space-y-2.5 pt-1">
              <Input
                value={meta}
                onChange={(e) => setMeta(e.target.value)}
                placeholder={
                  kind === 'habit'
                    ? 'Category (e.g., Study, Fitness)'
                    : kind === 'expense'
                    ? 'Category (e.g., Food, Software)'
                    : 'Optional note or context…'
                }
              />
              {(kind === 'task' || kind === 'project' || kind === 'event' || kind === 'expense') && (
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
                  {kind === 'task' ? (
                    <TactileSelect
                      value={priority}
                      onValueChange={(next) => setPriority(next as TaskPriority)}
                      ariaLabel="Priority"
                      options={[
                        { value: 'now', label: 'Now' },
                        { value: 'high', label: 'High' },
                        { value: 'normal', label: 'Normal' },
                        { value: 'quick', label: 'Quick' },
                      ]}
                    />
                  ) : (
                    <TactileSelect
                      value={domain}
                      onValueChange={(next) => setDomain(next as DomainType)}
                      ariaLabel="Domain"
                      options={[
                        { value: 'life', label: 'Life' },
                        { value: 'student', label: 'Academics' },
                        { value: 'agency', label: 'Agency' },
                      ]}
                    />
                  )}
                </div>
              )}
              {kind === 'task' && (
                <TactileSelect
                  value={recurrence}
                  onValueChange={(next) => setRecurrence(next as TaskRecurrence)}
                  ariaLabel="Repeat cadence"
                  options={TASK_RECURRENCE_OPTIONS.map((opt) => ({
                    value: opt.id,
                    label: opt.id === 'none' ? 'Does not repeat' : `Repeats ${opt.shortLabel}`,
                  }))}
                />
              )}
            </div>
          )}
        </div>

        {saveError && (
          <p role="alert" className="mt-3 text-xs text-danger">
            {saveError}
          </p>
        )}

        <DialogFooter className="mt-5 sm:justify-between items-center gap-2">
          <p className="hidden sm:inline font-mono text-[10px] text-ink-muted">
            Enter to save · Esc to close
          </p>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} disabled={!title.trim() || saving}>
              {saving ? 'Saving…' : `Save to ${getCaptureKindLabel(kind)}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const PALETTE_VIEWS: SearchViewItem[] = [
  { id: 'command', label: 'Overview', destination: 'Overview', keywords: 'today home focus dashboard' },
  { id: 'tasks', label: 'Tasks', destination: 'Organise', keywords: 'todo actions kanban' },
  { id: 'projects', label: 'Projects & Goals', destination: 'Organise', keywords: 'milestones quarterly' },
  { id: 'calendar', label: 'Calendar', destination: 'Organise', keywords: 'schedule events week month' },
  { id: 'agency', label: 'Clients', destination: 'Organise', moduleId: 'agency', capability: 'agency', keywords: 'agency pipeline retainers' },
  { id: 'finance', label: 'Finance Ledger', destination: 'Organise', moduleId: 'finance', capability: 'finance', keywords: 'money budget expenses income' },
  { id: 'vault', label: 'Knowledge Vault', destination: 'Knowledge', keywords: 'notes markdown research wiki' },
  { id: 'inbox', label: 'Inbox', destination: 'Knowledge', keywords: 'capture triage unsorted thoughts' },
  { id: 'contacts', label: 'People & Relationships', destination: 'Knowledge', capability: 'contacts', keywords: 'crm contacts follow-up' },
  { id: 'student', label: 'Academics & GPA', destination: 'Knowledge', moduleId: 'academics', capability: 'academics', keywords: 'courses grades exams study' },
  { id: 'create', label: 'Create Studio', destination: 'Create', keywords: 'draft writing publish creative' },
  { id: 'habits', label: 'Habits & Routines', destination: 'Growth', capability: 'habits', keywords: 'streaks daily check-in' },
  { id: 'health', label: 'Gym & Training', destination: 'Growth', capability: 'health', keywords: 'gym workout split training lifts cardio recovery' },
  { id: 'reset', label: 'Weekly Review', destination: 'Growth', keywords: 'reset reflection summary' },
  { id: 'settings', label: 'Settings', destination: 'System', keywords: 'modules theme export backup preferences' },
];

export function CommandPaletteDialog({
  open,
  onClose,
  onNavigate,
  onOpenRecord,
  onQuickCaptureInbox,
  enabledModules,
  environmentConfig,
  simpleMode = false,
  onOpenAi,
  onOpenArchitect,
  tasks,
  projects,
  habits = [],
  courses,
  clients,
  finance = [],
  vault,
  events,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onOpenRecord?: (view: WorkspaceView, recordId: string) => void;
  onQuickCaptureInbox?: (title: string) => Promise<void> | void;
  enabledModules?: OptionalModuleId[];
  environmentConfig?: EnvironmentConfig;
  simpleMode?: boolean;
  onOpenAi?: (initialPrompt?: string) => void;
  onOpenArchitect?: () => void;
  tasks: TaskItem[];
  projects: ProjectOrGoal[];
  habits?: HabitItem[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance?: FinanceEntry[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(() => {
    interface PaletteResultItem {
      id: string;
      title: string;
      subtitle: string;
      view?: WorkspaceView;
      recordId?: string;
      action?: () => void;
      ai?: boolean;
    }

    const q = query.trim().toLowerCase();
    const quickActions: PaletteResultItem[] = [];

    if (onOpenAi && (!q || 'forma ai assistant ask help'.includes(q) || q.includes('ai'))) {
      quickActions.push({
        id: 'action-ai',
        title: 'Ask FORMA AI',
        subtitle: 'Help planning, sorting, or organising',
        action: () => onOpenAi(query.trim() && !'forma ai assistant ask help'.includes(q) ? query.trim() : undefined),
        ai: true,
      });
    }
    if (
      onOpenArchitect &&
      (!q || 'environment architect customise personalize personalise my forma setup'.includes(q) || q.includes('arch'))
    ) {
      quickActions.push({
        id: 'action-architect',
        title: 'Personalise my FORMA',
        subtitle: 'Adjust areas & Overview focus',
        action: onOpenArchitect,
        ai: true,
      });
    }

    const searchMatches: PaletteResultItem[] = searchWorkspaceRecords({
      query,
      views: PALETTE_VIEWS,
      enabledModules,
      environmentConfig,
      simpleMode,
      tasks,
      projects,
      habits,
      courses,
      clients,
      finance,
      vault,
      events,
      limit: 16,
    }).map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      view: item.view,
      recordId: item.recordId,
      ai: false,
    }));

    return [...quickActions, ...searchMatches].slice(0, 16);
  }, [
    query,
    enabledModules,
    environmentConfig,
    simpleMode,
    onOpenAi,
    onOpenArchitect,
    tasks,
    projects,
    habits,
    courses,
    clients,
    finance,
    vault,
    events,
  ]);

  const trimmedQuery = query.trim();
  const hasCaptureAction = trimmedQuery.length > 0 && Boolean(onQuickCaptureInbox);
  const hasAiAction = trimmedQuery.length > 0 && Boolean(onOpenAi);
  const totalCount = results.length + (hasCaptureAction ? 1 : 0) + (hasAiAction ? 1 : 0);
  const highlightedIndex = totalCount > 0 ? Math.min(activeIndex, totalCount - 1) : -1;

  const executeEntryAtIndex = (idx: number) => {
    if (idx < 0 || idx >= totalCount) return;
    if (idx < results.length) {
      const r = results[idx];
      if (r.action) r.action();
      else if (r.view && r.recordId && onOpenRecord) onOpenRecord(r.view, r.recordId);
      else if (r.view) onNavigate(r.view);
      setQuery('');
      setActiveIndex(0);
      onClose();
      return;
    }
    const offset = idx - results.length;
    if (offset === 0 && hasCaptureAction && onQuickCaptureInbox) {
      void onQuickCaptureInbox(trimmedQuery);
      setQuery('');
      setActiveIndex(0);
      onClose();
      return;
    }
    if (hasAiAction && onOpenAi) {
      onOpenAi(trimmedQuery);
      setQuery('');
      setActiveIndex(0);
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setQuery('');
          setActiveIndex(0);
          onClose();
        }
      }}
    >
      <DialogContent className="p-4 sm:p-5">
        <DialogHeader className="sr-only">
          <DialogTitle>Search FORMA</DialogTitle>
          <DialogDescription>Jump to any area or open any saved task, note, project, contact, or habit.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 border-b border-rule pb-3 pr-8">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                if (totalCount === 0) return;
                e.preventDefault();
                setActiveIndex((highlightedIndex + 1) % totalCount);
              } else if (e.key === 'ArrowUp') {
                if (totalCount === 0) return;
                e.preventDefault();
                setActiveIndex((highlightedIndex - 1 + totalCount) % totalCount);
              } else if (e.key === 'Enter' && highlightedIndex >= 0) {
                e.preventDefault();
                executeEntryAtIndex(highlightedIndex);
              }
            }}
            placeholder="Search notes, tasks, people, events, or jump to a view…"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none focus-visible:outline-none"
            autoFocus
            aria-label="Search workspace"
          />
          <span className="hidden sm:inline font-mono text-[10px] text-ink-muted shrink-0">
            ↑↓ · Enter
          </span>
        </div>
        <div className="mt-2 max-h-80 overflow-y-auto forma-scroll space-y-1">
          {results.length === 0 ? (
            <div className="py-5 text-center space-y-3">
              <p className="text-xs text-ink-muted">No saved items match &ldquo;{trimmedQuery}&rdquo;.</p>
            </div>
          ) : (
            results.map((r, idx) => {
              const active = idx === highlightedIndex;
              return (
                <button
                  key={r.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeEntryAtIndex(idx)}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-2xl text-left transition-colors cursor-pointer',
                    active ? 'bg-canvas ring-1 ring-rule-strong' : 'hover:bg-canvas'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {r.ai && <Sparkles className="w-3.5 h-3.5 text-ink shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink truncate">{r.title}</p>
                      <p className="font-mono text-[10px] uppercase text-ink-muted truncate">{r.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight className={cn('w-3.5 h-3.5 shrink-0 transition-colors', active ? 'text-ink' : 'text-ink-muted')} />
                </button>
              );
            })
          )}

          {trimmedQuery.length > 0 && (hasCaptureAction || hasAiAction) && (
            <div className="pt-2 mt-2 border-t border-rule space-y-1">
              {hasCaptureAction && (
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(results.length)}
                  onClick={() => executeEntryAtIndex(results.length)}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-2xl text-left transition-colors cursor-pointer',
                    highlightedIndex === results.length ? 'bg-canvas ring-1 ring-rule-strong' : 'hover:bg-canvas'
                  )}
                >
                  <span className="inline-flex items-center gap-2.5 text-xs font-medium text-ink truncate">
                    <Inbox className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    Capture &ldquo;{trimmedQuery}&rdquo; to Inbox
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                </button>
              )}
              {hasAiAction && (
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(results.length + (hasCaptureAction ? 1 : 0))}
                  onClick={() => executeEntryAtIndex(results.length + (hasCaptureAction ? 1 : 0))}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-2xl text-left transition-colors cursor-pointer',
                    highlightedIndex === results.length + (hasCaptureAction ? 1 : 0)
                      ? 'bg-canvas ring-1 ring-rule-strong'
                      : 'hover:bg-canvas'
                  )}
                >
                  <span className="inline-flex items-center gap-2.5 text-xs font-medium text-ink truncate">
                    <Sparkles className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    Ask FORMA AI about &ldquo;{trimmedQuery}&rdquo;
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                </button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
