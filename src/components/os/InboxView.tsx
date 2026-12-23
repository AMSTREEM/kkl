import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, FolderKanban, Plus, Trash2 } from 'lucide-react';
import { CollectionPageState, ProjectOrGoal, TaskItem, UserLifeProfile, VaultEntry } from '../../types/os';
import { toLocalIsoDate } from '../../core/osEngine';
import { buildRoomStarterAction } from '../../core/lifeProfile';
import { ConfirmActionDialog, EmptyState, LoadMoreBar, RoomCard, RoomMetaLine, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

interface InboxViewProps {
  vault: VaultEntry[];
  pageState: CollectionPageState;
  focusedRecordId?: string | null;
  userLifeProfile?: UserLifeProfile;
  onLoadMore: () => void;
  onCreateInbox: (input: Omit<VaultEntry, 'id' | 'ownerId'>) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onUpdateVault: (next: VaultEntry) => Promise<boolean> | boolean | void;
  onDeleteVault: (id: string) => Promise<boolean>;
  onPromoteToTask: (input: Omit<TaskItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onPromoteToProject: (input: Omit<ProjectOrGoal, 'id' | 'ownerId'>) => Promise<boolean>;
}

const QUIET_TRANSITION = { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const };

export function InboxView({
  vault,
  pageState,
  focusedRecordId,
  userLifeProfile,
  onLoadMore,
  onCreateInbox,
  onUpdateVault,
  onDeleteVault,
  onPromoteToTask,
  onPromoteToProject,
}: InboxViewProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contextOpen, setContextOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickAdding, setQuickAdding] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [optimisticItems, setOptimisticItems] = useState<VaultEntry[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const starterAction = useMemo(
    () => buildRoomStarterAction('inbox', userLifeProfile),
    [userLifeProfile]
  );

  const persistedItems = useMemo(
    () => vault.filter((v) => v.status === 'to_review' || v.kind === 'inbox'),
    [vault]
  );

  const items = useMemo(() => {
    const existingIds = new Set(persistedItems.map((i) => i.id));
    return [...optimisticItems.filter((o) => !existingIds.has(o.id)), ...persistedItems];
  }, [optimisticItems, persistedItems]);

  const handleQuickAdd = async (presetTitle?: string) => {
    const clean = (presetTitle ?? title).trim();
    if (!clean || quickAdding) return;
    setQuickAdding(true);
    const cleanBody = presetTitle ? '' : body.trim();
    const todayIso = toLocalIsoDate();
    const tempId = `temp-inbox-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const draftEntry: VaultEntry = {
      id: tempId,
      ownerId: 'local',
      kind: 'inbox',
      title: clean,
      body: cleanBody,
      topic: 'Inbox',
      areaId: 'knowledge',
      favorite: false,
      status: 'to_review',
      createdDate: todayIso,
    };

    // Instant optimistic update on very first tap
    setOptimisticItems((prev) => [draftEntry, ...prev]);
    if (!presetTitle) {
      setTitle('');
      setBody('');
    }

    try {
      const res = await onCreateInbox({
        kind: 'inbox',
        title: clean,
        body: cleanBody,
        topic: 'Inbox',
        areaId: 'knowledge',
        favorite: false,
        status: 'to_review',
        createdDate: todayIso,
      });
      if (!res.ok) {
        if (!presetTitle) {
          setTitle(clean);
          setBody(cleanBody);
        }
      }
    } finally {
      setOptimisticItems((prev) => prev.filter((o) => o.id !== tempId));
      setQuickAdding(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeading
        eyebrow="Capture & Triage"
        title="Inbox"
        description="Give passing thoughts a calm landing spot, then promote them into tasks, projects, or notes whenever you are ready."
        actions={
          <RoomMetaLine
            items={[`${items.length} awaiting triage`]}
            className="text-sm"
          />
        }
      />

      <div data-tour="inbox-capture">
        <RoomCard>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleQuickAdd()}
              placeholder="Drop anything on your mind & press Enter…"
              className="flex-1 min-h-[44px]"
              aria-label="New inbox item title"
            />
            <Button
              onClick={() => void handleQuickAdd()}
              disabled={!title.trim() || quickAdding}
              className="min-h-[44px] px-5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {quickAdding ? 'Adding…' : 'Add to Inbox'}
            </Button>
          </div>
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => setContextOpen((v) => !v)}
              className="min-h-[36px] inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              {contextOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {contextOpen ? 'Hide note or link' : 'Add note or link (optional)'}
            </button>
            {contextOpen && (
              <Input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Optional note or URL…"
                className="mt-2 text-xs min-h-[44px]"
                aria-label="New inbox item context"
              />
            )}
          </div>
        </RoomCard>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title={starterAction.title}
          description={starterAction.description}
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={quickAdding}
              className="min-h-[44px] px-5 rounded-full"
              onClick={() => void handleQuickAdd(starterAction.presetTitle)}
            >
              <Plus className="w-3.5 h-3.5" />
              {quickAdding ? 'Adding…' : starterAction.ctaLabel}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {items.map((item) => {
              const isOptimistic = item.id.startsWith('temp-inbox-');
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={QUIET_TRANSITION}
                >
                  <RoomCard
                    className={cn(
                      'p-5',
                      focusedRecordId === item.id && 'ring-2 ring-accent',
                      isOptimistic && 'opacity-80'
                    )}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="min-w-0">
                        <RoomMetaLine
                          items={[
                            isOptimistic ? 'Saving' : item.kind,
                            item.createdDate,
                            item.topic || undefined,
                          ]}
                        />
                        <h2 className="mt-1 font-display text-base font-semibold text-ink">{item.title}</h2>
                        {item.body && (
                          <p className="mt-1 text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                            {item.body}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[44px] px-3.5"
                          disabled={busyId === item.id || isOptimistic}
                          onClick={async () => {
                            if (busyId === item.id || isOptimistic) return;
                            setBusyId(item.id);
                            try {
                              const ok = await onPromoteToTask({
                                title: item.title,
                                domain: item.areaId === 'business_agency' ? 'agency' : item.areaId === 'studies' ? 'student' : 'life',
                                status: 'todo',
                                priority: 'normal',
                                dueDate: '',
                                areaId: item.areaId || 'personal_dev',
                                isExam: false,
                                notes: item.body,
                              });
                              if (!ok) return;
                              await onUpdateVault({ ...item, status: 'archived', kind: 'note' });
                            } finally {
                              setBusyId(null);
                            }
                          }}
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          To Task
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[44px] px-3.5"
                          disabled={busyId === item.id || isOptimistic}
                          onClick={async () => {
                            if (busyId === item.id || isOptimistic) return;
                            setBusyId(item.id);
                            try {
                              const ok = await onPromoteToProject({
                                kind: 'project',
                                title: item.title,
                                purpose: item.body,
                                successCriteria: '',
                                domain: item.areaId === 'business_agency' ? 'agency' : item.areaId === 'studies' ? 'student' : 'life',
                                areaId: item.areaId || 'personal_dev',
                                quarter: 'Q1',
                                status: 'in_progress',
                                actionSteps: ['Define scope'],
                                dueDate: '',
                              });
                              if (!ok) return;
                              await onUpdateVault({ ...item, status: 'archived', kind: 'note' });
                            } finally {
                              setBusyId(null);
                            }
                          }}
                        >
                          <FolderKanban className="w-3.5 h-3.5" />
                          To Project
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[44px] px-3.5"
                          disabled={busyId === item.id || isOptimistic}
                          onClick={async () => {
                            if (busyId === item.id || isOptimistic) return;
                            setBusyId(item.id);
                            try {
                              await onUpdateVault({ ...item, kind: 'note', status: 'active' });
                            } finally {
                              setBusyId(null);
                            }
                          }}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          To Vault
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11 text-ink-muted hover:text-danger"
                          disabled={isOptimistic}
                          aria-label={`Delete ${item.title}`}
                          onClick={() => setDeleteTarget({ id: item.id, title: item.title })}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </RoomCard>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <LoadMoreBar label="vault records" loadedCount={vault.length} pageState={pageState} onLoadMore={onLoadMore} />

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title="Delete inbox item?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Inbox?` : ''}
        busy={deletingBusy}
        onConfirm={async () => {
          if (!deleteTarget || deletingBusy) return;
          setDeletingBusy(true);
          try {
            const ok = await onDeleteVault(deleteTarget.id);
            if (ok) setDeleteTarget(null);
          } finally {
            setDeletingBusy(false);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
