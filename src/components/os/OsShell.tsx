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

    // Calm default if user hasn't picked focus areas yet: Today + Work + Habits
    if (dynamicTabs.length === 0) {
      dynamicTabs.push({
        id: 'default-work',
        label: 'Work',
        view: 'tasks',
        icon: CheckSquare,
        matchViews: ['tasks', 'projects', 'calendar'],
      });
      if (isCapabilityEnabled(environmentConfig, 'habits')) {
        dynamicTabs.push({
          id: 'default-habits',
          label: 'Habits',
          view: 'habits',
          icon: Activity,
          matchViews: ['habits'],
        });
      }
      if (isCapabilityEnabled(environmentConfig, 'health')) {
        dynamicTabs.push({
          id: 'default-gym',
          label: 'Gym',
          view: 'health',
          icon: Dumbbell,
          matchViews: ['health'],
        });
      }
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

  const mobileColsClass =
    primaryNavItems.length === 2
      ? 'grid-cols-3'
      : primaryNavItems.length === 3
      ? 'grid-cols-4'
      : 'grid-cols-5';

  return (
    <div className="min-h-screen forma-dot-canvas text-ink overflow-x-clip flex flex-col">
      <ScrollProgressRail />

      {/* Calm Top Header: Brand · Today + 2–3 Tabs · Search / Capture / More */}
      <header className="sticky top-0 z-40 px-2.5 sm:px-5 pt-2 sm:pt-3 pointer-events-none">
        <div className={cn('mx-auto flex items-center justify-between gap-2', WIDTH_CLASS[readingWidth])}>
          {/* Left: Brand + Sync Status */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoLanding}
              className="h-10 px-3.5 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow flex items-center gap-2 text-ink whitespace-nowrap cursor-pointer hover:bg-surface transition-colors duration-150"
              aria-label="FORMA home"
            >
              <FormaMark className="w-4 h-4 text-ink" />
              <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.06em]">
                FORMA
              </span>
            </button>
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

          {/* Center: Progressive Disclosure Tabs (Today + 2–3 Focus Areas) */}
          <nav
            data-tour="top-nav"
            aria-label="Primary workspace navigation"
            className="pointer-events-auto hidden lg:flex items-center gap-1 p-1 h-11 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-xs font-medium"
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
                    'h-9 px-3.5 rounded-full transition-[color,background-color] duration-150 whitespace-nowrap cursor-pointer flex items-center gap-1.5',
                    active
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                  )}
                >
                  <span>{item.label}</span>
                  {item.view === 'inbox' && inboxCount > 3 && (
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-full font-mono text-[10px] leading-none tabular-nums',
                        active ? 'bg-invert-chip text-accent-ink' : 'bg-surface-muted text-ink'
                      )}
                    >
                      {inboxCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Search, Capture & Compact More Menu */}
          <div data-tour="top-actions" className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-tour="search-btn"
              onClick={onOpenSearch}
              aria-label="Search workspace"
              title="Search everything (⌘K)"
              className="h-10 w-10 sm:w-auto sm:px-3.5 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-ink-secondary hover:text-ink inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline text-xs font-medium">Search</span>
              <span className="hidden xl:inline font-mono text-[10px] tracking-wider text-ink-muted">⌘K</span>
            </button>

            <button
              type="button"
              data-tour="capture-btn"
              onClick={onOpenCapture}
              aria-label="Quick capture"
              title="Capture anything (C)"
              className="h-10 px-3.5 sm:px-4 rounded-full bg-accent text-accent-ink forma-float-shadow hover:bg-accent-hover inline-flex items-center gap-1.5 text-xs font-medium transition-[transform,colors] duration-150 active:scale-[0.95] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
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
                  'relative h-10 w-10 rounded-full border forma-float-shadow inline-flex items-center justify-center transition-[transform,colors] duration-150 active:scale-[0.96] cursor-pointer',
                  activeView === 'settings' || moreMenuOpen
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface/92 backdrop-blur-md text-ink-secondary hover:text-ink border-rule'
                )}
              >
                <MoreHorizontal className="w-4 h-4" />
                {isWeekend && activeView !== 'reset' && !moreMenuOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-surface"
                  />
                )}
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  aria-label="More menu"
                  className="forma-page-enter absolute right-0 mt-2 w-60 rounded-2xl border border-rule-strong bg-surface p-2 forma-float-shadow z-50 space-y-1"
                >
                  {extraEnabledLinks.length > 0 && (
                    <>
                      <p className="px-3 pt-1.5 pb-1 text-xs font-medium text-ink-muted">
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
                                'w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer',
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
                                    'shrink-0 px-2 py-0.5 rounded-full font-mono text-[9px] uppercase tracking-wide',
                                    active
                                      ? 'bg-invert-chip text-accent-ink'
                                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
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
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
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
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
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
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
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
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <HelpCircle className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      <span>Shortcuts &amp; Guide</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-ink-muted">?</kbd>
                  </button>

                  <div className="my-1 border-t border-rule" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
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
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-label="Open menu and settings"
              className="lg:hidden h-10 w-10 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-ink inline-flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with Generous Safe-Area Bottom Clearance */}
      <main
        className={cn(
          'w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-32 pb-[calc(8rem+env(safe-area-inset-bottom))] flex-1 min-w-0',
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
          className="forma-page-enter fixed right-4 bottom-24 lg:right-6 lg:bottom-8 z-30 h-10 w-10 rounded-full bg-surface/92 backdrop-blur-md border border-rule-strong text-ink inline-flex items-center justify-center forma-float-shadow hover:bg-canvas transition-colors duration-150 active:scale-[0.94] cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Mobile Bottom Navigation mirroring Today + 2–3 Focus Areas + More */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/92 backdrop-blur-md border-t border-rule pb-[env(safe-area-inset-bottom)]"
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
                  'relative flex flex-col items-center justify-center gap-1 min-h-[46px] rounded-2xl mx-0.5 my-1 transition-colors cursor-pointer',
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink-secondary'
                )}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 top-0.5 h-0.5 rounded-full bg-accent"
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
              'relative flex flex-col items-center justify-center gap-1 min-h-[46px] rounded-2xl mx-0.5 my-1 transition-colors cursor-pointer',
              mobileSheetOpen || activeView === 'settings'
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink-secondary'
            )}
          >
            <span className="relative">
              <MoreHorizontal className="w-[18px] h-[18px]" />
              {isWeekend && activeView !== 'reset' && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-surface"
                />
              )}
            </span>
            <span className="text-[10px] leading-none font-medium">More</span>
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
              className="lg:hidden fixed inset-x-0 bottom-0 z-[60] rounded-t-[24px] bg-surface border-t border-rule-strong p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 max-h-[82svh] overflow-y-auto forma-scroll"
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
                  className="h-11 w-11 rounded-full bg-canvas text-ink inline-flex items-center justify-center cursor-pointer"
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
                  className="min-h-[44px] px-3.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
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
                              'min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer flex items-center justify-between gap-1.5',
                              active
                                ? 'bg-accent text-accent-ink border-accent'
                                : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                            )}
                          >
                            <span className="truncate">{mod.label}</span>
                            {mod.view === 'reset' && isWeekend && (
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'w-2 h-2 rounded-full shrink-0',
                                  active ? 'bg-accent-ink' : 'bg-amber-500'
                                )}
                              />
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
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
