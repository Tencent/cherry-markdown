import type { Decisions, Part } from '@/services/review';

export interface Annotation {
  from: number;
  to: number;
  index: number;
  className: string;
  text?: string;
}
export interface ReviewMarks {
  markdown: string;
  items: Annotation[];
  reveal?: number;
}

export function reviewMarks(
  parts: Part[],
  choices: Decisions,
  current: number,
  display: string,
  scroll: boolean,
): ReviewMarks {
  let offset = 0;
  const markdown = parts.flatMap((p) => p.before).join('\n');
  const items: Annotation[] = [];
  let reveal: number | undefined;
  for (const p of parts) {
    const start = Math.min(offset, markdown.length);
    offset += p.before.reduce((n, line) => n + line.length + 1, 0);
    if (p.index < 0 || display === 'before') continue;
    const active = p.index === current;
    let pos = start;
    const accepted = choices[p.index] === 'accept';
    const keep = choices[p.index] === 'keep' || (display === 'after' && !accepted);
    const focus = active && display === 'diff' ? ' is-current' : '';
    for (const span of p.spans) {
      const end = span.type === 'insert' ? pos : pos + span.text.length;
      if (span.type !== 'equal') {
        if (active && scroll && reveal === undefined) reveal = pos;
        if (keep) {
          if (focus && end > pos) items.push({ index: p.index, from: pos, to: end, className: `review-kept${focus}` });
        } else if (span.type === 'delete' && end > pos) {
          items.push({
            index: p.index,
            from: pos,
            to: end,
            className: accepted ? 'review-hidden' : `review-delete${focus}`,
          });
        } else if (!(accepted && span.type === 'delete')) {
          let text = span.text || '↵';
          if (!p.before.length) text = start === markdown.length ? `\n${text}` : `${text}\n`;
          items.push({
            index: p.index,
            from: pos,
            to: pos,
            text,
            className: (span.type === 'delete' ? 'review-delete' : 'review-insert') + focus,
          });
        }
      }
      pos = end;
    }
  }
  return { markdown, items, reveal };
}

export function widget(text: string, className: string, index?: number) {
  const span = document.createElement('span');
  span.className = className;
  if (index !== undefined) span.dataset.reviewIndex = String(index);
  span.textContent = text;
  span.contentEditable = 'false';
  span.setAttribute('aria-hidden', 'true');
  return span;
}
