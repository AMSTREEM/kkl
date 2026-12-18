import React, { useMemo, useRef, useState } from 'react';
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
import { AnimatePresence, motion } from 'motion/react';
import { CurrencyCode, OptionalModuleId, WorkspaceView } from '../types/os';
import { isModuleEnabled } from '../utils/osLogic';
import { EASE_SETTLE, isReducedMotionActive, SPRING_SNAPPY } from '../utils/motionConfig';
import { getSidebarViewOrder } from '../utils/workspaceUiHelpers';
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
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  moduleGate?: OptionalModuleId;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'command', label: 'Overview', shortLabel: 'Core', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', shortLabel: 'Inbox', icon: Inbox },
  { id: 'projects', label: 'Projects & Goals', shortLabel: 'Solar', icon: FolderKanban },
  { id: 'habits', label: 'Habits', shortLabel: 'Chains', icon: CheckSquare },
  { id: 'health', label: 'Gym', shortLabel: 'Split', icon: Dumbbell },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Time', icon: Calendar },
  { id: 'contacts', label: 'Personal CRM', shortLabel: 'Orbit', icon: Users },
  { id: 'vault', label: 'Knowledge Vault', shortLabel: 'Nebula', icon: BookOpen },
  { id: 'student', label: 'Academics', shortLabel: 'Study', icon: GraduationCap, moduleGate: 'academics' },
  { id: 'agency', label: 'Agency CRM', shortLabel: 'Radar', icon: Briefcase, moduleGate: 'agency' },
  { id: 'finance', label: 'Finance', shortLabel: 'River', icon: Wallet, moduleGate: 'finance' },
  { id: 'reset', label: 'Review Studio', shortLabel: 'Review', icon: RefreshCw },
];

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
  onOpenDataModal,
  onOpenQuickCapture,
  onOpenCommandPalette,
  onOpenAssistant,
  favoriteViews,
}) => {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [pointerX, setPointerX] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    const orderedIds = getSidebarViewOrder(enabledModules, favoriteViews);
    const byId = new Map(NAV_ITEMS.map((item) => [item.id, item]));
    return orderedIds
      .map((id) => byId.get(id))
      .filter((item): item is NavItemConfig => {
        if (!item) return false;
        if (item.moduleGate && !isModuleEnabled(enabledModules, item.moduleGate)) return false;
        return true;
      });
  }, [enabledModules, favoriteViews]);

  const computeDockScale = (element: HTMLButtonElement | null): number => {
    if (pointerX === null || !element || isReducedMotionActive()) return 1;
    const rect = element.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = Math.abs(pointerX - center);
    if (dist > 110) return 1;
    return 1 + Math.pow(1 - dist / 110, 1.8) * 0.34;
  };

  const DockItemButton: React.FC<{ item: NavItemConfig }> = ({ item }) => {
    const btnRef = useRef<HTMLButtonElement | null>(null);
    const Icon = item.icon;
    const active = activeView === item.id;
    const badgeCount =
      item.id === 'inbox'
        ? inboxCount
        : item.id === 'command'
          ? todayPendingCount
          : 0;
    const scale = computeDockScale(btnRef.current);

    return (
      <div className="relative flex flex-col items-center">
        <AnimatePresence>
          {hoveredId === item.id && (
            <motion.span
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none absolute -top-9 z-50 whitespace-nowrap rounded-full bg-[rgba(14,14,20,0.92)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-primary)] backdrop-blur-xl shadow-[0_10px_24px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,248,238,0.1)]"
            >
              {item.label}
            </motion.span>
          )}
        </AnimatePresence>

        <motion.button
          ref={btnRef}
          type="button"
          onClick={() => onSelectView(item.id)}
          onMouseEnter={() => setHoveredId(item.id)}
          onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
          animate={{ scale, y: scale > 1.06 ? -(scale - 1) * 18 : 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          aria-current={active ? 'page' : undefined}
          aria-label={item.label}
          className={`relative grid h-10 w-10 place-items-center rounded-full transition-colors cursor-pointer ${
            active
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          {active && (
            <motion.span
              layoutId="oryn-dock-active-pill"
              transition={SPRING_SNAPPY}
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-[rgba(200,155,110,0.16)] shadow-[0_0_24px_rgba(200,155,110,0.28),inset_0_1px_0_rgba(255,248,238,0.18)]"
            />
          )}
          <Icon className="relative z-10 h-[17px] w-[17px]" strokeWidth={active ? 1.85 : 1.5} />
          {badgeCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 z-20 grid min-w-[16px] h-[16px] place-items-center rounded-full bg-[var(--accent-primary)] px-1 font-mono text-[9px] font-semibold tabular-nums text-[var(--text-on-accent)] shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
              {badgeCount > 99 ? '99' : badgeCount}
            </span>
          )}
          {active && (
            <span
              aria-hidden="true"
              className="absolute -bottom-1 h-1 w-1 rounded-full bg-[var(--accent-primary)] shadow-[0_0_8px_var(--accent-primary)]"
            />
          )}
        </motion.button>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Floating Glass Constellation Dock */}
      <nav
        ref={dockRef}
        aria-label="Primary spatial dock"
        onMouseMove={(event) => setPointerX(event.clientX)}
        onMouseLeave={() => {
          setPointerX(null);
          setHoveredId(null);
        }}
        className="fixed bottom-4 left-1/2 z-40 hidden lg:flex -translate-x-1/2 items-center gap-1 rounded-full bg-[rgba(10,10,15,0.74)] px-3 py-1.5 backdrop-blur-2xl shadow-[0_26px_70px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,248,238,0.09)]"
      >
        <button
          type="button"
          onClick={() => onSelectView('command')}
          onMouseEnter={() => setHoveredId('brand')}
          onMouseLeave={() => setHoveredId(null)}
          aria-label="ORYN Core"
          className="relative mr-1 grid h-9 w-9 place-items-center rounded-full bg-[rgba(255,248,238,0.07)] text-[var(--text-primary)] hover:bg-[rgba(255,248,238,0.12)] transition-colors cursor-pointer"
        >
          <span className="font-mono text-[12px] font-bold tracking-[-0.04em]">O</span>
        </button>

        <div className="flex items-center gap-0.5">
          {visibleItems.map((item) => (
            <DockItemButton key={item.id} item={item} />
          ))}
        </div>

        <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-[rgba(255,248,238,0.08)]" />

        {/* Quick Spatial Actions */}
        <div className="flex items-center gap-1">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Search or command (⌘K)"
              aria-label="Search or run a command"
              className="grid h-9 w-9 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Search className="h-4 w-4" strokeWidth={1.6} />
            </button>
          )}
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              title="ORYN Assistant (A)"
              aria-label="Open ORYN Assistant"
              className="grid h-9 w-9 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.6} />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenQuickCapture}
            title="Spawn new entry (C)"
            aria-label="New entry"
            className="grid h-9 w-9 place-items-center rounded-full bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-[0_0_20px_rgba(200,155,110,0.42)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={onOpenDataModal}
            title="Workspace data & modules"
            aria-label="Open workspace data & modules"
            className="grid h-9 w-9 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={() => onSelectView('settings')}
            title="Settings"
            aria-label="Settings"
            aria-current={activeView === 'settings' ? 'page' : undefined}
            className={`grid h-9 w-9 place-items-center rounded-full transition-colors cursor-pointer ${
              activeView === 'settings'
                ? 'bg-[rgba(200,155,110,0.18)] text-[var(--accent-primary)]'
                : 'text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.08)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Settings className="h-4 w-4" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={onAuthAction}
            title={
              userEmail
                ? `${displayName} (${userEmail}) — Sign out`
                : 'Local mode — Sign in to sync'
            }
            aria-label={userEmail ? 'Account & sync options' : 'Sign in to sync'}
            className="relative grid h-9 w-9 place-items-center rounded-full hover:bg-[rgba(255,248,238,0.08)] transition-colors cursor-pointer"
          >
            <Avatar name={displayName} size="sm" />
            {isSyncing && (
              <span
                aria-hidden="true"
                className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--accent-primary)] animate-ping"
              />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile & Tablet Glass Constellation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[rgba(4,4,8,0.72)] backdrop-blur-sm"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Workspace constellation navigation"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: EASE_SETTLE }}
              className="fixed inset-y-0 left-0 z-10 flex w-[280px] max-w-[85vw] flex-col bg-[rgba(10,10,15,0.92)] p-4 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
            >
              <div className="flex items-center justify-between pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[rgba(255,248,238,0.08)] font-mono text-[12px] font-bold text-[var(--text-primary)]">
                    O
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--text-primary)]">ORYN OS</p>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Spatial Mode
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation"
                  className="grid h-8 w-8 place-items-center rounded-full bg-[rgba(255,248,238,0.06)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  const badge =
                    item.id === 'inbox'
                      ? inboxCount
                      : item.id === 'command'
                        ? todayPendingCount
                        : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectView(item.id);
                        onCloseMobile();
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[rgba(200,155,110,0.16)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:bg-[rgba(255,248,238,0.05)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" strokeWidth={1.6} />
                        <span>{item.label}</span>
                      </span>
                      {badge > 0 && (
                        <span className="rounded-full bg-[rgba(255,248,238,0.1)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 space-y-2 pt-3 border-t border-[rgba(255,248,238,0.06)]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectView('settings');
                      onCloseMobile();
                    }}
                    className="flex flex-1 items-center gap-2 rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-[12px] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" /> Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenDataModal();
                      onCloseMobile();
                    }}
                    className="flex flex-1 items-center gap-2 rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-[12px] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" /> Modules
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onAuthAction}
                  className="flex w-full items-center gap-2.5 rounded-xl bg-[rgba(255,248,238,0.05)] px-3 py-2 text-left cursor-pointer"
                >
                  <Avatar name={displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                      {displayName}
                    </p>
                    <p className="truncate text-[10.5px] text-[var(--text-muted)]">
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
