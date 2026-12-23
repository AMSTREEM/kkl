import * as React from 'react';
import { PanelLeft } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './sheet';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';
import { cn } from '../../lib/utils';

const SIDEBAR_STORAGE_KEY = 'forma_sidebar_collapsed_v1';

interface SidebarContextValue {
  collapsed: boolean;
  setCollapsed: (next: boolean) => void;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (next: boolean) => void;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
  const ctx = React.useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSidebar must be used inside SidebarProvider');
  }
  return ctx;
}

export function SidebarProvider({
  defaultCollapsed = false,
  children,
}: {
  defaultCollapsed?: boolean;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsedState] = React.useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      // ignore storage errors
    }
    return defaultCollapsed;
  });
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const setCollapsed = React.useCallback((next: boolean) => {
    setCollapsedState(next);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = React.useCallback(() => {
    setCollapsedState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleCollapsed]);

  const value = React.useMemo(
    () => ({ collapsed, setCollapsed, toggleCollapsed, mobileOpen, setMobileOpen }),
    [collapsed, setCollapsed, toggleCollapsed, mobileOpen]
  );

  return (
    <SidebarContext.Provider value={value}>
      <TooltipProvider delayDuration={120}>{children}</TooltipProvider>
    </SidebarContext.Provider>
  );
}

export function Sidebar({
  className,
  children,
  mobileTitle = 'Workspace',
  mobileDescription = 'Navigate between modules and preferences.',
}: {
  className?: string;
  children: React.ReactNode;
  mobileTitle?: string;
  mobileDescription?: string;
}) {
  const { collapsed, mobileOpen, setMobileOpen } = useSidebar();

  return (
    <>
      {/* Desktop collapsible rail (≥1024px) */}
      <aside
        data-slot="sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        aria-label="Primary workspace navigation"
        className={cn(
          'hidden lg:flex fixed inset-y-0 left-0 z-20 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-[var(--ease-standard)]',
          collapsed ? 'w-[var(--sidebar-width-icon)]' : 'w-[var(--sidebar-width)]',
          className
        )}
      >
        {children}
      </aside>

      {/* Mobile slide-over sheet (<1024px) */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="lg:hidden p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>{mobileTitle}</SheetTitle>
            <SheetDescription>{mobileDescription}</SheetDescription>
          </SheetHeader>
          <div className="flex h-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function SidebarTrigger({
  className,
  ...props
}: React.ComponentProps<'button'>) {
  const { toggleCollapsed, collapsed } = useSidebar();
  return (
    <button
      type="button"
      data-slot="sidebar-trigger"
      onClick={toggleCollapsed}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      title={collapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
      className={cn(
        'hidden lg:inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring cursor-pointer',
        className
      )}
      {...props}
    >
      <PanelLeft className="size-4" />
    </button>
  );
}

export function SidebarHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn('flex h-[var(--topbar-height)] shrink-0 items-center border-b border-sidebar-border px-2.5', className)}
      {...props}
    />
  );
}

export function SidebarContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn('flex-1 overflow-y-auto overflow-x-hidden forma-scroll px-2 py-2.5 space-y-4', className)}
      {...props}
    />
  );
}

export function SidebarFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn('shrink-0 border-t border-sidebar-border p-2 space-y-1', className)}
      {...props}
    />
  );
}

export function SidebarGroupLabel({ className, ...props }: React.ComponentProps<'p'>) {
  const { collapsed } = useSidebar();
  if (collapsed) return null;
  return (
    <p
      data-slot="sidebar-group-label"
      className={cn('px-2 pb-1 text-[11px] font-medium text-muted-foreground lg:block', className)}
      {...props}
    />
  );
}

export function SidebarItemButton({
  active = false,
  icon: Icon,
  label,
  badge,
  onClick,
  className,
}: {
  active?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  badge?: number;
  onClick: () => void;
  className?: string;
}) {
  const { collapsed } = useSidebar();
  const btn = (
    <button
      type="button"
      data-slot="sidebar-item"
      data-active={active ? 'true' : 'false'}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        'relative flex w-full min-h-9 items-center gap-2.5 rounded-md px-2 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
        collapsed && 'lg:justify-center lg:px-0',
        active
          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
          : 'text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
        className
      )}
    >
      <Icon className={cn('size-4 shrink-0', active ? 'text-sidebar-primary' : 'text-muted-foreground')} />
      <span className={cn('truncate flex-1 text-left', collapsed && 'lg:hidden')}>{label}</span>
      {badge !== undefined && badge > 0 && (
        <span
          className={cn(
            'shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-foreground tabular-nums',
            collapsed && 'lg:hidden'
          )}
        >
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );

  if (!collapsed) return btn;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{btn}</TooltipTrigger>
      <TooltipContent side="right" className="hidden lg:block">
        {label}
        {badge !== undefined && badge > 0 ? ` (${badge})` : ''}
      </TooltipContent>
    </Tooltip>
  );
}
