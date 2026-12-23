import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowUp,
  BookOpen,
  CheckSquare,
  Feather,
  Grid2x2,
  HelpCircle,
  LayoutGrid,
  Menu,
  Moon,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  EnvironmentConfig,
  PrimaryDestination,
  ReadingWidthPreference,
  SaveState,
  UserLifeProfile,
  WorkspaceView,
} from '../../types/os';
import {
  isCapabilityEnabled,
  PRIMARY_DESTINATIONS,
  resolveDefaultViewForDestination,
  viewToDestination,
} from '../../core/environment';
import { ALL_MODULES_CATALOG, getAreaMeta } from '../../core/lifeProfile';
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

const WIDTH_CLASS: Record<ReadingWidthPreference, string> = {
  narrow: 'max-w-[960px]',
  standard: 'max-w-[1280px]',
  wide: 'max-w-[1440px]',
};

const DEST_ICON: Record<PrimaryDestination, React.ComponentType<{ className?: string }>> = {
  overview: LayoutGrid,
  organise: CheckSquare,
  knowledge: BookOpen,
  create: Feather,
  growth: Activity,
};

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
  showResumeTour = false,
  onResumeTour,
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
  const [allModulesOpen, setAllModulesOpen] = useState(false);
  const [showTopBtn, setShowTopBtn] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const allModulesRef = useRef<HTMLDivElement>(null);
  const activeDest = viewToDestination(activeView);
  const effectiveLifeProfile = userLifeProfile ?? environmentConfig.userLifeProfile;
  const hasPinnedAreas = Boolean(
    effectiveLifeProfile &&
    Array.isArray(effectiveLifeProfile.primaryAreas) &&
    effectiveLifeProfile.primaryAreas.length > 0
  );
  const pinnedNavItems = hasPinnedAreas
    ? [
        { id: 'overview', label: 'Overview', shortLabel: 'Overview', view: 'command' as WorkspaceView, dest: 'overview' as PrimaryDestination },
        ...(effectiveLifeProfile?.primaryAreas ?? []).map((areaId) => {
          const meta = getAreaMeta(areaId);
          let resolvedView = meta.defaultView;
          if (resolvedView === 'habits' && !isCapabilityEnabled(environmentConfig, 'habits')) {
            resolvedView = isCapabilityEnabled(environmentConfig, 'health') ? 'health' : 'reset';
          } else if (resolvedView === 'health' && !isCapabilityEnabled(environmentConfig, 'health')) {
            resolvedView = isCapabilityEnabled(environmentConfig, 'habits') ? 'habits' : 'reset';
          } else if (resolvedView === 'contacts' && !isCapabilityEnabled(environmentConfig, 'contacts')) {
            resolvedView = 'vault';
          } else if (resolvedView === 'student' && !isCapabilityEnabled(environmentConfig, 'academics')) {
            resolvedView = 'vault';
          } else if (resolvedView === 'agency' && !isCapabilityEnabled(environmentConfig, 'agency')) {
            resolvedView = 'tasks';
          } else if (resolvedView === 'finance' && !isCapabilityEnabled(environmentConfig, 'finance')) {
            resolvedView = 'tasks';
          }
          return {
            id: areaId,
            label: meta.label,
            shortLabel: meta.shortLabel,
            view: resolvedView,
            dest: viewToDestination(resolvedView),
          };
        }),
      ]
    : [];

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
    if (!mobileSheetOpen && !moreMenuOpen && !allModulesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
        setMoreMenuOpen(false);
        setAllModulesOpen(false);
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
      if (
        allModulesOpen &&
        allModulesRef.current &&
        e.target instanceof Node &&
        !allModulesRef.current.contains(e.target)
      ) {
        setAllModulesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileSheetOpen, moreMenuOpen, allModulesOpen]);

  const defaultViewForDest = (dest: PrimaryDestination): WorkspaceView =>
    resolveDefaultViewForDestination(environmentConfig, dest);

  return (
    <div className="min-h-screen forma-dot-canvas text-ink overflow-x-clip flex flex-col">
      <ScrollProgressRail />

      {/* Calm 3-Zone Top Header */}
      <header className="sticky top-0 z-30 px-2.5 sm:px-5 pt-2 sm:pt-3 pointer-events-none">
        <div className={cn('mx-auto flex items-center justify-between gap-2', WIDTH_CLASS[readingWidth])}>
          {/* Left: Brand + Sync Status */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoLanding}
              className="h-11 px-3.5 rounded-full bg-surface/96 border border-rule forma-float-shadow flex items-center gap-2 text-ink whitespace-nowrap cursor-pointer hover:bg-surface transition-colors"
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

          {/* Center: Pinned Primary Areas (when personalized) or Five Primary Destinations + All Modules Switcher */}
          <nav
            data-tour="top-nav"
            aria-label="Primary workspace navigation"
            className="pointer-events-auto hidden lg:flex items-center gap-0.5 p-1.5 rounded-full bg-surface/96 border border-rule forma-float-shadow text-xs font-medium"
          >
            {hasPinnedAreas
              ? pinnedNavItems.map((item) => {
                  const active =
                    item.view === 'command'
                      ? activeView === 'command'
                      : activeView === item.view;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectView(item.view)}
                      className={cn(
                        'px-4 py-1.5 rounded-full transition-[color,background-color] duration-150 whitespace-nowrap cursor-pointer flex items-center gap-1.5',
                        active ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                      )}
                    >
                      <span>{item.shortLabel}</span>
                      {item.view === 'inbox' && inboxCount > 0 && (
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
                })
              : PRIMARY_DESTINATIONS.map((dest) => {
                  const active = activeView !== 'settings' && activeDest === dest.id;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => onSelectView(defaultViewForDest(dest.id))}
                      className={cn(
                        'px-4 py-1.5 rounded-full transition-[color,background-color] duration-150 whitespace-nowrap cursor-pointer flex items-center gap-1.5',
                        active ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                      )}
                    >
                      <span>{dest.label}</span>
                      {dest.id === 'knowledge' && inboxCount > 0 && (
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

            <div ref={allModulesRef} className="relative">
              <button
                type="button"
                onClick={() => setAllModulesOpen((v) => !v)}
                aria-expanded={allModulesOpen}
                aria-haspopup="menu"
                aria-label="All Modules"
                className={cn(
                  'px-3.5 py-1.5 rounded-full transition-[color,background-color] duration-150 whitespace-nowrap cursor-pointer flex items-center gap-1.5',
                  allModulesOpen
                    ? 'bg-canvas text-ink border border-rule-strong'
                    : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                )}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>All Modules</span>
              </button>

              {allModulesOpen && (
                <div
                  role="menu"
                  aria-label="All workspace modules"
                  className="forma-page-enter absolute right-0 mt-2.5 w-[420px] rounded-[24px] border border-rule-strong bg-surface p-4 forma-float-shadow z-50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-rule">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                      All Modules
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAllModulesOpen(false);
                        onOpenArchitect();
                      }}
                      className="text-[11px] font-medium text-ink hover:underline underline-offset-4 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      Customize Environment
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-[60svh] overflow-y-auto forma-scroll">
                    {ALL_MODULES_CATALOG.map((mod) => {
                      const active = activeView === mod.view;
                      return (
                        <button
                          key={mod.view}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAllModulesOpen(false);
                            onSelectView(mod.view);
                          }}
                          className={cn(
                            'rounded-xl px-3 py-2 text-left transition-colors cursor-pointer flex flex-col gap-0.5',
                            active
                              ? 'bg-accent text-accent-ink'
                              : 'hover:bg-canvas text-ink'
                          )}
                        >
                          <span className="text-xs font-medium">{mod.label}</span>
                          <span className={cn('text-[10px] leading-tight truncate', active ? 'opacity-80' : 'text-ink-muted')}>
                            {mod.description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Right: 4 Focused Global Actions (Search, AI, Capture, More Menu) */}
          <div data-tour="top-actions" className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-tour="search-btn"
              onClick={onOpenSearch}
              aria-label="Search workspace"
              title="Search everything (⌘K)"
              className="h-11 w-11 sm:w-auto sm:px-3.5 rounded-full bg-surface/96 border border-rule forma-float-shadow text-ink-secondary hover:text-ink inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline text-xs font-medium">Search</span>
              <span className="hidden xl:inline font-mono text-[10px] tracking-wider text-ink-muted">⌘K</span>
            </button>

            <button
              type="button"
              onClick={onOpenAi}
              aria-label="Open FORMA AI"
              title="FORMA AI (⌘J)"
              className="h-11 w-11 sm:w-auto sm:px-3.5 rounded-full bg-surface/96 border border-rule forma-float-shadow text-ink hover:bg-surface inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">AI</span>
            </button>

            <button
              type="button"
              data-tour="capture-btn"
              onClick={onOpenCapture}
              aria-label="Quick capture"
              title="Capture anything (C)"
              className="h-11 px-3.5 sm:px-4 rounded-full bg-accent text-accent-ink forma-float-shadow hover:bg-accent-hover inline-flex items-center gap-1.5 text-xs font-medium transition-[transform,colors] active:scale-[0.95] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Capture</span>
            </button>

            {/* Desktop Consolidated More Menu */}
            <div ref={moreMenuRef} className="relative hidden lg:block">
              <button
                type="button"
                data-tour="settings-btn"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                aria-label="Workspace options, theme, guide, and settings"
                className={cn(
                  'h-11 w-11 rounded-full border forma-float-shadow inline-flex items-center justify-center transition-colors cursor-pointer',
                  activeView === 'settings' || moreMenuOpen
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface/96 text-ink-secondary hover:text-ink border-rule'
                )}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  className="forma-page-enter absolute right-0 mt-2 w-60 rounded-2xl border border-rule-strong bg-surface p-2 forma-float-shadow z-50 space-y-1"
                >
                    {showResumeTour && onResumeTour && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onResumeTour();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-canvas border border-rule text-xs font-medium text-ink hover:border-rule-strong transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>Resume walkthrough</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onOpenArchitect();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      <span>Personalise my FORMA</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onSelectView('settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      <span>Settings &amp; Modules</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-tour="guide-btn"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onOpenGuide();
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <HelpCircle className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        <span>Guide &amp; Shortcuts</span>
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
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        {isDark ? (
                          <Sun className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        )}
                        <span>{isDark ? 'Light appearance' : 'Dark appearance'}</span>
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
              className="lg:hidden h-11 w-11 rounded-full bg-surface/96 border border-rule forma-float-shadow text-ink inline-flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with Mobile Safe-Area Bottom Clearance */}
      <main
        className={cn(
          'w-full mx-auto px-3 sm:px-5 pt-4 sm:pt-6 pb-28 lg:pb-16 flex-1 min-w-0',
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
          className="forma-page-enter fixed right-4 bottom-20 lg:right-6 lg:bottom-6 z-20 h-11 w-11 rounded-full bg-surface/96 border border-rule-strong text-ink inline-flex items-center justify-center forma-float-shadow hover:bg-canvas transition-colors active:scale-[0.94] cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Mobile-First Bottom Navigation for the 5 Primary Destinations */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/96 border-t border-rule pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14 max-w-lg mx-auto px-0.5">
          {PRIMARY_DESTINATIONS.map((dest) => {
            const Icon = DEST_ICON[dest.id];
            const active = activeView !== 'settings' && activeDest === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => onSelectView(defaultViewForDest(dest.id))}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-2xl mx-0.5 my-1 transition-colors cursor-pointer',
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink-secondary'
                )}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 top-0.5 h-0.5 rounded-full bg-accent"
                  />
                )}
                <span className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {dest.id === 'knowledge' && inboxCount > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-accent text-accent-ink font-mono text-[9px] leading-[14px] text-center tabular-nums">
                      {inboxCount > 9 ? '9+' : inboxCount}
                    </span>
                  )}
                </span>
                <span className={cn('text-[10px] leading-none', active ? 'font-semibold' : 'font-medium')}>
                  {dest.shortLabel}
                </span>
              </button>
            );
          })}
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
              className="lg:hidden fixed inset-0 z-40 bg-black/45"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-label="Workspace menu"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={MOTION_SPRING}
              className="lg:hidden fixed inset-x-0 bottom-0 z-50 rounded-t-[28px] bg-surface border-t border-rule-strong p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 max-h-[82svh] overflow-y-auto forma-scroll"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FormaMark className="w-4 h-4 text-ink" />
                  <span className="font-display text-sm font-semibold">Workspace Menu</span>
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
                  className="min-h-[44px] px-3.5 rounded-full bg-canvas border border-rule text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {isDark ? 'Light mode' : 'Dark mode'}
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    onOpenArchitect();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-invert text-invert-ink text-xs font-medium min-h-[48px] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <SlidersHorizontal className="w-4 h-4 shrink-0" />
                    <span>Personalise my FORMA</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-75">Tailor layout</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    onSelectView('settings');
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-canvas border border-rule text-xs font-medium text-ink min-h-[48px] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="w-4 h-4 text-ink-muted shrink-0" />
                    <span>Settings &amp; Modules</span>
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onOpenAi();
                    }}
                    className="min-h-[46px] px-3.5 rounded-2xl bg-canvas border border-rule text-xs font-medium text-ink inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    Ask FORMA AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onOpenGuide();
                    }}
                    className="min-h-[46px] px-3.5 rounded-2xl bg-canvas border border-rule text-xs font-medium text-ink-secondary inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4" />
                    Guide
                  </button>
                </div>

                <div className="pt-2 border-t border-rule space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                    All Modules
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ALL_MODULES_CATALOG.filter((m) => m.view !== 'settings').map((mod) => {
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
                            'min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer truncate',
                            active
                              ? 'bg-accent text-accent-ink border-accent'
                              : 'bg-canvas text-ink border-rule hover:border-rule-strong'
                          )}
                        >
                          {mod.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {showResumeTour && onResumeTour && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onResumeTour();
                    }}
                    className="w-full min-h-[46px] px-4 rounded-2xl border border-rule-strong bg-canvas text-xs font-medium text-ink inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume walkthrough
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
