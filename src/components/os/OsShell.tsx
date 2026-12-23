import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUp,
  BookOpen,
  CheckSquare,
  Feather,
  HelpCircle,
  LayoutGrid,
  Moon,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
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
  PRIMARY_DESTINATIONS,
  resolveDefaultViewForDestination,
  viewToDestination,
} from '../../core/environment';
import { ALL_MODULES_CATALOG, getAreaMeta } from '../../core/lifeProfile';
import { FormaMark } from '../FormaMark';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Separator } from '../ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItemButton,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '../ui/sidebar';
import { SaveStateBadge } from './SaveStateBadge';
import { cn } from '../../lib/utils';

export interface OsShellProps {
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

function OsShellInner({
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
  const { collapsed, setMobileOpen } = useSidebar();
  const [showTopBtn, setShowTopBtn] = useState(false);

  const activeDest = viewToDestination(activeView);
  const effectiveLifeProfile = userLifeProfile ?? environmentConfig.userLifeProfile;
  const hasPinnedAreas = Boolean(effectiveLifeProfile && effectiveLifeProfile.primaryAreas.length > 0);

  const pinnedItems = hasPinnedAreas
    ? [
        {
          id: 'overview',
          label: 'Overview',
          view: 'command' as WorkspaceView,
          icon: LayoutGrid,
          badge: 0,
        },
        ...effectiveLifeProfile!.primaryAreas.map((areaId) => {
          const meta = getAreaMeta(areaId);
          return {
            id: areaId,
            label: meta.shortLabel,
            view: meta.defaultView,
            icon: DEST_ICON[meta.destination],
            badge: meta.defaultView === 'inbox' ? inboxCount : 0,
          };
        }),
      ]
    : PRIMARY_DESTINATIONS.map((dest) => ({
        id: dest.id,
        label: dest.label,
        view: resolveDefaultViewForDestination(environmentConfig, dest.id),
        icon: DEST_ICON[dest.id],
        badge: dest.id === 'knowledge' ? inboxCount : 0,
      }));

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 420;
      setShowTopBtn((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigate = (view: WorkspaceView) => {
    setMobileOpen(false);
    onSelectView(view);
  };

  const workActive = activeDest === 'organise';
  const habitsActive = activeDest === 'growth';
  const overviewActive = activeView === 'command';

  return (
    <div className="min-h-screen bg-background text-foreground flex overflow-x-clip">
      {/* Desktop collapsible rail (248px / 56px) + Mobile Sheet drawer */}
      <Sidebar
        mobileTitle="FORMA Workspace"
        mobileDescription="Navigate between destinations, modules, and preferences."
      >
        <SidebarHeader className={cn('justify-between gap-2', collapsed && 'lg:justify-center lg:px-0')}>
          <button
            type="button"
            onClick={onGoLanding}
            aria-label="FORMA home"
            className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sidebar-foreground hover:bg-sidebar-accent transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <FormaMark className="size-4 text-sidebar-primary shrink-0" />
            <span className={cn('font-display text-sm font-semibold tracking-[0.06em]', collapsed && 'lg:hidden')}>
              FORMA
            </span>
          </button>
        </SidebarHeader>

        <SidebarContent data-tour="top-nav">
          <div className="space-y-0.5">
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            {pinnedItems.map((item) => {
              const active = hasPinnedAreas
                ? activeView === item.view
                : activeView !== 'settings' && activeDest === item.id;
              return (
                <SidebarItemButton
                  key={item.id}
                  icon={item.icon}
                  label={item.label}
                  badge={item.badge}
                  active={active}
                  onClick={() => navigate(item.view)}
                />
              );
            })}
          </div>

          <Separator className="bg-sidebar-border" />

          <div className="space-y-0.5">
            <SidebarGroupLabel>All Modules</SidebarGroupLabel>
            {ALL_MODULES_CATALOG.filter((m) => m.view !== 'settings').map((mod) => (
              <SidebarItemButton
                key={mod.view}
                icon={DEST_ICON[viewToDestination(mod.view)]}
                label={mod.label}
                active={activeView === mod.view}
                onClick={() => navigate(mod.view)}
              />
            ))}
          </div>
        </SidebarContent>

        <SidebarFooter>
          {showResumeTour && onResumeTour && (
            <SidebarItemButton
              icon={Play}
              label="Resume tour"
              onClick={() => {
                setMobileOpen(false);
                onResumeTour();
              }}
            />
          )}
          <SidebarItemButton
            icon={SlidersHorizontal}
            label="Personalise"
            onClick={() => {
              setMobileOpen(false);
              onOpenArchitect();
            }}
          />
          <SidebarItemButton
            icon={Settings}
            label="Settings"
            active={activeView === 'settings'}
            onClick={() => navigate('settings')}
          />
          <SidebarItemButton
            icon={HelpCircle}
            label="Guide & shortcuts"
            onClick={() => {
              setMobileOpen(false);
              onOpenGuide();
            }}
          />
        </SidebarFooter>
      </Sidebar>

      {/* Main Column offset by desktop rail width */}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-[padding-left] duration-200 ease-[var(--ease-standard)]',
          collapsed ? 'lg:pl-[var(--sidebar-width-icon)]' : 'lg:pl-[var(--sidebar-width)]'
        )}
      >
        {/* Top Utility Bar (52px) */}
        <header className="sticky top-0 z-10 flex h-[var(--topbar-height)] shrink-0 items-center justify-between gap-2 border-b border-border bg-background/95 backdrop-blur-sm px-3 md:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <SidebarTrigger />
            <button
              type="button"
              onClick={onGoLanding}
              aria-label="FORMA home"
              className="lg:hidden flex items-center gap-1.5 rounded-md px-1 py-1 text-foreground cursor-pointer"
            >
              <FormaMark className="size-4 text-primary shrink-0" />
              <span className="font-display text-sm font-semibold tracking-[0.06em]">FORMA</span>
            </button>

            <button
              type="button"
              data-tour="search-btn"
              onClick={onOpenSearch}
              aria-label="Search workspace"
              className="flex h-9 w-9 sm:w-64 sm:justify-between items-center justify-center gap-2 rounded-md border border-input bg-card px-0 sm:px-2.5 text-xs text-muted-foreground transition-colors hover:bg-accent-surface hover:text-accent-surface-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline truncate">Search or jump…</span>
              </span>
              <kbd className="hidden sm:inline rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                ⌘K
              </kbd>
            </button>
          </div>

          <div data-tour="top-actions" className="flex items-center gap-1.5 shrink-0">
            <div className="hidden sm:flex">
              <SaveStateBadge
                saveState={saveState}
                mode={mode}
                failedCount={failedCount}
                onOpenSync={onOpenSync}
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={onOpenAi}
              aria-label="Open FORMA AI"
              className="h-9 px-2.5 sm:px-3"
            >
              <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">AI</span>
            </Button>

            <Button
              data-tour="capture-btn"
              size="sm"
              onClick={onOpenCapture}
              aria-label="Quick capture"
              className="hidden lg:inline-flex h-9 px-3"
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Capture</span>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Light mode (D)' : 'Dark mode (D)'}
            >
              {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  data-tour="settings-btn"
                  variant="ghost"
                  size="icon"
                  aria-label="Workspace menu"
                  className="hidden lg:inline-flex"
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Workspace</DropdownMenuLabel>
                {showResumeTour && onResumeTour && (
                  <DropdownMenuItem onClick={onResumeTour}>
                    <Play />
                    Resume walkthrough
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={onOpenArchitect}>
                  <SlidersHorizontal />
                  Personalise my FORMA
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('settings')}>
                  <Settings />
                  Settings &amp; Modules
                </DropdownMenuItem>
                <DropdownMenuItem data-tour="guide-btn" onClick={onOpenGuide}>
                  <HelpCircle />
                  Guide &amp; Shortcuts
                  <DropdownMenuShortcut>?</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onToggleTheme}>
                  {isDark ? <Sun /> : <Moon />}
                  {isDark ? 'Light appearance' : 'Dark appearance'}
                  <DropdownMenuShortcut>D</DropdownMenuShortcut>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Scrollable Page Canvas (WCAG 2.4.11 scroll offsets) */}
        <main
          className={cn(
            'w-full mx-auto flex-1 min-w-0 p-4 md:p-6 pb-[calc(var(--bottomnav-height)+env(safe-area-inset-bottom)+1.5rem)] lg:pb-10 scroll-mt-16 scroll-pb-20',
            WIDTH_CLASS[readingWidth]
          )}
        >
          {children}
        </main>
      </div>

      {/* Return to Top */}
      {showTopBtn && (
        <Button
          variant="outline"
          size="icon"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Return to top"
          className="fixed right-4 bottom-[calc(var(--bottomnav-height)+env(safe-area-inset-bottom)+0.75rem)] lg:right-6 lg:bottom-6 z-10 shadow-md"
        >
          <ArrowUp className="size-4" />
        </Button>
      )}

      {/* Mobile Bottom Navigation (<1024px): strict 5 slots */}
      <nav
        aria-label="Mobile primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-border bg-card/98 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[var(--bottomnav-height)] max-w-lg mx-auto items-center px-1">
          <MobileNavButton
            label="Overview"
            icon={LayoutGrid}
            active={overviewActive}
            onClick={() => navigate('command')}
          />
          <MobileNavButton
            label="Work"
            icon={CheckSquare}
            active={workActive}
            onClick={() => navigate(resolveDefaultViewForDestination(environmentConfig, 'organise'))}
          />
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenCapture}
              aria-label="Quick capture"
              className="inline-flex size-11 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="size-5" aria-hidden="true" />
            </button>
          </div>
          <MobileNavButton
            label="Habits"
            icon={Activity}
            active={habitsActive}
            onClick={() => navigate(resolveDefaultViewForDestination(environmentConfig, 'growth'))}
          />
          <MobileNavButton
            label="More"
            icon={MoreHorizontal}
            active={false}
            badge={inboxCount}
            onClick={() => setMobileOpen(true)}
          />
        </div>
      </nav>
    </div>
  );
}

function MobileNavButton({
  label,
  icon: Icon,
  active,
  badge = 0,
  onClick,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
      )}
    >
      <span className="relative">
        <Icon className="size-[18px]" aria-hidden="true" />
        {badge > 0 && (
          <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-sm bg-primary text-primary-foreground font-mono text-[9px] leading-[14px] text-center tabular-nums">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </span>
      <span className={cn('text-[10px] leading-none', active ? 'font-semibold' : 'font-medium')}>
        {label}
      </span>
    </button>
  );
}

export function OsShell(props: OsShellProps) {
  return (
    <SidebarProvider>
      <OsShellInner {...props} />
    </SidebarProvider>
  );
}
