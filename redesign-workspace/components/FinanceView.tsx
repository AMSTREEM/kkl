import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ListFilter, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { CurrencyCode, FinanceEntry, FinanceEntryType, FinanceTxType } from '../types/os';
import {
  calculateFinanceSummary,
  formatCurrency,
  makeSafeId,
  SUPPORTED_CURRENCIES,
  toLocalIsoDate,
} from '../utils/osLogic';
import { isReducedMotionActive } from '../utils/motionConfig';
import { buildFinanceSparkFlowModel } from '../utils/visualDiagrams';
import {
  dispatchShockwave,
  GlassHudDrawer,
  SpatialViewportStage,
} from './SpatialPhysicsEngine';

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

  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | FinanceEntryType>('all');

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

  // Canvas Particle Cashflow River
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 1080, height: 560 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 120) {
        setStageSize({ width: Math.round(r.width), height: Math.max(540, Math.round(r.height)) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const topIncomeCategories = useMemo(() => {
    const monthPrefix = todayIso.slice(0, 7);
    const allIncome = entries.filter(
      (e) => e.entryType === 'transaction' && e.txType === 'income',
    );
    const monthIncome = allIncome.filter((e) => e.date?.startsWith(monthPrefix));
    const source = monthIncome.length > 0 ? monthIncome : allIncome;
    const byCat = new Map<string, number>();
    let total = 0;
    for (const item of source) {
      const cat = item.category || 'Income';
      byCat.set(cat, (byCat.get(cat) ?? 0) + item.amount);
      total += item.amount;
    }
    return Array.from(byCat.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percent: total > 0 ? Math.round((amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4);
  }, [entries, todayIso]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = stageSize.width * dpr;
    canvas.height = stageSize.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = stageSize.width;
    const h = stageSize.height;
    const cx = w / 2;
    const cy = h / 2;
    const totalVolume = Math.max(1, summary.monthlyIncome + summary.monthlyExpense);
    const inRatio = summary.monthlyIncome / totalVolume;
    const outRatio = summary.monthlyExpense / totalVolume;

    const inStreams = Math.max(1, Math.min(4, topIncomeCategories.length || 1));
    const outStreams = Math.max(1, Math.min(4, sparkFlow.topExpenseCategories.length || 1));

    const particleCount = isReducedMotionActive() ? 0 : 68;
    const particles = Array.from({ length: particleCount }, (_, idx) => {
      const isIncome = idx < Math.round(particleCount * Math.max(0.2, Math.min(0.8, inRatio || 0.5)));
      const lane = isIncome ? idx % inStreams : idx % outStreams;
      return {
        t: (idx / particleCount + Math.random() * 0.2) % 1,
        isIncome,
        lane,
        speed:
          (isIncome ? 0.0028 + inRatio * 0.0042 : 0.0024 + outRatio * 0.0042) *
          (0.85 + (idx % 5) * 0.08),
        size: 1.8 + (idx % 3) * 0.8,
      };
    });

    const cubicPoint = (
      p0x: number,
      p0y: number,
      p1x: number,
      p1y: number,
      p2x: number,
      p2y: number,
      p3x: number,
      p3y: number,
      t: number,
    ) => {
      const u = 1 - t;
      return {
        x: u * u * u * p0x + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * p3x,
        y: u * u * u * p0y + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * p3y,
      };
    };

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, w, h);

      // Draw Income Tributary Channels (Left -> Core)
      for (let i = 0; i < inStreams; i++) {
        const y0 = cy + (i - (inStreams - 1) / 2) * 74;
        ctx.beginPath();
        ctx.moveTo(48, y0);
        ctx.bezierCurveTo(cx * 0.42, y0, cx * 0.62, cy, cx - 56, cy);
        ctx.strokeStyle = 'rgba(107, 158, 126, 0.22)';
        ctx.lineWidth = Math.max(2, 3 + inRatio * 12);
        ctx.stroke();
      }

      // Draw Expense Outflow Channels (Core -> Right)
      for (let i = 0; i < outStreams; i++) {
        const y3 = cy + (i - (outStreams - 1) / 2) * 74;
        ctx.beginPath();
        ctx.moveTo(cx + 56, cy);
        ctx.bezierCurveTo(cx + (w - cx) * 0.38, cy, cx + (w - cx) * 0.58, y3, w - 48, y3);
        ctx.strokeStyle = 'rgba(184, 107, 94, 0.22)';
        ctx.lineWidth = Math.max(2, 3 + outRatio * 12);
        ctx.stroke();
      }

      // Animate Flow Particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.t = (p.t + p.speed) % 1;
        let pt: { x: number; y: number };
        if (p.isIncome) {
          const y0 = cy + (p.lane - (inStreams - 1) / 2) * 74;
          pt = cubicPoint(48, y0, cx * 0.42, y0, cx * 0.62, cy, cx - 56, cy, p.t);
          ctx.fillStyle = 'rgba(128, 206, 156, 0.9)';
        } else {
          const y3 = cy + (p.lane - (outStreams - 1) / 2) * 74;
          pt = cubicPoint(
            cx + 56,
            cy,
            cx + (w - cx) * 0.38,
            cy,
            cx + (w - cx) * 0.58,
            y3,
            w - 48,
            y3,
            p.t,
          );
          ctx.fillStyle = 'rgba(224, 124, 108, 0.9)';
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!isReducedMotionActive()) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    sparkFlow.topExpenseCategories.length,
    stageSize.height,
    stageSize.width,
    summary.monthlyExpense,
    summary.monthlyIncome,
    topIncomeCategories.length,
  ]);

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
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.4,
      tone: resolvedTx === 'income' ? 'success' : 'accent',
      count: 16,
    });
  };

  return (
    <div ref={stageRef} className="oryn-module oryn-module--finance">
      <SpatialViewportStage
        minHeight={580}
        enablePanZoom={false}
        ariaLabel="Particle Cashflow River"
        topLeftHud={
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-[rgba(10,10,15,0.68)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                07 / CASHFLOW RIVER
              </p>
              <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                Liquidity &amp; Velocity Streams
              </h1>
            </div>

            <div className="hidden sm:flex items-center gap-5 rounded-2xl bg-[rgba(10,10,15,0.62)] px-4 py-2.5 backdrop-blur-xl font-mono text-[11px] tabular-nums">
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Inflow
                </span>
                <span className="text-[14px] font-semibold text-[var(--semantic-success)]">
                  +{formatCurrency(summary.monthlyIncome, currencyCode)}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Outflow
                </span>
                <span className="text-[14px] font-semibold text-[var(--semantic-danger)]">
                  -{formatCurrency(summary.monthlyExpense, currencyCode)}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Subs / Mo
                </span>
                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {formatCurrency(summary.monthlySubscriptions, currencyCode)}
                </span>
              </div>
            </div>
          </div>
        }
        topRightHud={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Display currency"
              value={currencyCode}
              onChange={(event) => onChangeCurrency(event.target.value as CurrencyCode)}
              className="rounded-full bg-[rgba(10,10,15,0.72)] px-3 py-1.5 font-mono text-[10.5px] uppercase text-[var(--text-secondary)] backdrop-blur-xl outline-none cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#101014]">
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setLedgerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(10,10,15,0.72)] px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-primary)] backdrop-blur-xl hover:bg-[rgba(255,248,238,0.1)] cursor-pointer"
            >
              <ListFilter size={13} /> Glass Ledger ({entries.length})
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              <Plus size={13} /> Log Flow
            </button>
          </div>
        }
        bottomHud={
          accounts.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedEntryId(acc.id)}
                  className="inline-flex items-center gap-2 rounded-full bg-[rgba(12,12,18,0.76)] px-3.5 py-1.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.08)] hover:bg-[rgba(255,248,238,0.1)] transition-colors cursor-pointer"
                >
                  <Wallet className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span className="text-[11.5px] font-medium text-[var(--text-primary)]">
                    {acc.title}
                  </span>
                  <span className="font-mono text-[11.5px] font-semibold tabular-nums text-[var(--accent-primary)]">
                    {formatCurrency(acc.amount, currencyCode)}
                  </span>
                </button>
              ))}
            </div>
          ) : null
        }
      >
        {({ width, height }) => (
          <div className="relative h-full w-full" style={{ minHeight: height }}>
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
              style={{ width, height }}
            />

            {/* Left Income Tributary Labels */}
            <div className="pointer-events-none absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 space-y-8">
              {(topIncomeCategories.length > 0
                ? topIncomeCategories.slice(0, 4)
                : [{ category: 'Income', amount: summary.monthlyIncome, percent: 100 }]
              ).map((cat) => (
                <div
                  key={cat.category}
                  className="rounded-full bg-[rgba(10,10,16,0.78)] px-3 py-1.5 backdrop-blur-xl"
                >
                  <span className="inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--semantic-success)]">
                    <ArrowDownLeft size={11} /> {cat.category}
                  </span>
                  <span className="ml-2 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(cat.amount, currencyCode)}
                  </span>
                </div>
              ))}
            </div>

            {/* Central Liquidity Reservoir Core */}
            <div
              style={{ left: width / 2, top: height / 2 }}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 flex h-[178px] w-[178px] flex-col items-center justify-center rounded-full bg-[rgba(10,10,16,0.86)] backdrop-blur-2xl shadow-[0_0_70px_rgba(200,155,110,0.22),inset_0_1px_0_rgba(255,248,238,0.12)]"
            >
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                NET LIQUIDITY
              </span>
              <p className="mt-1 font-mono text-[22px] font-semibold tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                {formatCurrency(summary.totalBalance, currencyCode)}
              </p>
              <p
                className={`mt-1 font-mono text-[11px] font-semibold tabular-nums ${
                  summary.monthlyNet >= 0
                    ? 'text-[var(--semantic-success)]'
                    : 'text-[var(--semantic-danger)]'
                }`}
              >
                {formatCurrency(summary.monthlyNet, currencyCode, { signed: true })} / mo
              </p>
              <span className="mt-1 font-mono text-[9.5px] text-[var(--text-faint)]">
                {sparkFlow.runwayMonths !== null
                  ? `${sparkFlow.runwayMonths} mo runway`
                  : 'Positive flow'}
              </span>
            </div>

            {/* Right Expense Outflow Labels */}
            <div className="pointer-events-none absolute right-4 sm:right-8 top-1/2 -translate-y-1/2 space-y-8 text-right">
              {(sparkFlow.topExpenseCategories.length > 0
                ? sparkFlow.topExpenseCategories.slice(0, 4)
                : [{ category: 'Expenses', amount: summary.monthlyExpense, percent: 100 }]
              ).map((cat) => (
                <div
                  key={cat.category}
                  className="rounded-full bg-[rgba(10,10,16,0.78)] px-3 py-1.5 backdrop-blur-xl"
                >
                  <span className="font-mono text-[11.5px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(cat.amount, currencyCode)}
                  </span>
                  <span className="ml-2 inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--semantic-danger)]">
                    {cat.category} <ArrowUpRight size={11} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </SpatialViewportStage>

      {/* Glass Ledger Drawer */}
      <GlassHudDrawer
        open={ledgerOpen}
        onClose={() => setLedgerOpen(false)}
        badge="Glass Ledger"
        title="Recorded Cashflows & Accounts"
        subtitle={`${subscriptions.length} recurring · ${accounts.length} accounts`}
        widthClassName="max-w-[540px]"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-full bg-[rgba(255,248,238,0.05)] px-3.5 py-1.5">
              <Search size={13} className="text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search flows..."
                className="w-full bg-transparent text-[12.5px] text-[var(--text-primary)] outline-none"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | FinanceEntryType)}
              className="rounded-full bg-[rgba(255,248,238,0.06)] px-3 py-1.5 font-mono text-[10.5px] uppercase text-[var(--text-primary)] outline-none"
            >
              <option value="all" className="bg-[#101014]">All</option>
              <option value="transaction" className="bg-[#101014]">Transactions</option>
              <option value="account" className="bg-[#101014]">Accounts</option>
              <option value="subscription" className="bg-[#101014]">Subscriptions</option>
            </select>
          </div>

          <div className="space-y-2">
            {visibleLedger.map((entry) => (
              <div
                key={entry.id}
                onClick={() => setSelectedEntryId(entry.id)}
                className="flex items-center justify-between gap-3 rounded-2xl bg-[rgba(255,248,238,0.04)] px-4 py-3 hover:bg-[rgba(255,248,238,0.08)] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    {entry.entryType} · {entry.category} · {entry.date}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-mono text-[13px] font-semibold tabular-nums ${
                      entry.txType === 'income'
                        ? 'text-[var(--semantic-success)]'
                        : entry.txType === 'expense'
                          ? 'text-[var(--semantic-danger)]'
                          : 'text-[var(--accent-primary)]'
                    }`}
                  >
                    {entry.txType === 'income' ? '+' : entry.txType === 'expense' ? '-' : ''}
                    {formatCurrency(entry.amount, currencyCode)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFinance(entry.id);
                    }}
                    aria-label={`Delete ${entry.title}`}
                    className="text-[var(--text-faint)] hover:text-[var(--semantic-danger)] cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </GlassHudDrawer>

      {/* Edit Finance Entry Drawer */}
      <GlassHudDrawer
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntryId(null)}
        badge={selectedEntry?.entryType}
        title={selectedEntry?.title ?? ''}
        headerActions={
          selectedEntry ? (
            <button
              type="button"
              onClick={() => {
                onDeleteFinance(selectedEntry.id);
                setSelectedEntryId(null);
              }}
              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          ) : null
        }
      >
        {selectedEntry && (
          <div className="space-y-4">
            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Label
              </span>
              <input
                value={selectedEntry.title}
                onChange={(e) => onUpdateFinance(selectedEntry.id, { title: e.target.value })}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2 text-[13px] text-[var(--text-primary)] outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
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
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 font-mono text-[13px] text-[var(--text-primary)] outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Category
                </span>
                <input
                  value={selectedEntry.category}
                  onChange={(e) =>
                    onUpdateFinance(selectedEntry.id, { category: e.target.value })
                  }
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none"
                />
              </label>
            </div>
          </div>
        )}
      </GlassHudDrawer>

      {/* Log Flow Drawer */}
      <GlassHudDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        badge="Stream Injector"
        title="Log Cashflow or Account"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Entry Type
              </span>
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              >
                <option value="transaction" className="bg-[#101014]">Transaction</option>
                <option value="account" className="bg-[#101014]">Account Balance</option>
                <option value="subscription" className="bg-[#101014]">Subscription</option>
              </select>
            </label>
            {entryType === 'transaction' && (
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Direction
                </span>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as FinanceTxType)}
                  className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
                >
                  <option value="income" className="bg-[#101014]">Income (+)</option>
                  <option value="expense" className="bg-[#101014]">Expense (-)</option>
                </select>
              </label>
            )}
          </div>

          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Description
            </span>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Client retainer, studio infra, checking..."
              className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] outline-none"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Amount
              </span>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 font-mono text-[13px] text-[var(--text-primary)] outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Category
              </span>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-2.5 py-2 font-mono text-[11.5px] text-[var(--text-primary)] outline-none"
              />
            </label>
          </div>

          <input
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Account name (e.g. Mercury)"
            className="w-full rounded-xl bg-[rgba(255,248,238,0.06)] px-3.5 py-2 text-[12.5px] text-[var(--text-primary)] outline-none"
          />

          <button
            type="submit"
            disabled={!title.trim() || !amount}
            className="w-full rounded-full bg-[var(--accent-primary)] py-2.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Inject into River
          </button>
        </form>
      </GlassHudDrawer>
    </div>
  );
};
