import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKnowledgeIndex,
  computeExcerpt,
  computeGraphLayout,
  countWords,
  extractOutline,
  extractWikilinks,
  searchFolios,
  serializeFolioMarkdown,
} from './knowledge';
import {
  isValidId,
  sanitizeTag,
  sanitizeTags,
  validateImportPayload,
  validateShelfInput,
} from './validation';
import { EXAMPLE_FOLIOS, EXAMPLE_SHELVES } from './seedData';

test('extractWikilinks deduplicates case-insensitively and handles aliases', () => {
  const body =
    'See [[Daylight as Structure|daylight]] and [[daylight as structure]] plus [[Open Topic#intro]].';
  assert.deepEqual(extractWikilinks(body), ['Daylight as Structure', 'Open Topic']);
});

test('countWords ignores markdown syntax and code fences', () => {
  const body = '# Heading\n\nSimple **bold** note.\n```ts\nconst x = 1;\n```\nDone.';
  assert.equal(countWords(body), 5);
});

test('extractOutline skips headings inside code blocks', () => {
  const body = '# One\n## Two\n```md\n# Not a heading\n```\n### Three';
  const outline = extractOutline(body);
  assert.deepEqual(
    outline.map((h) => ({ level: h.level, text: h.text })),
    [
      { level: 1, text: 'One' },
      { level: 2, text: 'Two' },
      { level: 3, text: 'Three' },
    ]
  );
});

test('buildKnowledgeIndex derives real edges, backlinks, and unresolved references', () => {
  const folios = [
    ...EXAMPLE_FOLIOS,
    {
      ...EXAMPLE_FOLIOS[0],
      id: 'folio_extra',
      title: 'Extra',
      body: 'Mentions [[Unwritten Idea]] and [[Structures Over Folders]].',
      isTrashed: false,
    },
  ];
  const idx = buildKnowledgeIndex(folios);
  assert.ok(idx.edges.length >= 6);
  const structuresBacklinks = idx.backlinks.get('folio_structures') ?? [];
  assert.ok(structuresBacklinks.some((f) => f.id === 'folio_extra'));
  assert.ok(idx.unresolved.some((u) => u.title === 'Unwritten Idea'));
});

test('computeGraphLayout returns bounded finite coordinates for all active folios', () => {
  const idx = buildKnowledgeIndex(EXAMPLE_FOLIOS);
  const nodes = computeGraphLayout(EXAMPLE_FOLIOS, idx.edges, 960, 620);
  assert.equal(nodes.length, EXAMPLE_FOLIOS.length);
  for (const n of nodes) {
    assert.ok(Number.isFinite(n.x) && n.x >= 95 && n.x <= 865);
    assert.ok(Number.isFinite(n.y) && n.y >= 64 && n.y <= 556);
  }
});

test('searchFolios ranks title matches ahead of body matches and filters by shelf', () => {
  const hits = searchFolios(EXAMPLE_FOLIOS, EXAMPLE_SHELVES, 'Daylight');
  assert.equal(hits[0].folio.id, 'folio_daylight');
  const shelfOnly = searchFolios(EXAMPLE_FOLIOS, EXAMPLE_SHELVES, '', {
    shelfId: 'shelf_research',
  });
  assert.ok(shelfOnly.every((h) => h.folio.shelfIds.includes('shelf_research')));
  const empty = searchFolios(EXAMPLE_FOLIOS, EXAMPLE_SHELVES, 'zzqxnonexistent');
  assert.equal(empty.length, 0);
});

test('computeExcerpt strips markdown and wikilink brackets', () => {
  const ex = computeExcerpt('# Title\n\nRead [[Daylight as Structure|this note]] carefully.');
  assert.equal(ex, 'Title Read this note carefully.');
});

test('serializeFolioMarkdown emits YAML frontmatter and body', () => {
  const md = serializeFolioMarkdown(EXAMPLE_FOLIOS[0], EXAMPLE_SHELVES);
  assert.ok(md.startsWith('---\ntitle: "Structures Over Folders"'));
  assert.ok(md.includes('shelves: ["Field Principles", "Reading Ledger"]'));
});

test('validation helpers enforce blueprint bounds and safe IDs', () => {
  assert.equal(isValidId('folio_abc-123'), true);
  assert.equal(isValidId('bad id with spaces'), false);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.equal(sanitizeTag('#Spatial Design!!'), 'spatial-design');
  assert.equal(sanitizeTags(['a', 'A', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm']).length, 12);
  assert.equal(validateShelfInput({ name: '   ' }).ok, false);
  assert.equal(validateShelfInput({ name: 'Essays', code: 'ess' }).code, 'ESS');
});

test('validateImportPayload rejects invalid JSON shapes and normalizes valid bundles', () => {
  assert.equal(validateImportPayload(null).ok, false);
  assert.equal(validateImportPayload({ hello: 'world' }).ok, false);
  const res = validateImportPayload({
    shelves: [{ id: 's1', name: 'Notes', description: 'My notes', code: 'NOTE', sortOrder: 0 }],
    folios: [
      {
        id: 'f1',
        title: 'Imported Note',
        body: 'Hello world',
        shelfIds: ['s1', 'missing_shelf'],
        tags: ['Imported Tag'],
        status: 'active',
      },
    ],
  });
  assert.equal(res.ok, true);
  assert.equal(res.shelves.length, 1);
  assert.equal(res.folios.length, 1);
  assert.deepEqual(res.folios[0].shelfIds, ['s1']);
  assert.deepEqual(res.folios[0].tags, ['imported-tag']);
  assert.equal(res.folios[0].wordCount, 2);
});
