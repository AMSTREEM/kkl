import type {
  AiProposedAction,
  CapabilityId,
  EnvironmentConfig,
  PrimaryDestination,
  WorkspaceView,
} from '../types/os';
import { isCapabilityEnabled } from '../core/environment';
import {
  calculateWeeklyTrainingAdherence,
  formatSessionLabel,
  getScheduledSessionForDate,
  readGymState,
} from '../core/gymTraining';
import { buildLifeProfileAiContext } from '../core/lifeProfile';
import { addDaysIso, toLocalIsoDate } from '../core/osEngine';
import type { useOrynWorkspace } from '../hooks/useOrynWorkspace';
import type { ToastItem } from '../components/ToastHost';
import type { AiActionExecutionResult } from '../components/os/FormaAiDrawer';
import type { ApplyEnvironmentPatch } from '../components/os/EnvironmentArchitectDialog';

export type WorkspaceApi = ReturnType<typeof useOrynWorkspace>;

export interface ExecuteAiActionDeps {
  os: WorkspaceApi;
  getEnvironmentConfig: () => EnvironmentConfig;
  persistEnvironmentPatch: (patch: ApplyEnvironmentPatch) => Promise<boolean>;
  handleSelectView: (view: WorkspaceView) => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  recordAudit: (
    label: string,
    destination: PrimaryDestination,
    risk: 'low' | 'consequential',
    status: 'done' | 'failed',
    error?: string,
    undo?: () => Promise<boolean>
  ) => void;
  closeAiPanel: () => void;
}

const ALL_OPTIONAL_CAPABILITIES: CapabilityId[] = [
  'habits',
  'health',
  'contacts',
  'academics',
  'agency',
  'finance',
];

