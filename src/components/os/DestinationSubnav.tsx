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
  layoutId,
}: {
  items: SubnavItem[];
  activeView: WorkspaceView;
  onSelect: (view: WorkspaceView) => void;
  layoutId: string;
}) {
  if (items.length <= 1) return null;
  return (
    <div className="mb-5 -mx-3 px-3 sm:mx-0 sm:px-0 overflow-x-auto forma-scroll">
      <div
        role="tablist"
        aria-label="Section views"
        className="inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-rule min-w-max"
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
                'relative px-3.5 py-2 min-h-[36px] rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5',
                active ? 'text-accent-ink' : 'text-ink-secondary hover:text-ink'
              )}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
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
      </div>
    </div>
  );
}
