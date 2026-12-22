import { useMemo, useState } from 'react';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
import {
  AgencyClient,
  CapabilityId,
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
  VaultEntry,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled } from '../../core/environment';
import { toLocalIsoDate } from '../../core/osEngine';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { cn } from '../../lib/utils';

type CaptureType = 'task' | 'inbox' | 'note' | 'habit' | 'project' | 'event' | 'expense';

export function UnifiedCaptureDialog({
  open,
  initialKind = 'task',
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
    const base: CaptureType[] = ['task', 'inbox', 'note', 'project', 'event'];
    if (habitsEnabled) base.splice(3, 0, 'habit');
    if (financeEnabled) base.push('expense');
    return base;
  }, [habitsEnabled, financeEnabled]);
  const [kind, setKind] = useState<CaptureType>(
    availableKinds.includes(initialKind) ? initialKind : 'task'
  );
  const [title, setTitle] = useState('');
  const [meta, setMeta] = useState('');
  const [date, setDate] = useState(todayIso);
  const [domain, setDomain] = useState<DomainType>('life');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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
      setSaveError(`Could not save ${kind}. Please check your connection and retry.`);
      return;
    }
    setTitle('');
    setMeta('');
    setAmount('');
    setSaveError(null);
    setDate(toLocalIsoDate());
    onClose();
    } catch {
      setSaveError(`Could not save ${kind}. Please try again.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="p-6 md:p-7">
        <DialogHeader>
          <DialogTitle>Quick Capture</DialogTitle>
          <DialogDescription>Route anything straight into your operating environment.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5 mt-3">
          {availableKinds.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setKind(t)}
              className={cn(
                'px-3 py-1.5 min-h-[34px] rounded-full text-xs capitalize border cursor-pointer',
                kind === t ? 'bg-accent text-accent-ink border-accent' : 'bg-canvas text-ink-secondary border-rule'
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="space-y-3 mt-4">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSave()}
            placeholder={`Title for new ${kind}…`}
            autoFocus
          />
          {kind === 'expense' && (
            <Input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              type="number"
              step="0.01"
              placeholder={`Amount (${currencyCode})`}
            />
          )}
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
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="h-10 rounded-full border border-input bg-surface px-3 text-xs text-ink"
                  aria-label="Priority"
                >
                  <option value="now">Now</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="quick">Quick</option>
                </select>
              ) : (
                <select
                  value={domain}
                  onChange={(e) => setDomain(e.target.value as DomainType)}
                  className="h-10 rounded-full border border-input bg-surface px-3 text-xs text-ink"
                  aria-label="Domain"
                >
                  <option value="life">Life</option>
                  <option value="student">Academics</option>
                  <option value="agency">Agency</option>
                </select>
              )}
            </div>
          )}
        </div>

        {saveError && (
          <p role="alert" className="mt-3 text-xs text-danger">
            {saveError}
          </p>
        )}

        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={() => void handleSave()} disabled={!title.trim() || saving}>
            {saving ? 'Saving…' : `Save ${kind}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const PALETTE_VIEWS: {
  id: WorkspaceView;
  label: string;
  destination: string;
  moduleId?: OptionalModuleId;
  capability?: CapabilityId;
}[] = [
  { id: 'command', label: 'Overview', destination: 'Overview' },
  { id: 'tasks', label: 'Tasks', destination: 'Organise' },
  { id: 'projects', label: 'Projects & Goals', destination: 'Organise' },
  { id: 'calendar', label: 'Calendar', destination: 'Organise' },
  { id: 'agency', label: 'Agency Pipeline', destination: 'Organise', moduleId: 'agency', capability: 'agency' },
  { id: 'finance', label: 'Finance Ledger', destination: 'Organise', moduleId: 'finance', capability: 'finance' },
  { id: 'vault', label: 'Knowledge Vault', destination: 'Knowledge' },
  { id: 'inbox', label: 'Inbox', destination: 'Knowledge' },
  { id: 'contacts', label: 'People & Relationships', destination: 'Knowledge', capability: 'contacts' },
  { id: 'student', label: 'Academics & GPA', destination: 'Knowledge', moduleId: 'academics', capability: 'academics' },
  { id: 'create', label: 'Create Studio', destination: 'Create' },
  { id: 'habits', label: 'Habits & Routines', destination: 'Growth', capability: 'habits' },
  { id: 'health', label: 'Health & Training', destination: 'Growth', capability: 'health' },
  { id: 'reset', label: 'Weekly Review', destination: 'Growth' },
  { id: 'settings', label: 'Settings', destination: 'System' },
];

export function CommandPaletteDialog({
  open,
  onClose,
  onNavigate,
  enabledModules,
  environmentConfig,
  simpleMode = false,
  onOpenAi,
  onOpenArchitect,
  tasks,
  projects,
  courses,
  clients,
  vault,
  events,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
  enabledModules?: OptionalModuleId[];
  environmentConfig?: EnvironmentConfig;
  simpleMode?: boolean;
  onOpenAi?: () => void;
  onOpenArchitect?: () => void;
  tasks: TaskItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
}) {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: {
      id: string;
      title: string;
      subtitle: string;
      view?: WorkspaceView;
      action?: () => void;
      ai?: boolean;
    }[] = [];

    if (onOpenAi && (!q || 'forma ai assistant ask help'.includes(q) || q.includes('ai'))) {
      out.push({
        id: 'action-ai',
        title: 'Ask FORMA AI',
        subtitle: 'Context-aware assistant',
        action: onOpenAi,
        ai: true,
      });
    }
    if (onOpenArchitect && (!q || 'environment architect customise personalize personalise my forma setup'.includes(q) || q.includes('arch'))) {
      out.push({
        id: 'action-architect',
        title: 'Personalise my FORMA',
        subtitle: 'Tailor capabilities & Overview layout',
        action: onOpenArchitect,
        ai: true,
      });
    }

    const canUseCap = (cap?: CapabilityId, mod?: OptionalModuleId) => {
      if (environmentConfig && cap) return isCapabilityEnabled(environmentConfig, cap);
      if (mod && enabledModules) return enabledModules.includes(mod);
      return true;
    };

    for (const v of PALETTE_VIEWS) {
      if (!canUseCap(v.capability, v.moduleId)) continue;
      if (simpleMode && !q && (v.id === 'inbox' || v.id === 'health' || v.id === 'contacts')) continue;
      if (!q || v.label.toLowerCase().includes(q) || v.destination.toLowerCase().includes(q)) {
        out.push({ id: `view-${v.id}`, title: v.label, subtitle: v.destination, view: v.id });
      }
    }
    if (q) {
      tasks.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 4).forEach((t) =>
        out.push({ id: `t-${t.id}`, title: t.title, subtitle: 'Task · Organise', view: 'tasks' })
      );
      projects.filter((p) => p.title.toLowerCase().includes(q)).slice(0, 3).forEach((p) =>
        out.push({ id: `p-${p.id}`, title: p.title, subtitle: 'Project · Organise', view: 'projects' })
      );
      if (canUseCap('academics', 'academics')) {
        courses.filter((c) => `${c.code} ${c.name}`.toLowerCase().includes(q)).slice(0, 3).forEach((c) =>
          out.push({ id: `c-${c.id}`, title: `${c.code} — ${c.name}`, subtitle: 'Course · Knowledge', view: 'student' })
        );
      }
      if (canUseCap('agency', 'agency')) {
        clients.filter((cl) => `${cl.company} ${cl.name}`.toLowerCase().includes(q)).slice(0, 3).forEach((cl) =>
          out.push({ id: `cl-${cl.id}`, title: cl.company, subtitle: 'Client · Organise', view: 'agency' })
        );
      }
      vault
        .filter((v) => (v.kind === 'contact' ? canUseCap('contacts') : true))
        .filter((v) => (v.kind === 'health' ? canUseCap('health') : true))
        .filter((v) => v.title.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((v) =>
          out.push({
            id: `v-${v.id}`,
            title: v.title,
            subtitle:
              v.kind === 'contact'
                ? 'Person · Knowledge'
                : v.kind === 'health'
                ? 'Health · Growth'
                : 'Note · Knowledge',
            view: v.kind === 'contact' ? 'contacts' : v.kind === 'health' ? 'health' : 'vault',
          })
        );
      events.filter((e) => e.title.toLowerCase().includes(q)).slice(0, 3).forEach((e) =>
        out.push({ id: `e-${e.id}`, title: e.title, subtitle: `Event · ${e.date}`, view: 'calendar' })
      );
    }
    return out.slice(0, 14);
  }, [query, enabledModules, environmentConfig, simpleMode, onOpenAi, onOpenArchitect, tasks, projects, courses, clients, vault, events]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setQuery('');
          onClose();
        }
      }}
    >
      <DialogContent className="p-4 sm:p-5">
        <DialogHeader className="sr-only">
          <DialogTitle>Command Search</DialogTitle>
          <DialogDescription>Jump to any destination, run FORMA AI, or search saved records.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 border-b border-rule pb-3 pr-8">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, ask FORMA AI, or search records…"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none focus-visible:outline-none"
            autoFocus
          />
        </div>
        <div className="mt-2 max-h-72 overflow-y-auto forma-scroll space-y-1">
          {results.length === 0 ? (
            <p className="text-xs text-ink-muted py-6 text-center">No matching results.</p>
          ) : (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  if (r.action) r.action();
                  else if (r.view) onNavigate(r.view);
                  setQuery('');
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] rounded-2xl text-left hover:bg-canvas transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {r.ai && <Sparkles className="w-3.5 h-3.5 text-ink shrink-0" />}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink truncate">{r.title}</p>
                    <p className="font-mono text-[10px] uppercase text-ink-muted">{r.subtitle}</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
