import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  Compass,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  Inbox,
  LayoutGrid,
  Menu,
  Moon,
  Play,
  Plus,
  RefreshCcw,
  Search,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { OptionalModuleId, ReadingWidthPreference, SaveState, WorkspaceView } from '../../types/os';
import { FormaMark } from '../FormaMark';
import { MOTION_SPRING, ScrollProgressRail } from '../MotionPrimitives';
import { SaveStateBadge } from './OsPrimitives';
import { cn } from '../../lib/utils';

interface OsShellProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  enabledModules: OptionalModuleId[];
  readingWidth: ReadingWidthPreference;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  onOpenCapture: () => void;
  onOpenGuide: () => void;
  showResumeTour?: boolean;
  onResumeTour?: () => void;
  onOpenSync: () => void;
  onGoLanding: () => void;
  simpleMode?: boolean;
  saveState: SaveState;
  mode: 'preview' | 'cloud';
  failedCount: number;
  inboxCount: number;
  children: React.ReactNode;
}

interface NavGroupItem {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  moduleId?: OptionalModuleId;
}

const WIDTH_CLASS: Record<ReadingWidthPreference, string> = {
  narrow: 'max-w-[960px]',
  standard: 'max-w-[1280px]',
  wide: 'max-w-[1440px]',
};

