import { approvedHours, buildScopeNote, buildStatement, clampHours, getRetainerStatus, logRetainerHours, recordApproval } from '../../core/retainer';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Calculator, ChevronDown, ChevronUp, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { IntelligenceEngineId } from '../../core/billingPlans';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AgencyClient,
  ClientStage,
  CollectionPageState,
  CurrencyCode,
  FinanceEntry,
  FinanceEntryType,
  FinanceTxType,
  GpaScale,
  StudentCourse,
  TaskItem,
} from '../../types/os';
import {
  calculateAgencyMetrics,
  calculateFinanceSummary,
  calculateGPA,
  calculateMonthlyCashflowSeries,
  formatCurrency,
  toLocalIsoDate,
} from '../../core/osEngine';
import { AnimatedCounter, SlidingPillTabs, SpotlightCard, TACTILE_SPRING } from '../MotionPrimitives';
import { ConfirmActionDialog, EmptyState, LoadMoreBar, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--forma-invert-bg)',
  borderColor: 'var(--forma-invert-rule)',
  borderRadius: '14px',
  fontSize: '12px',
  color: 'var(--forma-invert-ink)',
  padding: '6px 12px',
};

const SELECT_CLS =
  'h-10 rounded-xl border border-input bg-surface px-3.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-ring';

const CHART_FILLS = ['var(--forma-chart-1)', 'var(--forma-chart-2)', 'var(--forma-chart-3)', 'var(--forma-chart-4)'];

