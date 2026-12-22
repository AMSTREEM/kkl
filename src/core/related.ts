import { Folio, Goal, Project, Shelf, TaskItem, CalendarEvent, Habit } from '../types/forma';
import { addDaysIso, toIsoDate } from './osEngine';

/**
 * Pure knowledge synthesis, relationship discovery, cascade cleanup,
 * pagination merge, and idempotent starter seeding helpers.
 */

export interface RelatedFolioMatch {
  folio: Folio;
  score: number;
  reasons: string[];
}

export function findRelatedFolios(target: Folio, allFolios: Folio[], limit = 5): RelatedFolioMatch[] {
  const targetTags = new Set(target.tags);
  const targetShelves = new Set(target.shelfIds);
  const matches: RelatedFolioMatch[] = [];

  for (const f of allFolios) {
    if (f.id === target.id || f.isTrashed) continue;
    let score = 0;
    const reasons: string[] = [];

    if (target.projectId && f.projectId === target.projectId) {
      score += 4;
      reasons.push('Same project');
    }
    const sharedTags = f.tags.filter((t) => targetTags.has(t));
    if (sharedTags.length > 0) {
      score += sharedTags.length * 2;
      reasons.push(`#${sharedTags[0]}`);
    }
    const sharedShelves = f.shelfIds.filter((s) => targetShelves.has(s));
    if (sharedShelves.length > 0) {
      score += sharedShelves.length * 1.5;
      reasons.push('Shared shelf');
    }
    if (target.domain && f.domain === target.domain) {
      score += 0.5;
    }

    if (score >= 1.5) {
      matches.push({ folio: f, score, reasons: Array.from(new Set(reasons)) });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score || b.folio.updatedAt.localeCompare(a.folio.updatedAt))
    .slice(0, limit);
}

export interface OpenQuestion {
  id: string;
  folioId: string;
  folioTitle: string;
  question: string;
}

/**
 * Extracts explicit open questions (non-heading lines ending with `?`)
 * from active Folios for the Thinking environment.
 */
export function extractOpenQuestions(folios: Folio[], limit = 16): OpenQuestion[] {
  const results: OpenQuestion[] = [];
  const seen = new Set<string>();

  for (const f of folios) {
    if (f.isTrashed) continue;
    const lines = f.body.split('\n');
    let inCode = false;
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx].trim();
      if (line.startsWith('```')) {
        inCode = !inCode;
        continue;
      }
      if (inCode || !line || line.startsWith('#')) continue;
      const cleaned = line.replace(/^[-*]\s+(\[[ xX]\]\s+)?/, '').replace(/^>\s?/, '').trim();
      if (cleaned.endsWith('?') && cleaned.length >= 12 && cleaned.length <= 220) {
        const key = `${f.id}:${cleaned.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        results.push({
          id: `${f.id}_q_${idx}`,
          folioId: f.id,
          folioTitle: f.title,
          question: cleaned,
        });
        if (results.length >= limit) return results;
      }
    }
  }
  return results;
}

export function findStalledGoals(goals: Goal[], staleDays = 14, todayIso = toIsoDate()): Goal[] {
  const cutoffIso = addDaysIso(todayIso, -staleDays);
  return goals.filter((g) => {
    if (g.status !== 'active') return false;
    const updatedDay = g.updatedAt.slice(0, 10);
    return updatedDay < cutoffIso && g.currentValue < g.targetValue;
  });
}

/**
 * Pure cascade cleanup helpers ensuring local state and cloud batch updates
 * apply the exact same foreign-key removals.
 */
export function removeProjectReferences<
  T extends { projectId?: string }
>(items: T[], projectId: string): T[] {
  return items.map((item) =>
    item.projectId === projectId ? { ...item, projectId: '' } : item
  );
}

export function removeGoalReferences<
  T extends { goalId: string }
>(items: T[], goalId: string): T[] {
  return items.map((item) =>
    item.goalId === goalId ? { ...item, goalId: '' } : item
  );
}

export function removeShelfReferences(folios: Folio[], shelfId: string): Folio[] {
  return folios.map((f) =>
    f.shelfIds.includes(shelfId)
      ? { ...f, shelfIds: f.shelfIds.filter((id) => id !== shelfId) }
      : f
  );
}

export function removeFolioReferences(projects: Project[], folioId: string): Project[] {
  return projects.map((p) =>
    p.linkedFolioIds.includes(folioId)
      ? { ...p, linkedFolioIds: p.linkedFolioIds.filter((id) => id !== folioId) }
      : p
  );
}

/**
 * Merges paginated Firestore records by ID without ever duplicating entries.
 */
export function mergeRecordsById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

/**
 * Computes which starter records are genuinely missing so seeding is strictly idempotent.
 */
export function filterMissingById<T extends { id: string }>(
  candidates: T[],
  existingIds: Set<string>
): { toCreate: T[]; skipped: number } {
  const toCreate: T[] = [];
  let skipped = 0;
  for (const item of candidates) {
    if (existingIds.has(item.id)) {
      skipped += 1;
    } else {
      toCreate.push(item);
    }
  }
  return { toCreate, skipped };
}

/**
 * Filters records to skip duplicates during Merge import mode.
 */
export function partitionMergeImport<T extends { id: string }>(
  incoming: T[],
  existingIds: Set<string>
): { toWrite: T[]; skipped: number } {
  const toWrite: T[] = [];
  let skipped = 0;
  for (const item of incoming) {
    if (existingIds.has(item.id)) skipped += 1;
    else toWrite.push(item);
  }
  return { toWrite, skipped };
}

export interface WorkspaceEntityCounts {
  shelves: number;
  folios: number;
  projects: number;
  goals: number;
  tasks: number;
  habits: number;
  events: number;
}

export function countWorkspaceEntities(data: {
  shelves: Shelf[];
  folios: Folio[];
  projects: Project[];
  goals: Goal[];
  tasks: TaskItem[];
  habits: Habit[];
  events: CalendarEvent[];
}): WorkspaceEntityCounts {
  return {
    shelves: data.shelves.length,
    folios: data.folios.filter((f) => !f.isTrashed).length,
    projects: data.projects.length,
    goals: data.goals.length,
    tasks: data.tasks.length,
    habits: data.habits.length,
    events: data.events.length,
  };
}
