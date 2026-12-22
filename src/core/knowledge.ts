import {
  Folio,
  GraphNode,
  LinkEdge,
  SearchHit,
  Shelf,
  UnresolvedReference,
} from '../types/forma';
import { LIMITS } from './validation';

/**
 * Pure knowledge-graph, linking, search, and document analysis functions.
 * Decoupled from React and Firebase so they can be unit tested directly.
 */

export function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function extractWikilinks(body: string): string[] {
  const regex = /\[\[([^\]|#]+)(?:\|[^\]]+)?(?:#[^\]]+)?\]\]/g;
  const seen = new Set<string>();
  const targets: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    const raw = match[1].trim().replace(/\s+/g, ' ');
    if (!raw) continue;
    const key = normalizeTitleKey(raw);
    if (!seen.has(key)) {
      seen.add(key);
      targets.push(raw.slice(0, 128));
    }
    if (targets.length >= LIMITS.folioOutgoingMax) break;
  }
  return targets;
}

export function countWords(body: string): number {
  const stripped = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_~`[\]()]/g, ' ')
    .trim();
  if (!stripped) return 0;
  return Math.min(LIMITS.folioWordCountMax, stripped.split(/\s+/).length);
}

export function estimateReadingMinutes(wordCount: number): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.round(wordCount / 220));
}

export function computeExcerpt(body: string, maxLength = 180): string {
  const plain = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, alias?: string) => alias || target)
    .replace(/^>\s?/gm, '')
    .replace(/^[-*]\s+\[[ xX]\]\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLength) return plain;
  return plain.slice(0, maxLength - 1).trimEnd() + '…';
}

export interface HeadingItem {
  level: 1 | 2 | 3;
  text: string;
  id: string;
}

export function extractOutline(body: string): HeadingItem[] {
  const lines = body.split('\n');
  const items: HeadingItem[] = [];
  let inCode = false;
  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const m = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const level = m[1].length as 1 | 2 | 3;
    const text = m[2].replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t: string, a?: string) => a || t).trim();
    const id = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || `section-${items.length + 1}`;
    items.push({ level, text, id });
  }
  return items;
}

export function buildKnowledgeIndex(folios: Folio[]) {
  const activeFolios = folios.filter((f) => !f.isTrashed);
  const byId = new Map<string, Folio>();
  const byTitleKey = new Map<string, Folio>();

  for (const folio of activeFolios) {
    byId.set(folio.id, folio);
    const key = normalizeTitleKey(folio.title);
    if (!byTitleKey.has(key)) {
      byTitleKey.set(key, folio);
    }
  }

  const edges: LinkEdge[] = [];
  const edgeKeys = new Set<string>();
  const backlinks = new Map<string, Folio[]>();
  const outgoing = new Map<string, Folio[]>();
  const unresolvedMap = new Map<string, UnresolvedReference>();

  for (const folio of activeFolios) {
    backlinks.set(folio.id, []);
    outgoing.set(folio.id, []);
  }

  for (const source of activeFolios) {
    const targets = extractWikilinks(source.body);
    for (const rawTarget of targets) {
      const targetKey = normalizeTitleKey(rawTarget);
      const target = byTitleKey.get(targetKey);
      if (target && target.id !== source.id) {
        const pairKey = `${source.id}->${target.id}`;
        if (!edgeKeys.has(pairKey)) {
          edgeKeys.add(pairKey);
          edges.push({
            sourceId: source.id,
            targetId: target.id,
            sourceTitle: source.title,
            targetTitle: target.title,
          });
          outgoing.get(source.id)?.push(target);
          backlinks.get(target.id)?.push(source);
        }
      } else if (!target && targetKey !== normalizeTitleKey(source.title)) {
        const existing = unresolvedMap.get(targetKey);
        if (existing) {
          if (!existing.referencedBy.some((r) => r.id === source.id)) {
            existing.referencedBy.push({ id: source.id, title: source.title });
          }
        } else {
          unresolvedMap.set(targetKey, {
            title: rawTarget,
            referencedBy: [{ id: source.id, title: source.title }],
          });
        }
      }
    }
  }

  const unresolved = Array.from(unresolvedMap.values()).sort(
    (a, b) => b.referencedBy.length - a.referencedBy.length || a.title.localeCompare(b.title)
  );

  return {
    activeFolios,
    byId,
    byTitleKey,
    edges,
    backlinks,
    outgoing,
    unresolved,
  };
}

/**
 * Computes deterministic, non-overlapping orbital coordinates for the
 * knowledge constellation graph using a spring-relaxed circular layout.
 * Runs synchronously in <2ms so graph layout is crisp and deterministic.
 */
export function computeGraphLayout(
  folios: Folio[],
  edges: LinkEdge[],
  width = 960,
  height = 620
): GraphNode[] {
  const active = folios.filter((f) => !f.isTrashed);
  if (active.length === 0) return [];

  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  for (const f of active) {
    inDeg.set(f.id, 0);
    outDeg.set(f.id, 0);
  }
  for (const e of edges) {
    if (inDeg.has(e.targetId) && outDeg.has(e.sourceId)) {
      inDeg.set(e.targetId, (inDeg.get(e.targetId) ?? 0) + 1);
      outDeg.set(e.sourceId, (outDeg.get(e.sourceId) ?? 0) + 1);
    }
  }

  const cx = width / 2;
  const cy = height / 2;
  const baseRadius = Math.min(width, height) * 0.42;

  // Sort by total degree so hubs occupy balanced central positions
  const sorted = [...active].sort((a, b) => {
    const da = (inDeg.get(a.id) ?? 0) + (outDeg.get(a.id) ?? 0);
    const db = (inDeg.get(b.id) ?? 0) + (outDeg.get(b.id) ?? 0);
    return db - da || a.title.localeCompare(b.title);
  });

  const nodes: GraphNode[] = sorted.map((f, idx) => {
    const total = sorted.length;
    const angle = (idx / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
    const inD = inDeg.get(f.id) ?? 0;
    const outD = outDeg.get(f.id) ?? 0;
    const deg = inD + outD;
    // Place the primary hub centrally and distribute linked neighbors evenly around it
    const ringFactor = total === 1 ? 0 : idx === 0 && deg >= 3 ? 0.08 : deg >= 1 ? 0.88 : 1.05;
    return {
      id: f.id,
      title: f.title,
      status: f.status,
      shelfIds: f.shelfIds,
      wordCount: f.wordCount,
      degree: deg,
      inDegree: inD,
      outDegree: outD,
      x: cx + Math.cos(angle) * baseRadius * ringFactor,
      y: cy + Math.sin(angle) * baseRadius * ringFactor,
    };
  });

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const paddingX = 115;
  const paddingY = 72;

  // Deterministic relaxation iterations tuned for crisp label clearance
  for (let iter = 0; iter < 120; iter++) {
    // Strong repulsion between all node pairs
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy + 0.01;
        const dist = Math.sqrt(distSq);
        const minDist = 250;
        if (dist < minDist * 1.6) {
          const force = ((minDist * minDist) / distSq) * 0.22;
          const fx = (dx / dist) * Math.min(force, 18);
          const fy = (dy / dist) * Math.min(force, 18);
          a.x -= fx;
          a.y -= fy;
          b.x += fx;
          b.y += fy;
        }
      }
    }

    // Spring attraction along edges with generous edge length
    for (const e of edges) {
      const s = nodeMap.get(e.sourceId);
      const t = nodeMap.get(e.targetId);
      if (!s || !t) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ideal = 260;
      const pull = (dist - ideal) * 0.018;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      s.x += fx;
      s.y += fy;
      t.x -= fx;
      t.y -= fy;
    }

    // Gentle centering & viewport clamping
    for (const n of nodes) {
      n.x += (cx - n.x) * 0.004;
      n.y += (cy - n.y) * 0.004;
      n.x = Math.max(paddingX, Math.min(width - paddingX, n.x));
      n.y = Math.max(paddingY, Math.min(height - paddingY, n.y));
    }
  }

  return nodes.map((n) => ({
    ...n,
    x: Math.round(n.x * 10) / 10,
    y: Math.round(n.y * 10) / 10,
  }));
}

export function searchFolios(
  folios: Folio[],
  shelves: Shelf[],
  rawQuery: string,
  options?: { includeTrashed?: boolean; shelfId?: string | null }
): SearchHit[] {
  const query = rawQuery.trim().toLowerCase();
  const shelfNames = new Map(shelves.map((s) => [s.id, s.name.toLowerCase()]));
  const pool = folios.filter((f) => {
    if (!options?.includeTrashed && f.isTrashed) return false;
    if (options?.shelfId && !f.shelfIds.includes(options.shelfId)) return false;
    return true;
  });

  if (!query) {
    return pool
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.updatedAt.localeCompare(a.updatedAt))
      .map((folio) => ({
        folio,
        score: folio.isPinned ? 10 : 1,
        matchedFields: [],
        snippet: folio.excerpt || computeExcerpt(folio.body, 140),
      }));
  }

  const tokens = query.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const folio of pool) {
    const titleLower = folio.title.toLowerCase();
    const bodyLower = folio.body.toLowerCase();
    const tagsJoined = folio.tags.join(' ').toLowerCase();
    const shelfText = folio.shelfIds.map((id) => shelfNames.get(id) ?? '').join(' ');

    const combined = `${titleLower} ${tagsJoined} ${shelfText} ${bodyLower}`;
    if (!tokens.every((tok) => combined.includes(tok))) continue;

    let score = 0;
    const matchedFields = new Set<'title' | 'tag' | 'shelf' | 'body'>();

    if (titleLower === query) {
      score += 120;
      matchedFields.add('title');
    } else if (titleLower.includes(query)) {
      score += 65;
      matchedFields.add('title');
    }

    for (const tok of tokens) {
      if (titleLower.includes(tok)) {
        score += 24;
        matchedFields.add('title');
      }
      if (tagsJoined.includes(tok)) {
        score += 18;
        matchedFields.add('tag');
      }
      if (shelfText.includes(tok)) {
        score += 14;
        matchedFields.add('shelf');
      }
      if (bodyLower.includes(tok)) {
        score += 6;
        matchedFields.add('body');
      }
    }

    if (folio.isPinned) score += 5;

    // Build contextual snippet around first body match
    let snippet = folio.excerpt || computeExcerpt(folio.body, 140);
    const bodyIdx = bodyLower.indexOf(tokens[0]);
    if (bodyIdx >= 0) {
      const start = Math.max(0, bodyIdx - 48);
      const end = Math.min(folio.body.length, bodyIdx + 112);
      const rawSlice = folio.body
        .slice(start, end)
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\s+/g, ' ')
        .trim();
      snippet = `${start > 0 ? '…' : ''}${rawSlice}${end < folio.body.length ? '…' : ''}`;
    }

    hits.push({
      folio,
      score,
      matchedFields: Array.from(matchedFields),
      snippet,
    });
  }

  return hits.sort((a, b) => b.score - a.score || b.folio.updatedAt.localeCompare(a.folio.updatedAt));
}

export function formatRelativeDate(iso: string, nowMs = Date.now()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return 'Recently';
  const diffSec = Math.floor((nowMs - time) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(time).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function serializeFolioMarkdown(folio: Folio, shelves: Shelf[]): string {
  const shelfNames = folio.shelfIds
    .map((id) => shelves.find((s) => s.id === id)?.name)
    .filter(Boolean);
  const frontmatter = [
    '---',
    `title: "${folio.title.replace(/"/g, '\\"')}"`,
    `status: ${folio.status}`,
    `shelves: [${shelfNames.map((n) => `"${n}"`).join(', ')}]`,
    `tags: [${folio.tags.map((t) => `"${t}"`).join(', ')}]`,
    `updated: ${folio.updatedAt}`,
    '---',
    '',
  ].join('\n');
  return `${frontmatter}${folio.body}\n`;
}
