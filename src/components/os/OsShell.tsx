import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowUp,
  BookOpen,
  CheckSquare,
  Dumbbell,
  Feather,
  HelpCircle,
  Inbox,
  LayoutGrid,
  Menu,
  Moon,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  EnvironmentConfig,
  ReadingWidthPreference,
  SaveState,
  UserLifeProfile,
  WorkspaceView,
} from '../../types/os';
import { isCapabilityEnabled } from '../../core/environment';
import { getAreaMeta } from '../../core/lifeProfile';
import { isWeekendDate } from '../../core/reviewAnalytics';
import { FormaMark } from '../FormaMark';
import { MOTION_SPRING, ScrollProgressRail } from '../MotionPrimitives';
import { SaveStateBadge } from './SaveStateBadge';
import { OfflineIndicator, PWAInstallButton } from './PwaControls';
import { cn } from '../../lib/utils';

interface OsShellProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  environmentConfig: EnvironmentConfig;
  userLifeProfile?: UserLifeProfile;
  readingWidth: ReadingWidthPreference;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  onOpenCapture: () => void;
  onOpenAi: () => void;
  onOpenArchitect: () => void;
  onOpenGuide: () => void;
  showResumeTour?: boolean;
  onResumeTour?: () => void;
  onOpenSync: () => void;
  onGoLanding: () => void;
  saveState: SaveState;
  mode: 'preview' | 'cloud';
  failedCount: number;
  inboxCount: number;
  isPro?: boolean;
  trialActive?: boolean;
  trialDaysRemaining?: number;
  billingStatus?: 'free' | 'active' | 'trialing' | 'past_due' | 'canceled';
  cancelAtPeriodEnd?: boolean;
  onOpenBilling?: () => void;
  children: React.ReactNode;
}

interface NavTabItem {
  id: string;
  label: string;
  view: WorkspaceView;
  icon: React.ComponentType<{ className?: string }>;
  matchViews: WorkspaceView[];
}

const WIDTH_CLASS: Record<ReadingWidthPreference, string> = {
  narrow: 'max-w-[960px]',
  standard: 'max-w-[1200px]',
  wide: 'max-w-[1360px]',
};

function iconForView(view: WorkspaceView): React.ComponentType<{ className?: string }> {
  switch (view) {
    case 'command':
      return LayoutGrid;
    case 'tasks':
    case 'projects':
    case 'calendar':
      return CheckSquare;
    case 'habits':
    case 'reset':
      return Activity;
    case 'health':
      return Dumbbell;
    case 'inbox':
      return Inbox;
    case 'vault':
    case 'student':
      return BookOpen;
    case 'contacts':
    case 'agency':
      return Users;
    case 'create':
      return Feather;
    default:
      return LayoutGrid;
  }
}

function matchViewsForTab(view: WorkspaceView): WorkspaceView[] {
  if (view === 'tasks' || view === 'projects' || view === 'calendar') {
    return ['tasks', 'projects', 'calendar'];
  }
  if (view === 'habits') {
    return ['habits'];
  }
  if (view === 'health') {
    return ['health'];
  }
  if (view === 'vault' || view === 'contacts') {
    return ['vault', 'contacts'];
  }
  return [view];
}