export async function executeAiAction(
  action: AiProposedAction,
  deps: ExecuteAiActionDeps
): Promise<AiActionExecutionResult> {
  const {
    os,
    getEnvironmentConfig,
    persistEnvironmentPatch,
    handleSelectView,
    pushToast,
    recordAudit,
    closeAiPanel,
  } = deps;

  const dest: PrimaryDestination = action.destination || 'overview';
  const risk: 'low' | 'consequential' = action.risk === 'consequential' ? 'consequential' : 'low';
  const finish = (
    label: string,
    ok: boolean,
    error?: string,
    undo?: () => Promise<boolean>
  ): AiActionExecutionResult => {
    recordAudit(label, dest, risk, ok ? 'done' : 'failed', error, ok ? undo : undefined);
    return { ok, error, undo: ok ? undo : undefined };
  };

  switch (action.type) {
    case 'create_task': {
      const ok = await os.createTask({
        title: action.title,
        domain: 'life',
        status: 'todo',
        priority: action.priority || 'normal',
        dueDate: action.dueDate || toLocalIsoDate(),
        dueTime: action.dueTime || '',
        areaId: 'personal_dev',
        projectId: action.projectId || '',
        isExam: false,
        notes: action.notes || '',
      });
      return finish(`Added task: ${action.title}`, ok, ok ? undefined : 'Failed to save task.');
    }
    case 'complete_task': {
      const target = os.tasks.find((t) => t.id === action.taskId);
      if (!target) return finish(`Complete task: ${action.title}`, false, 'Task not found in current workspace.');
      const prevStatus = target.status;
      const ok = await os.setTaskStatus(target.id, 'done');
      return finish(
        `Completed task: ${target.title}`,
        ok,
        ok ? undefined : 'Failed to update task.',
        async () => os.setTaskStatus(target.id, prevStatus)
      );
    }
    case 'update_task': {
      const target = os.tasks.find((t) => t.id === action.taskId);
      if (!target) return finish(`Update task: ${action.title}`, false, 'Task not found in current workspace.');
      const ok = await os.updateTask({
        ...target,
        status: action.status ?? target.status,
        priority: action.priority ?? target.priority,
        dueDate: action.dueDate ?? target.dueDate,
        projectId: action.projectId ?? target.projectId,
      });
      return finish(
        `Updated task: ${target.title}`,
        ok,
        ok ? undefined : 'Failed to update task.',
        async () => os.updateTask(target)
      );
    }
    case 'delete_task': {
      const target = os.tasks.find((t) => t.id === action.taskId);
      if (!target) return finish(`Delete task: ${action.title}`, false, 'Task not found in current workspace.');
      const ok = await os.deleteTask(target.id);
      return finish(`Deleted task: ${target.title}`, ok, ok ? undefined : 'Failed to delete task.');
    }
    case 'create_event': {
      const ok = await os.createEvent({
        title: action.title,
        notes: action.notes || '',
        kind: action.kind || 'event',
        domain: 'life',
        date: action.date,
        allDay: action.allDay ?? !action.startTime,
        startTime: action.startTime || '',
        endTime: action.endTime || '',
      });
      return finish(`Scheduled event: ${action.title}`, ok, ok ? undefined : 'Failed to schedule event.');
    }
    case 'create_inbox': {
      const res = await os.createVaultEntry({
        kind: 'inbox',
        title: action.title,
        body: action.body || '',
        topic: 'Inbox',
        areaId: 'knowledge',
        favorite: false,
        status: 'to_review',
        createdDate: toLocalIsoDate(),
      });
      return finish(
        `Captured to Inbox: ${action.title}`,
        res.ok,
        res.ok ? undefined : 'Failed to save inbox capture.',
        async () => os.deleteVaultEntry(res.entry.id)
      );
    }
    case 'create_note': {
      const res = await os.createVaultEntry({
        kind: 'note',
        title: action.title,
        body: action.body || `# ${action.title}\n\n`,
        topic: action.topic || 'General',
        areaId: 'knowledge',
        favorite: false,
        status: 'active',
        createdDate: toLocalIsoDate(),
      });
      return finish(
        `Created note: ${action.title}`,
        res.ok,
        res.ok ? undefined : 'Failed to save note.',
        async () => os.deleteVaultEntry(res.entry.id)
      );
    }
    case 'update_note': {
      const target = os.vault.find((v) => v.id === action.noteId);
      if (!target) return finish(`Append note: ${action.title}`, false, 'Note not found in current workspace.');
      const ok = await os.updateVaultEntry(
        { ...target, body: `${target.body}\n\n${action.appendBody}`.trim() },
        false
      );
      return finish(
        `Updated note: ${target.title}`,
        ok,
        ok ? undefined : 'Failed to update note.',
        async () => os.updateVaultEntry(target, false)
      );
    }
    case 'delete_note': {
      const target = os.vault.find((v) => v.id === action.noteId);
      if (!target) return finish(`Delete note: ${action.title}`, false, 'Note not found in current workspace.');
      const ok = await os.deleteVaultEntry(target.id);
      return finish(`Deleted note: ${target.title}`, ok, ok ? undefined : 'Failed to delete note.');
    }
    case 'create_draft': {
      const res = await os.createVaultEntry({
        kind: 'note',
        title: action.title,
        body: action.body || `# ${action.title}\n\n`,
        topic: action.topic || 'Draft',
        areaId: 'knowledge',
        favorite: false,
        status: 'active',
        createdDate: toLocalIsoDate(),
      });
      return finish(
        `Started draft: ${action.title}`,
        res.ok,
        res.ok ? undefined : 'Failed to create draft.',
        async () => os.deleteVaultEntry(res.entry.id)
      );
    }
    case 'create_project': {
      const ok = await os.createProject({
        kind: action.kind || 'project',
        title: action.title,
        purpose: action.purpose || '',
        domain: 'life',
        areaId: 'personal_dev',
        quarter: 'Q1',
        status: 'in_progress',
        actionSteps: action.actionSteps || [],
        dueDate: action.dueDate || '',
      });
      return finish(`Created project: ${action.title}`, ok, ok ? undefined : 'Failed to create project.');
    }
    case 'update_project_status': {
      const target = os.projects.find((p) => p.id === action.projectId);
      if (!target) return finish(`Update project: ${action.title}`, false, 'Project not found.');
      const ok = await os.updateProject({ ...target, status: action.status });
      return finish(
        `Updated project status: ${target.title}`,
        ok,
        ok ? undefined : 'Failed to update project.',
        async () => os.updateProject(target)
      );
    }
    case 'create_habit': {
      const ok = await os.createHabit({
        title: action.title,
        category: action.category || 'Daily',
        polarity: 'good',
        targetDaysPerMonth: 20,
        completedDates: [],
        missedDates: [],
        trackingStartDate: toLocalIsoDate(),
        cue: action.cue || '',
      });
      return finish(`Tracked habit: ${action.title}`, ok, ok ? undefined : 'Failed to save habit.');
    }
    case 'toggle_habit_today': {
      const target = os.habits.find((h) => h.id === action.habitId);
      if (!target) return finish(`Toggle habit: ${action.title}`, false, 'Habit not found.');
      const todayIso = toLocalIsoDate();
      const ok = await os.cycleHabitDate(target.id, todayIso, 'toggle');
      return finish(
        `Toggled habit today: ${target.title}`,
        ok,
        ok ? undefined : 'Failed to update habit.',
        async () => os.cycleHabitDate(target.id, todayIso, 'toggle')
      );
    }
    case 'delete_habit': {
      const target = os.habits.find((h) => h.id === action.habitId);
      if (!target) return finish(`Delete habit: ${action.title}`, false, 'Habit not found.');
      const ok = await os.deleteHabit(target.id);
      return finish(`Deleted habit: ${target.title}`, ok, ok ? undefined : 'Failed to delete habit.');
    }
    case 'create_course': {
      if (!isCapabilityEnabled(getEnvironmentConfig(), 'academics')) {
        return finish(`Add course: ${action.code}`, false, 'Enable Academics first.');
      }
      const scale = os.profile.gpaScale;
      const ok = await os.createCourse({
        code: action.code,
        name: action.name,
        instructor: '',
        schedule: '',
        credits: action.credits ?? 3,
        gradePoints: scale === '4.0' ? 4.0 : 1.25,
        letterGrade: 'In progress',
        semester: action.semester || 'Current',
      });
      return finish(`Added course: ${action.code}`, ok, ok ? undefined : 'Failed to add course.');
    }
    case 'create_client': {
      if (!isCapabilityEnabled(getEnvironmentConfig(), 'agency')) {
        return finish(`Add client: ${action.company}`, false, 'Enable Client Pipeline first.');
      }
      const val = action.monthlyValue ?? 0;
      const ok = await os.createClient({
        name: action.name,
        company: action.company,
        serviceType: action.serviceType || 'Retainer',
        stage: action.stage || 'lead',
        monthlyValue: val,
        originalMonthlyValue: val,
        originalCurrencyCode: os.profile.currencyCode,
        nextAction: '',
        nextActionDate: '',
      });
      return finish(`Added client: ${action.company}`, ok, ok ? undefined : 'Failed to add client.');
    }
    case 'create_finance_entry': {
      if (!isCapabilityEnabled(getEnvironmentConfig(), 'finance')) {
        return finish(`Log finance entry: ${action.title}`, false, 'Enable Personal Finance first.');
      }
      const ok = await os.createFinanceEntry({
        entryType: 'transaction',
        title: action.title,
        amount: action.amount,
        originalAmount: action.amount,
        originalCurrencyCode: os.profile.currencyCode,
        txType: action.txType,
        category: action.category || 'General',
        accountName: 'Primary',
        date: toLocalIsoDate(),
      });
      return finish(`Logged ${action.txType}: ${action.title}`, ok, ok ? undefined : 'Failed to save finance entry.');
    }
    case 'update_environment': {
      const prevCfg = getEnvironmentConfig();
      const ok = await persistEnvironmentPatch({
        enableCapabilities: action.enableCapabilities,
        disableCapabilities: action.disableCapabilities,
        overviewSections: action.overviewSections,
        defaultDestination: action.defaultDestination,
        pace: action.pace,
        summary: action.summary,
      });
      if (ok) pushToast('Personal environment updated.', 'positive');
      return finish(
        `Updated environment: ${action.summary}`,
        ok,
        ok ? undefined : 'Failed to save environment settings.',
        async () =>
          persistEnvironmentPatch({
            enableCapabilities: prevCfg.enabledCapabilities,
            disableCapabilities: ALL_OPTIONAL_CAPABILITIES.filter(
              (c) => !prevCfg.enabledCapabilities.includes(c)
            ),
            overviewSections: prevCfg.overviewSections,
            defaultDestination: prevCfg.defaultDestination,
            pace: prevCfg.pace,
          })
      );
    }
    case 'navigate':
      handleSelectView(action.view);
      closeAiPanel();
      return finish(`Opened ${action.label || action.view}`, true);
  }
}

