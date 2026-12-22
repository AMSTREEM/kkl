import { Folio, LinkEdge, Shelf } from '../types/forma';

/**
 * Pure analytics computations derived strictly from real workspace Folios,
 * Shelves, Markdown checkboxes, and link graph edges.
 */

export interface ActivityPoint {
  label: string;
  isoDate: string;
  words: number;
  folios: number;
}

export interface HeatmapDay {
  isoDate: string;
  label: string;
  words: number;
  folios: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface WeeklyDelta {
  wordsCurrent: number;
  wordsPrevious: number;
  deltaPercent: number | null;
  activeDays: number;
  peakDayLabel: string | null;
  peakDayWords: number;
}

export interface ShelfMetric {
  id: string;
  name: string;
  code: string;
  folios: number;
  words: number;
}

export interface StatusSlice {
  name: string;
  status: 'active' | 'draft' | 'archived';
  value: number;
}

export interface TaskSummary {
  total: number;
  completed: number;
  pending: number;
  completionRate: number;
}

export interface TagMetric {
  tag: string;
  count: number;
}

export interface WorkspaceMetrics {
  totalFolios: number;
  totalShelves: number;
  totalWords: number;
  totalEdges: number;
  linkedFolios: number;
  orphanFolios: number;
  pinnedFolios: number;
  trashedFolios: number;
  linkCoverageRate: number;
  avgWordsPerFolio: number;
  tasks: TaskSummary;
  statusBreakdown: StatusSlice[];
  shelfMetrics: ShelfMetric[];
  topTags: TagMetric[];
}

export function extractTaskCounts(folios: Folio[]): TaskSummary {
  let completed = 0;
  let pending = 0;
  for (const folio of folios) {
    if (folio.isTrashed) continue;
    const lines = folio.body.split('\n');
    let inCode = false;
    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;
      if (/^[-*]\s+\[[xX]\]\s+/.test(line)) completed++;
      else if (/^[-*]\s+\[ \]\s+/.test(line)) pending++;
    }
  }
  const total = completed + pending;
  const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { total, completed, pending, completionRate };
}

export function computeActivitySeries(
  folios: Folio[],
  days: number,
  nowMs = Date.now()
): ActivityPoint[] {
  const safeDays = Math.max(7, Math.min(30, days));
  const buckets = new Map<string, ActivityPoint>();
  const ordered: ActivityPoint[] = [];

  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 86400000);
    const isoDate = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const pt: ActivityPoint = { label, isoDate, words: 0, folios: 0 };
    buckets.set(isoDate, pt);
    ordered.push(pt);
  }

  for (const folio of folios) {
    if (folio.isTrashed) continue;
    const dateKey = folio.updatedAt.slice(0, 10);
    const bucket = buckets.get(dateKey);
    if (bucket) {
      bucket.words += folio.wordCount;
      bucket.folios += 1;
    }
  }

  return ordered;
}

export function computeActivityHeatmap(
  folios: Folio[],
  days = 91,
  nowMs = Date.now()
): HeatmapDay[] {
  const safeDays = Math.max(28, Math.min(182, days));
  const buckets = new Map<string, { isoDate: string; label: string; words: number; folios: number }>();
  const ordered: { isoDate: string; label: string; words: number; folios: number }[] = [];

  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 86400000);
    const isoDate = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const entry = { isoDate, label, words: 0, folios: 0 };
    buckets.set(isoDate, entry);
    ordered.push(entry);
  }

  for (const folio of folios) {
    if (folio.isTrashed) continue;
    const updatedKey = folio.updatedAt.slice(0, 10);
    const uBucket = buckets.get(updatedKey);
    if (uBucket) {
      uBucket.words += folio.wordCount;
      uBucket.folios += 1;
    }
  }

  const maxWords = ordered.reduce((m, b) => Math.max(m, b.words), 0);
  return ordered.map((b) => {
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (b.words > 0 && maxWords > 0) {
      const ratio = b.words / maxWords;
      if (ratio > 0.75) level = 4;
      else if (ratio > 0.45) level = 3;
      else if (ratio > 0.2) level = 2;
      else level = 1;
    }
    return { ...b, level };
  });
}

