import React from 'react';
import { Check, Square } from 'lucide-react';

interface MarkdownViewProps {
  content: string;
  existingTitles?: Set<string>;
  onNavigateLink?: (title: string) => void;
  onToggleTask?: (lineIndex: number, nextChecked: boolean) => void;
  font?: 'serif' | 'sans';
}

function renderInline(
  text: string,
  existingTitles: Set<string> | undefined,
  onNavigateLink?: (title: string) => void,
  keyPrefix = 'in'
): React.ReactNode[] {
  // Tokenize [[wikilinks]], `code`, **bold**, *italic*
  const pattern = /(\[\[[^\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;

    if (token.startsWith('[[')) {
      const inner = token.slice(2, -2);
      const [rawTarget, alias] = inner.split('|');
      const target = rawTarget.split('#')[0].trim();
      const label = (alias ?? target).trim();
      const exists = existingTitles
        ? existingTitles.has(target.toLowerCase().replace(/\s+/g, ' '))
        : true;
      parts.push(
        <button
          key={key}
          type="button"
          onClick={() => onNavigateLink?.(target)}
          className={`inline font-medium underline underline-offset-3 decoration-1 transition-colors cursor-pointer ${
            exists
              ? 'text-accent hover:text-accent-hover decoration-accent/40 hover:decoration-accent'
              : 'text-warning hover:opacity-80 decoration-dashed decoration-warning/60'
          }`}
          title={exists ? `Open "${target}"` : `Create "${target}"`}
        >
          {label}
        </button>
      );
    } else if (token.startsWith('`')) {
      parts.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('**')) {
      parts.push(
        <strong key={key} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*')) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

/**
 * XSS-safe Markdown renderer built strictly with React elements.
 * Supports headings, paragraphs, blockquotes, fenced code blocks,
 * ordered/unordered lists, interactive task checklists, and [[wikilinks]].
 */
export function MarkdownView({
  content,
  existingTitles,
  onNavigateLink,
  onToggleTask,
  font = 'sans',
}: MarkdownViewProps) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];

    // Empty line
    if (!line.trim()) {
      idx++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      idx++;
      while (idx < lines.length && !lines[idx].trim().startsWith('```')) {
        codeLines.push(lines[idx]);
        idx++;
      }
      idx++; // consume closing fence
      blocks.push(
        <pre key={`code-${idx}`} data-lang={lang || undefined}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={`hr-${idx}`} />);
      idx++;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const slug =
        text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || `section-${idx}`;
      const rendered = renderInline(text, existingTitles, onNavigateLink, `h-${idx}`);
      if (level === 1) {
        blocks.push(<h1 key={`h1-${idx}`} id={slug}>{rendered}</h1>);
      } else if (level === 2) {
        blocks.push(<h2 key={`h2-${idx}`} id={slug}>{rendered}</h2>);
      } else {
        blocks.push(<h3 key={`h3-${idx}`} id={slug}>{rendered}</h3>);
      }
      idx++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('>')) {
        quoteLines.push(lines[idx].replace(/^\s*>\s?/, ''));
        idx++;
      }
      blocks.push(
        <blockquote key={`bq-${idx}`}>
          {renderInline(quoteLines.join(' '), existingTitles, onNavigateLink, `bq-${idx}`)}
        </blockquote>
      );
      continue;
    }

    // Task checklist
    if (/^[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (idx < lines.length && /^[-*]\s+\[[ xX]\]\s+/.test(lines[idx])) {
        const lineIdx = idx;
        const m = /^[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[idx]);
        if (m) {
          const checked = m[1].toLowerCase() === 'x';
          const text = m[2];
          items.push(
            <li key={`task-${lineIdx}`} className="list-none -ml-5 flex items-start gap-2.5 my-1.5">
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={checked ? `Mark "${text}" incomplete` : `Mark "${text}" complete`}
                onClick={() => onToggleTask?.(lineIdx, !checked)}
                className={`mt-1 w-4 h-4 shrink-0 rounded border flex items-center justify-center transition-colors cursor-pointer ${
                  checked
                    ? 'bg-accent border-accent text-accent-ink'
                    : 'border-rule-strong bg-surface hover:border-accent'
                }`}
              >
                {checked ? <Check className="w-3 h-3" strokeWidth={2.5} /> : <Square className="w-0 h-0 opacity-0" />}
              </button>
              <span className={checked ? 'line-through text-ink-muted' : 'text-ink-secondary'}>
                {renderInline(text, existingTitles, onNavigateLink, `tk-${lineIdx}`)}
              </span>
            </li>
          );
        }
        idx++;
      }
      blocks.push(<ul key={`tasks-${idx}`} className="pl-5 my-3">{items}</ul>);
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (idx < lines.length && /^[-*]\s+/.test(lines[idx]) && !/^[-*]\s+\[[ xX]\]\s+/.test(lines[idx])) {
        const text = lines[idx].replace(/^[-*]\s+/, '');
        items.push(
          <li key={`ul-${idx}`}>
            {renderInline(text, existingTitles, onNavigateLink, `uli-${idx}`)}
          </li>
        );
        idx++;
      }
      blocks.push(<ul key={`ulwrap-${idx}`} className="list-disc">{items}</ul>);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (idx < lines.length && /^\d+\.\s+/.test(lines[idx])) {
        const text = lines[idx].replace(/^\d+\.\s+/, '');
        items.push(
          <li key={`ol-${idx}`}>
            {renderInline(text, existingTitles, onNavigateLink, `oli-${idx}`)}
          </li>
        );
        idx++;
      }
      blocks.push(<ol key={`olwrap-${idx}`} className="list-decimal">{items}</ol>);
      continue;
    }

    // Paragraph (gather contiguous non-structural lines)
    const paraLines: string[] = [];
    while (
      idx < lines.length &&
      lines[idx].trim() &&
      !lines[idx].trim().startsWith('#') &&
      !lines[idx].trim().startsWith('>') &&
      !lines[idx].trim().startsWith('```') &&
      !/^[-*]\s+/.test(lines[idx]) &&
      !/^\d+\.\s+/.test(lines[idx]) &&
      !/^---+$/.test(lines[idx].trim())
    ) {
      paraLines.push(lines[idx].trim());
      idx++;
    }
    blocks.push(
      <p key={`p-${idx}`}>
        {renderInline(paraLines.join(' '), existingTitles, onNavigateLink, `pi-${idx}`)}
      </p>
    );
  }

  return (
    <div
      className={`forma-prose text-[15.5px] ${
        font === 'serif' ? 'font-display' : 'font-sans'
      }`}
    >
      {blocks.length > 0 ? (
        blocks
      ) : (
        <p className="text-ink-muted italic">
          This Folio is empty. Switch to Write or Split mode to begin drafting.
        </p>
      )}
    </div>
  );
}
