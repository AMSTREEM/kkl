import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AgencyClient,
  CapabilityId,
  CurrencyCode,
  EditorFontPreference,
  EnvironmentConfig,
  FeedbackTone,
  FinanceEntry,
  GpaScale,
  HabitItem,
  ImportMode,
  ImportProgress,
  OptionalModuleId,
  OsCalendarEvent,
  OsCollectionName,
  OverviewSectionId,
  ProjectOrGoal,
  ReadingWidthPreference,
  StudentCourse,
  TaskItem,
  ThemeMode,
  UserProfileData,
  VaultEntry,
  WorkspaceTrackId,
} from '../../types/os';
import {
  CAPABILITY_CATALOG,
  isCapabilityEnabled,
  OVERVIEW_SECTION_CATALOG,
} from '../../core/environment';
import { OPTIONAL_LIFE_FOCUS_TAGS } from '../../core/lifeProfile';
import { resolveWorkspaceTrack, WORKSPACE_TRACK_PRESETS } from '../../core/workspaceTrack';
import { SUPPORTED_CURRENCIES, toLocalIsoDate } from '../../core/osEngine';
import {
  ImportValidationResult,
  RemoteConflictReport,
  validateImportPayload,
} from '../../core/safeImport';
import { FEEDBACK_TONE_OPTIONS } from '../../core/feedback';
import { buildIcsCalendar, downloadIcsFile } from '../../core/calendarSync';
import {
  buildCsvWorkspaceExport,
  buildMarkdownWorkspaceExport,
} from '../../core/workspaceExport';
import {
  dispatchMorningNudge,
  getNotificationPermissionState,
  MorningNudgePrefs,
  readMorningNudgePrefs,
  requestNudgeNotificationPermission,
  writeMorningNudgePrefs,
} from '../../lib/morningNudge';
import {
  BackgroundPushState,
  readBackgroundPushState,
  sendBackgroundPushTest,
  subscribeBackgroundPush,
  unsubscribeBackgroundPush,
  updateBackgroundPushSchedule,
} from '../../lib/pushNotifications';
import type { BillingConfigResponse, BillingStatusResponse } from '../../lib/billingClient';
import {
  BillingInterval,
  BillingPaymentRail,
  formatCohortDeadlineShort,
  PaidBillingPlanId,
  resolveSubscriptionLifecycle,
} from '../../core/billingPlans';
import { PendingSyncBanner } from './LoadingAndEmptyStates';
import { PWAInstallButton } from './PwaControls';
import { SlidingPillTabs, SpotlightCard, SpringProgressBar } from '../MotionPrimitives';
import { SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { TactileSelect } from '../ui/tactile-select';
import { cn } from '../../lib/utils';

interface OsSettingsViewProps {
  ownerId?: string;
  mode: 'preview' | 'cloud';
  userEmail?: string | null;
  profile: UserProfileData;
  tasks: TaskItem[];
  habits: HabitItem[];
  projects: ProjectOrGoal[];
  courses: StudentCourse[];
  clients: AgencyClient[];
  finance: FinanceEntry[];
  vault: VaultEntry[];
  events: OsCalendarEvent[];
  pendingCleanup: { col: OsCollectionName; ids: string[] }[];
  onSetTheme: (theme: ThemeMode) => void;
  onSetEditorFont: (font: EditorFontPreference) => void;
  onSetReadingWidth: (width: ReadingWidthPreference) => void;
  onChangeCurrency: (currency: CurrencyCode) => Promise<void>;
  onSetGpaScale: (scale: GpaScale) => void;
  onToggleModule: (moduleId: OptionalModuleId) => void;
  onGoogleSignIn: () => void;
  onRequestSignOut: () => void;
  onScanRemoteConflicts: (bundle: NonNullable<ImportValidationResult['bundle']>) => Promise<{
    remoteIds: Record<OsCollectionName, Set<string>>;
    report: RemoteConflictReport;
  }>;
  onExecuteImport: (
    bundle: NonNullable<ImportValidationResult['bundle']>,
    importMode: ImportMode,
    onProgress: (p: ImportProgress) => void
  ) => Promise<boolean>;
  onRetryStaleCleanup: () => Promise<void>;
  onLoadStarterData: () => Promise<void>;
  onResetPreview: () => void;
  simpleMode?: boolean;
  onSetSimpleMode?: (simple: boolean) => void;
  onOpenTour?: () => void;
  onOpenFullTour?: () => void;
  onOpenGuide?: () => void;
  environmentConfig?: EnvironmentConfig;
  onToggleCapability?: (cap: CapabilityId) => void;
  onToggleOverviewSection?: (section: OverviewSectionId) => void;
  onMoveOverviewSection?: (section: OverviewSectionId, dir: -1 | 1) => void;
  onSetFeedbackTone?: (tone: FeedbackTone) => void;
  onRetryEnvironmentSync?: () => Promise<void>;
  retryingEnvSync?: boolean;
  onOpenArchitect?: () => void;
  onShowToast?: (msg: string, tone?: 'neutral' | 'positive' | 'danger') => void;
  billingConfig?: BillingConfigResponse | null;
  billingStatus?: BillingStatusResponse;
  onOpenBilling?: () => void;
  onInstantUpgrade?: (opts: {
    planId: PaidBillingPlanId;
    interval: BillingInterval;
    rail?: BillingPaymentRail;
  }) => void;
  upgradingPlanId?: PaidBillingPlanId | null;
  onToggleOptionalLifeTag?: (tagId: 'faith' | 'family') => void;
  googleConnected?: boolean;
  googleNeedsReconnect?: boolean;
  syncingGoogle?: boolean;
  lastGoogleSyncAt?: string | null;
  onConnectGoogleCalendar?: () => Promise<void>;
  onSyncGoogleCalendar?: () => void;
  workspaceTrack?: WorkspaceTrackId;
  onSwitchWorkspaceTrack?: (track: WorkspaceTrackId) => void | Promise<void>;
}

const MODULE_META: { id: OptionalModuleId; label: string; desc: string }[] = [
  { id: 'academics', label: 'Academics', desc: 'Courses, credits, GPA scale & exam tracker' },
  { id: 'agency', label: 'Agency', desc: 'Client pipeline, retainers & MRR forecasting' },
  { id: 'finance', label: 'Finance', desc: 'Accounts, cashflow ledger & subscriptions' },
];

export function OsSettingsView({
  ownerId = 'preview',
  mode,
  userEmail,
  profile,
  tasks,
  habits,
  projects,
  courses,
  clients,
  finance,
  vault,
  events,
  pendingCleanup,
  onSetTheme,
  onSetEditorFont,
  onSetReadingWidth,
  onChangeCurrency,
  onSetGpaScale,
  onToggleModule,
  onGoogleSignIn,
  onRequestSignOut,
  onScanRemoteConflicts,
  onExecuteImport,
  onRetryStaleCleanup,
  onLoadStarterData,
  onResetPreview,
  onSetSimpleMode,
  onOpenTour,
  onOpenGuide,
  environmentConfig,
  onToggleCapability,
  onToggleOverviewSection,
  onMoveOverviewSection,
  onSetFeedbackTone,
  onRetryEnvironmentSync,
  retryingEnvSync = false,
  onOpenArchitect,
  onShowToast,
  billingConfig,
  billingStatus,
  onOpenBilling,
  onInstantUpgrade,
  upgradingPlanId = null,
  onToggleOptionalLifeTag,
  googleConnected = false,
  googleNeedsReconnect = false,
  syncingGoogle = false,
  lastGoogleSyncAt = null,
  onConnectGoogleCalendar,
  onSyncGoogleCalendar,
  workspaceTrack: workspaceTrackProp,
  onSwitchWorkspaceTrack,
}: OsSettingsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [validation, setValidation] = useState<ImportValidationResult | null>(null);
  const [conflictReport, setConflictReport] = useState<RemoteConflictReport | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [replaceConfirm, setReplaceConfirm] = useState('');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress>({
    phase: 'idle',
    completed: 0,
    total: 0,
    failedChunks: 0,
    message: '',
  });
  const [nudgePrefs, setNudgePrefs] = useState<MorningNudgePrefs>(() =>
    readMorningNudgePrefs(ownerId)
  );
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => getNotificationPermissionState()
  );
  const [pushState, setPushState] = useState<BackgroundPushState | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [addOnsOpen, setAddOnsOpen] = useState(false);
  const hasProAccess = billingStatus ? billingStatus.hasProAccess : mode !== 'cloud';
  const activeWorkspaceTrack =
    workspaceTrackProp ?? resolveWorkspaceTrack(environmentConfig?.userLifeProfile);
  const academicsEnabled = environmentConfig
    ? isCapabilityEnabled(environmentConfig, 'academics')
    : profile.enabledModules.includes('academics');

  useEffect(() => {
    let active = true;
    void readBackgroundPushState().then((next) => {
      if (active) setPushState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateNudgePrefs = (patch: Partial<MorningNudgePrefs>) => {
    setNudgePrefs((curr) => {
      const next = { ...curr, ...patch };
      writeMorningNudgePrefs(ownerId, next);
      if (pushState?.subscribed && mode === 'cloud') {
        const tz = new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        void updateBackgroundPushSchedule({
          timeHHMM: next.timeHHMM,
          timeZone: tz,
          enabled: next.enabled,
        });
      }
      return next;
    });
  };

  const handleRequestNotifications = async () => {
    const res = await requestNudgeNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      onShowToast?.('Browser morning reminders enabled.', 'positive');
    } else if (res === 'denied') {
      onShowToast?.('Browser notifications are blocked — in-app nudges remain active.', 'neutral');
    }
  };

  const handleEnableBackgroundPush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const tz = new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const next = await subscribeBackgroundPush({
        timeHHMM: nudgePrefs.timeHHMM,
        timeZone: tz,
        enabled: nudgePrefs.enabled,
      });
      setPushState(next);
      setNotifPermission(next.permission);
      onShowToast?.('Background morning briefings enabled for this device.', 'positive');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not enable background push.';
      onShowToast?.(msg, 'danger');
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableBackgroundPush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      await unsubscribeBackgroundPush();
      const next = await readBackgroundPushState();
      setPushState(next);
      onShowToast?.('Background device push turned off.', 'neutral');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendBackgroundPushTest = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const res = await sendBackgroundPushTest(pushState?.endpoint);
      onShowToast?.(res.message, res.sentCount > 0 ? 'positive' : 'neutral');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send background test push.';
      onShowToast?.(msg, 'danger');
    } finally {
      setPushBusy(false);
    }
  };

  const handleExportIcs = () => {
    const todayIso = toLocalIsoDate();
    const ics = buildIcsCalendar(events, tasks);
    downloadIcsFile(`forma-schedule-${todayIso}.ics`, ics);
    onShowToast?.('Exported .ics calendar file.', 'positive');
  };

  const handleTestMorningNudge = () => {
    const todayIso = toLocalIsoDate();
    const openTasks = tasks.filter((t) => t.status !== 'done');
    const overdueCount = openTasks.filter((t) => Boolean(t.dueDate) && t.dueDate < todayIso).length;
    const goodHabits = habits.filter((h) => h.polarity === 'good');
    const habitsOpenCount = goodHabits.filter((h) => !(h.completedDates ?? []).includes(todayIso)).length;
    dispatchMorningNudge({
      openTaskCount: openTasks.length,
      overdueCount,
      topTaskTitle: openTasks[0]?.title,
      habitsOpenCount,
      pushToast: (msg, tone) => onShowToast?.(msg, tone),
    });
  };

  const handleExport = () => {
    const payload = {
      format: 'forma-os-v2',
      version: 2,
      exportedAt: new Date().toISOString(),
      profile: {
        displayName: profile.displayName,
        theme: profile.theme,
        currencyCode: profile.currencyCode,
        gpaScale: profile.gpaScale,
        studyStreak: profile.studyStreak,
        weeklyResetDoneIds: profile.weeklyResetDoneIds,
        enabledModules: profile.enabledModules,
        scratchpad: profile.scratchpad,
        weeklyReflection: profile.weeklyReflection,
      },
      data: { tasks, habits, projects, courses, clients, finance, vault, events },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-os-backup-${toLocalIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMarkdown = () => {
    const todayIso = toLocalIsoDate();
    const md = buildMarkdownWorkspaceExport({
      exportedAtIso: new Date().toISOString(),
      profile,
      projects,
      tasks,
      habits,
      vault,
      clients,
      events,
      courses,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-workspace-${todayIso}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast?.('Exported Markdown (.md) archive.', 'positive');
  };

  const handleExportCsv = () => {
    const todayIso = toLocalIsoDate();
    const csv = buildCsvWorkspaceExport({
      exportedAtIso: new Date().toISOString(),
      profile,
      projects,
      tasks,
      habits,
      vault,
      clients,
      events,
      courses,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-workspace-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast?.('Exported CSV (.csv) spreadsheet bundle.', 'positive');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = validateImportPayload(text);
    setValidation(res);
    setConflictReport(null);
    setReplaceConfirm('');
    setProgress({ phase: 'idle', completed: 0, total: 0, failedChunks: 0, message: '' });
    if (res.ok && res.bundle) {
      const scan = await onScanRemoteConflicts(res.bundle);
      setConflictReport(scan.report);
    }
    e.target.value = '';
  };

  const handleRunImport = async () => {
    if (!validation?.ok || !validation.bundle) return;
    if (importMode === 'replace' && replaceConfirm.trim() !== 'REPLACE') return;
    setImporting(true);
    try {
      await onExecuteImport(validation.bundle, importMode, setProgress);
    } finally {
      setImporting(false);
    }
  };

  const staleCount = pendingCleanup.reduce((s, g) => s + g.ids.length, 0);

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Workspace Controls"
        title="Settings"
        description="Appearance, account protection, currency conversion, module visibility, and verified backup portability."
      />

      {/* Account & Mode */}
      <SpotlightCard className="rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">Account &amp; Sync</p>
          <p className="mt-1 font-display text-lg font-semibold text-ink">
            {mode === 'cloud' ? userEmail || 'Signed in with Google' : 'Local Preview Mode'}
          </p>
          <p className="text-xs text-ink-secondary mt-0.5">
            {mode === 'cloud'
              ? 'Protected by owner-isolated Firestore rules. Signing out automatically flushes pending editor saves first.'
              : 'Records persist only in this browser. Sign in with Google for private cloud sync.'}
          </p>
        </div>
        {mode === 'cloud' ? (
          <Button variant="outline" onClick={onRequestSignOut}>
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </Button>
        ) : (
          <Button onClick={onGoogleSignIn}>
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Google
          </Button>
        )}
      </SpotlightCard>

      {/* Membership & Plan */}
      {(onOpenBilling || onInstantUpgrade) && (() => {
        const lifecycle = billingStatus
          ? resolveSubscriptionLifecycle({
              isPro: billingStatus.isPro,
              planTier: billingStatus.planTier,
              trialActive: billingStatus.trialActive,
              trialDaysRemaining: billingStatus.trialDaysRemaining,
              trialEndsAt: billingStatus.trialEndsAt,
              planInterval: billingStatus.planInterval,
              status: billingStatus.status,
              currentPeriodEnd: billingStatus.currentPeriodEnd,
              cancelAtPeriodEnd: billingStatus.cancelAtPeriodEnd,
              canceledAt: billingStatus.canceledAt,
              aiRemaining: billingStatus.aiUsage?.remaining,
            })
          : null;
        const cohort = billingConfig?.cohort;
        const deadlineLabel = formatCohortDeadlineShort(cohort?.deadlineIso);
        const cohortNotice = cohort
          ? cohort.isOpen
            ? `${cohort.batchLabel}: ${cohort.remainingSeats} / ${cohort.maxSeats} seats left at $${cohort.activeProMonthlyUsd}/mo${
                deadlineLabel ? ` before ${deadlineLabel}` : ''
              }`
            : `${cohort.batchLabel} closed — standard rate $${cohort.activeProMonthlyUsd}/mo`
          : null;

        return (
          <SpotlightCard className="rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <span className="font-medium">Membership &amp; Plan</span>
                {lifecycle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={cn(
                        'font-mono text-[11px] tabular-nums',
                        lifecycle.requiresPaymentRecovery ? 'text-danger font-medium' : 'text-ink-secondary'
                      )}
                    >
                      {lifecycle.badgeLabel}
                    </span>
                  </>
                )}
              </div>
              <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
                {lifecycle ? lifecycle.headline : 'FORMA Free ($0)'}
              </p>
              <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
                {lifecycle
                  ? `${lifecycle.detail}${
                      billingStatus?.aiUsage
                        ? ` Monthly AI: ${billingStatus.aiUsage.used}/${billingStatus.aiUsage.limit} used.`
                        : ''
                    }`
                  : 'Free OS stays unlimited forever. Pro ($6.49/mo · $59/yr) unlocks Auto-Recalibrate, Focus Shield & Calendar sync. Operator ($14.09/mo) adds Chief of Staff & 90-day forecasts.'}
              </p>
              {cohortNotice && !billingStatus?.isPro && (
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted tabular-nums">
                  {cohortNotice}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!billingStatus?.isPro && onInstantUpgrade ? (
                <Button
                  disabled={Boolean(upgradingPlanId)}
                  onClick={() => onInstantUpgrade({ planId: 'pro', interval: 'monthly' })}
                  className="min-h-[42px]"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {upgradingPlanId === 'pro'
                    ? 'Opening checkout…'
                    : `Start Pro · $${cohort?.activeProMonthlyUsd ?? 6.49}/mo`}
                </Button>
              ) : null}
              {onOpenBilling && (
                <Button
                  variant={billingStatus?.isPro || !onInstantUpgrade ? (billingStatus?.isPro ? 'outline' : 'default') : 'outline'}
                  onClick={onOpenBilling}
                  className="min-h-[42px]"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {lifecycle?.requiresPaymentRecovery
                    ? 'Update Payment Method'
                    : billingStatus?.isPro
                    ? 'Manage Billing'
                    : onInstantUpgrade
                    ? 'Compare tiers & rails'
                    : lifecycle?.state === 'canceled'
                    ? 'Resubscribe to Pro'
                    : 'Upgrade to FORMA Pro'}
                </Button>
              )}
            </div>
          </SpotlightCard>
        );
      })()}

      {/* Install App, Calendar Sync & Gentle Morning Nudges */}
      <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-muted">Device, Calendar &amp; Push</p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
              App Install, Calendar Sync &amp; Briefings
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Offline PWA, two-way Google Calendar sync, and morning push.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton variant="settings" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-rule">
          <div className="rounded-2xl border border-rule bg-canvas p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <CalendarDays className="w-4 h-4 text-ink-secondary" />
                  Google Calendar Two-Way Sync &amp; .ics Export
                </div>
                {mode === 'cloud' && !hasProAccess ? (
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Pro
                  </span>
                ) : mode === 'cloud' && googleConnected && !googleNeedsReconnect ? (
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Connected
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {mode === 'cloud'
                  ? !hasProAccess
                    ? `Two-way Google Calendar sync requires Pro ($6.49/mo · $59/yr). .ics export (${events.length} events) stays free.`
                    : lastGoogleSyncAt
                    ? `Two-way sync ready (last synced ${lastGoogleSyncAt}).`
                    : 'Pull events and push FORMA blocks with diff preview.'
                  : `Sign in with Google to run live two-way Calendar sync, or export ${events.length} event(s) as .ics anytime.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mode === 'cloud' && !hasProAccess && onOpenBilling ? (
                <Button size="sm" onClick={onOpenBilling}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Upgrade to Sync Google
                </Button>
              ) : (
                mode === 'cloud' &&
                onSyncGoogleCalendar && (
                  <Button
                    size="sm"
                    disabled={syncingGoogle}
                    onClick={
                      googleNeedsReconnect && onConnectGoogleCalendar
                        ? () => void onConnectGoogleCalendar()
                        : onSyncGoogleCalendar
                    }
                  >
                    <RefreshCw className={cn('w-3.5 h-3.5', syncingGoogle && 'animate-spin')} />
                    {syncingGoogle
                      ? 'Syncing…'
                      : googleNeedsReconnect
                      ? 'Reconnect Google Calendar'
                      : googleConnected
                      ? 'Sync Calendar Now'
                      : 'Connect & Sync Google'}
                  </Button>
                )
              )}
              <Button variant="outline" size="sm" onClick={handleExportIcs}>
                <Download className="w-3.5 h-3.5" />
                Export Calendar (.ics)
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-rule bg-canvas p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Bell className="w-4 h-4 text-ink-secondary" />
                Morning Briefing &amp; Background Push
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={nudgePrefs.enabled}
                onClick={() => updateNudgePrefs({ enabled: !nudgePrefs.enabled })}
                className={cn(
                  'min-h-[30px] px-3 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer',
                  nudgePrefs.enabled
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface text-ink-secondary border-rule hover:text-ink'
                )}
              >
                {nudgePrefs.enabled ? 'On' : 'Off'}
              </button>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Daily morning clarity briefing inside FORMA and via Web Push.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="morning-nudge-time" className="text-xs text-ink-secondary">
                Time:
              </label>
              <Input
                id="morning-nudge-time"
                type="time"
                value={nudgePrefs.timeHHMM}
                onChange={(e) => updateNudgePrefs({ timeHHMM: e.target.value || '08:30' })}
                className="w-auto h-9 text-xs"
              />
              {pushState?.supported && mode === 'cloud' ? (
                !hasProAccess && onOpenBilling ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-xs"
                      onClick={onOpenBilling}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Unlock Background Push (Pro)
                    </Button>
                    {pushState.subscribed && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-9 text-xs"
                        disabled={pushBusy}
                        onClick={() => void handleDisableBackgroundPush()}
                      >
                        Turn off push
                      </Button>
                    )}
                  </>
                ) : pushState.subscribed ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-xs"
                      disabled={pushBusy}
                      onClick={() => void handleSendBackgroundPushTest()}
                    >
                      Send push test
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-9 text-xs"
                      disabled={pushBusy}
                      onClick={() => void handleDisableBackgroundPush()}
                    >
                      Turn off push
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs"
                    disabled={pushBusy}
                    onClick={() => void handleEnableBackgroundPush()}
                  >
                    {pushBusy ? 'Enabling…' : 'Enable background push'}
                  </Button>
                )
              ) : (
                notifPermission !== 'unsupported' &&
                notifPermission !== 'granted' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 text-xs"
                    onClick={() => void handleRequestNotifications()}
                  >
                    {notifPermission === 'denied' ? 'Browser alerts blocked' : 'Allow browser alerts'}
                  </Button>
                )
              )}
              {notifPermission === 'granted' && (!pushState?.subscribed || mode !== 'cloud') && (
                <span className="font-mono text-[11px] text-ink-muted">Browser alerts active</span>
              )}
              <Button variant="ghost" size="sm" className="h-9 text-xs" onClick={handleTestMorningNudge}>
                Test in-app nudge
              </Button>
            </div>
          </div>
        </div>
      </SpotlightCard>

      {/* Pending environment cloud sync notice */}
      {environmentConfig?.syncPending && onRetryEnvironmentSync && (
        <PendingSyncBanner
          syncing={retryingEnvSync}
          onRetry={() => void onRetryEnvironmentSync()}
        />
      )}

      {/* Workspace Experience & Guided Tutorial */}
      {(onSetSimpleMode || onOpenTour) && (
        <div data-tour="settings-experience">
        <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-ink-muted">Setup &amp; Guidance</p>
              <h2 className="font-display text-lg font-semibold text-ink">Quick Setup &amp; Architect</h2>
              <p className="text-xs text-ink-secondary">
                Re-run the 3-question setup anytime, or open the Environment Architect for deeper customization.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenTour && (
                <Button variant="outline" size="sm" onClick={onOpenTour} className="min-h-[40px]">
                  <Compass className="w-3.5 h-3.5" />
                  3-Question Setup
                </Button>
              )}
              {onOpenArchitect && (
                <Button variant="outline" size="sm" onClick={onOpenArchitect} className="min-h-[40px]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Environment Architect
                </Button>
              )}
              {onOpenGuide && (
                <Button variant="ghost" size="sm" onClick={onOpenGuide} className="min-h-[40px]">
                  How It Works &amp; Shortcuts
                </Button>
              )}
            </div>
          </div>

          {onSetFeedbackTone && (
            <div className="pt-4 border-t border-rule space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-ink">Feedback &amp; Encouragement Tone</p>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Controls how FORMA acknowledges completed items, strong days, and missed plans.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {FEEDBACK_TONE_OPTIONS.map((opt) => {
                  const selected = (environmentConfig?.feedbackTone || 'gentle') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetFeedbackTone(opt.id)}
                      className={cn(
                        'min-h-[68px] rounded-xl border p-3.5 text-left transition-colors cursor-pointer',
                        selected
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                      )}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className={cn('text-[11px] mt-1 leading-snug', selected ? 'opacity-85' : 'text-ink-muted')}>
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </SpotlightCard>
        </div>
      )}

      {/* Appearance & Regional Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-5 h-full">
          <h2 className="font-display text-lg font-semibold text-ink">Appearance</h2>
          <div>
            <p className="text-xs text-ink-muted mb-2">Theme Polarity</p>
            <SlidingPillTabs
              layoutId="forma-settings-theme-pill"
              size="sm"
              className="bg-canvas"
              value={profile.theme}
              onChange={onSetTheme}
              options={[
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
                { id: 'system', label: 'System' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-ink-muted mb-2">Reader Font</p>
              <SlidingPillTabs
                layoutId="forma-settings-font-pill"
                size="sm"
                className="bg-canvas"
                value={profile.editorFont}
                onChange={onSetEditorFont}
                options={[
                  { id: 'sans', label: 'Sans' },
                  { id: 'serif', label: 'Serif' },
                ]}
              />
            </div>
            <div>
              <p className="text-xs text-ink-muted mb-2">Workspace Width</p>
              <SlidingPillTabs
                layoutId="forma-settings-width-pill"
                size="sm"
                className="bg-canvas"
                value={profile.readingWidth}
                onChange={onSetReadingWidth}
                options={[
                  { id: 'narrow', label: 'Narrow' },
                  { id: 'standard', label: 'Std' },
                  { id: 'wide', label: 'Wide' },
                ]}
              />
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-5 h-full">
          <h2 className="font-display text-lg font-semibold text-ink">
            {academicsEnabled ? 'Currency & Grading' : 'Display Currency'}
          </h2>
          <div>
            <label htmlFor="currency-select" className="text-xs text-ink-muted block mb-2">
              Display Currency (preserves original amounts to avoid rounding drift)
            </label>
            <TactileSelect
              id="currency-select"
              ariaLabel="Display Currency"
              value={profile.currencyCode}
              onValueChange={(next) => void onChangeCurrency(next as CurrencyCode)}
              options={SUPPORTED_CURRENCIES.map((c) => ({
                value: c.code,
                label: `${c.code} (${c.symbol.trim()})`,
                description: c.name,
              }))}
            />
          </div>
          {academicsEnabled && (
            <div>
              <p className="text-xs text-ink-muted mb-2">GPA Calculation Scale</p>
              <SlidingPillTabs
                layoutId="forma-settings-gpa-pill"
                size="sm"
                className="bg-canvas"
                value={profile.gpaScale}
                onChange={onSetGpaScale}
                options={[
                  { id: '4.0', label: '4.0 Standard' },
                  { id: '5.0_ph', label: '5.0 Inverted' },
                ]}
              />
            </div>
          )}
        </SpotlightCard>
      </div>

      {/* Personal Environment: Workspace Mode, Core Capabilities & Optional Add-Ons (Never deletes records!) */}
      <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-6">
        {onSwitchWorkspaceTrack && (
          <div className="pb-5 border-b border-rule space-y-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">Workspace Mode</p>
              <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
                Switch between Aspiring Builder &amp; Solopreneur
              </h2>
              <p className="text-xs text-ink-muted mt-1 max-w-2xl">
                Switching reorganizes your navigation bar, Today dashboard strips, and module defaults without deleting any saved tasks, projects, clients, money logs, or notes.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(['aspiring_builder', 'solopreneur'] as WorkspaceTrackId[]).map((trackId) => {
                const preset = WORKSPACE_TRACK_PRESETS[trackId];
                const selected = activeWorkspaceTrack === trackId;
                return (
                  <button
                    key={trackId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (!selected) void onSwitchWorkspaceTrack(trackId);
                    }}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition-colors cursor-pointer space-y-1.5',
                      selected
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{preset.label}</span>
                      <span className="font-mono text-[10px] uppercase tracking-wider opacity-85 shrink-0">
                        {selected ? 'Active' : 'Switch'}
                      </span>
                    </div>
                    <p className={cn('text-[11px] font-medium', selected ? 'opacity-80' : 'text-ink-secondary')}>
                      {preset.tagline}
                    </p>
                    <p className={cn('text-xs leading-relaxed', selected ? 'opacity-80' : 'text-ink-muted')}>
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-muted">Modules</p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
              Show or hide workspace modules
            </h2>
            <p className="text-xs text-ink-muted mt-1 max-w-xl">
              Toggle what appears in your More menu. Hiding never deletes saved records.
            </p>
          </div>
          {onOpenArchitect && (
            <Button size="sm" variant="outline" onClick={onOpenArchitect} className="shrink-0 min-h-[40px]">
              <Sparkles className="w-3.5 h-3.5" />
              Open Architect
            </Button>
          )}
        </div>

        {environmentConfig && onToggleCapability ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CAPABILITY_CATALOG.filter((c) => c.packGroup === 'core' && c.id !== 'health').map((cap) => {
                const enabled = isCapabilityEnabled(environmentConfig, cap.id);
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => onToggleCapability(cap.id)}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition-colors cursor-pointer min-h-[96px]',
                      enabled
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{cap.label}</span>
                      <span className="text-[11px] font-medium shrink-0 opacity-85">
                        {enabled ? 'On' : 'Hidden'}
                      </span>
                    </div>
                    <p className={cn('text-[11px] mt-1', enabled ? 'opacity-70' : 'text-ink-muted')}>
                      Inside {cap.destination}
                    </p>
                    <p className={cn('text-xs mt-1.5 leading-relaxed', enabled ? 'opacity-85' : 'text-ink-muted')}>
                      {cap.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Solo Operator Modules (Clients & Money) */}
            <div className="pt-4 border-t border-rule space-y-3">
              <div>
                <p className="text-xs font-semibold text-ink">Client &amp; Cashflow Modules</p>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Enable Agency Client CRM and Personal Finance Ledger when you are managing clients or independent revenue.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CAPABILITY_CATALOG.filter((c) => c.id === 'agency' || c.id === 'finance').map((cap) => {
                  const enabled = isCapabilityEnabled(environmentConfig, cap.id);
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      onClick={() => onToggleCapability(cap.id)}
                      className={cn(
                        'rounded-2xl border p-4 text-left transition-colors cursor-pointer min-h-[96px]',
                        enabled
                          ? 'bg-accent text-accent-ink border-accent'
                          : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{cap.label}</span>
                        <span className="text-[11px] font-medium shrink-0 opacity-85">
                          {enabled ? 'On' : 'Hidden'}
                        </span>
                      </div>
                      <p className={cn('text-[11px] mt-1', enabled ? 'opacity-70' : 'text-ink-muted')}>
                        Inside {cap.destination}
                      </p>
                      <p className={cn('text-xs mt-1.5 leading-relaxed', enabled ? 'opacity-85' : 'text-ink-muted')}>
                        {cap.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {onToggleOverviewSection && (
              <div className="pt-4 border-t border-rule space-y-3">
                <div>
                  <p className="text-xs font-semibold text-ink">Overview Sections &amp; Order</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    Choose which panels appear on your Overview screen and reorder them anytime. Daily Summary stays pinned as your anchor.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    ...environmentConfig.overviewSections
                      .map((id) => OVERVIEW_SECTION_CATALOG.find((s) => s.id === id))
                      .filter((s): s is (typeof OVERVIEW_SECTION_CATALOG)[number] => Boolean(s)),
                    ...OVERVIEW_SECTION_CATALOG.filter(
                      (s) => !environmentConfig.overviewSections.includes(s.id)
                    ),
                  ].map((sec) => {
                    const locked = sec.id === 'today';
                    const capBlocked =
                      sec.requiresCapability !== undefined &&
                      !isCapabilityEnabled(environmentConfig, sec.requiresCapability);
                    const active = !capBlocked && environmentConfig.overviewSections.includes(sec.id);
                    const activeIdx = environmentConfig.overviewSections.indexOf(sec.id);
                    return (
                      <div
                        key={sec.id}
                        className={cn(
                          'inline-flex items-center rounded-full border transition-colors',
                          locked || capBlocked ? 'opacity-55' : '',
                          active
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink-secondary border-rule hover:text-ink hover:border-rule-strong'
                        )}
                      >
                        <button
                          type="button"
                          disabled={locked || capBlocked}
                          title={
                            locked
                              ? 'Daily Summary stays visible on Overview'
                              : capBlocked
                              ? `Enable ${sec.requiresCapability} above first`
                              : sec.description
                          }
                          onClick={() => onToggleOverviewSection(sec.id)}
                          className={cn(
                            'px-3.5 py-2 min-h-[38px] text-xs font-medium',
                            locked || capBlocked ? 'cursor-not-allowed' : 'cursor-pointer'
                          )}
                        >
                          {sec.label}
                        </button>
                        {active && onMoveOverviewSection && sec.id !== 'today' && sec.id !== 'focus' && (() => {
                          const canEarlier = environmentConfig.overviewSections
                            .slice(0, activeIdx)
                            .some((s) => s !== 'today' && s !== 'focus');
                          const canLater = environmentConfig.overviewSections
                            .slice(activeIdx + 1)
                            .some((s) => s !== 'today' && s !== 'focus');
                          return (
                            <div className="flex items-center pr-1.5 gap-0.5">
                              <button
                                type="button"
                                disabled={!canEarlier}
                                onClick={() => onMoveOverviewSection(sec.id, -1)}
                                aria-label={`Move ${sec.label} earlier`}
                                className="h-7 w-7 rounded-full hover:bg-invert-chip disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={!canLater}
                                onClick={() => onMoveOverviewSection(sec.id, 1)}
                                aria-label={`Move ${sec.label} later`}
                                className="h-7 w-7 rounded-full hover:bg-invert-chip disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Collapsed-by-default Optional Modules & Add-Ons (Gym & Training, Academics, Family & Community, Faith) */}
            <div className="pt-4 border-t border-rule">
              <button
                type="button"
                aria-expanded={addOnsOpen}
                onClick={() => setAddOnsOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink group-hover:underline">
                    Optional Modules &amp; Add-Ons
                  </p>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    Gym &amp; Training, Academics (GPA/Exams), Family &amp; Community, and Faith routines — hidden by default so launch stays focused. Turning anything off never deletes saved records.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted shrink-0">
                  {addOnsOpen ? 'Hide' : 'Show'}
                  {addOnsOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {addOnsOpen && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CAPABILITY_CATALOG.filter((c) => c.id === 'health' || c.id === 'academics').map((cap) => {
                    const enabled = isCapabilityEnabled(environmentConfig, cap.id);
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => onToggleCapability(cap.id)}
                        className={cn(
                          'rounded-2xl border p-4 text-left transition-colors cursor-pointer min-h-[96px]',
                          enabled
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{cap.label}</span>
                          <span className="text-[11px] font-medium shrink-0 opacity-85">
                            {enabled ? 'Included' : 'Off'}
                          </span>
                        </div>
                        <p className={cn('text-xs mt-1.5 leading-relaxed', enabled ? 'opacity-85' : 'text-ink-muted')}>
                          {cap.description}
                        </p>
                      </button>
                    );
                  })}

                  {onToggleOptionalLifeTag &&
                    OPTIONAL_LIFE_FOCUS_TAGS.map((tag) => {
                      const enabled = Boolean(
                        environmentConfig.userLifeProfile?.focusTags?.includes(tag.id)
                      );
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() => onToggleOptionalLifeTag(tag.id as 'faith' | 'family')}
                          className={cn(
                            'rounded-2xl border p-4 text-left transition-colors cursor-pointer min-h-[96px]',
                            enabled
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold">{tag.label}</span>
                            <span className="text-[11px] font-medium shrink-0 opacity-85">
                              {enabled ? 'Included' : 'Off'}
                            </span>
                          </div>
                          <p className={cn('text-xs mt-1.5 leading-relaxed', enabled ? 'opacity-85' : 'text-ink-muted')}>
                            {tag.description}
                          </p>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-ink">Client &amp; Cashflow Modules</p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                Enable Agency Client CRM or Personal Finance Ledger anytime.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {MODULE_META.filter((m) => m.id !== 'academics').map((mod) => {
                const enabled = profile.enabledModules.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onToggleModule(mod.id)}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition-colors cursor-pointer',
                      enabled
                        ? 'bg-accent text-accent-ink border-accent'
                        : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{mod.label}</span>
                      <span className="text-[11px] font-medium opacity-85">{enabled ? 'On' : 'Hidden'}</span>
                    </div>
                    <p className={cn('text-xs mt-1', enabled ? 'opacity-80' : 'text-ink-muted')}>{mod.desc}</p>
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-rule">
              <button
                type="button"
                aria-expanded={addOnsOpen}
                onClick={() => setAddOnsOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer"
              >
                <span className="text-xs font-semibold text-ink">Optional Add-Ons (Academics)</span>
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                  {addOnsOpen ? 'Hide' : 'Show'}
                  {addOnsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </span>
              </button>
              {addOnsOpen && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {MODULE_META.filter((m) => m.id === 'academics').map((mod) => {
                    const enabled = profile.enabledModules.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => onToggleModule(mod.id)}
                        className={cn(
                          'rounded-2xl border p-4 text-left transition-colors cursor-pointer',
                          enabled
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{mod.label}</span>
                          <span className="text-[11px] font-medium opacity-85">{enabled ? 'Included' : 'Off'}</span>
                        </div>
                        <p className={cn('text-xs mt-1', enabled ? 'opacity-80' : 'text-ink-muted')}>{mod.desc}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </SpotlightCard>

      {/* Safe Data Portability (Merge & Stage-Verify-Prune Replace) */}
      <SpotlightCard className="rounded-[26px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Data Portability &amp; Recovery</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Imports scan the full remote ID set before Merge, and use Stage-Verify-Prune for Replace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExportMarkdown}>
              <Download className="w-3.5 h-3.5" />
              Export Markdown (.md)
            </Button>
            <Button variant="outline" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5" />
              Export CSV (.csv)
            </Button>
            <Button variant="outline" onClick={handleExport}>
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </Button>
            <Button onClick={() => fileRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-rule bg-canvas p-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-ink shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-ink">Zero Lock-In &amp; Privacy Commitment</p>
            <p className="text-ink-secondary leading-relaxed">
              You own 100% of your workspace. FORMA never sells your personal data and never uses
              your notes, tasks, or private ambitions to train public AI models. Markdown (.md),
              CSV (.csv), JSON, and calendar (.ics) exports remain free forever on every tier.
            </p>
          </div>
        </div>

        {/* Pending Cleanup Retry Banner */}
        {staleCount > 0 && (
          <div className="rounded-2xl border border-danger/40 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-danger">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {staleCount} stale record(s) remained from the previous staged replacement cleanup.
              </span>
            </div>
            <Button variant="destructive" size="sm" onClick={() => void onRetryStaleCleanup()}>
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Cleanup
            </Button>
          </div>
        )}

        {/* Validation Preview & Conflict Report */}
        {validation && (
          <div className="rounded-2xl border border-rule bg-canvas p-4 space-y-4">
            {!validation.ok ? (
              <div className="space-y-1.5 text-xs text-danger" role="alert">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Import rejected ({validation.errors.length} error{validation.errors.length === 1 ? '' : 's'})
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {validation.errors.slice(0, 8).map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-ink flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 className="w-4 h-4" />
                    Validated {validation.totalRecords} record(s)
                  </p>
                  {conflictReport && (
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {conflictReport.totalNew} new · {conflictReport.totalConflicts} ID conflict(s) remotely
                    </span>
                  )}
                </div>

                {validation.warnings.length > 0 && (
                  <p className="text-[11px] text-ink-secondary">
                    Warnings: {validation.warnings.join(' ')}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={cn(
                      'px-3.5 py-2 rounded-2xl border text-xs text-left cursor-pointer',
                      importMode === 'merge' ? 'bg-accent text-accent-ink border-accent' : 'bg-surface border-rule text-ink'
                    )}
                  >
                    <p className="font-semibold">Safe Merge</p>
                    <p className={cn('text-[10px]', importMode === 'merge' ? 'opacity-80' : 'text-ink-muted')}>
                      Preserves existing records; adds only new IDs.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={cn(
                      'px-3.5 py-2 rounded-2xl border text-xs text-left cursor-pointer',
                      importMode === 'replace' ? 'bg-danger text-[var(--forma-danger-ink)] border-danger' : 'bg-surface border-rule text-ink'
                    )}
                  >
                    <p className="font-semibold">Stage-Verify-Prune Replace</p>
                    <p className={cn('text-[10px]', importMode === 'replace' ? 'opacity-90' : 'text-ink-muted')}>
                      Uploads &amp; verifies first before pruning old records.
                    </p>
                  </button>
                </div>

                {importMode === 'replace' && (
                  <div className="space-y-2">
                    <label htmlFor="replace-confirm" className="text-xs text-danger block">
                      Type <strong>REPLACE</strong> to confirm replacing all remote records after verification:
                    </label>
                    <Input
                      id="replace-confirm"
                      value={replaceConfirm}
                      onChange={(e) => setReplaceConfirm(e.target.value)}
                      placeholder="REPLACE"
                      className="max-w-xs"
                    />
                  </div>
                )}

                {progress.phase !== 'idle' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums">
                      <span className="capitalize">{progress.phase}</span>
                      <span>{progress.message}</span>
                    </div>
                    <SpringProgressBar
                      percent={
                        progress.total > 0
                          ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
                          : 100
                      }
                    />
                  </div>
                )}

                <Button
                  disabled={
                    importing || (importMode === 'replace' && replaceConfirm.trim() !== 'REPLACE')
                  }
                  onClick={() => void handleRunImport()}
                  variant={importMode === 'replace' ? 'destructive' : 'default'}
                >
                  {importing
                    ? 'Processing…'
                    : importMode === 'merge'
                    ? 'Execute Safe Merge'
                    : 'Run Staged Replace'}
                </Button>
              </>
            )}
          </div>
        )}

        {/* Starter Data / Reset */}
        <div className="pt-4 border-t border-rule flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => void onLoadStarterData()}>
            <Sparkles className="w-3.5 h-3.5" />
            Load Example Workspace (Optional)
          </Button>
          {mode === 'preview' && (
            <Button variant="destructiveOutline" onClick={onResetPreview}>
              Reset Local Preview
            </Button>
          )}
        </div>
      </SpotlightCard>

      <p className="text-center font-mono text-[11px] text-ink-muted pt-1 pb-2">
        FORMA by Amstreem · forma.amstreem.com
      </p>
    </div>
  );
}
