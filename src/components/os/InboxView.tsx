import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Archive,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderKanban,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react';
import { CollectionPageState, HabitItem, ProjectOrGoal, TaskItem, UserLifeProfile, VaultEntry } from '../../types/os';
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
  onPromoteToHabit?: (input: Omit<HabitItem, 'id' | 'ownerId'>) => Promise<boolean>;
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
  onPromoteToHabit,
}: InboxViewProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contextOpen, setContextOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickAdding, setQuickAdding] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [optimisticItems, setOptimisticItems] = useState<VaultEntry[]>([]);
  const [triagedIds, setTriagedIds] = useState<Set<string>>(() => new Set());
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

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
    return [...optimisticItems.filter((o) => !existingIds.has(o.id)), ...persistedItems].filter(
      (i) => !triagedIds.has(i.id)
    );
  }, [optimisticItems, persistedItems, triagedIds]);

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

  const runInstantTriage = async (
    item: VaultEntry,
    action: () => Promise<boolean>,
    archiveKind: 'note' | 'keep',
    successLabel: string
  ) => {
    if (busyId === item.id || item.id.startsWith('temp-inbox-')) return;
    setBusyId(item.id);
    setTriagedIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });

    try {
      const ok = await action();
      if (!ok) {
        setTriagedIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        return;
      }
      if (archiveKind === 'note') {
        const archiveRes = await onUpdateVault({ ...item, status: 'archived', kind: 'note' });
        if (archiveRes === false) {
          setTriagedIds((prev) => {
            const next = new Set(prev);
            next.delete(item.id);
            return next;
          });
          return;
        }
      }
      showFeedback(successLabel);
    } catch {
      setTriagedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Capture & Triage"
        title="Inbox"
        description="Drop passing thoughts here, then send them to Today, Work, Habits, or Vault in one click."
        actions={
          <div className="flex items-center gap-3">
            <AnimatePresence>
              {feedbackMsg && (
                <motion.span
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -2 }}
                  transition={QUIET_TRANSITION}
                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: 'var(--forma-emerald)' }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {feedbackMsg}
                </motion.span>
              )}
            </AnimatePresence>
            <RoomMetaLine
              items={[`${items.length} awaiting triage`]}
              className="text-sm tabular-nums"
            />
          </div>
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
              className="flex-1 min-h-[44px] bg-canvas"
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
              className="min-h-[36px] inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink cursor-pointer transition-colors"
            >
              {contextOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {contextOpen ? 'Hide note or link' : 'Add note or link (optional)'}
            </button>
            <AnimatePresence initial={false}>
              {contextOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={QUIET_TRANSITION}
                  className="overflow-hidden"
                >
                  <Input
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Optional note or URL…"
                    className="mt-2 text-xs min-h-[44px] bg-canvas"
                    aria-label="New inbox item context"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </RoomCard>
      </div>

      {items.length === 0 ? (
        <EmptyState
          variant="inbox"
          title="Mind Clear — Inbox Zero"
          description="All open loops are closed. Drop a passing thought above anytime, or start with a quick prompt below."
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={quickAdding}
              className="min-h-[40px] px-4 rounded-lg"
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
              const isBusy = busyId === item.id || isOptimistic;
              const resolvedDomain =
                item.areaId === 'business_agency'
                  ? 'agency'
                  : item.areaId === 'studies'
                  ? 'student'
                  : 'life';
              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4, scale: 0.99 }}
                  transition={QUIET_TRANSITION}
                >
                  <RoomCard
                    className={cn(
                      'p-5 sm:p-6',
                      focusedRecordId === item.id && 'ring-2 ring-[var(--forma-cobalt)]',
                      isOptimistic && 'opacity-80'
                    )}
                  >
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                      <div className="min-w-0">
                        <RoomMetaLine
                          items={[
                            isOptimistic ? 'Saving' : item.kind,
                            item.createdDate,
                            item.topic || undefined,
                          ]}
                        />
                        <h2 className="mt-1 font-display text-base font-semibold text-ink">
                          {item.title}
                        </h2>
                        {item.body && (
                          <p className="mt-1 text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                            {item.body}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          variant="default"
                          size="sm"
                          className="min-h-[40px] px-3.5 rounded-xl whitespace-nowrap"
                          disabled={isBusy}
                          onClick={() =>
                            void runInstantTriage(
                              item,
                              () =>
                                onPromoteToTask({
                                  title: item.title,
                                  domain: resolvedDomain,
                                  status: 'todo',
                                  priority: 'now',
                                  dueDate: toLocalIsoDate(),
                                  areaId: item.areaId || 'personal_dev',
                                  isExam: false,
                                  notes: item.body,
                                }),
                              'note',
                              "Set as Today's One Thing"
                            )
                          }
                        >
                          <Sun className="w-3.5 h-3.5" />
                          Today
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[40px] px-3.5 rounded-xl whitespace-nowrap"
                          disabled={isBusy}
                          onClick={() =>
                            void runInstantTriage(
                              item,
                              () =>
                                onPromoteToTask({
                                  title: item.title,
                                  domain: resolvedDomain,
                                  status: 'todo',
                                  priority: 'normal',
                                  dueDate: '',
                                  areaId: item.areaId || 'personal_dev',
                                  isExam: false,
                                  notes: item.body,
                                }),
                              'note',
                              'Added to Work tasks'
                            )
                          }
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          Task
                        </Button>

                        {onPromoteToHabit && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="min-h-[40px] px-3.5 rounded-xl whitespace-nowrap"
                            disabled={isBusy}
                            onClick={() =>
                              void runInstantTriage(
                                item,
                                () =>
                                  onPromoteToHabit({
                                    title: item.title,
                                    category: item.topic || 'Personal',
                                    polarity: 'good',
                                    targetDaysPerMonth: 20,
                                    completedDates: [],
                                    missedDates: [],
                                    scheduleDays: [1, 2, 3, 4, 5],
                                    trackingStartDate: toLocalIsoDate(),
                                    cue: item.body?.slice(0, 80) || '',
                                  }),
                                'note',
                                'Added to Daily Habits'
                              )
                            }
                          >
                            <Activity className="w-3.5 h-3.5" />
                            Habit
                          </Button>
                        )}

                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[40px] px-3.5 rounded-xl whitespace-nowrap"
                          disabled={isBusy}
                          onClick={() =>
                            void runInstantTriage(
                              item,
                              () =>
                                onPromoteToProject({
                                  kind: 'project',
                                  title: item.title,
                                  purpose: item.body,
                                  successCriteria: '',
                                  domain: resolvedDomain,
                                  areaId: item.areaId || 'personal_dev',
                                  quarter: 'Q1',
                                  status: 'in_progress',
                                  actionSteps: ['Define scope'],
                                  dueDate: '',
                                }),
                              'note',
                              'Added to Projects'
                            )
                          }
                        >
                          <FolderKanban className="w-3.5 h-3.5" />
                          Project
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-[40px] px-3.5 rounded-xl whitespace-nowrap"
                          disabled={isBusy}
                          onClick={() =>
                            void runInstantTriage(
                              item,
                              async () => {
                                const res = await onUpdateVault({ ...item, kind: 'note', status: 'active' });
                                return res !== false;
                              },
                              'keep',
                              'Saved to Vault'
                            )
                          }
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Vault
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          className="min-h-[40px] px-3 rounded-xl text-ink-secondary hover:text-ink whitespace-nowrap"
                          disabled={isBusy}
                          onClick={() =>
                            void runInstantTriage(
                              item,
                              async () => {
                                const res = await onUpdateVault({ ...item, status: 'archived' });
                                return res !== false;
                              },
                              'keep',
                              'Archived from Inbox'
                            )
                          }
                        >
                          <Archive className="w-3.5 h-3.5" />
                          Archive
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 text-ink-muted hover:text-danger"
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
