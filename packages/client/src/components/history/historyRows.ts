import { renderResult } from '@/adapters/cherry/renderResult';
import type { Part } from '@/services/review';

export type Side = 'before' | 'after';
type Line = { number: number; text: string; part: Part };
export type Cell = { lines: Line[]; html: string };
export type Row = { before: Cell; after: Cell; indices: number[] };
const cell = (): Cell => ({ lines: [], html: '' });

export function totals(parts: Part[]) {
  let plus = 0;
  let minus = 0;
  for (const p of parts) {
    if (p.index >= 0) {
      plus += p.after.length;
      minus += p.before.length;
    }
  }
  return { plus, minus };
}

// Cherry attaches the number of consumed source lines to each top-level block.
// Keep the document intact while parsing so a change inside a fence or table
// never splits it into invalid Markdown fragments.
function blocks(markdown: string) {
  const root = document.createElement('div');
  root.innerHTML = renderResult(markdown);
  let end = 0;
  return Array.from(root.children, (element) => {
    end += Number(element.getAttribute('data-lines')) || 1;
    return { element, end };
  });
}

function highlight(element: Element, lines: Line[], side: Side) {
  if (!lines.some((l) => l.part.index >= 0)) return;
  const text = lines.map((l) => l.text).join('\n');
  let index = 0;
  let base = 0;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let cursor = 0;
  const nodes: Node[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
  for (const node of nodes) {
    const value = node.textContent || '';
    if (!value) continue;
    const start = text.indexOf(value, cursor);
    if (start < 0) continue;
    cursor = start + value.length;
    while (index < lines.length && base + lines[index].text.length <= start) {
      base += lines[index].text.length + 1;
      index += 1;
    }
    const part = lines[index]?.part;
    if (!part || part.index < 0 || part.before.length !== 1 || part.after.length !== 1) continue;
    let offset = base;
    const pieces = document.createDocumentFragment();
    for (const span of part.spans) {
      if (span.type === (side === 'before' ? 'insert' : 'delete')) continue;
      const from = Math.max(offset, start);
      offset += span.text.length;
      const to = Math.min(offset, cursor);
      if (to <= from) continue;
      const chunk = text.slice(from, to);
      if (span.type === 'equal') pieces.append(chunk);
      else {
        const mark = document.createElement('mark');
        mark.className = 'vh-mark';
        mark.textContent = chunk;
        pieces.append(mark);
      }
    }
    if (pieces.textContent === value && pieces.querySelector('mark')) {
      node.parentNode!.replaceChild(pieces, node);
    }
  }
}

export function historyRows(parts: Part[], source: boolean) {
  const rows: Row[] = [];
  const sides = ['before', 'after'] as const;
  const count = { before: 0, after: 0 };
  const parsed = (side: Side) => (source ? [] : blocks(parts.flatMap((p) => p[side]).join('\n')));
  const html = { before: parsed('before'), after: parsed('after') };
  const ends = { before: new Set(html.before.map((b) => b.end)), after: new Set(html.after.map((b) => b.end)) };
  const next = { before: 0, after: 0 };
  let row: Row = { before: cell(), after: cell(), indices: [] };
  for (const part of parts) {
    for (let i = 0; i < Math.max(part.before.length, part.after.length); i++) {
      if (part.index >= 0 && row.indices.at(-1) !== part.index) row.indices.push(part.index);
      for (const side of sides) {
        const text = part[side][i];
        if (text !== undefined) {
          count[side] += 1;
          row[side].lines.push({ number: count[side], text, part });
        }
      }
      // Wait until both columns reach a block boundary, including blank lines.
      if (
        !source &&
        sides.some((side) => {
          return count[side] > 0 && count[side] < (html[side].at(-1)?.end ?? 0) && !ends[side].has(count[side]);
        })
      )
        continue;
      for (const side of sides) {
        let block = html[side][next[side]];
        while (block && block.end <= count[side]) {
          const end = block.end - (row[side].lines[0]?.number ?? 1) + 1;
          const start = Math.max(0, end - (Number(block.element.getAttribute('data-lines')) || 1));
          highlight(block.element, row[side].lines.slice(start, end), side);
          row[side].html += block.element.outerHTML;
          next[side] += 1;
          block = html[side][next[side]];
        }
      }
      rows.push(row);
      row = { before: cell(), after: cell(), indices: [] };
    }
  }
  if (row.before.lines.length || row.after.lines.length) rows.push(row);
  for (const side of sides) {
    const last = rows.at(-1);
    if (last)
      last[side].html += html[side]
        .slice(next[side])
        .map((b) => b.element.outerHTML)
        .join('');
  }
  return rows;
}
