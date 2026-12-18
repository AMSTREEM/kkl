import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Wallet } from 'lucide-react';
import { CurrencyCode, FinanceEntry, FinanceEntryType, FinanceTxType } from '../types/os';
import {
  calculateFinanceSummary,
  formatCurrency,
  makeSafeId,
  SUPPORTED_CURRENCIES,
  toLocalIsoDate,
} from '../utils/osLogic';
import { buildFinanceSparkFlowModel } from '../utils/visualDiagrams';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { AnimatedSvgPath } from './MotionPrimitives';

interface FinanceViewProps {
  entries: FinanceEntry[];
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  onAddFinance: (entry: FinanceEntry) => void;
  onUpdateFinance: (entryId: string, patch: Partial<FinanceEntry>) => void;
  onDeleteFinance: (entryId: string) => void;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  entries,
  currencyCode,
  onChangeCurrency,
  onAddFinance,
  onUpdateFinance,
  onDeleteFinance,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const currentMonth = todayIso.slice(0, 7);

  const summary = useMemo(
    () => calculateFinanceSummary(entries, currentMonth),
    [currentMonth, entries],
  );
  const sparkFlow = useMemo(
    () => buildFinanceSparkFlowModel({ entries, currencyCode, todayIso }),
    [currencyCode, entries, todayIso],
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | FinanceEntryType>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Create Entry Form
  const [entryType, setEntryType] = useState<FinanceEntryType>('transaction');
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [accountName, setAccountName] = useState('Main');
  const [date, setDate] = useState(todayIso);

  const accounts = useMemo(
    () => entries.filter((e) => e.entryType === 'account'),
    [entries],
  );
  const subscriptions = useMemo(
    () => entries.filter((e) => e.entryType === 'subscription'),
    [entries],
  );
  const visibleLedger = useMemo(
    () =>
      entries
        .filter((e) => {
          if (filterType !== 'all' && e.entryType !== filterType) return false;
          if (
            search.trim() &&
            !(e.title + ' ' + e.category + ' ' + e.accountName)
              .toLowerCase()
              .includes(search.trim().toLowerCase())
          ) {
            return false;
          }
          return true;
        })
        .slice()
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [entries, filterType, search],
  );

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );

  // Build daily cashflow series from recorded transactions
  const flowSeries = useMemo(() => {
    const txs = entries
      .filter((e) => e.entryType === 'transaction' && Boolean(e.date))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    const byDate = new Map<string, { income: number; expense: number }>();
    for (const tx of txs) {
      const bucket = byDate.get(tx.date) ?? { income: 0, expense: 0 };
      if (tx.txType === 'income') bucket.income += tx.amount;
      else if (tx.txType === 'expense') bucket.expense += tx.amount;
      byDate.set(tx.date, bucket);
    }

    let running = 0;
    const pts = Array.from(byDate.entries()).map(([iso, vals]) => {
      running += vals.income - vals.expense;
      return {
        iso,
        label: iso.slice(5),
        income: vals.income,
        expense: vals.expense,
        net: running,
      };
    });

    if (pts.length === 0) {
      return [
        { iso: 'Inflow', label: 'In', income: summary.monthlyIncome, expense: 0, net: summary.monthlyIncome },
        { iso: 'Outflow', label: 'Out', income: 0, expense: summary.monthlyExpense, net: summary.monthlyNet },
      ];
    }
    return pts.slice(-24);
  }, [entries, summary.monthlyExpense, summary.monthlyIncome, summary.monthlyNet]);

  const topCategories = useMemo(() => {
    const totalExp = sparkFlow.topExpenseCategories.reduce((s, c) => s + c.amount, 0);
    return sparkFlow.topExpenseCategories.map((c) => ({
      ...c,
      share: totalExp > 0 ? Math.round((c.amount / totalExp) * 100) : 0,
    }));
  }, [sparkFlow.topExpenseCategories]);

  // Cashflow SVG Chart Geometry
  const chartW = 640;
  const chartH = 190;
  const padX = 28;
  const padY = 20;
  const maxAbs = Math.max(
    1,
    ...flowSeries.map((p) => Math.max(p.income, p.expense, Math.abs(p.net))),
  );
  const minNet = Math.min(0, ...flowSeries.map((p) => p.net));
  const maxNet = Math.max(maxAbs, ...flowSeries.map((p) => p.net));
  const span = Math.max(1, maxNet - minNet);