export function buildAiContextSummary(
  os: WorkspaceApi,
  environmentConfig: EnvironmentConfig,
  inboxCount: number
): string {
  const todayIso = toLocalIsoDate();
  const caps = environmentConfig.enabledCapabilities;
  const openTasksAll = os.tasks.filter((t) => t.status !== 'done');
  const completedTasksAll = os.tasks.filter((t) => t.status === 'done');
  const overdueTasks = openTasksAll.filter((t) => Boolean(t.dueDate) && t.dueDate < todayIso);
  const dueTodayTasks = openTasksAll.filter((t) => t.dueDate === todayIso);
  const openTasks = openTasksAll.slice(0, 12);
  const upcomingEvents = os.events
    .filter((e) => e.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
    .slice(0, 8);
  const activeProjsAll = os.projects.filter((p) => p.status !== 'completed');
  const activeProjs = activeProjsAll.slice(0, 6);
  const recentNotes = os.vault
    .filter((v) => v.kind !== 'contact' && v.kind !== 'health')
    .slice(0, 6);
  const inboxItems = os.vault.filter((v) => v.kind === 'inbox' && v.status === 'to_review').slice(0, 5);
  const crmContacts = os.vault.filter((v) => v.kind === 'contact');
  const dueContacts = crmContacts.filter(
    (c) => Boolean(c.contactFollowUpDate) && c.contactFollowUpDate! <= todayIso
  );

  const profileContext = buildLifeProfileAiContext(environmentConfig.userLifeProfile);

  const lines = [
    `Local today date: ${todayIso}`,
    `Currency: ${os.profile.currencyCode} · GPA scale: ${os.profile.gpaScale}`,
    profileContext ? `Personal profile:\n${profileContext}` : '',
    `Enabled capabilities: ${caps.join(', ') || 'none'}`,
    `Overview sections order: ${environmentConfig.overviewSections.join(', ')}`,
    `Task velocity: ${openTasksAll.length} open (${dueTodayTasks.length} due today, ${overdueTasks.length} overdue) · ${completedTasksAll.length} completed overall`,
    `Recently completed tasks: ${
      completedTasksAll
        .slice(0, 4)
        .map((t) => `"${t.title}"`)
        .join('; ') || 'none'
    }`,
    `Open tasks (${openTasksAll.length}): ${
      openTasks
        .map(
          (t) =>
            `[${t.id}] "${t.title}" (${t.priority}${t.dueDate ? `, due ${t.dueDate}${t.dueTime ? ` ${t.dueTime}` : ''}` : ''}${t.projectId ? `, project:${t.projectId}` : ''})`
        )
        .join('; ') || 'none'
    }`,
    `Upcoming calendar events (${upcomingEvents.length}): ${
      upcomingEvents
        .map(
          (e) =>
            `"${e.title}" (${e.date}${e.allDay ? ', all-day' : e.startTime ? ` ${e.startTime}${e.endTime ? `-${e.endTime}` : ''}` : ''})`
        )
        .join('; ') || 'none'
    }`,
    `Active projects (${activeProjsAll.length}): ${
      activeProjs
        .map((p) => {
          const nextSteps = (p.actionSteps || []).slice(0, 2).join(' -> ');
          return `[${p.id}] "${p.title}" (${p.status}${p.dueDate ? `, due ${p.dueDate}` : ''}, steps:${p.actionSteps?.length ?? 0}${nextSteps ? `, next: ${nextSteps}` : ''})`;
        })
        .join('; ') || 'none'
    }`,
    `Inbox waiting (${inboxCount}): ${inboxItems.map((i) => `"${i.title}"`).join('; ') || 'none'}`,
    `Recent notes (${recentNotes.length}): ${
      recentNotes
        .map((n) => {
          const excerpt = n.body.replace(/\s+/g, ' ').trim().slice(0, 90);
          return `[${n.id}] "${n.title}" (${n.topic || 'General'}${excerpt ? `: ${excerpt}` : ''})`;
        })
        .join('; ') || 'none'
    }`,
  ].filter(Boolean);

  if (caps.includes('contacts') || crmContacts.length > 0) {
    lines.push(
      `Personal CRM contacts (${crmContacts.length}, ${dueContacts.length} due): ${
        crmContacts
          .slice(0, 6)
          .map(
            (c) =>
              `"${c.title}"${c.contactOrganization ? ` (${c.contactOrganization})` : ''}${c.contactFollowUpDate ? ` follow-up:${c.contactFollowUpDate}` : ''}`
          )
          .join('; ') || 'none'
      }`
    );
  }
  if (caps.includes('habits')) {
    const last7Isos = Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, -i));
    lines.push(
      `Habits (${os.habits.length}): ${
        os.habits
          .slice(0, 8)
          .map((h) => {
            const doneSet = new Set(h.completedDates || []);
            const count7d = last7Isos.filter((iso) => doneSet.has(iso)).length;
            return `[${h.id}] "${h.title}" (${doneSet.has(todayIso) ? 'done today' : 'open today'}, ${count7d}/7d)`;
          })
          .join('; ') || 'none'
      }`
    );
  }
  if (caps.includes('health')) {
    const owner = os.profile.ownerId || 'preview';
    const gym = readGymState(owner);
    const todaySplit = getScheduledSessionForDate(gym, todayIso);
    const todayLog = gym.logs[todayIso];
    const adherence = calculateWeeklyTrainingAdherence(gym, todayIso);
    lines.push(
      `Gym today: ${formatSessionLabel(todaySplit)} (${todayLog?.status || 'planned'}) · 7d adherence ${adherence.completed}/${adherence.scheduled}`
    );
  }
  if (caps.includes('academics')) {
    lines.push(
      `Courses (${os.courses.length}): ${os.courses.slice(0, 6).map((c) => `${c.code} ${c.name}`).join('; ') || 'none'}`
    );
  }
  if (caps.includes('agency')) {
    lines.push(
      `Clients (${os.clients.length}): ${
        os.clients
          .slice(0, 6)
          .map(
            (c) =>
              `${c.name} @ ${c.company} (${c.stage}, ${c.monthlyValue}${c.nextAction ? `, next: ${c.nextAction}${c.nextActionDate ? ` @ ${c.nextActionDate}` : ''}` : ''})`
          )
          .join('; ') || 'none'
      }`
    );
  }
  if (caps.includes('finance')) {
    lines.push(`Finance entries count: ${os.finance.length}`);
  }
  return lines.join('\n').slice(0, 4600);
}
