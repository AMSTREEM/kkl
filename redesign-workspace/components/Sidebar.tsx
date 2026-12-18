import React, { useMemo } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { CurrencyCode, OptionalModuleId, WorkspaceView } from '../types/os';
import { isModuleEnabled } from '../utils/osLogic';
import { EASE_SETTLE } from '../utils/motionConfig';
import { formatPlatformShortcut, getSidebarViewOrder } from '../utils/workspaceUiHelpers';
import { Avatar } from './DesignSystem';

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  displayName: string;
  onUpdateDisplayName: (name: string) => void;
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  enabledModules: OptionalModuleId[];
  inboxCount: number;
  todayPendingCount: number;
  monthlyBalance: number;
  studyStreak: number;
  userEmail: string | null;
  isSyncing: boolean;
  onAuthAction: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenDataModal: () => void;
  onOpenQuickCapture: () => void;
  onOpenCommandPalette?: () => void;
  onOpenAssistant?: () => void;
  favoriteViews: WorkspaceView[];
}

interface NavItemConfig {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  moduleGate?: OptionalModuleId;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'command', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'projects', label: 'Projects & Goals', icon: FolderKanban },
  { id: 'habits', label: 'Habits', icon: CheckSquare },
  { id: 'health', label: 'Gym', icon: Dumbbell },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'contacts', label: 'Personal CRM', icon: Users },
  { id: 'vault', label: 'Knowledge Vault', icon: BookOpen },
  { id: 'student', label: 'Academics', icon: GraduationCap, moduleGate: 'academics' },
  { id: 'agency', label: 'Agency CRM', icon: Briefcase, moduleGate: 'agency' },
  { id: 'finance', label: 'Finance', icon: Wallet, moduleGate: 'finance' },
  { id: 'reset', label: 'Review Studio', icon: RefreshCw },
];

const WORKSPACE_IDS: WorkspaceView[] = ['projects', 'habits', 'health', 'calendar', 'contacts', 'vault'];
const VIEWS_IDS: WorkspaceView[] = ['student', 'agency', 'finance', 'reset'];