// ======================== ACADEMICS VIEW ========================
export function AcademicsView({
  courses,
  tasks,
  gpaScale,
  pageState,
  onLoadMore,
  onCreateCourse,
  onUpdateCourse,
  onDeleteCourse,
}: {
  courses: StudentCourse[];
  tasks: TaskItem[];
  gpaScale: GpaScale;
  pageState: CollectionPageState;
  onLoadMore: () => void;
  onCreateCourse: (input: Omit<StudentCourse, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateCourse: (next: StudentCourse) => Promise<boolean>;
  onDeleteCourse: (id: string) => Promise<boolean>;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState('3');
  const maxGrade = gpaScale === '4.0' ? 4.0 : 5.0;
  const [gradePoints, setGradePoints] = useState(gpaScale === '4.0' ? '4.0' : '1.25');
  const [letter, setLetter] = useState('A');
  const [semester, setSemester] = useState('Spring 2027');

  // What-If GPA Simulator state (non-destructive until user adds)
  const [simOpen, setSimOpen] = useState(false);
  const [simCredits, setSimCredits] = useState(3);
  const [simGradeState, setSimGradeState] = useState(() => ({
    scale: gpaScale,
    value: gpaScale === '4.0' ? 4.0 : 1.25,
  }));
  const simGrade =
    simGradeState.scale === gpaScale
      ? Math.max(0, Math.min(maxGrade, simGradeState.value))
      : gpaScale === '4.0'
      ? 4.0
      : 1.25;
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const gpa = useMemo(() => calculateGPA(courses, gpaScale), [courses, gpaScale]);
  const projectedGpa = useMemo(() => {
    const simCourse: StudentCourse = {
      id: '__sim__',
      ownerId: '__sim__',
      code: 'SIM',
      name: 'Simulated',
      instructor: '',
      schedule: '',
      credits: simCredits,
      gradePoints: simGrade,
      letterGrade: '',
      semester,
    };
    return calculateGPA([...courses, simCourse], gpaScale);
  }, [courses, simCredits, simGrade, gpaScale, semester]);

  const gpaDelta = Number((projectedGpa.gpa - gpa.gpa).toFixed(2));
  const examTasks = useMemo(() => tasks.filter((t) => t.isExam), [tasks]);
  const creditChart = useMemo(
    () => courses.map((c) => ({ name: c.code, credits: c.credits, gp: c.gradePoints })),
    [courses]
  );

  const handleAdd = async () => {
    if (!code.trim() || !name.trim()) return;
    const ok = await onCreateCourse({
      code: code.trim(),
      name: name.trim(),
      instructor: 'TBD',
      schedule: 'TBD',
      credits: Math.max(0.5, Number(credits) || 3),
      gradePoints: Math.max(0, Math.min(maxGrade, Number(gradePoints) || 0)),
      letterGrade: letter.trim() || 'A',
      semester: semester.trim() || 'Spring 2027',
    });
    if (!ok) return;
    setCode('');
    setName('');
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Optional Module · Academics"
        title="Courses & GPA"
        description={`Real-time weighted GPA calculation (${gpaScale === '4.0' ? '4.0 Standard' : '5.0 Lower-is-better'}), What-If simulator, and exam schedule.`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SpotlightCard inverted className="p-6">
          <p className="font-mono text-[10px] uppercase text-invert-muted">Weighted GPA</p>
          <p className="mt-2 font-display text-5xl font-semibold text-invert-ink tabular-nums">
            {gpa.gpa.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-invert-muted">{gpa.standingLabel}</p>
        </SpotlightCard>
        <SpotlightCard className="p-6">
          <p className="font-mono text-[10px] uppercase text-ink-muted">Total Credits</p>
          <p className="mt-2 font-display text-4xl font-semibold text-ink tabular-nums">
            <AnimatedCounter value={gpa.totalCredits} />
          </p>
          <p className="mt-1 text-xs text-ink-secondary">{courses.length} active course(s)</p>
        </SpotlightCard>
        <SpotlightCard className="p-6">
          <p className="font-mono text-[10px] uppercase text-ink-muted">Upcoming Exams</p>
          <p className="mt-2 font-display text-4xl font-semibold text-ink tabular-nums">
            <AnimatedCounter value={examTasks.filter((t) => t.status !== 'done').length} />
          </p>
          <p className="mt-1 text-xs text-ink-secondary">{examTasks.length} total exam tasks</p>
        </SpotlightCard>
      </div>

      {/* What-If GPA Simulator */}
      <div data-tour="module-academics">
        <SpotlightCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calculator className="w-4 h-4 text-ink-muted shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-ink">What-If GPA Simulator</h2>
                <p className="text-xs text-ink-muted">
                  Projected GPA:{' '}
                  <strong className="text-ink tabular-nums">{projectedGpa.gpa.toFixed(2)}</strong>
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSimOpen((v) => !v)}
              className="rounded-xl"
            >
              {simOpen ? 'Hide simulator' : 'Simulate grade'}
              {simOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </Button>
          </div>
          {simOpen && (
            <div className="mt-4 pt-4 border-t border-rule flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <label className="text-[11px] font-mono text-ink-secondary flex items-center gap-2">
                  <span>Credits: <strong className="text-ink tabular-nums">{simCredits}</strong></span>
                  <input
                    type="range"
                    min="1"
                    max="6"
                    step="0.5"
                    value={simCredits}
                    onChange={(e) => setSimCredits(Number(e.target.value))}
                    className="w-24 accent-ink"
                  />
                </label>
                <label className="text-[11px] font-mono text-ink-secondary flex items-center gap-2">
                  <span>Grade: <strong className="text-ink tabular-nums">{simGrade.toFixed(2)}</strong></span>
                  <input
                    type="range"
                    min="0"
                    max={maxGrade}
                    step="0.1"
                    value={simGrade}
                    onChange={(e) =>
                      setSimGradeState({ scale: gpaScale, value: Number(e.target.value) })
                    }
                    className="w-24 accent-ink"
                  />
                </label>
              </div>
              <div className="px-3.5 py-2 rounded-2xl bg-canvas border border-rule text-right shrink-0">
                <p className="font-mono text-[9px] uppercase text-ink-muted">Projected</p>
                <p className="font-display text-lg font-semibold text-ink tabular-nums leading-tight">
                  {projectedGpa.gpa.toFixed(2)}{' '}
                  <span className="font-mono text-[10px] text-ink-muted">
                    ({gpaDelta >= 0 ? `+${gpaDelta.toFixed(2)}` : gpaDelta.toFixed(2)})
                  </span>
                </p>
              </div>
            </div>
          )}
        </SpotlightCard>
      </div>

      <SpotlightCard className="p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.1fr_2fr_0.75fr_0.9fr_0.75fr_1.15fr_auto] gap-2.5">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (CS 301)" />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Course title" />
          <Input value={credits} onChange={(e) => setCredits(e.target.value)} type="number" step="0.5" placeholder="Credits" aria-label="Credits" />
          <Input value={gradePoints} onChange={(e) => setGradePoints(e.target.value)} type="number" min="0" max={maxGrade} step="0.1" placeholder={`Grade pts (0–${maxGrade})`} aria-label="Grade points" />
          <Input value={letter} onChange={(e) => setLetter(e.target.value)} placeholder="Grade" aria-label="Letter grade" />
          <Input value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="Term" aria-label="Semester" />
          <Button onClick={() => void handleAdd()} disabled={!code.trim() || !name.trim()} className="whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" />
            Add Course
          </Button>
        </div>
      </SpotlightCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SpotlightCard className="lg:col-span-7 divide-y divide-rule">
          {courses.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No courses added" description="Add semester courses above to compute your GPA." />
            </div>
          ) : (
            courses.map((c) => (
              <motion.div
                key={c.id}
                layout
                transition={TACTILE_SPRING}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">
                    {c.code} · {c.semester} · {c.credits} cr
                  </p>
                  <p className="text-sm font-semibold text-ink">{c.name}</p>
                  <p className="text-xs text-ink-secondary">{c.instructor} · {c.schedule}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max={maxGrade}
                    aria-label={`Grade points for ${c.code}`}
                    value={c.gradePoints}
                    onChange={(e) =>
                      void onUpdateCourse({
                        ...c,
                        gradePoints: Math.max(0, Math.min(maxGrade, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-16 h-8 rounded-lg border border-rule bg-canvas px-2 text-center font-mono text-xs text-ink tabular-nums"
                  />
                  <span className="font-mono text-xs font-semibold text-ink px-1.5 tabular-nums">
                    {c.letterGrade}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-ink-muted hover:text-danger"
                    aria-label={`Delete ${c.code}`}
                    onClick={() => setDeleteTarget({ id: c.id, title: `${c.code} — ${c.name}` })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </motion.div>
            ))
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-5 p-6">
          <h2 className="font-display text-lg font-semibold text-ink mb-3">Credit Load</h2>
          <div className="w-full h-[220px]">
            {creditChart.length === 0 ? (
              <div className="h-full rounded-2xl border border-dashed border-rule-strong bg-canvas flex flex-col items-center justify-center p-5 text-center">
                <p className="text-xs font-medium text-ink">No credit load plotted yet</p>
                <p className="mt-1 text-[11px] text-ink-muted max-w-[26ch]">
                  Add a course on the left to visualize credit weighting across your semester.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={creditChart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--forma-rule)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="credits" fill="var(--forma-chart-1)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          {examTasks.length > 0 && (
            <div className="mt-4 pt-4 border-t border-rule space-y-2">
              <p className="font-mono text-[10px] uppercase text-ink-muted">Exam Schedule</p>
              {examTasks.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between text-xs">
                  <span className="text-ink truncate">{ex.title}</span>
                  <span className="font-mono text-[11px] text-ink-muted shrink-0">{ex.dueDate || 'TBD'}</span>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      </div>

      <LoadMoreBar label="courses" loadedCount={courses.length} pageState={pageState} onLoadMore={onLoadMore} />

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title="Delete course?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Academics?` : ''}
        busy={deletingBusy}
        onConfirm={async () => {
          if (!deleteTarget || deletingBusy) return;
          setDeletingBusy(true);
          try {
            const ok = await onDeleteCourse(deleteTarget.id);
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

// ======================== AGENCY VIEW ========================
const STAGES: ClientStage[] = ['lead', 'discovery', 'proposal', 'active', 'completed'];

export function AgencyView({
  clients,
  currencyCode,
  pageState,
  onLoadMore,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
  onOpenAiEngine,
  canUseStatements = false,
}: {
  clients: AgencyClient[];
  currencyCode: CurrencyCode;
  pageState: CollectionPageState;
  onLoadMore: () => void;
  onCreateClient: (input: Omit<AgencyClient, 'id' | 'ownerId'>) => Promise<boolean>;
  onUpdateClient: (next: AgencyClient) => Promise<boolean>;
  onDeleteClient: (id: string) => Promise<boolean>;
  canUseStatements?: boolean;
  onOpenAiEngine?: (engine: IntelligenceEngineId, prompt: string) => void;
}) {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [service, setService] = useState('Retainer');
  const [value, setValue] = useState('');
  const [hours, setHours] = useState('');
  const [workNotes, setWorkNotes] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [stage, setStage] = useState<ClientStage>('lead');
  const [nextAction, setNextAction] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const todayIso = toLocalIsoDate();
  const metrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const overdueFollowUps = useMemo(
    () =>
      clients.filter(
        (c) => c.stage !== 'completed' && Boolean(c.nextActionDate) && c.nextActionDate <= todayIso
      ).length,
    [clients, todayIso]
  );
  const projectedQuarterlyRetainers = metrics.monthlyRecurringRevenue * 3;
  const stageChart = useMemo(
    () =>
      STAGES.map((st) => ({
        stage: st,
        value: clients.filter((c) => c.stage === st).reduce((sum, c) => sum + c.monthlyValue, 0),
      })),
    [clients]
  );

  const handleAdd = async () => {
    if (!name.trim() || !company.trim()) return;
    const val = Math.max(0, Number(value) || 0);
    const ok = await onCreateClient({
      name: name.trim(),
      company: company.trim(),
      serviceType: service.trim() || 'Retainer',
      stage,
      monthlyValue: val,
      originalMonthlyValue: val,
      originalCurrencyCode: currencyCode,
      ...(clampHours(hours) > 0 ? { hoursIncluded: clampHours(hours) } : {}),
      nextAction: nextAction.trim(),
      nextActionDate: '',
    });
    if (!ok) return;
    setName('');
    setCompany('');
    setValue('');
    setHours('');
    setNextAction('');
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Business · Agency CRM"
        title="Client Pipeline"
        description={`Track active retainers, discovery leads, and MRR in ${currencyCode} with one-click stage progression.`}
        actions={
          onOpenAiEngine ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onOpenAiEngine(
                  'business_growth',
                  'Review my client pipeline, active retainers, and suggest concrete follow-ups for this week.'
                )
              }
            >
              <Sparkles className="w-3.5 h-3.5" />
              Client prep &amp; follow-ups
            </Button>
          ) : undefined
        }
      />

      <div data-tour="module-agency" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SpotlightCard
          className="p-6 forma-sanctuary-hero border-[var(--forma-cobalt-border)] shadow-[0_14px_36px_-22px_var(--forma-chart-cobalt-halo)]"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Monthly Recurring
          </p>
          <p
            className="mt-2 font-display text-4xl font-semibold tabular-nums"
            style={{ color: 'var(--forma-chart-cobalt)' }}
          >
            {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {metrics.activeRetainers} active · 90d: {formatCurrency(projectedQuarterlyRetainers, currencyCode)}
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Weighted Pipeline
          </p>
          <p
            className="mt-2 font-display text-4xl font-semibold tabular-nums"
            style={{ color: 'var(--forma-chart-emerald)' }}
          >
            {formatCurrency(metrics.pipelineValue, currencyCode)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {metrics.leadsCount} open{overdueFollowUps > 0 ? ` · ${overdueFollowUps} follow-up due` : ''}
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Total Clients
          </p>
          <p className="mt-2 font-display text-4xl font-semibold text-ink tabular-nums">
            <AnimatedCounter value={clients.length} />
          </p>
          <p className="mt-1 text-xs text-ink-secondary">Across 5 pipeline stages</p>
        </SpotlightCard>
      </div>

      <SpotlightCard className="p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company *" className="lg:col-span-2" />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contact name *" className="lg:col-span-2" />
          <Input value={service} onChange={(e) => setService(e.target.value)} placeholder="Service" className="lg:col-span-2" />
          <Input value={value} onChange={(e) => setValue(e.target.value)} type="number" min="0" placeholder={`Monthly (${currencyCode})`} className="lg:col-span-2" />
          <select value={stage} onChange={(e) => setStage(e.target.value as ClientStage)} className={cn(SELECT_CLS, 'lg:col-span-2')} aria-label="Stage">
            {STAGES.map((st) => (
              <option key={st} value={st} className="capitalize">{st}</option>
            ))}
          </select>
          <Button onClick={() => void handleAdd()} disabled={!name.trim() || !company.trim()} className="lg:col-span-2">
            <Plus className="w-3.5 h-3.5" />
            Add Client
          </Button>
        </div>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[14rem_1fr]">
          <Input value={hours} onChange={(e) => setHours(e.target.value)} type="number" min="0" step="0.5" placeholder="Retainer hours a month" aria-label="Retainer hours a month" className="text-xs" />
          <Input value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="Optional next action…" className="text-xs" />
        </div>
      </SpotlightCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SpotlightCard className="lg:col-span-7 divide-y divide-rule">
          {clients.length === 0 ? (
            <div className="p-6">
              <EmptyState title="Pipeline empty" description="Add leads or active retainer clients to track revenue." />
            </div>
          ) : (
            clients.map((cl) => {
              const sIdx = STAGES.indexOf(cl.stage);
              const prevStage = sIdx > 0 ? STAGES[sIdx - 1] : null;
              const nextStage = sIdx < STAGES.length - 1 ? STAGES[sIdx + 1] : null;
              return (
                <motion.div
                  key={cl.id}
                  layout
                  transition={TACTILE_SPRING}
                  className="p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase text-ink-muted">
                      {cl.serviceType} · {cl.name}
                    </p>
                    <p className="text-sm font-semibold text-ink">{cl.company}</p>
                    {cl.nextAction && <p className="text-xs text-ink-secondary mt-0.5">Next: {cl.nextAction}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span className="font-mono text-xs font-semibold text-ink tabular-nums pr-1">
                      {formatCurrency(cl.monthlyValue, currencyCode)}/mo
                    </span>
                    {prevStage && (
                      <button
                        type="button"
                        onClick={() => void onUpdateClient({ ...cl, stage: prevStage })}
                        aria-label={`Move ${cl.company} back to ${prevStage}`}
                        className="w-7 h-7 rounded-lg border border-rule bg-canvas flex items-center justify-center text-ink-secondary hover:text-ink cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                    )}
                    <select
                      value={cl.stage}
                      aria-label={`Stage for ${cl.company}`}
                      onChange={(e) => void onUpdateClient({ ...cl, stage: e.target.value as ClientStage })}
                      className="h-8 rounded-lg border border-rule bg-canvas px-2.5 text-[11px] text-ink capitalize"
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    {nextStage && (
                      <button
                        type="button"
                        onClick={() => void onUpdateClient({ ...cl, stage: nextStage })}
                        aria-label={`Advance ${cl.company} to ${nextStage}`}
                        className="w-7 h-7 rounded-lg border border-rule bg-canvas flex items-center justify-center text-ink-secondary hover:bg-accent hover:text-accent-ink hover:border-accent transition-colors cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-ink-muted hover:text-danger"
                      aria-label={`Delete ${cl.company}`}
                      onClick={() => setDeleteTarget({ id: cl.id, title: cl.company })}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  {(() => {
                    const r = getRetainerStatus(cl);
                    const tone = r.level === 'over' ? 'var(--forma-danger)' : r.level === 'near' ? '#D97706' : 'var(--forma-accent)';
                    if (r.level === 'untracked') {
                      return (
                        <label className="basis-full flex items-center gap-2 text-xs text-ink-muted">
                          Hours included a month
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            className="h-8 w-20 rounded-lg border border-rule bg-canvas px-2 text-ink"
                            onBlur={(e) => {
                              const n = clampHours(e.target.value);
                              if (n > 0) void onUpdateClient({ ...cl, hoursIncluded: n });
                            }}
                          />
                        </label>
                      );
                    }
                    return (
                      <div className="basis-full space-y-2">
                        <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (r.used / r.included) * 100)}%`, background: tone }} />
                        </div>
                        <Input
                          value={workNotes[cl.id] ?? ''}
                          onChange={(e) => setWorkNotes((n) => ({ ...n, [cl.id]: e.target.value }))}
                          maxLength={140}
                          placeholder="What did you do? Saved with the next entry"
                          aria-label={`Work note for ${cl.company}`}
                          className="text-xs"
                        />
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="mr-auto tabular-nums font-medium" style={r.level === 'ok' ? undefined : { color: tone }}>
                            {r.level === 'over' ? `${r.over} h over scope` : `${r.remaining} of ${r.included} h left this month`}
                          </span>
                          {[-0.5, 0.5, 1].map((h) => (
                            <Button key={h} variant="outline" size="sm" aria-label={`${h > 0 ? 'Log' : 'Remove'} ${Math.abs(h)} hours for ${cl.company}`} onClick={() =>
                              void onUpdateClient(logRetainerHours(cl, h, workNotes[cl.id])).then((ok) => {
                                if (ok) setWorkNotes((n) => ({ ...n, [cl.id]: '' }));
                              })
                            }>
                              {h > 0 ? '+' : '−'}{Math.abs(h)} h
                            </Button>
                          ))}
                          {r.level !== 'ok' && (
                            <Button
                              size="sm"
                              onClick={() => {
                                void navigator.clipboard?.writeText(buildScopeNote(cl)).then(() => setCopiedId(cl.id));
                              }}
                            >
                              {copiedId === cl.id ? 'Copied' : 'Copy client note'}
                            </Button>
                          )}
                          {r.over > approvedHours(cl) && (
                            <Button variant="outline" size="sm" onClick={() =>
                              void onUpdateClient(recordApproval(cl, workNotes[cl.id])).then((ok) => {
                                if (ok) setWorkNotes((n) => ({ ...n, [cl.id]: '' }));
                              })
                            }>
                              Client approved extra
                            </Button>
                          )}
                          {canUseStatements ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                void navigator.clipboard?.writeText(buildStatement(cl)).then(() => setCopiedId(`receipt:${cl.id}`));
                              }}
                            >
                              {copiedId === `receipt:${cl.id}` ? 'Receipt copied' : 'Copy scope receipt'}
                            </Button>
                          ) : (
                            <span className="text-ink-muted">Monthly scope receipts come with Pro</span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </motion.div>
              );
            })
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-5 p-6">
          <h2 className="font-display text-lg font-semibold text-ink mb-3">Value by Stage</h2>
          <div className="w-full h-[240px]">
            {clients.length === 0 ? (
              <div className="h-full rounded-2xl border border-dashed border-rule-strong bg-canvas flex flex-col items-center justify-center p-5 text-center">
                <p className="text-xs font-medium text-ink">Pipeline chart empty</p>
                <p className="mt-1 text-[11px] text-ink-muted max-w-[26ch]">
                  Add a lead or retainer above to inspect monthly value across stages.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageChart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--forma-rule)" />
                  <XAxis dataKey="stage" tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="value" fill="var(--forma-chart-1)" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </SpotlightCard>
      </div>

      <LoadMoreBar label="clients" loadedCount={clients.length} pageState={pageState} onLoadMore={onLoadMore} />

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title="Delete client?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Client Pipeline?` : ''}
        busy={deletingBusy}
        onConfirm={async () => {
          if (!deleteTarget || deletingBusy) return;
          setDeletingBusy(true);
          try {
            const ok = await onDeleteClient(deleteTarget.id);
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

// ======================== FINANCE VIEW ========================
export function FinanceView({
  entries,
  currencyCode,
  pageState,
  onLoadMore,
  onCreateEntry,
  onDeleteEntry,
}: {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  pageState: CollectionPageState;
  onLoadMore: () => void;
  onCreateEntry: (input: Omit<FinanceEntry, 'id' | 'ownerId'>) => Promise<boolean>;
  onDeleteEntry: (id: string) => Promise<boolean>;
}) {
  const todayIso = toLocalIsoDate();
  const monthPrefix = todayIso.slice(0, 7);

  const [tab, setTab] = useState<'all' | FinanceEntryType>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [entryType, setEntryType] = useState<FinanceEntryType>('transaction');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('General');
  const [cadence, setCadence] = useState<'' | 'monthly' | 'yearly'>('monthly');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const summary = useMemo(() => calculateFinanceSummary(entries, monthPrefix), [entries, monthPrefix]);
  const monthlyNet = summary.monthlyIncome - summary.monthlyExpense;
  const cashflowSeries = useMemo(
    () => calculateMonthlyCashflowSeries(entries, todayIso, 6),
    [entries, todayIso]
  );
  const savingsRate =
    summary.monthlyIncome > 0
      ? Math.round((monthlyNet / summary.monthlyIncome) * 100)
      : 0;

  const categories = useMemo(
    () => Array.from(new Set(entries.map((e) => e.category).filter(Boolean))).sort(),
    [entries]
  );

  const visible = useMemo(
    () =>
      entries
        .filter((e) => (tab === 'all' ? true : e.entryType === tab))
        .filter((e) => (catFilter === 'all' ? true : e.category === catFilter)),
    [entries, tab, catFilter]
  );

  const handleAdd = async () => {
    const val = Number(amount);
    if (!title.trim() || !Number.isFinite(val)) return;
    const ok = await onCreateEntry({
      entryType,
      title: title.trim(),
      amount: val,
      originalAmount: val,
      originalCurrencyCode: currencyCode,
      txType: entryType === 'account' ? 'balance' : entryType === 'subscription' ? 'expense' : txType,
      category: category.trim() || 'General',
      accountName: 'Main',
      date: todayIso,
      cadence: entryType === 'subscription' ? cadence || 'monthly' : '',
    });
    if (!ok) return;
    setTitle('');
    setAmount('');
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Optional Module · Finance"
        title="Ledger & Cashflow"
        description={`Accounts, monthly savings rate, 6-month cashflow trend, and recurring subscriptions in ${currencyCode}.`}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SpotlightCard
          className="p-4 sm:p-5 min-w-0 forma-sanctuary-hero border-[var(--forma-cobalt-border)] shadow-[0_14px_36px_-22px_var(--forma-chart-cobalt-halo)]"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Total Balance
          </p>
          <p
            className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tabular-nums truncate"
            style={{ color: 'var(--forma-chart-cobalt)' }}
          >
            {formatCurrency(summary.totalBalance, currencyCode)}
          </p>
          <p className="text-[11px] text-ink-secondary mt-0.5 tabular-nums">
            Savings rate: {savingsRate}%
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-4 sm:p-5 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Net This Month
          </p>
          <p
            className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tabular-nums truncate"
            style={{
              color:
                monthlyNet >= 0 ? 'var(--forma-chart-emerald)' : 'var(--forma-chart-rose)',
            }}
          >
            {monthlyNet >= 0 ? '+' : ''}
            {formatCurrency(monthlyNet, currencyCode)}
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
            In: {formatCurrency(summary.monthlyIncome, currencyCode)}
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-4 sm:p-5 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Month Expense
          </p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold text-ink tabular-nums truncate">
            {formatCurrency(summary.monthlyExpense, currencyCode)}
          </p>
        </SpotlightCard>
        <SpotlightCard className="p-4 sm:p-5 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Recurring / mo
          </p>
          <p className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold text-ink tabular-nums truncate">
            {formatCurrency(summary.monthlySubscriptions, currencyCode)}
          </p>
        </SpotlightCard>
      </div>

      {/* 6-Month Cashflow Bar Chart */}
      <div data-tour="module-finance">
      <SpotlightCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">6-Month Cashflow</h2>
            <p className="text-xs text-ink-muted">Income vs expenses across the last six months.</p>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-ink-muted shrink-0">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-accent inline-block" /> Income</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-ink-muted/60 inline-block" /> Expense</span>
          </div>
        </div>
        <div className="w-full h-[195px]">
          {cashflowSeries.every((m) => m.income === 0 && m.expense === 0) ? (
            <div className="h-full rounded-2xl border border-dashed border-rule-strong bg-canvas flex flex-col items-center justify-center p-5 text-center">
              <p className="text-xs font-medium text-ink">No cashflow activity logged yet</p>
              <p className="mt-1 text-[11px] text-ink-muted max-w-[34ch]">
                Log your first income, expense, or recurring subscription below to populate the 6-month trend.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflowSeries}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--forma-rule)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis width={44} tick={{ fontSize: 10, fill: 'var(--forma-ink-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="income" fill="var(--forma-chart-1)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" fill="var(--forma-chart-3)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </SpotlightCard>
      </div>

      <SpotlightCard className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
              className={cn(SELECT_CLS, 'w-full sm:w-auto sm:min-w-[132px]', entryType === 'account' && 'col-span-2 sm:col-span-1')}
              aria-label="Entry type"
            >
              <option value="transaction">Transaction</option>
              <option value="account">Account</option>
              <option value="subscription">Subscription</option>
            </select>
            {entryType === 'transaction' && (
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                className={cn(SELECT_CLS, 'w-full sm:w-auto sm:min-w-[110px]')}
                aria-label="Transaction flow"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            )}
            {entryType === 'subscription' && (
              <select
                value={cadence}
                onChange={(e) => setCadence(e.target.value as '' | 'monthly' | 'yearly')}
                className={cn(SELECT_CLS, 'w-full sm:w-auto sm:min-w-[110px]')}
                aria-label="Billing cadence"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            )}
          </div>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Description *" className="flex-1 min-w-0" />
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" step="0.01" placeholder={`Amount (${currencyCode})`} className="w-full sm:w-32" />
            <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="w-full sm:w-28" />
            <Button onClick={() => void handleAdd()} disabled={!title.trim() || !amount} className="col-span-2 sm:col-span-1 px-5 shrink-0 h-11 sm:h-10 justify-center">
              <Plus className="w-3.5 h-3.5" />
              Log
            </Button>
          </div>
        </div>
      </SpotlightCard>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SlidingPillTabs
          layoutId="forma-finance-tab-pill"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'all', label: 'All Entries' },
            { id: 'account', label: 'Accounts' },
            { id: 'transaction', label: 'Transactions' },
            { id: 'subscription', label: 'Subscriptions' },
          ]}
        />
        {categories.length > 0 && (
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-9 rounded-xl border border-rule bg-surface px-3.5 text-xs text-ink"
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SpotlightCard className="lg:col-span-7 divide-y divide-rule">
          {visible.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No finance entries" description="Log accounts, transactions, or recurring subscriptions above." />
            </div>
          ) : (
            visible.map((e) => (
              <motion.div
                key={e.id}
                layout
                transition={TACTILE_SPRING}
                className="p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">
                    {e.entryType} · {e.category} {e.date ? `· ${e.date}` : ''} {e.cadence ? `· ${e.cadence}` : ''}
                  </p>
                  <p className="text-sm font-medium text-ink truncate">{e.title}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      'font-mono text-xs font-semibold tabular-nums',
                      e.txType === 'expense' ? 'text-danger' : 'text-ink'
                    )}
                  >
                    {e.txType === 'expense' ? '-' : e.txType === 'income' ? '+' : ''}
                    {formatCurrency(Math.abs(e.amount), currencyCode)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-ink-muted hover:text-danger"
                    aria-label={`Delete ${e.title}`}
                    onClick={() => setDeleteTarget({ id: e.id, title: e.title })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </motion.div>
            ))
          )}
        </SpotlightCard>

        <SpotlightCard className="lg:col-span-5 p-6">
          <h2 className="font-display text-lg font-semibold text-ink mb-3">Monthly Expense Mix</h2>
          {summary.expenseByCategory.length === 0 ? (
            <p className="text-xs text-ink-muted py-10 text-center">Log monthly expenses to visualize category share.</p>
          ) : (
            <div className="w-full h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summary.expenseByCategory}
                    dataKey="amount"
                    nameKey="category"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {summary.expenseByCategory.map((item, idx) => (
                      <Cell key={item.category} fill={CHART_FILLS[idx % CHART_FILLS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-3 space-y-1.5">
            {summary.expenseByCategory.map((c) => (
              <div key={c.category} className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">{c.category}</span>
                <span className="font-mono text-ink tabular-nums">
                  {formatCurrency(c.amount, currencyCode)} ({c.percent}%)
                </span>
              </div>
            ))}
          </div>
        </SpotlightCard>
      </div>

      <LoadMoreBar label="finance entries" loadedCount={entries.length} pageState={pageState} onLoadMore={onLoadMore} />

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title="Delete finance entry?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Ledger?` : ''}
        busy={deletingBusy}
        onConfirm={async () => {
          if (!deleteTarget || deletingBusy) return;
          setDeletingBusy(true);
          try {
            const ok = await onDeleteEntry(deleteTarget.id);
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
