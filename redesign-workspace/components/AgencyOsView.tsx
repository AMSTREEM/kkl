import React, { useMemo, useState } from 'react';
import { Briefcase, CalendarClock, Check, Plus, Search, Trash2 } from 'lucide-react';
import { AgencyClient, ClientStage, CurrencyCode, TaskItem } from '../types/os';
import {
  calculateAgencyMetrics,
  convertCurrencyAmount,
  formatCurrency,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { AgencyOrbitalRadar } from './PrecisionInstruments';

interface AgencyOsViewProps {
  clients: AgencyClient[];
  tasks: TaskItem[];
  currencyCode: CurrencyCode;
  onAddClient: (client: AgencyClient) => void;
  onUpdateClientStage: (clientId: string, stage: ClientStage) => void;
  onUpdateClient: (clientId: string, patch: Partial<AgencyClient>) => void;
  onDeleteClient: (clientId: string) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onAddTask: (task: TaskItem) => void;
}

const PIPELINE_COLUMNS: Array<{ stage: ClientStage; label: string; weight: number }> = [
  { stage: 'lead', label: 'Lead', weight: 0.2 },
  { stage: 'discovery', label: 'Discovery', weight: 0.4 },
  { stage: 'proposal', label: 'Proposal', weight: 0.7 },
  { stage: 'active', label: 'Active Retainer', weight: 1.0 },
];

export const AgencyOsView: React.FC<AgencyOsViewProps> = ({
  clients,
  tasks,
  currencyCode,
  onAddClient,
  onUpdateClientStage,
  onUpdateClient,
  onDeleteClient,
  onToggleTask,
  onAddTask,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const metrics = useMemo(() => calculateAgencyMetrics(clients), [clients]);
  const mrrTarget = useMemo(() => convertCurrencyAmount(5000, 'USD', currencyCode), [currencyCode]);

  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'board' | 'radar' | 'table'>('board');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [dragOverStage, setDragOverStage] = useState<ClientStage | null>(null);

  // Create form
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [serviceType, setServiceType] = useState('Web Design & Funnel Ops');
  const [monthlyValue, setMonthlyValue] = useState(() =>
    String(convertCurrencyAmount(1800, 'USD', currencyCode)),
  );
  const [nextAction, setNextAction] = useState('');
  const [nextActionDate, setNextActionDate] = useState(todayIso);

  const filteredClients = useMemo(
    () =>
      clients.filter((c) => {
        if (!search.trim()) return true;
        return (c.company + ' ' + c.name + ' ' + c.serviceType + ' ' + c.nextAction)
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      }),
    [clients, search],
  );

  const completedClients = useMemo(
    () => filteredClients.filter((c) => c.stage === 'completed'),
    [filteredClients],
  );

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  );

  const weightedPipelineTotal = useMemo(
    () =>
      clients.reduce((sum, client) => {
        const col = PIPELINE_COLUMNS.find((p) => p.stage === client.stage);
        return sum + (col ? client.monthlyValue * col.weight : 0);
      }, 0),
    [clients],
  );

  const handleCreateClient = (event: React.FormEvent) => {
    event.preventDefault();
    if (!company.trim()) return;
    onAddClient({
      id: makeSafeId('client'),
      name: contactName.trim() || company.trim(),
      company: company.trim(),
      serviceType: serviceType.trim() || 'Retainer',
      stage: 'lead',
      monthlyValue: Math.max(0, Number(monthlyValue) || 0),
      nextAction: nextAction.trim() || 'Discovery outreach',
      nextActionDate,
    });
    setCompany('');
    setContactName('');
    setNextAction('');
    setCreateOpen(false);
  };

  const progressPct = Math.min(
    100,
    Math.round((metrics.monthlyRecurringRevenue / Math.max(1, mrrTarget)) * 100),
  );

  return (
    <div className="oryn-module oryn-module--agency space-y-6">
      <ViewHeader
        entity="agency"
        icon={<Briefcase className="h-5 w-5" strokeWidth={1.6} />}
        title="Agency CRM"
        subtitle="Retainer velocity, weighted 4-stage pipeline, and account deliverables."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter accounts..."
                className="ui-input h-7 w-40 pl-8 pr-2.5 text-[12px]"
              />
            </div>

            <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              {(
                [
                  { id: 'board', label: 'Board' },
                  { id: 'radar', label: 'Orbital' },
                  { id: 'table', label: 'Table' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`h-6 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] cursor-pointer ${
                    viewMode === m.id
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Add Lead
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          {
            label: 'Active MRR',
            value: formatCurrency(metrics.monthlyRecurringRevenue, currencyCode),
            subtext: `${metrics.activeRetainers} active retainers`,
          },
          {
            label: 'Target Pace',
            value: `${progressPct}%`,
            subtext: `Goal ${formatCurrency(mrrTarget, currencyCode, { compact: true })}`,
          },
          {
            label: 'Raw Pipeline',
            value: formatCurrency(metrics.pipelineValue, currencyCode),
          },
          {
            label: 'Weighted Forecast',
            value: formatCurrency(Math.round(weightedPipelineTotal), currencyCode),
          },
        ]}
      />

      {/* MRR Target Strip */}
      <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[10.5px] tabular-nums">
          <span className="uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Monthly Retainer Target
          </span>
          <span className="text-[var(--text-primary)]">
            {formatCurrency(metrics.monthlyRecurringRevenue, currencyCode)} /{' '}
            {formatCurrency(mrrTarget, currencyCode)} ({progressPct}%)
          </span>
        </div>
        <div className="h-[3px] w-full bg-[var(--bg-sunken)]">
          <div
            className="oryn-progress-fill h-full bg-[var(--accent-primary)]"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 4-Column Kanban Pipeline OR Ledger Table */}
      <div key={viewMode} className="oryn-view-enter">
      {viewMode === 'board' ? (
        <section
          aria-label="Agency 4-stage Kanban pipeline"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start"
        >
          {PIPELINE_COLUMNS.map((col) => {
            const items = filteredClients.filter((c) => c.stage === col.stage);
            const rawSum = items.reduce((s, c) => s + c.monthlyValue, 0);
            const weightedSum = Math.round(rawSum * col.weight);
            const isOver = dragOverStage === col.stage;

            return (
              <div
                key={col.stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(col.stage);
                }}
                onDragLeave={() => setDragOverStage((prev) => (prev === col.stage ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault();
                  const clientId = e.dataTransfer.getData('text/plain');
                  if (clientId) {
                    onUpdateClientStage(clientId, col.stage);
                  }
                  setDragOverStage(null);
                }}
                className={`rounded-[6px] border p-3 space-y-2.5 min-h-[320px] transition-colors ${
                  isOver
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="border-b border-[var(--border-subtle)] pb-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                      {col.label}
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                      {items.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-faint)]">
                    <span>Raw {formatCurrency(rawSum, currencyCode, { compact: true })}</span>
                    <span>Wtd {formatCurrency(weightedSum, currencyCode, { compact: true })}</span>
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-6 text-center text-[11.5px] text-[var(--text-faint)]">
                    Drop deal here
                  </div>
                ) : (
                  <div className="oryn-stagger-rows space-y-2">
                    {items.map((client, idx) => {
                      const isDue = Boolean(
                        client.nextActionDate && client.nextActionDate <= todayIso,
                      );
                      return (
                        <div
                          key={client.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', client.id);
                          }}
                          onClick={() => setSelectedClientId(client.id)}
                          style={{ '--index': idx } as React.CSSProperties}
                          className="oryn-magnetic-lift rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3 hover:border-[var(--border-default)] hover:bg-[var(--bg-hover)] cursor-grab active:cursor-grabbing"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {client.company}
                            </p>
                            <span className="font-mono text-[11.5px] font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
                              {formatCurrency(client.monthlyValue, currencyCode, { compact: true })}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                            {client.name} · {client.serviceType}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 font-mono text-[10px] tabular-nums">
                            <span className="truncate text-[var(--text-secondary)]">
                              {client.nextAction || 'Next step'}
                            </span>
                            <span
                              className={
                                isDue
                                  ? 'text-[var(--semantic-danger)] shrink-0'
                                  : 'text-[var(--text-faint)] shrink-0'
                              }
                            >
                              {client.nextActionDate}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : viewMode === 'radar' ? (
        <AgencyOrbitalRadar
          clients={filteredClients}
          currencyCode={currencyCode}
          onMoveStage={onUpdateClientStage}
          onSelectClient={setSelectedClientId}
        />
      ) : (
        <section className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                  <th className="py-2 pl-5 pr-3 text-left font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Company
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Stage
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Next Action
                  </th>
                  <th className="px-3 py-2 text-right font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Monthly
                  </th>
                </tr>
              </thead>
              <tbody className="oryn-stagger-rows divide-y divide-[var(--border-subtle)]">
                {filteredClients
                  .filter((c) => showArchived || c.stage !== 'completed')
                  .map((client, idx) => (
                    <tr
                      key={client.id}
                      onClick={() => setSelectedClientId(client.id)}
                      style={{ '--index': idx } as React.CSSProperties}
                      className="hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <p className="text-[13px] font-medium text-[var(--text-primary)]">
                          {client.company}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {client.name} · {client.serviceType}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] uppercase text-[var(--text-secondary)]">
                        {client.stage}
                      </td>
                      <td className="px-3 py-2.5 text-[12px] text-[var(--text-secondary)]">
                        {client.nextAction} ({client.nextActionDate})
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[12.5px] font-semibold tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(client.monthlyValue, currencyCode)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      </div>

      {/* Archived / Completed Deals Section */}
      {completedClients.length > 0 && (
        <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="flex w-full items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>Archived / Completed Accounts ({completedClients.length})</span>
            <span>{showArchived ? 'Hide' : 'Show'}</span>
          </button>
          {showArchived && (
            <div className="mt-3 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
              {completedClients.map((client) => (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => setSelectedClientId(client.id)}
                  className="flex w-full items-center justify-between py-2 text-left text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>
                    {client.company} ({client.name})
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(client.monthlyValue, currencyCode)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Client Deal Inspector */}
      <SlideOverDrawer
        open={Boolean(selectedClient)}
        onClose={() => setSelectedClientId(null)}
        title={selectedClient?.company ?? 'Account'}
        subtitle={
          selectedClient ? `${selectedClient.name} · ${selectedClient.serviceType}` : undefined
        }
        footer={
          selectedClient ? (
            <button
              type="button"
              onClick={() => {
                onDeleteClient(selectedClient.id);
                setSelectedClientId(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Account
            </button>
          ) : null
        }
      >
        {selectedClient && (() => {
          const clientTasks = tasks.filter((t) => t.clientId === selectedClient.id);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Pipeline Stage
                  </span>
                  <select
                    value={selectedClient.stage}
                    onChange={(e) =>
                      onUpdateClientStage(selectedClient.id, e.target.value as ClientStage)
                    }
                    className="ui-input w-full px-3 py-2 text-[12.5px] bg-[var(--bg-floating)]"
                  >
                    <option value="lead">Lead</option>
                    <option value="discovery">Discovery</option>
                    <option value="proposal">Proposal</option>
                    <option value="active">Active Retainer</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Monthly Value ({currencyCode})
                  </span>
                  <input
                    type="number"
                    value={selectedClient.monthlyValue}
                    onChange={(e) =>
                      onUpdateClient(selectedClient.id, {
                        monthlyValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Next Action
                  </span>
                  <input
                    value={selectedClient.nextAction}
                    onChange={(e) =>
                      onUpdateClient(selectedClient.id, { nextAction: e.target.value })
                    }
                    className="ui-input w-full px-3 py-2 text-[12.5px]"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Action Date
                  </span>
                  <input
                    type="date"
                    value={selectedClient.nextActionDate}
                    onChange={(e) =>
                      onUpdateClient(selectedClient.id, { nextActionDate: e.target.value })
                    }
                    className="ui-input w-full px-3 py-2 font-mono text-[12px]"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddTask({
                    id: makeSafeId('task'),
                    title: `${selectedClient.company}: ${selectedClient.nextAction || 'Follow up'}`,
                    domain: 'agency',
                    status: 'todo',
                    priority: 'high',
                    dueDate: selectedClient.nextActionDate || todayIso,
                    areaId: 'business_agency',
                    clientId: selectedClient.id,
                    isExam: false,
                  });
                }}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
              >
                <CalendarClock className="h-3.5 w-3.5" /> Create Follow-Up Task
              </button>

              {clientTasks.length > 0 && (
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    Linked Deliverables
                  </p>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                    {clientTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[12.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <Check
                          className={`h-3.5 w-3.5 ${
                            task.status === 'done'
                              ? 'text-[var(--semantic-success)]'
                              : 'text-[var(--text-faint)]'
                          }`}
                        />
                        <span
                          className={
                            task.status === 'done'
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }
                        >
                          {task.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </SlideOverDrawer>

      {/* Add Lead Drawer */}
      <SlideOverDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Agency Lead"
      >
        <form onSubmit={handleCreateClient} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Company / Client
            </span>
            <input
              autoFocus
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Northstar Roasters..."
              className="ui-input w-full px-3 py-2 text-[13px]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Contact Name
              </span>
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="ui-input w-full px-3 py-2 text-[12.5px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Monthly Value ({currencyCode})
              </span>
              <input
                type="number"
                value={monthlyValue}
                onChange={(e) => setMonthlyValue(e.target.value)}
                className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </label>
          </div>
          <input
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            placeholder="Service scope..."
            className="ui-input w-full px-3 py-2 text-[12.5px]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action..."
              className="ui-input w-full px-3 py-2 text-[12.5px]"
            />
            <input
              type="date"
              value={nextActionDate}
              onChange={(e) => setNextActionDate(e.target.value)}
              className="ui-input w-full px-3 py-2 font-mono text-[12px]"
            />
          </div>
          <button
            type="submit"
            disabled={!company.trim()}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Add to Lead Pipeline
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
