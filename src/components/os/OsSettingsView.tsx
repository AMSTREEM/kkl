import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Compass,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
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
} from '../../types/os';
import {
  CAPABILITY_CATALOG,
  isCapabilityEnabled,
  OVERVIEW_SECTION_CATALOG,
} from '../../core/environment';
import { SUPPORTED_CURRENCIES } from '../../core/osEngine';
import {
  ImportValidationResult,
  RemoteConflictReport,
  validateImportPayload,
} from '../../core/safeImport';
import { FEEDBACK_TONE_OPTIONS } from '../../core/feedback';
import { PendingSyncBanner } from './LoadingAndEmptyStates';
import { SlidingPillTabs, SpotlightCard, SpringProgressBar } from '../MotionPrimitives';
import { SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

interface OsSettingsViewProps {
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
}

const MODULE_META: { id: OptionalModuleId; label: string; desc: string }[] = [
  { id: 'academics', label: 'Academics', desc: 'Courses, credits, GPA scale & exam tracker' },
  { id: 'agency', label: 'Agency', desc: 'Client pipeline, retainers & MRR forecasting' },
  { id: 'finance', label: 'Finance', desc: 'Accounts, cashflow ledger & subscriptions' },
];

export function OsSettingsView({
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
  simpleMode = false,
  onSetSimpleMode,
  onOpenTour,
  onOpenFullTour,
  onOpenGuide,
  environmentConfig,
  onToggleCapability,
  onToggleOverviewSection,
  onMoveOverviewSection,
  onSetFeedbackTone,
  onRetryEnvironmentSync,
  retryingEnvSync = false,
  onOpenArchitect,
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
    a.download = `forma-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Workspace Controls"
        title="Settings"
        description="Appearance, account protection, currency conversion, module visibility, and verified backup portability."
      />

      {/* Account & Mode */}
      <SpotlightCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase text-ink-muted">Account &amp; Sync</p>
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
        <SpotlightCard className="p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-[10px] uppercase text-ink-muted">Workspace Experience</p>
              <h2 className="font-display text-lg font-semibold text-ink">Interface Pace &amp; Tutorial</h2>
              <p className="text-xs text-ink-secondary">
                Use Simple Focus for a calmer layout, or Full Environment for all views handy. Your data stays intact either way.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {onSetSimpleMode && (
                <SlidingPillTabs
                  layoutId="forma-settings-pace-pill"
                  size="sm"
                  className="bg-canvas"
                  value={simpleMode ? 'simple' : 'full'}
                  onChange={(v) => onSetSimpleMode(v === 'simple')}
                  options={[
                    { id: 'simple', label: 'Simple Focus' },
                    { id: 'full', label: 'Full OS' },
                  ]}
                />
              )}
              {onOpenGuide && (
                <Button variant="outline" size="sm" onClick={onOpenGuide}>
                  Open Guide
                </Button>
              )}
              {onOpenTour && (
                <Button variant="outline" size="sm" onClick={onOpenTour}>
                  <Compass className="w-3.5 h-3.5" />
                  Replay Quick Start
                </Button>
              )}
              {onOpenFullTour && (
                <Button variant="ghost" size="sm" onClick={onOpenFullTour}>
                  Full OS Walkthrough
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SpotlightCard className="p-6 space-y-5">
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

          <div className="grid grid-cols-2 gap-4">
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

        <SpotlightCard className="p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-ink">Currency &amp; Grading</h2>
          <div>
            <label htmlFor="currency-select" className="text-xs text-ink-muted block mb-2">
              Display Currency (preserves original amounts to avoid rounding drift)
            </label>
            <select
              id="currency-select"
              value={profile.currencyCode}
              onChange={(e) => void onChangeCurrency(e.target.value as CurrencyCode)}
              className="w-full h-10 rounded-full border border-input bg-surface px-4 text-xs text-ink"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol.trim()}) — {c.name}
                </option>
              ))}
            </select>
          </div>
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
        </SpotlightCard>
      </div>

      {/* Personal Environment: Capabilities, Overview Sections & AI Architect (Never deletes records!) */}
      <SpotlightCard className="p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
              Personal Environment
            </p>
            <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
              Capabilities &amp; Overview Layout
            </h2>
            <p className="text-xs text-ink-muted mt-1 max-w-xl">
              Hiding updates visibility only — saved records remain intact and return whenever you switch a capability back on.
            </p>
            {environmentConfig?.architectSummary && (
              <p className="mt-2 text-[11px] text-ink-secondary bg-canvas border border-rule rounded-2xl px-3.5 py-2 max-w-xl">
                {environmentConfig.architectSummary}
              </p>
            )}
          </div>
          {onOpenArchitect && (
            <Button size="sm" onClick={onOpenArchitect} className="shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              Personalise my FORMA
            </Button>
          )}
        </div>

        {environmentConfig && onToggleCapability ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {CAPABILITY_CATALOG.map((cap) => {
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
                      <span className="font-mono text-[10px] uppercase shrink-0">
                        {enabled ? 'On' : 'Hidden'}
                      </span>
                    </div>
                    <p className={cn('text-[10px] font-mono uppercase mt-1', enabled ? 'opacity-70' : 'text-ink-muted')}>
                      Inside {cap.destination}
                    </p>
                    <p className={cn('text-xs mt-1.5 leading-relaxed', enabled ? 'opacity-85' : 'text-ink-muted')}>
                      {cap.description}
                    </p>
                  </button>
                );
              })}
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
          </>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {MODULE_META.map((mod) => {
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
                    <span className="font-mono text-[10px] uppercase">{enabled ? 'On' : 'Hidden'}</span>
                  </div>
                  <p className={cn('text-xs mt-1', enabled ? 'opacity-80' : 'text-ink-muted')}>{mod.desc}</p>
                </button>
              );
            })}
          </div>
        )}
      </SpotlightCard>

      {/* Safe Data Portability (Merge & Stage-Verify-Prune Replace) */}
      <SpotlightCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Data Portability &amp; Recovery</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Imports scan the full remote ID set before Merge, and use Stage-Verify-Prune for Replace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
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
                  <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Validated {validation.totalRecords} record(s)
                  </p>
                  {conflictReport && (
                    <span className="font-mono text-[11px] text-ink-muted">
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
                      importMode === 'replace' ? 'bg-danger text-white border-danger' : 'bg-surface border-rule text-ink'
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
                    <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted">
                      <span className="uppercase">{progress.phase}</span>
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
    </div>
  );
}