export function OsShell({
  activeView,
  onSelectView,
  environmentConfig,
  userLifeProfile,
  readingWidth,
  isDark,
  onToggleTheme,
  onOpenSearch,
  onOpenCapture,
  onOpenAi,
  onOpenArchitect,
  onOpenGuide,
  onOpenSync,
  onGoLanding,
  saveState,
  mode,
  failedCount,
  inboxCount,
  isPro = false,
  trialActive = false,
  trialDaysRemaining = 0,
  billingStatus,
  cancelAtPeriodEnd = false,
  onOpenBilling,
  children,
}: OsShellProps) {
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [showTopBtn, setShowTopBtn] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const effectiveLifeProfile = userLifeProfile ?? environmentConfig.userLifeProfile;
  const isWeekend = useMemo(() => isWeekendDate(), []);

  // Build calm primary nav: Today + up to 3 tabs matching selected Focus Areas
  const primaryNavItems = useMemo<NavTabItem[]>(() => {
    const todayTab: NavTabItem = {
      id: 'today',
      label: 'Today',
      view: 'command',
      icon: LayoutGrid,
      matchViews: ['command'],
    };

    const primaryAreas =
      effectiveLifeProfile && Array.isArray(effectiveLifeProfile.primaryAreas)
        ? effectiveLifeProfile.primaryAreas
        : [];

    const dynamicTabs: NavTabItem[] = [];
    const seenViews = new Set<WorkspaceView>(['command']);

    for (const areaId of primaryAreas) {
      if (dynamicTabs.length >= 3) break;
      const meta = getAreaMeta(areaId);
      let resolvedView: WorkspaceView = meta.defaultView;

      if (resolvedView === 'habits' && !isCapabilityEnabled(environmentConfig, 'habits')) {
        resolvedView = isCapabilityEnabled(environmentConfig, 'health') ? 'health' : 'reset';
      } else if (resolvedView === 'health' && !isCapabilityEnabled(environmentConfig, 'health')) {
        resolvedView = isCapabilityEnabled(environmentConfig, 'habits') ? 'habits' : 'reset';
      } else if (resolvedView === 'contacts' && !isCapabilityEnabled(environmentConfig, 'contacts')) {
        resolvedView = 'vault';
      }

      if (seenViews.has(resolvedView)) continue;
      seenViews.add(resolvedView);

      dynamicTabs.push({
        id: areaId,
        label: meta.shortLabel,
        view: resolvedView,
        icon: iconForView(resolvedView),
        matchViews: matchViewsForTab(resolvedView),
      });
    }

    // Calm default if user hasn't picked focus areas yet: Today + Work (+ Habits when enabled)
    if (dynamicTabs.length === 0) {
      seenViews.add('tasks');
      dynamicTabs.push({
        id: 'default-work',
        label: 'Work',
        view: 'tasks',
        icon: CheckSquare,
        matchViews: ['tasks', 'projects', 'calendar'],
      });
      if (isCapabilityEnabled(environmentConfig, 'habits')) {
        seenViews.add('habits');
        dynamicTabs.push({
          id: 'default-habits',
          label: 'Habits',
          view: 'habits',
          icon: Activity,
          matchViews: ['habits'],
        });
      }
    }

    // Surface dedicated Gym tab when Gym & Training is enabled and there is room in the calm 3-tab cap
    if (
      isCapabilityEnabled(environmentConfig, 'health') &&
      !seenViews.has('health') &&
      dynamicTabs.length < 3
    ) {
      seenViews.add('health');
      dynamicTabs.push({
        id: 'gym',
        label: 'Gym',
        view: 'health',
        icon: Dumbbell,
        matchViews: ['health'],
      });
    }

    return [todayTab, ...dynamicTabs];
  }, [effectiveLifeProfile, environmentConfig]);

  // Extra enabled modules accessible quietly inside the compact More menu
  const extraEnabledLinks = useMemo<Array<{ view: WorkspaceView; label: string }>>(() => {
    const coveredViews = new Set<WorkspaceView>();
    for (const tab of primaryNavItems) {
      for (const mv of tab.matchViews) coveredViews.add(mv);
    }

    const candidates: Array<{ view: WorkspaceView; label: string; enabled: boolean }> = [
      { view: 'inbox', label: 'Inbox', enabled: true },
      { view: 'tasks', label: 'Work & Tasks', enabled: true },
      { view: 'habits', label: 'Habits', enabled: isCapabilityEnabled(environmentConfig, 'habits') },
      { view: 'health', label: 'Gym', enabled: isCapabilityEnabled(environmentConfig, 'health') },
      { view: 'vault', label: 'Notes Vault', enabled: true },
      { view: 'contacts', label: 'CRM & People', enabled: isCapabilityEnabled(environmentConfig, 'contacts') },
      { view: 'create', label: 'Create Studio', enabled: true },
      { view: 'reset', label: 'Weekly Review', enabled: true },
      { view: 'student', label: 'Academics', enabled: isCapabilityEnabled(environmentConfig, 'academics') },
      { view: 'agency', label: 'Agency', enabled: isCapabilityEnabled(environmentConfig, 'agency') },
      { view: 'finance', label: 'Finance', enabled: isCapabilityEnabled(environmentConfig, 'finance') },
    ];

    return candidates
      .filter((item) => item.enabled && !coveredViews.has(item.view))
      .map(({ view, label }) => ({ view, label }));
  }, [primaryNavItems, environmentConfig]);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 420;
      setShowTopBtn((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileSheetOpen && !moreMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
        setMoreMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        moreMenuOpen &&
        moreMenuRef.current &&
        e.target instanceof Node &&
        !moreMenuRef.current.contains(e.target)
      ) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileSheetOpen, moreMenuOpen]);

  const moreActive =
    activeView === 'settings' || extraEnabledLinks.some((m) => m.view === activeView);

  const mobileColsClass =
    primaryNavItems.length === 2
      ? 'grid-cols-3'
      : primaryNavItems.length === 3
      ? 'grid-cols-4'
      : 'grid-cols-5';

  return (
    <div className="min-h-screen bg-canvas text-ink overflow-x-clip flex flex-col">
      <ScrollProgressRail />

      {/* Architectural Hairline Header: Brand · Primary Tabs · Search / Capture / More */}
      <header className="sticky top-0 z-40 h-14 border-b border-rule bg-surface/88 backdrop-blur-md">
        <div
          className={cn(
            'mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4',
            WIDTH_CLASS[readingWidth]
          )}
        >
          {/* Left: Brand + Sync Status */}
          <div className="flex items-center gap-3 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onGoLanding}
              className="h-9 flex items-center gap-2 text-ink whitespace-nowrap cursor-pointer hover:opacity-75 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md pr-1"
              aria-label="FORMA home"
            >
              <FormaMark className="w-4 h-4 text-ink shrink-0" />
              <span className="font-display text-xs sm:text-[13px] font-semibold tracking-[0.1em]">
                FORMA
              </span>
            </button>
            <span className="hidden md:block w-px h-4 bg-rule shrink-0" aria-hidden="true" />
            <div className="hidden md:block">
              <SaveStateBadge
                saveState={saveState}
                mode={mode}
                failedCount={failedCount}
                onOpenSync={onOpenSync}
              />
            </div>
            {mode === 'cloud' && (saveState !== 'saved' || failedCount > 0) && (
              <div className="md:hidden">
                <SaveStateBadge
                  saveState={saveState}
                  mode={mode}
                  failedCount={failedCount}
                  onOpenSync={onOpenSync}
                />
              </div>
            )}
          </div>

          {/* Center: Clean Editorial Hairline Tabs (Today + 2–3 Focus Areas) */}
          <nav
            data-tour="top-nav"
            aria-label="Primary workspace navigation"
            className="hidden lg:flex items-center h-full gap-1"
          >
            {primaryNavItems.map((item) => {
              const active = item.matchViews.includes(activeView);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.view)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative h-full px-3.5 text-xs font-medium whitespace-nowrap cursor-pointer flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                    active
                      ? 'text-ink'
                      : 'text-ink-muted hover:text-ink'
                  )}
                >
                  <span>{item.label}</span>
                  {item.view === 'inbox' && inboxCount > 3 && (
                    <span className="font-mono text-[10px] leading-none tabular-nums text-ink-muted">
                      {inboxCount}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="os-nav-indicator"
                      transition={MOTION_SPRING}
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-[1.5px] bg-ink"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Search, Capture & Compact More Menu */}
          <div data-tour="top-actions" className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-tour="search-btn"
              onClick={onOpenSearch}
              aria-label="Search workspace"
              title="Search everything (⌘K)"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-lg border border-rule bg-canvas/55 text-ink-secondary hover:text-ink hover:border-rule-strong inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline text-xs font-medium">Search</span>
              <span className="hidden xl:inline font-mono text-[10px] tracking-wider text-ink-muted">⌘K</span>
            </button>

            <button
              type="button"
              data-tour="capture-btn"
              onClick={onOpenCapture}
              aria-label="Quick capture"
              title="Capture anything (C)"
              className="h-9 px-3 sm:px-3.5 rounded-lg bg-accent text-accent-ink hover:bg-accent-hover inline-flex items-center gap-1.5 text-xs font-medium transition-[transform,colors] duration-150 active:scale-[0.97] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Capture</span>
            </button>

            {/* Desktop Compact More Menu */}
            <div ref={moreMenuRef} className="relative hidden lg:block">
              <button
                type="button"
                data-tour="settings-btn"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                aria-label="More views, settings, and modules"
                className={cn(
                  'h-9 w-9 rounded-lg border inline-flex items-center justify-center transition-colors duration-150 cursor-pointer',
                  moreActive || moreMenuOpen
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface text-ink-secondary hover:text-ink border-rule hover:border-rule-strong'
                )}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="More menu"
                  className="forma-page-enter absolute right-0 mt-2 w-60 rounded-xl border border-rule-strong bg-surface p-1.5 shadow-lg z-50 space-y-0.5"
                >
                  {extraEnabledLinks.length > 0 && (
                    <>
                      <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-ink-muted">
                        More views
                      </p>
                      <div className="max-h-[42svh] overflow-y-auto forma-scroll space-y-0.5">
                        {extraEnabledLinks.map((mod) => {
                          const active = activeView === mod.view;
                          return (
                            <button
                              key={mod.view}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMoreMenuOpen(false);
                                onSelectView(mod.view);
                              }}
                              className={cn(
                                'w-full min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                                active
                                  ? 'bg-accent text-accent-ink'
                                  : 'text-ink hover:bg-canvas'
                              )}
                            >
                              <span className="truncate">{mod.label}</span>
                              {mod.view === 'inbox' && inboxCount > 3 && (
                                <span className="font-mono text-[10px] tabular-nums opacity-75">
                                  {inboxCount}
                                </span>
                              )}
                              {mod.view === 'reset' && isWeekend && (
                                <span
                                  className={cn(
                                    'shrink-0 font-mono text-[10px] tracking-wide',
                                    active
                                      ? 'opacity-80'
                                      : 'text-ink-muted font-medium'
                                  )}
                                >
                                  Weekend
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="my-1 border-t border-rule" />
                    </>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onSelectView('settings');
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <span>Settings &amp; Modules</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenArchitect();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <span>Environment Architect</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenAi();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <span>FORMA AI</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-tour="guide-btn"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenGuide();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <HelpCircle className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      <span>Shortcuts &amp; Guide</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-ink-muted">?</kbd>
                  </button>

                  {onOpenBilling && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onOpenBilling();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        <span>
                          {billingStatus === 'past_due'
                            ? 'Fix Pro Payment'
                            : isPro
                            ? 'FORMA Pro Membership'
                            : trialActive
                            ? 'FORMA Pro Trial'
                            : 'Upgrade to FORMA Pro'}
                        </span>
                      </span>
                      {billingStatus === 'past_due' ? (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-danger">
                          Past due
                        </span>
                      ) : isPro && cancelAtPeriodEnd ? (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                          Ending
                        </span>
                      ) : isPro ? (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                          Active
                        </span>
                      ) : trialActive && typeof trialDaysRemaining === 'number' ? (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted tabular-nums">
                          {trialDaysRemaining}d left
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted tabular-nums">
                          $2/mo
                        </span>
                      )}
                    </button>
                  )}

                  <PWAInstallButton variant="menu" onActionDone={() => setMoreMenuOpen(false)} />

                  <div className="my-1 border-t border-rule" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      {isDark ? (
                        <Sun className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      )}
                      <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-ink-muted">D</kbd>
                  </button>

                  <div className="mt-1 pt-2 px-2.5 pb-1 border-t border-rule flex items-center justify-between text-[10px] font-mono text-ink-muted">
                    <span>FORMA by Amstreem</span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-label="Open menu and settings"
              className="lg:hidden h-9 w-9 rounded-lg bg-surface border border-rule text-ink inline-flex items-center justify-center cursor-pointer hover:border-rule-strong transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with Generous Safe-Area Bottom Clearance */}
      <main
        className={cn(
          'w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-32 pb-[calc(8rem+env(safe-area-inset-bottom))] flex-1 min-w-0',
          WIDTH_CLASS[readingWidth]
        )}
      >
        {children}
      </main>

      {/* Calm Return-to-Top button for long workspace views */}
      {showTopBtn && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Return to top"
          className="forma-page-enter hidden md:inline-flex fixed right-4 bottom-24 lg:right-6 lg:bottom-8 z-30 h-9 w-9 rounded-lg bg-surface/95 backdrop-blur-sm border border-rule-strong text-ink items-center justify-center hover:bg-canvas transition-colors duration-150 active:scale-[0.96] cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Mobile Bottom Navigation mirroring Today + 2–3 Focus Areas + More */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/94 backdrop-blur-md border-t border-rule pb-[env(safe-area-inset-bottom)]"
      >
        <div className={cn('grid h-14 max-w-lg mx-auto px-0.5', mobileColsClass)}>
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const active = item.matchViews.includes(activeView);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.view)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 min-h-[46px] transition-colors cursor-pointer',
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink-secondary'
                )}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 top-0 h-[1.5px] bg-ink"
                  />
                )}
                <span className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {item.view === 'inbox' && inboxCount > 3 && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-accent text-accent-ink font-mono text-[9px] leading-[14px] text-center tabular-nums">
                      {inboxCount > 9 ? '9+' : inboxCount}
                    </span>
                  )}
                </span>
                <span className={cn('text-[10px] leading-none', active ? 'font-semibold' : 'font-medium')}>
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-1 min-h-[46px] transition-colors cursor-pointer',
              mobileSheetOpen || moreActive
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink-secondary'
            )}
          >
            {moreActive && !mobileSheetOpen && (
              <span
                aria-hidden="true"
                className="absolute inset-x-3 top-0 h-[1.5px] bg-ink"
              />
            )}
            <span className="relative">
              <MoreHorizontal className="w-[18px] h-[18px]" />
            </span>
            <span className={cn('text-[10px] leading-none', moreActive || mobileSheetOpen ? 'font-semibold' : 'font-medium')}>More</span>
          </button>
        </div>
      </nav>

      {/* Clean Mobile Menu Sheet */}
      <AnimatePresence>
        {mobileSheetOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSheetOpen(false)}
              className="lg:hidden fixed inset-0 z-[55] bg-black/45"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-label="Workspace menu"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={MOTION_SPRING}
              className="lg:hidden fixed inset-x-0 bottom-0 z-[60] rounded-t-2xl bg-surface border-t border-rule-strong p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 max-h-[82svh] overflow-y-auto forma-scroll"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FormaMark className="w-4 h-4 text-ink" />
                  <span className="font-display text-sm font-semibold">More</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close menu"
                  className="h-9 w-9 rounded-lg bg-canvas border border-rule text-ink inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pb-3 border-b border-rule">
                <SaveStateBadge
                  saveState={saveState}
                  mode={mode}
                  failedCount={failedCount}
                  onOpenSync={() => {
                    setMobileSheetOpen(false);
                    onOpenSync();
                  }}
                />
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="min-h-[38px] px-3 rounded-lg bg-canvas border border-rule text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {isDark ? 'Light mode' : 'Dark mode'}
                </button>
              </div>

              <div className="space-y-2">
                {extraEnabledLinks.length > 0 && (
                  <div className="space-y-1.5 pb-2 border-b border-rule">
                    <p className="text-xs font-medium text-ink-muted">
                      More views
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {extraEnabledLinks.map((mod) => {
                        const active = activeView === mod.view;
                        return (
                          <button
                            key={mod.view}
                            type="button"
                            onClick={() => {
                              setMobileSheetOpen(false);
                              onSelectView(mod.view);
                            }}
                            className={cn(
                              'min-h-[42px] px-3 py-2 rounded-lg border text-left text-xs font-medium transition-colors cursor-pointer flex items-center justify-between gap-1.5',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <span className="truncate">{mod.label}</span>
                            {mod.view === 'reset' && isWeekend && (
                              <span
                                className={cn(
                                  'shrink-0 font-mono text-[10px]',
                                  active ? 'opacity-80' : 'text-ink-muted font-medium'
                                )}
                              >
                                Weekend
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    onSelectView('settings');
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink min-h-[48px] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-ink-muted shrink-0" />
                    <span>Settings &amp; Modules</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    onOpenArchitect();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink min-h-[48px] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <SlidersHorizontal className="w-4 h-4 text-ink-muted shrink-0" />
                    <span>Environment Architect</span>
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onOpenAi();
                    }}
                    className="min-h-[46px] px-3.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    FORMA AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onOpenGuide();
                    }}
                    className="min-h-[46px] px-3.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink-secondary inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4" />
                    Shortcuts
                  </button>
                </div>

                {onOpenBilling && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onOpenBilling();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink min-h-[48px] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-ink-muted shrink-0" />
                      <span>
                        {billingStatus === 'past_due'
                          ? 'Fix Pro Payment'
                          : isPro
                          ? 'FORMA Pro Membership'
                          : trialActive
                          ? 'FORMA Pro Trial'
                          : 'Upgrade to FORMA Pro'}
                      </span>
                    </span>
                    {billingStatus === 'past_due' ? (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-danger">
                        Past due
                      </span>
                    ) : isPro && cancelAtPeriodEnd ? (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        Ending
                      </span>
                    ) : isPro ? (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        Active
                      </span>
                    ) : trialActive && typeof trialDaysRemaining === 'number' ? (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted tabular-nums">
                        {trialDaysRemaining}d left
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted tabular-nums">
                        $2/mo
                      </span>
                    )}
                  </button>
                )}

                <PWAInstallButton
                  variant="settings"
                  className="w-full min-h-[44px] rounded-xl"
                  onActionDone={() => setMobileSheetOpen(false)}
                />

                <p className="pt-2 text-center font-mono text-[10px] text-ink-muted">
                  FORMA by Amstreem · forma.amstreem.com
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <OfflineIndicator />
    </div>
  );
}