const RAIL_TRANSITION = { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const };

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  displayName,
  enabledModules,
  inboxCount,
  todayPendingCount,
  userEmail,
  isSyncing,
  onAuthAction,
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapse,
  onOpenDataModal,
  onOpenQuickCapture,
  onOpenCommandPalette,
  onOpenAssistant,
  favoriteViews,
}) => {
  const { groups, shortcutMap } = useMemo(() => {
    const orderedIds = getSidebarViewOrder(enabledModules, favoriteViews);
    const byId = new Map(NAV_ITEMS.map((item) => [item.id, item]));
    const sc = new Map<WorkspaceView, number>();
    orderedIds.forEach((id, idx) => {
      if (idx < 9) sc.set(id, idx + 1);
    });

    const isAllowed = (item: NavItemConfig | undefined): item is NavItemConfig =>
      Boolean(item && (!item.moduleGate || isModuleEnabled(enabledModules, item.moduleGate)));

    const favSet = new Set<WorkspaceView>(['command', 'inbox', ...favoriteViews]);
    const favorites = orderedIds
      .filter((id) => favSet.has(id))
      .map((id) => byId.get(id))
      .filter(isAllowed);

    const workspace = orderedIds
      .filter((id) => !favSet.has(id) && WORKSPACE_IDS.includes(id))
      .map((id) => byId.get(id))
      .filter(isAllowed);

    const views = orderedIds
      .filter((id) => !favSet.has(id) && VIEWS_IDS.includes(id))
      .map((id) => byId.get(id))
      .filter(isAllowed);

    return {
      groups: [
        { key: 'favorites', label: 'Favorites', items: favorites },
        { key: 'workspace', label: 'Workspace', items: workspace },
        { key: 'views', label: 'Views', items: views },
      ].filter((g) => g.items.length > 0),
      shortcutMap: sc,
    };
  }, [enabledModules, favoriteViews]);

  const getBadgeCount = (id: WorkspaceView) =>
    id === 'inbox' ? inboxCount : id === 'command' ? todayPendingCount : 0;

  const renderNavButton = (item: NavItemConfig, compact: boolean, onAfterSelect?: () => void) => {
    const Icon = item.icon;
    const active = activeView === item.id;
    const badge = getBadgeCount(item.id);
    const hotkey = shortcutMap.get(item.id);

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectView(item.id);
          onAfterSelect?.();
        }}
        title={compact ? `${item.label}${hotkey ? ` (${hotkey})` : ''}` : undefined}
        aria-current={active ? 'page' : undefined}
        aria-label={item.label}
        className={`group relative flex w-full items-center ${
          compact ? 'justify-center px-0 h-8' : 'justify-between px-2.5 h-8'
        } rounded-[4px] text-[13px] transition-colors duration-150 cursor-pointer ${
          active
            ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        {active && (
          <motion.span
            layoutId={compact ? 'oryn-rail-indicator-collapsed' : 'oryn-rail-indicator'}
            transition={RAIL_TRANSITION}
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-[1px] bg-[var(--accent-primary)]"
          />
        )}

        <span className={`flex items-center min-w-0 ${compact ? 'justify-center' : 'gap-2.5'}`}>
          <Icon
            className={`h-4 w-4 shrink-0 ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
            }`}
            strokeWidth={active ? 1.85 : 1.5}
          />
          {!compact && <span className="truncate">{item.label}</span>}
        </span>

        {!compact && (badge > 0 || hotkey !== undefined) && (
          <span className="ml-2 flex items-center gap-1.5 shrink-0">
            {badge > 0 && (
              <span
                data-num=""
                className={`font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-[4px] ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                {badge > 99 ? '99+' : badge}
              </span>
            )}
            {hotkey !== undefined && (
              <kbd
                data-shortcut=""
                className="font-mono text-[10px] tabular-nums text-[var(--text-faint)] group-hover:text-[var(--text-muted)]"
              >
                {hotkey}
              </kbd>
            )}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {/* Fixed Architectural Left Rail (Desktop) */}
      <aside
        aria-label="Primary workspace navigation"
        className={`oryn-sidebar hidden lg:flex lg:flex-col lg:shrink-0 sticky top-0 h-dvh border-r border-[var(--border-subtle)] bg-[var(--bg-shell)] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed ? 'w-[56px]' : 'w-[220px]'
        }`}
      >
        {/* Top Brand + Collapse Control */}
        <div
          className={`flex h-12 shrink-0 items-center border-b border-[var(--border-subtle)] ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3'
          }`}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => onSelectView('command')}
              className="flex items-center gap-2 text-left cursor-pointer group"
            >
              <span className="grid h-5 w-5 place-items-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                O
              </span>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
                ORYN
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            title={
              collapsed
                ? `Expand rail (${formatPlatformShortcut('⌘\\')})`
                : `Collapse rail (${formatPlatformShortcut('⌘\\')})`
            }
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="grid h-7 w-7 place-items-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" strokeWidth={1.6} />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" strokeWidth={1.6} />
            )}
          </button>
        </div>

        {/* Search + Quick Capture Actions */}
        <div className={`shrink-0 border-b border-[var(--border-subtle)] ${collapsed ? 'p-2 space-y-1' : 'p-2.5 space-y-1.5'}`}>
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title={`Search or run command (${formatPlatformShortcut('⌘K')})`}
              aria-label="Search or run command"
              className={`flex w-full items-center ${
                collapsed ? 'justify-center h-8' : 'justify-between px-2.5 h-8'
              } rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[12px] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                {!collapsed && <span className="truncate">Search</span>}
              </span>
              {!collapsed && (
                <kbd data-shortcut="" className="font-mono text-[10px] text-[var(--text-faint)]">
                  {formatPlatformShortcut('⌘K')}
                </kbd>
              )}
            </button>
          )}

          <div className={`flex ${collapsed ? 'flex-col gap-1' : 'items-center gap-1.5'}`}>
            <button
              type="button"
              onClick={onOpenQuickCapture}
              title="New entry (C)"
              aria-label="Create new entry"
              className={`flex items-center justify-center ${
                collapsed ? 'w-full h-8' : 'flex-1 h-8 gap-1.5 px-2.5'
              } rounded-[4px] bg-[var(--accent-primary)] text-[var(--text-on-accent)] text-[12px] font-medium hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              {!collapsed && <span>New</span>}
              {!collapsed && (
                <kbd data-shortcut="" className="ml-auto font-mono text-[10px] opacity-70">
                  C
                </kbd>
              )}
            </button>
            {onOpenAssistant && (
              <button
                type="button"
                onClick={onOpenAssistant}
                title="ORYN Assistant (A)"
                aria-label="Open Assistant"
                className={`grid place-items-center ${
                  collapsed ? 'w-full h-8' : 'h-8 w-8 shrink-0'
                } rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            )}
          </div>
        </div>

        {/* Grouped Navigation Sections + Architectural Footer wrapped in shared LayoutGroup */}
        <LayoutGroup id="oryn-rail-desktop">
          <nav className={`flex-1 overflow-y-auto no-scrollbar ${collapsed ? 'p-2 space-y-3' : 'px-2.5 py-3 space-y-4'}`}>
            {groups.map((group) => (
              <div key={group.key} className="space-y-0.5">
                {!collapsed && (
                  <div className="px-2.5 pb-1">
                    <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-faint)]">
                      {group.label}
                    </span>
                  </div>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => renderNavButton(item, collapsed))}
                </div>
              </div>
            ))}
          </nav>

          {/* Architectural Footer: Settings, Modules/Data & Account Sync */}
          <div className={`shrink-0 border-t border-[var(--border-subtle)] ${collapsed ? 'p-2 space-y-1' : 'p-2.5 space-y-1'}`}>
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              title={`Settings (${formatPlatformShortcut('⌘,')})`}
              aria-label="Settings"
              aria-current={activeView === 'settings' ? 'page' : undefined}
              className={`oryn-nav-item relative flex w-full items-center ${
                collapsed ? 'justify-center h-8' : 'justify-between px-2.5 h-8'
              } rounded-[4px] text-[12.5px] transition-colors cursor-pointer ${
                activeView === 'settings'
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {activeView === 'settings' && (
                <motion.span
                  layoutId={collapsed ? 'oryn-rail-indicator-collapsed' : 'oryn-rail-indicator'}
                  transition={RAIL_TRANSITION}
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-[1px] bg-[var(--accent-primary)]"
                />
              )}
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                {!collapsed && <span className="truncate">Settings</span>}
              </span>
              {!collapsed && (
                <kbd data-shortcut="" className="font-mono text-[10px] text-[var(--text-faint)]">
                  {formatPlatformShortcut('⌘,')}
                </kbd>
              )}
            </button>

          <button
            type="button"
            onClick={onOpenDataModal}
            title="Modules & Data"
            aria-label="Open workspace modules and data controls"
            className={`flex w-full items-center ${
              collapsed ? 'justify-center h-8' : 'gap-2.5 px-2.5 h-8'
            } rounded-[4px] text-[12.5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            {!collapsed && <span className="truncate">Data & Modules</span>}
          </button>

          <button
            type="button"
            onClick={onAuthAction}
            title={userEmail ? `${displayName} (${userEmail})` : 'Local mode · Sign in to sync'}
            aria-label={userEmail ? 'Account and sync' : 'Sign in to sync'}
            className={`mt-1 flex w-full items-center ${
              collapsed ? 'justify-center h-9' : 'gap-2.5 px-2 py-1.5'
            } rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)] transition-colors cursor-pointer`}
          >
            <div className="relative shrink-0">
              <Avatar name={displayName} size="sm" />
              {isSyncing && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--accent-primary)]"
                />
              )}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-[12px] font-medium text-[var(--text-primary)] leading-tight">
                  {displayName}
                </p>
                <p className="truncate font-mono text-[10px] text-[var(--text-muted)] leading-tight">
                  {userEmail ? (isSyncing ? 'Syncing' : 'Synced') : 'Local · Sign in'}
                </p>
              </div>
            )}
          </button>
          </div>
        </LayoutGroup>
      </aside>

      {/* Mobile & Tablet Architectural Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[var(--bg-backdrop)]"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Workspace navigation"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: EASE_SETTLE }}
              className="fixed inset-y-0 left-0 z-10 flex w-[264px] max-w-[85vw] flex-col border-r border-[var(--border-default)] bg-[var(--bg-shell)] p-3.5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                    O
                  </span>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--text-primary)]">
                    ORYN
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation"
                  className="grid h-7 w-7 place-items-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <LayoutGroup id="oryn-rail-mobile">
                <div className="flex-1 overflow-y-auto py-3 space-y-4">
                  {groups.map((group) => (
                    <div key={group.key} className="space-y-0.5">
                      <div className="px-2.5 pb-1">
                        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-faint)]">
                          {group.label}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((item) => renderNavButton(item, false, onCloseMobile))}
                      </div>
                    </div>
                  ))}
                </div>
              </LayoutGroup>

              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectView('settings');
                      onCloseMobile();
                    }}
                    className="flex flex-1 items-center gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" /> Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDataModal();
                      onCloseMobile();
                    }}
                    className="flex flex-1 items-center gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" /> Modules
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onAuthAction}
                  className="flex w-full items-center gap-2.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-left cursor-pointer"
                >
                  <Avatar name={displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                      {displayName}
                    </p>
                    <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                      {userEmail ?? 'Local workspace · Sign in'}
                    </p>
                  </div>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
