import { motion } from 'framer-motion';
import { WorkspaceView } from '../../types/os';
import { MOTION_SPRING } from '../MotionPrimitives';
import { cn } from '../../lib/utils';

export interface SubnavItem {
  id: WorkspaceView;
  label: string;
  badge?: number;
}

export function DestinationSubnav({
  items,
  activeView,
  onSelect,
  layoutId = 'subnav-underline',
}: {
  items: SubnavItem[];
  activeView: WorkspaceView;
  onSelect: (view: WorkspaceView) => void;
  layoutId?: string;
}) {
  if (items.length <= 1) return null;
  return (
    <div className="mb-6 -mx-1 px-1 border-b border-rule overflow-x-auto forma-scroll">
      <div
        role="tablist"
        aria-label="Section views"
        className="flex items-center gap-0.5 sm:gap-1 min-w-max"
      >
        {items.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(item.id)}
              className={cn(
                'relative px-2.5 sm:px-3.5 py-2.5 min-h-[42px] text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer inline-flex items-center gap-1 sm:gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent',
                active ? 'text-ink' : 'text-ink-muted hover:text-ink'
              )}
            >
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="font-mono text-[10px] leading-none tabular-nums text-ink-muted">
                  {item.badge}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={MOTION_SPRING}
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-[2px] bg-accent forma-nav-glow"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

