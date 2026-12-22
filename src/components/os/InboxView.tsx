import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, FolderKanban, Plus, Trash2 } from 'lucide-react';
import { CollectionPageState, ProjectOrGoal, TaskItem, VaultEntry } from '../../types/os';
import { toLocalIsoDate } from '../../core/osEngine';
import { SpotlightCard, TACTILE_SPRING } from '../MotionPrimitives';
import { ConfirmActionDialog, EmptyState, LoadMoreBar, SectionHeading } from './OsPrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { cn } from '../../lib/utils';

interface InboxViewProps {
  vault: VaultEntry[];
  pageState: CollectionPageState;
  focusedRecordId?: string | null;
  onLoadMore: () => void;
  onCreateInbox: (input: Omit<VaultEntry, 'id' | 'ownerId'>) => Promise<{ ok: boolean; entry: VaultEntry }>;
  onUpdateVault: (next: VaultEntry) => void;
  onDeleteVault: (id: string) => void;
  onPromoteToTask: (input: Omit<TaskItem, 'id' | 'ownerId'>) => Promise<boolean>;
  onPromoteToProject: (input: Omit<ProjectOrGoal, 'id' | 'ownerId'>) => Promise<boolean>;
}

export function InboxView({
  vault,
  pageState,
  focusedRecordId,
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
  const [adding, setAdding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const items = useMemo(
    () => vault.filter((v) => v.status === 'to_review' || v.kind === 'inbox'),
    [vault]
  );

  const handleQuickAdd = async () => {
    const clean = title.trim();
    if (!clean || adding) return;
    setAdding(true);
    try {
      const res = await onCreateInbox({
        kind: 'inbox',
        title: clean,
        body: body.trim(),
        topic: 'Inbox',
        areaId: 'knowledge',
        favorite: false,
        status: 'to_review',
        createdDate: toLocalIsoDate(),
      });
      if (!res.ok) return;
      setTitle('');
      setBody('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      <SectionHeading
        eyebrow="Capture & Triage"
        title="Inbox"
        description="Process unrouted thoughts into executable tasks, structured projects, or permanent vault references."
        actions={
          <span className="px-3 py-1.5 rounded-full bg-surface border border-rule font-mono text-xs text-ink-secondary tabular-nums">
            {items.length} awaiting triage
          </span>
        }
      />

      <div data-tour="inbox-capture" className="mb-5">
        <SpotlightCard className="p-5 md:p-6">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleQuickAdd()}
              placeholder="Drop anything on your mind & press Enter…"
              className="flex-1"
              aria-label="New inbox item title"
            />
            <Button onClick={() => void handleQuickAdd()} disabled={!title.trim() || adding}>
              <Plus className="w-3.5 h-3.5" />
              {adding ? 'Saving…' : 'Add to Inbox'}
            </Button>
          </div>
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => setContextOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              {contextOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {contextOpen ? 'Hide note or link' : 'Add note or link (optional)'}
            </button>
            {contextOpen && (
              <Input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Optional note or URL…"
                className="mt-2 text-xs"
                aria-label="New inbox item context"
              />
            )}
          </div>
        </SpotlightCard>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Your Inbox is clear"
          description="Use Inbox to unload thoughts, ideas, and reminders before deciding where they belong. Drop something above or press C anywhere, then turn it into a task, project, or Vault note later."
        />
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 10, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.97, transition: { duration: 0.18 } }}
                transition={TACTILE_SPRING}
              >
                <SpotlightCard
                  hoverLift
                  className={cn('p-5', focusedRecordId === item.id && 'ring-2 ring-accent')}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase text-ink-muted">
                        <span>{item.kind}</span>
                        <span>·</span>
                        <span>{item.createdDate}</span>
                        {item.topic && (
                          <>
                            <span>·</span>
                            <span>{item.topic}</span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 font-display text-base font-semibold text-ink">{item.title}</h2>
                      {item.body && (
                        <p className="mt-1 text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                          {item.body}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === item.id}
                        onClick={async () => {
                          if (busyId === item.id) return;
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
                            onUpdateVault({ ...item, status: 'archived', kind: 'note' });
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        <ArrowRight className="w-3 h-3" />
                        To Task
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === item.id}
                        onClick={async () => {
                          if (busyId === item.id) return;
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
                            onUpdateVault({ ...item, status: 'archived', kind: 'note' });
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        <FolderKanban className="w-3 h-3" />
                        To Project
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === item.id}
                        onClick={() => onUpdateVault({ ...item, kind: 'note', status: 'active' })}
                      >
                        <BookOpen className="w-3 h-3" />
                        To Vault
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-ink-muted hover:text-danger"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => setDeleteTarget({ id: item.id, title: item.title })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </SpotlightCard>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <LoadMoreBar label="vault records" loadedCount={vault.length} pageState={pageState} onLoadMore={onLoadMore} />

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title="Delete inbox item?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently from Inbox?` : ''}
        onConfirm={() => {
          if (!deleteTarget) return;
          onDeleteVault(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