export function computeWeeklyDelta(folios: Folio[], nowMs = Date.now()): WeeklyDelta {
  const series = computeActivitySeries(folios, 14, nowMs);
  const previous = series.slice(0, 7);
  const current = series.slice(7);

  const wordsPrevious = previous.reduce((s, d) => s + d.words, 0);
  const wordsCurrent = current.reduce((s, d) => s + d.words, 0);
  const activeDays = current.filter((d) => d.folios > 0).length;

  let peakDayLabel: string | null = null;
  let peakDayWords = 0;
  for (const d of series) {
    if (d.words > peakDayWords) {
      peakDayWords = d.words;
      peakDayLabel = d.label;
    }
  }

  let deltaPercent: number | null = null;
  if (wordsPrevious > 0) {
    deltaPercent = Math.round(((wordsCurrent - wordsPrevious) / wordsPrevious) * 100);
  }

  return {
    wordsCurrent,
    wordsPrevious,
    deltaPercent,
    activeDays,
    peakDayLabel,
    peakDayWords,
  };
}

export function computeWorkspaceMetrics(
  folios: Folio[],
  shelves: Shelf[],
  edges: LinkEdge[]
): WorkspaceMetrics {
  const active = folios.filter((f) => !f.isTrashed);
  const trashed = folios.length - active.length;
  const totalWords = active.reduce((sum, f) => sum + f.wordCount, 0);
  const avgWordsPerFolio = active.length === 0 ? 0 : Math.round(totalWords / active.length);

  const connectedSet = new Set<string>();
  for (const e of edges) {
    connectedSet.add(e.sourceId);
    connectedSet.add(e.targetId);
  }
  const linkedFolios = active.filter((f) => connectedSet.has(f.id)).length;
  const orphanFolios = Math.max(0, active.length - linkedFolios);
  const linkCoverageRate =
    active.length === 0 ? 0 : Math.round((linkedFolios / active.length) * 100);

  const statusCounts = { active: 0, draft: 0, archived: 0 };
  const tagCounts = new Map<string, number>();

  for (const f of active) {
    statusCounts[f.status] += 1;
    for (const tag of f.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const shelfMetrics: ShelfMetric[] = shelves.map((s) => {
    const members = active.filter((f) => f.shelfIds.includes(s.id));
    return {
      id: s.id,
      name: s.name,
      code: s.code,
      folios: members.length,
      words: members.reduce((acc, f) => acc + f.wordCount, 0),
    };
  });

  const unshelved = active.filter((f) => f.shelfIds.length === 0);
  if (unshelved.length > 0) {
    shelfMetrics.push({
      id: 'unshelved',
      name: 'Unshelved',
      code: 'NONE',
      folios: unshelved.length,
      words: unshelved.reduce((acc, f) => acc + f.wordCount, 0),
    });
  }

  const topTags: TagMetric[] = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 8);

  return {
    totalFolios: active.length,
    totalShelves: shelves.length,
    totalWords,
    totalEdges: edges.length,
    linkedFolios,
    orphanFolios,
    pinnedFolios: active.filter((f) => f.isPinned).length,
    trashedFolios: trashed,
    linkCoverageRate,
    avgWordsPerFolio,
    tasks: extractTaskCounts(active),
    statusBreakdown: [
      { name: 'Active', status: 'active', value: statusCounts.active },
      { name: 'Draft', status: 'draft', value: statusCounts.draft },
      { name: 'Archived', status: 'archived', value: statusCounts.archived },
    ],
    shelfMetrics: shelfMetrics.sort((a, b) => b.words - a.words),
    topTags,
  };
}