export function OsShell({
  activeView,
  onSelectView,
  enabledModules,
  readingWidth,
  isDark,
  onToggleTheme,
  onOpenSearch,
  onOpenCapture,
  onOpenGuide,
  showResumeTour = false,
  onResumeTour,
  onOpenSync,
  onGoLanding,
  simpleMode = false,
  saveState,
  mode,
  failedCount,
  inboxCount,
  children,
}: OsShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const modulesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen && !mobileOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (moreOpen && modulesRef.current && !modulesRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen, mobileOpen]);

  const allPrimaryNav: NavGroupItem[] = [
    { id: 'command', label: 'Overview', icon: LayoutGrid },
    { id: 'inbox', label: 'Inbox', icon: Inbox, badge: inboxCount },
    { id: 'tasks', label: 'Work', icon: CheckSquare },
    { id: 'habits', label: 'Habits', icon: Activity },
    { id: 'vault', label: 'Vault', icon: BookOpen },
    { id: 'reset', label: 'Review', icon: RefreshCcw },
  ];

  const primaryNav = simpleMode
    ? allPrimaryNav.filter((item) => item.id !== 'inbox' && item.id !== 'vault')
    : allPrimaryNav;

  const isWorkActive = activeView === 'projects' || activeView === 'tasks' || activeView === 'calendar';
  const isHabitsActive = activeView === 'habits' || activeView === 'health';
  const isVaultActive = activeView === 'vault' || activeView === 'contacts';

  const rawModuleNav: NavGroupItem[] = [
    { id: 'student', label: 'Academics', icon: GraduationCap, moduleId: 'academics' },
    { id: 'agency', label: 'Agency', icon: Briefcase, moduleId: 'agency' },
    { id: 'finance', label: 'Finance', icon: Wallet, moduleId: 'finance' },
  ];
  const moduleNav = simpleMode
    ? []
    : rawModuleNav.filter((m) => !m.moduleId || enabledModules.includes(m.moduleId));

  const mobileGroups: { label: string; items: NavGroupItem[] }[] = simpleMode
    ? [
        {
          label: 'Focus Workspace',
          items: [
            { id: 'command', label: 'Overview', icon: LayoutGrid },
            { id: 'tasks', label: 'Tasks', icon: CheckSquare },
            { id: 'projects', label: 'Projects', icon: FolderKanban },
            { id: 'calendar', label: 'Calendar', icon: Calendar },
          ],
        },
        {
          label: 'Growth & System',
          items: [
            { id: 'habits', label: 'Habits', icon: Activity },
            { id: 'reset', label: 'Weekly Review', icon: RefreshCcw },
            { id: 'settings', label: 'Settings & Modes', icon: Settings },
          ],
        },
      ]
    : [
        {
          label: 'Core',
          items: [
            { id: 'command', label: 'Overview', icon: LayoutGrid },
            { id: 'inbox', label: 'Inbox', icon: Inbox, badge: inboxCount },
            { id: 'reset', label: 'Weekly Review', icon: RefreshCcw },
          ],
        },
        {
          label: 'Work & Habits',
          items: [
            { id: 'projects', label: 'Projects & Goals', icon: FolderKanban },
            { id: 'tasks', label: 'Tasks', icon: CheckSquare },
            { id: 'calendar', label: 'Calendar', icon: Calendar },
            { id: 'habits', label: 'Habits', icon: Activity },
            { id: 'health', label: 'Health & Fitness', icon: Activity },
          ],
        },
        {
          label: 'Knowledge & Modules',
          items: [
            { id: 'vault', label: 'Knowledge Vault', icon: BookOpen },
            { id: 'contacts', label: 'Personal CRM', icon: Users },
            ...moduleNav,
          ],
        },
        {
          label: 'System',
          items: [{ id: 'settings', label: 'Settings', icon: Settings }],
        },
      ];

  const isPrimaryActive = (id: WorkspaceView) => {
    if (id === 'tasks') return isWorkActive;
    if (id === 'habits') return isHabitsActive;
    if (id === 'vault') return isVaultActive;
    return activeView === id;
  };

  const isModuleActive = moduleNav.some((m) => m.id === activeView);

  return (
    <div className="min-h-screen forma-dot-canvas text-ink overflow-x-clip flex flex-col">
      <ScrollProgressRail />
      {/* Detached Floating Glass Pill Header */}
      <header className="sticky top-0 z-30 px-3 sm:px-5 pt-3 pointer-events-none">
        <div className={cn('mx-auto flex items-center justify-between gap-2.5', WIDTH_CLASS[readingWidth])}>
          {/* Left: Brand Pill + Sync Indicator */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoLanding}
              className="h-11 px-3.5 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow flex items-center gap-2 text-ink whitespace-nowrap cursor-pointer hover:bg-surface transition-colors"
              aria-label="FORMA home"
            >
              <FormaMark className="w-4 h-4 text-ink" />
              <span className="font-display text-sm font-semibold tracking-[0.06em]">FORMA</span>
            </button>
            <SaveStateBadge
              saveState={saveState}
              mode={mode}
              failedCount={failedCount}
              onOpenSync={onOpenSync}
            />
          </div>

          {/* Center: Compact Floating Pill Navigation (Desktop) */}
          <nav
            data-tour="top-nav"
            aria-label="Workspace navigation"
            className="pointer-events-auto hidden lg:flex items-center gap-0.5 p-1.5 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-xs font-medium"
          >
            {primaryNav.map((item) => {
              const active = isPrimaryActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onSelectView(item.id);
                  }}
                  className={cn(
                    'relative px-3.5 py-1.5 rounded-full transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5',
                    active ? 'text-accent-ink' : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="forma-os-nav-pill"
                      transition={MOTION_SPRING}
                      className="absolute inset-0 rounded-full bg-accent"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={cn(
                        'relative z-10 px-1.5 py-0.5 rounded-full font-mono text-[10px] leading-none tabular-nums',
                        active ? 'bg-invert-chip text-accent-ink' : 'bg-surface-muted text-ink'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {(moduleNav.length > 0 || simpleMode) && (
              <div className="relative" ref={modulesRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-expanded={moreOpen}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1',
                    isModuleActive
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-secondary hover:text-ink hover:bg-canvas'
                  )}
                >
                  <span>
                    {simpleMode
                      ? 'Explore'
                      : isModuleActive
                      ? moduleNav.find((m) => m.id === activeView)?.label
                      : 'Modules'}
                  </span>
                  <ChevronDown className={cn('w-3 h-3 transition-transform', moreOpen && 'rotate-180')} />
                </button>
                <AnimatePresence>
                  {moreOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 top-11 min-w-[210px] p-1.5 rounded-2xl bg-surface border border-rule-strong forma-float-shadow z-40"
                    >
                      {simpleMode ? (
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectView('inbox');
                              setMoreOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink-secondary hover:bg-canvas hover:text-ink transition-colors cursor-pointer text-left"
                          >
                            <span className="flex items-center gap-2">
                              <Inbox className="w-3.5 h-3.5" />
                              Inbox
                            </span>
                            {inboxCount > 0 && (
                              <span className="font-mono text-[10px] tabular-nums text-ink-muted">{inboxCount}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectView('vault');
                              setMoreOpen(false);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink-secondary hover:bg-canvas hover:text-ink transition-colors cursor-pointer text-left"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Knowledge Vault</span>
                          </button>
                          <div className="my-1 border-t border-rule" />
                          <button
                            type="button"
                            onClick={() => {
                              onSelectView('settings');
                              setMoreOpen(false);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink hover:bg-canvas transition-colors cursor-pointer text-left"
                          >
                            <Settings className="w-3.5 h-3.5" />
                            <span>Modules &amp; Full OS</span>
                          </button>
                        </div>
                      ) : (
                        moduleNav.map((m) => {
                          const Icon = m.icon;
                          const active = activeView === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                onSelectView(m.id);
                                setMoreOpen(false);
                              }}
                              className={cn(
                                'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left',
                                active
                                  ? 'bg-accent text-accent-ink'
                                  : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                              )}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{m.label}</span>
                            </button>
                          );
                        })
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </nav>

          {/* Right: Search, Settings, Theme, Capture, Mobile Menu */}
          <div data-tour="top-actions" className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-tour="search-btn"
              onClick={onOpenSearch}
              aria-label="Open command search"
              className="h-11 px-3.5 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-ink-secondary hover:text-ink inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline font-mono text-[10px] tracking-wider text-ink-muted pl-0.5">⌘K</span>
            </button>
            {showResumeTour && onResumeTour && (
              <button
                type="button"
                onClick={onResumeTour}
                className="hidden md:inline-flex h-11 px-3 rounded-full bg-surface/92 backdrop-blur-md border border-rule-strong forma-float-shadow text-ink hover:bg-surface items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3" />
                <span>Resume tour</span>
              </button>
            )}
            <button
              type="button"
              data-tour="guide-btn"
              onClick={onOpenGuide}
              aria-label="Open Guide and shortcuts"
              title="Guide & Shortcuts (?)"
              className="hidden sm:inline-flex h-11 px-3 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-ink-secondary hover:text-ink items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">Guide</span>
            </button>
            <button
              type="button"
              data-tour="settings-btn"
              onClick={() => {
                setMoreOpen(false);
                onSelectView('settings');
              }}
              aria-label="Settings"
              className={cn(
                'hidden sm:inline-flex h-11 w-11 rounded-full backdrop-blur-md border forma-float-shadow items-center justify-center transition-colors cursor-pointer',
                activeView === 'settings'
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-surface/92 text-ink-secondary hover:text-ink border-rule'
              )}
            >
              <Settings className="w-4 h-4" />
            </button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-11 w-11 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors cursor-pointer overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isDark ? 'sun' : 'moon'}
                  initial={{ rotate: -45, opacity: 0, scale: 0.6 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 45, opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </motion.span>
              </AnimatePresence>
            </motion.button>
            <motion.button
              type="button"
              data-tour="capture-btn"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.95 }}
              onClick={onOpenCapture}
              className="h-11 px-4 rounded-full bg-accent text-accent-ink forma-float-shadow hover:bg-accent-hover inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Capture</span>
            </motion.button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden h-11 w-11 rounded-full bg-surface/92 backdrop-blur-md border border-rule forma-float-shadow text-ink inline-flex items-center justify-center cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Grouped Mobile Drawer Navigation */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={MOTION_SPRING}
              aria-label="Mobile workspace navigation"
              className="pointer-events-auto lg:hidden mt-3 p-4 rounded-[26px] bg-surface border border-rule-strong forma-float-shadow space-y-4 max-h-[75vh] overflow-y-auto forma-scroll"
            >
              {mobileGroups.map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted px-1">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectView(item.id);
                            setMobileOpen(false);
                          }}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs font-medium text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-accent text-accent-ink'
                              : 'bg-canvas text-ink-secondary hover:text-ink'
                          )}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge !== undefined && item.badge > 0 && (
                            <span className="font-mono text-[10px] tabular-nums">{item.badge}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenGuide();
                }}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl border border-rule bg-surface text-xs font-medium text-ink hover:border-rule-strong transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Guide &amp; Quick Start</span>
              </button>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className={cn('w-full mx-auto px-3 sm:px-5 pt-6 pb-16 flex-1', WIDTH_CLASS[readingWidth])}>
        {children}
      </main>
    </div>
  );
}