  const chartCoords = flowSeries.map((pt, idx) => {
    const x =
      padX + (idx / Math.max(1, flowSeries.length - 1)) * (chartW - padX * 2);
    const yNet = padY + (1 - (pt.net - minNet) / span) * (chartH - padY * 2);
    const yZero = padY + (1 - (0 - minNet) / span) * (chartH - padY * 2);
    const barMaxH = Math.max(24, chartH - padY * 2);
    const inH = (pt.income / maxAbs) * (barMaxH * 0.55);
    const outH = (pt.expense / maxAbs) * (barMaxH * 0.55);
    return { ...pt, x, yNet, yZero, inH, outH };
  });

  const netLine =
    chartCoords.length > 1
      ? chartCoords.reduce((acc, pt, idx, arr) => {
          if (idx === 0) return `M ${pt.x.toFixed(1)} ${pt.yNet.toFixed(1)}`;
          const prev = arr[idx - 1];
          const cx = ((prev.x + pt.x) / 2).toFixed(1);
          return `${acc} C ${cx} ${prev.yNet.toFixed(1)}, ${cx} ${pt.yNet.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.yNet.toFixed(1)}`;
        }, '')
      : '';

  const netArea =
    netLine && chartCoords.length > 1
      ? `${netLine} L ${chartCoords[chartCoords.length - 1].x.toFixed(1)} ${chartCoords[0].yZero.toFixed(1)} L ${chartCoords[0].x.toFixed(1)} ${chartCoords[0].yZero.toFixed(1)} Z`
      : '';

  const activePoint =
    hoveredIdx !== null ? chartCoords[hoveredIdx] : chartCoords[chartCoords.length - 1];

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    const resolvedTx: FinanceTxType =
      entryType === 'account' ? 'balance' : entryType === 'subscription' ? 'expense' : txType;

