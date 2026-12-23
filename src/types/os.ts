export type ThemeMode = 'light' | 'dark' | 'system';
export type EditorFontPreference = 'serif' | 'sans';
export type ReadingWidthPreference = 'narrow' | 'standard' | 'wide';
export type GpaScale = '4.0' | '5.0_ph';

export type CurrencyCode =
  | 'USD'
  | 'NGN'
  | 'GBP'
  | 'EUR'
  | 'CAD'
  | 'GHS'
  | 'KES'
  | 'ZAR'
  | 'INR'
  | 'JPY';

export type OptionalModuleId = 'academics' | 'agency' | 'finance';

export type CapabilityId = 'habits' | 'health' | 'contacts' | 'academics' | 'agency' | 'finance';

export type PrimaryDestination = 'overview' | 'organise' | 'knowledge' | 'create' | 'growth';

export type OverviewSectionId =
  | 'today'
  | 'focus'
  | 'priorities'
  | 'upcoming'
  | 'habits'
  | 'projects'
  | 'lifeBalance'
  | 'scratchpad';

export type WorkspaceView =
  | 'command'
  | 'inbox'
  | 'projects'
  | 'tasks'
  | 'calendar'
  | 'habits'
  | 'health'
  | 'contacts'
  | 'student'
  | 'agency'
  | 'finance'
  | 'vault'
  | 'create'
  | 'reset'
  | 'settings';

export type FeedbackTone = 'gentle' | 'direct' | 'quiet';

export interface EnvironmentConfig {
  version: 1;
  enabledCapabilities: CapabilityId[];
  overviewSections: OverviewSectionId[];
  defaultDestination: PrimaryDestination;
  pace: 'simple' | 'full';
  feedbackTone?: FeedbackTone;
  architectCompleted: boolean;
  architectSkipped?: boolean;
  architectSummary?: string;
  understandingSummary?: string;
  suggestedWorkflows?: string[];
  syncPending?: boolean;
  updatedAt: string;
}

export type LandingChapterId =
  | 'hero'
  | 'convergence'
  | 'philosophy'
  | 'system'
  | 'adapt'
  | 'journey'
  | 'invitation';

export interface LandingChapterMeta {
  id: LandingChapterId;
  index: string;
  label: string;
  mood: string;
}

export type AiActionRisk = 'low' | 'consequential';

export type AiProposedAction = (
  | {
      type: 'create_task';
      title: string;
      priority?: TaskPriority;
      dueDate?: string;
      dueTime?: string;
      projectId?: string;
      notes?: string;
    }
  | {
      type: 'complete_task';
      taskId: string;
      title: string;
    }
  | {
      type: 'update_task';
      taskId: string;
      title: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      dueDate?: string;
      projectId?: string;
    }
  | {
      type: 'delete_task';
      taskId: string;
      title: string;
    }
  | {
      type: 'create_event';
      title: string;
      date: string;
      startTime?: string;
      endTime?: string;
      allDay?: boolean;
      kind?: CalendarEventKind;
      notes?: string;
    }
  | {
      type: 'create_inbox';
      title: string;
      body?: string;
    }
  | {
      type: 'create_note';
      title: string;
      body?: string;
      topic?: string;
    }
  | {
      type: 'update_note';
      noteId: string;
      title: string;
      appendBody: string;
    }
  | {
      type: 'delete_note';
      noteId: string;
      title: string;
    }
  | {
      type: 'create_draft';
      title: string;
      body?: string;
      topic?: string;
    }
  | {
      type: 'create_project';
      title: string;
      purpose?: string;
      kind?: ProjectKind;
      dueDate?: string;
      actionSteps?: string[];
    }
  | {
      type: 'update_project_status';
      projectId: string;
      title: string;
      status: ProjectStatus;
    }
  | {
      type: 'create_habit';
      title: string;
      cue?: string;
      category?: string;
    }
  | {
      type: 'toggle_habit_today';
      habitId: string;
      title: string;
    }
  | {
      type: 'delete_habit';
      habitId: string;
      title: string;
    }
  | {
      type: 'create_course';
      code: string;
      name: string;
      credits?: number;
      semester?: string;
    }
  | {
      type: 'create_client';
      name: string;
      company: string;
      serviceType?: string;
      stage?: ClientStage;
      monthlyValue?: number;
    }
  | {
      type: 'create_finance_entry';
      title: string;
      amount: number;
      txType: FinanceTxType;
      category?: string;
    }
  | {
      type: 'update_environment';
      summary: string;
      enableCapabilities?: CapabilityId[];
      disableCapabilities?: CapabilityId[];
      overviewSections?: OverviewSectionId[];
      defaultDestination?: PrimaryDestination;
      pace?: 'simple' | 'full';
    }
  | {
      type: 'navigate';
      view: WorkspaceView;
      label?: string;
    }
) & {
  id?: string;
  risk?: AiActionRisk;
  destination?: PrimaryDestination;
  description?: string;
};

