import { WorkspaceView } from '../../types/os';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

export interface SubnavItem {
  id: WorkspaceView;
  label: string;
  badge?: number;
}

export function DestinationSubnav({
  items,
  activeView,
  onSelect,
}: {
  items: SubnavItem[];
  activeView: WorkspaceView;
  onSelect: (view: WorkspaceView) => void;
  layoutId?: string;
}) {
  if (items.length <= 1) return null;
  return (
    <div className="mb-4 -mx-1 px-1 overflow-x-auto forma-scroll">
      <Tabs
        value={activeView}
        onValueChange={(value) => onSelect(value as WorkspaceView)}
        className="gap-0"
      >
        <TabsList variant="underline" aria-label="Section views">
          {items.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-foreground tabular-nums">
                  {item.badge}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