    onAddFinance({
      id: makeSafeId('fin'),
      entryType,
      title: title.trim(),
      amount: numeric,
      txType: resolvedTx,
      category: category.trim() || 'General',
      accountName: accountName.trim() || 'Main',
      date,
      cadence: entryType === 'subscription' ? 'monthly' : undefined,
    });
    setTitle('');
    setAmount('');
    setCreateOpen(false);
  };

  return (
    <div className="oryn-module oryn-module--finance space-y-6">
      <ViewHeader
        entity="finance"
        icon={<Wallet className="h-5 w-5" strokeWidth={1.6} />}
        title="Finance"
        subtitle="Account balances, cashflow velocity, recurring burn, and transaction ledger."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Display currency"
              value={currencyCode}
              onChange={(event) => onChangeCurrency(event.target.value as CurrencyCode)}
              className="ui-input h-8 px-2.5 font-mono text-[11px] bg-[var(--bg-surface)] cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12.5px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Log Entry
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          {
            label: 'Total Liquidity',
            value: formatCurrency(summary.totalBalance, currencyCode),
            subtext: `${accounts.length} accounts`,
          },
          {
            label: 'Monthly Inflow',
            value: formatCurrency(summary.monthlyIncome, currencyCode, { signed: true }),
          },
          {
            label: 'Monthly Outflow',
            value: `-${formatCurrency(summary.monthlyExpense, currencyCode)}`,
          },
          {
            label: 'Recurring Subs',
            value: formatCurrency(summary.monthlySubscriptions, currencyCode),
            subtext:
              sparkFlow.runwayMonths !== null
                ? `${sparkFlow.runwayMonths} mo runway`
                : 'Net positive',
          },
        ]}
      />

      {/* Primary Analytics Split: Cashflow Spline + Accounts/Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Multi-Series Cashflow Spline & Flow Bars */}
        <section
          aria-label="Cashflow trajectory"
          className="lg:col-span-7 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Cashflow &amp; Cumulative Net
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Net month: {formatCurrency(summary.monthlyNet, currencyCode, { signed: true })}
              </p>
            </div>
            {activePoint && (
              <div className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                {activePoint.iso} ·{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatCurrency(activePoint.net, currencyCode, { signed: true })}
                </strong>
                {activePoint.income > 0 && ` (+${formatCurrency(activePoint.income, currencyCode, { compact: true })})`}
                {activePoint.expense > 0 && ` (-${formatCurrency(activePoint.expense, currencyCode, { compact: true })})`}
              </div>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="oryn-diagram-motion h-48 w-full"
              role="img"
              aria-label="Cashflow spline and bars"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="oryn-cashflow-stream" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Solid zero baseline + top/bottom bounds */}
              <line
                x1={padX}
                y1={chartCoords[0]?.yZero ?? chartH / 2}
                x2={chartW - padX}
                y2={chartCoords[0]?.yZero ?? chartH / 2}
                stroke="var(--border-default)"
                strokeWidth={1}
              />
              <line
                x1={padX}
                y1={padY}
                x2={chartW - padX}
                y2={padY}
                stroke="var(--border-subtle)"
                strokeWidth={1}
              />

              {netArea && <path d={netArea} fill="url(#oryn-cashflow-stream)" />}

              {/* Inflow & Outflow monochrome bars */}
              {chartCoords.map((pt, idx) => (
                <g key={pt.iso}>
                  {pt.inH > 0 && (
                    <rect
                      x={pt.x - 5}
                      y={pt.yZero - pt.inH}
                      width={4.5}
                      height={pt.inH}
                      rx={1}
                      fill="var(--accent-primary)"
                      fillOpacity={0.75}
                      className="oryn-bar-rise"
                      style={{ animationDelay: `${Math.min(idx * 25, 320)}ms` }}
                    />
                  )}
                  {pt.outH > 0 && (
                    <rect
                      x={pt.x + 0.5}
                      y={pt.yZero}
                      width={4.5}
                      height={pt.outH}
                      rx={1}
                      fill="var(--text-muted)"
                      fillOpacity={0.45}
                      className="oryn-bar-rise"
                      style={{ animationDelay: `${Math.min(idx * 25 + 40, 360)}ms` }}
                    />
                  )}
                </g>
              ))}

              {/* Cumulative net spline + smooth traveling stream pulse */}
              {netLine && (
                <g>
                  <AnimatedSvgPath
                    revealKey={`${currencyCode}-${sparkFlow.points.length}-${Math.round(summary.monthlyNet)}`}
                    d={netLine}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={1.75}
                  />
                  <path
                    d={netLine}
                    pathLength={1}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth={2.25}
                    strokeLinecap="round"
                    strokeDasharray="0.16 0.84"
                    strokeOpacity={0.85}
                    className="oryn-edge-pulse pointer-events-none"
                  />
                </g>
              )}

              {/* Hover crosshair */}
              {hoveredIdx !== null && chartCoords[hoveredIdx] && (
                <g pointerEvents="none">
                  <line
                    x1={chartCoords[hoveredIdx].x}
                    y1={padY}
                    x2={chartCoords[hoveredIdx].x}
                    y2={chartH - padY}
                    stroke="var(--border-strong)"
                    strokeWidth={1}
                  />
                  <circle
                    cx={chartCoords[hoveredIdx].x}
                    cy={chartCoords[hoveredIdx].yNet}
                    r={3.5}
                    fill="var(--accent-primary)"
                    stroke="var(--bg-canvas)"
                    strokeWidth={1.5}
                  />
                </g>
              )}

              {/* Hover hit regions */}
              {chartCoords.map((pt, idx) => {
                const sliceW = (chartW - padX * 2) / Math.max(1, chartCoords.length);
                return (
                  <rect
                    key={`hit-${pt.iso}`}
                    x={pt.x - sliceW / 2}
                    y={0}
                    width={sliceW}
                    height={chartH}
                    fill="transparent"
                    onMouseEnter={() => setHoveredIdx(idx)}
                  />
                );
              })}
            </svg>
          </div>
        </section>

        {/* Category Breakdown & Accounts */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Accounts ({accounts.length})
            </h2>
            {accounts.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">No balance accounts logged.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setSelectedEntryId(acc.id)}
                    className="flex w-full items-center justify-between py-2 text-left hover:bg-[var(--bg-hover)] px-1 rounded-[3px] transition-colors cursor-pointer"
                  >
                    <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                      {acc.title}
                    </span>
                    <span className="font-mono text-[12.5px] font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(acc.amount, currencyCode)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                Top Expense Categories
              </h2>
              <span className="font-mono text-[10px] text-[var(--text-faint)]">
                {subscriptions.length} subs
              </span>
            </div>
            {topCategories.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">No expense categories recorded.</p>
            ) : (
              <div className="space-y-2.5">
                {topCategories.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="truncate text-[var(--text-secondary)]">{cat.category}</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(cat.amount, currencyCode)} ({cat.share}%)
                      </span>
                    </div>
                    <div className="h-[2px] w-full bg-[var(--bg-sunken)]">
                      <div
                        className="oryn-progress-fill h-full bg-[var(--accent-primary)]"
                        style={{ width: `${Math.max(4, cat.share)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Filterable Ledger Table */}
      <section
        aria-label="Transaction and account ledger"
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
          <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'transaction', label: 'Transactions' },
                { id: 'account', label: 'Accounts' },
                { id: 'subscription', label: 'Subscriptions' },
              ] as Array<{ id: 'all' | FinanceEntryType; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`h-6 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] cursor-pointer ${
                  filterType === tab.id
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter ledger..."
              className="ui-input h-7 w-52 pl-8 pr-2.5 text-[12px]"
            />
          </div>
        </div>

        {visibleLedger.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-muted)]">
            No matching ledger records.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                  <th className="py-2 pl-5 pr-3 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Date
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Entry
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Category
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Account
                  </th>
                  <th className="px-3 py-2 text-right font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Amount
                  </th>
                  <th className="w-12 pr-5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {visibleLedger.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => setSelectedEntryId(entry.id)}
                    className="group hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 pl-5 pr-3 font-mono text-[11px] tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      {entry.date || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-[13px] font-medium text-[var(--text-primary)]">
                      {entry.title}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] uppercase text-[var(--text-faint)]">
                      {entry.category}
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-[var(--text-secondary)]">
                      {entry.accountName}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono text-[12.5px] font-semibold tabular-nums whitespace-nowrap ${
                        entry.txType === 'income'
                          ? 'text-[var(--semantic-success)]'
                          : entry.txType === 'expense'
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--accent-primary)]'
                      }`}
                    >
                      {entry.txType === 'income' ? '+' : entry.txType === 'expense' ? '-' : ''}
                      {formatCurrency(entry.amount, currencyCode)}
                    </td>
                    <td className="pr-5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteFinance(entry.id);
                        }}
                        aria-label={`Delete ${entry.title}`}
                        className="opacity-0 group-hover:opacity-100 text-[var(--text-faint)] hover:text-[var(--semantic-danger)] transition-opacity cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Finance Entry Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntryId(null)}
        title={selectedEntry?.title ?? 'Finance Record'}
        subtitle={selectedEntry ? `${selectedEntry.entryType} · ${selectedEntry.date}` : undefined}
        footer={
          selectedEntry ? (
            <button
              type="button"
              onClick={() => {
                onDeleteFinance(selectedEntry.id);
                setSelectedEntryId(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Entry
            </button>
          ) : null
        }
      >
        {selectedEntry && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Label
              </span>
              <input
                value={selectedEntry.title}
                onChange={(e) => onUpdateFinance(selectedEntry.id, { title: e.target.value })}
                className="ui-input w-full px-3 py-2 text-[13.5px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Amount ({currencyCode})
                </span>
                <input
                  type="number"
                  value={selectedEntry.amount}
                  onChange={(e) =>
                    onUpdateFinance(selectedEntry.id, {
                      amount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="ui-input w-full px-3 py-2 font-mono text-[13px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Category
                </span>
                <input
                  value={selectedEntry.category}
                  onChange={(e) => onUpdateFinance(selectedEntry.id, { category: e.target.value })}
                  className="ui-input w-full px-3 py-2 text-[12.5px]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Account
                </span>
                <input
                  value={selectedEntry.accountName}
                  onChange={(e) =>
                    onUpdateFinance(selectedEntry.id, { accountName: e.target.value })
                  }
                  className="ui-input w-full px-3 py-2 text-[12.5px]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Date
                </span>
                <input
                  type="date"
                  value={selectedEntry.date}
                  onChange={(e) => onUpdateFinance(selectedEntry.id, { date: e.target.value })}
                  className="ui-input w-full px-3 py-2 font-mono text-[12px]"
                />
              </label>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Log Entry Drawer */}
      <SlideOverDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Finance Record"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Entry Type
              </span>
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
                className="ui-input w-full px-2.5 py-2 text-[12.5px] bg-[var(--bg-floating)]"
              >
                <option value="transaction">Transaction</option>
                <option value="account">Account Balance</option>
                <option value="subscription">Subscription</option>
              </select>
            </label>
            {entryType === 'transaction' && (
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Direction
                </span>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                  className="ui-input w-full px-2.5 py-2 text-[12.5px] bg-[var(--bg-floating)]"
                >
                  <option value="income">Income (+)</option>
                  <option value="expense">Expense (-)</option>
                </select>
              </label>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              Description
            </span>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Client retainer, studio infra, checking..."
              className="ui-input w-full px-3 py-2 text-[13px]"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Amount
              </span>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="ui-input w-full px-2.5 py-2 font-mono text-[12.5px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Category
              </span>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="ui-input w-full px-2.5 py-2 text-[12px]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="ui-input w-full px-2 py-2 font-mono text-[11.5px]"
              />
            </label>
          </div>

          <input
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Account name (e.g. Mercury)"
            className="ui-input w-full px-3 py-2 text-[12.5px]"
          />

          <button
            type="submit"
            disabled={!title.trim() || !amount}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Save Entry
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