export interface AiAuditEntry {
  id: string;
  label: string;
  destination: PrimaryDestination;
  risk: AiActionRisk;
  status: 'done' | 'failed' | 'undone';
  timestamp: string;
  error?: string;
  canUndo?: boolean;
}

export interface AiDiscoveryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiDiscoveryResponse {
  reply: string;
  stageHint: 'continue' | 'ready';
  quickReplies: string[];
  understandingSummary: string;
  extractedProfile: {
    everydayLife?: string;
    goals?: string;
    responsibilities?: string;
    improveAreas?: string;
    struggles?: string;
    helpWith?: string;
  };
}

export interface AiEnvironmentProposal {
  summary: string;
  understandingSummary?: string;
  recommendedCapabilities: CapabilityId[];
  recommendedOverviewSections: OverviewSectionId[];
  defaultDestination?: PrimaryDestination;
  pace: 'simple' | 'full';
  reasoning: Array<{ capability: CapabilityId; reason: string }>;
  hiddenReasons?: Array<{ capability: CapabilityId; reason: string }>;
  workflows?: string[];
  suggestedFirstCapture?: string;
}

export type DomainType = 'life' | 'student' | 'agency';
export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'now' | 'high' | 'normal' | 'quick';

export interface TaskItem {
  id: string;
  ownerId: string;
  title: string;
  domain: DomainType;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string; // YYYY-MM-DD or ''
  dueTime?: string; // HH:MM or ''
  areaId: string;
  projectId?: string;
  courseId?: string;
  clientId?: string;
  isExam: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type HabitPolarity = 'good' | 'bad';

export interface HabitItem {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  polarity: HabitPolarity;
  targetDaysPerMonth: number;
  completedDates: string[]; // YYYY-MM-DD[]
  scheduleDays?: number[]; // 0=Sun..6=Sat
  trackingStartDate?: string; // YYYY-MM-DD
  missedDates?: string[]; // YYYY-MM-DD[]
  cue?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ProjectKind = 'project' | 'goal' | 'milestone';
export type ProjectQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4' | '2027';
export type ProjectStatus = 'not_started' | 'in_progress' | 'on_hold' | 'completed';

export interface ProjectOrGoal {
  id: string;
  ownerId: string;
  kind: ProjectKind;
  title: string;
  purpose?: string;
  successCriteria?: string;
  domain: DomainType;
  areaId: string;
  quarter: ProjectQuarter;
  status: ProjectStatus;
  actionSteps: string[];
  actionStepIds?: string[];
  completedActionStepIds?: string[];
  dueDate: string; // YYYY-MM-DD or ''
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentCourse {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  instructor: string;
  schedule: string;
  credits: number;
  gradePoints: number;
  letterGrade: string;
  semester: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ClientStage = 'lead' | 'discovery' | 'proposal' | 'active' | 'completed';

export interface AgencyClient {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  serviceType: string;
  stage: ClientStage;
  monthlyValue: number;
  originalMonthlyValue?: number;
  originalCurrencyCode?: CurrencyCode;
  nextAction: string;
  nextActionDate: string; // YYYY-MM-DD or ''
  createdAt?: string;
  updatedAt?: string;
}

export type FinanceEntryType = 'account' | 'transaction' | 'subscription';
export type FinanceTxType = 'income' | 'expense' | 'balance';

export interface FinanceEntry {
  id: string;
  ownerId: string;
  entryType: FinanceEntryType;
  title: string;
  amount: number;
  originalAmount?: number;
  originalCurrencyCode?: CurrencyCode;
  txType: FinanceTxType;
  category: string;
  accountName: string;
  date: string; // YYYY-MM-DD or ''
  cadence?: '' | 'monthly' | 'yearly';
  createdAt?: string;
  updatedAt?: string;
}

export type VaultKind =
  | 'inbox'
  | 'note'
  | 'resource'
  | 'idea'
  | 'book'
  | 'journal'
  | 'health'
  | 'contact';

export type VaultStatus = 'to_review' | 'active' | 'archived';

export interface VaultEntry {
  id: string;
  ownerId: string;
  kind: VaultKind;
  title: string;
  body: string;
  topic: string;
  url?: string;
  areaId: string;
  favorite: boolean;
  status: VaultStatus;
  createdDate: string; // YYYY-MM-DD
  contactEmail?: string;
  contactPhone?: string;
  contactOrganization?: string;
  contactRole?: string;
  contactLastContacted?: string;
  contactFollowUpDate?: string;
  contactTags?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export type CalendarEventKind = 'event' | 'study' | 'deadline' | 'review';

export interface OsCalendarEvent {
  id: string;
  ownerId: string;
  title: string;
  notes: string;
  kind: CalendarEventKind;
  domain: DomainType;
  date: string; // YYYY-MM-DD
  allDay: boolean;
  startTime: string; // HH:MM or ''
  endTime: string; // HH:MM or ''
  projectId?: string;
  courseId?: string;
  clientId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LifeArea {
  id: string;
  name: string;
  domain: DomainType;
  description: string;
  subfolders: string[];
}

export type OsCollectionName =
  | 'tasks'
  | 'habits'
  | 'projects'
  | 'courses'
  | 'clients'
  | 'finance'
  | 'vault'
  | 'events';

export interface CollectionPageState {
  hasMore: boolean;
  loading: boolean;
  error?: string | null;
}

export type OsPaginationMap = Record<OsCollectionName, CollectionPageState>;

export interface UserProfileData {
  ownerId: string;
  email?: string;
  displayName: string;
  theme: ThemeMode;
  editorFont: EditorFontPreference;
  readingWidth: ReadingWidthPreference;
  currencyCode: CurrencyCode;
  gpaScale: GpaScale;
  studyStreak: number;
  weeklyResetDoneIds: string[];
  enabledModules: OptionalModuleId[];
  scratchpad: string;
  weeklyReflection: string;
  focusMode?: 'simple' | 'full';
  onboardingCompleted?: boolean;
  onboardingStepId?: string;
  onboardingCompletedSteps?: string[];
  environmentConfigJson?: string;
}

export interface OsWorkspaceData extends UserProfileData {
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
}

export type SaveState = 'saved' | 'saving' | 'offline' | 'error';

export interface FailedOp {
  id: string;
  label: string;
  message: string;
  timestamp: string;
  retrying?: boolean;
}

export type ImportMode = 'merge' | 'replace';

export type ImportPhase =
  | 'idle'
  | 'validating'
  | 'staging'
  | 'verifying'
  | 'pruning'
  | 'done'
  | 'error';

export interface ImportProgress {
  phase: ImportPhase;
  completed: number;
  total: number;
  failedChunks: number;
  message: string;
  remainingStale?: { col: OsCollectionName; ids: string[] }[];
}
