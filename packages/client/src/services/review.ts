/// <reference lib="es2022.intl" />
import { compareLines, type LineChange } from '@/utils/myersDiff';

const segmenter =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function characters(text: string) {
  return segmenter ? Array.from(segmenter.segment(text), (part) => part.segment) : Array.from(text);
}

export type Decision = 'accept' | 'keep';
export type Decisions = Record<number, Decision>;
export interface Part {
  index: number;
  line: number;
  before: string[];
  after: string[];
  spans: { type: LineChange; text: string }[];
}

// Store lines without separators so deleting the last line and trailing blank lines round-trip.
export function compareDocument(before: string, after: string, emptyAsNoLines = false) {
  const parts: Part[] = [];
  let line = 1;
  let index = 0;
  function add(oldLines: string[], newLines: string[], changed: boolean) {
    const spans: Part['spans'] = [];
    if (changed) {
      const a = oldLines.join('\n');
      const b = newLines.join('\n');
      if (a.length + b.length < 4096 && oldLines.length === 1 && newLines.length === 1) {
        compareLines(characters(a), characters(b), (type, chars) => spans.push({ type, text: chars.join('') }));
      } else {
        if (oldLines.length) spans.push({ type: 'delete', text: a });
        if (newLines.length) spans.push({ type: 'insert', text: b });
      }
    }
    parts.push({ line, index: changed ? index : -1, before: oldLines, after: newLines, spans });
    line += oldLines.length;
    if (changed) index += 1;
  }
  let removed: string[] = [];
  let added: string[] = [];
  function flush() {
    if (!removed.length && !added.length) return;
    // Pair corresponding lines; keep unmatched multi-line replacements atomic.
    if (removed.length === added.length && removed.length <= 2000) {
      removed.forEach((s, i) => add([s], [added[i]], true));
    } else add(removed, added, true);
    removed = [];
    added = [];
  }
  // A blank history baseline contributes no deleted line to the first snapshot.
  const a = emptyAsNoLines && !before ? [] : before.split('\n');
  const b = emptyAsNoLines && !after ? [] : after.split('\n');
  compareLines(a, b, (type, lines) => {
    if (type === 'delete') removed = removed.concat(lines);
    else if (type === 'insert') added = added.concat(lines);
    else {
      flush();
      add(lines, lines, false);
    }
  });
  flush();
  return parts;
}
export function project(parts: Part[], choices: Decisions, includePending = false) {
  return parts
    .flatMap((p) => (choices[p.index] === 'accept' || (includePending && !choices[p.index]) ? p.after : p.before))
    .join('\n');
}
export function changes(before: string, after: string) {
  const blocks: Part['spans'] = [];
  for (const p of compareDocument(before, after)) {
    if (blocks.length) blocks.push({ type: 'equal', text: '\n' });
    if (p.index < 0) blocks.push({ type: 'equal', text: p.before.join('\n') });
    else blocks.push(...p.spans);
  }
  return blocks;
}

function splitsCodePoint(text: string, offset: number) {
  return (text.codePointAt(offset - 1) ?? 0) > 0xffff;
}

// Narrow a replacement to the changed UTF-16 interval. This also lets edits
// outside a suggestion on the same line survive confirmation.
function splice(a: string, b: string) {
  let from = 0;
  let to = a.length;
  let end = b.length;
  while (from < to && from < end && a[from] === b[from]) from += 1;
  // Keep UTF-16 offsets without materializing every grapheme in a live document.
  // Retract the prefix first so it cannot consume part of an unchanged suffix.
  const before = segmenter?.segment(a);
  const after = segmenter?.segment(b);
  from = Math.min(before?.containing(from)?.index ?? from, after?.containing(from)?.index ?? from);
  while (to > from && end > from && a[to - 1] === b[end - 1]) {
    to -= 1;
    end -= 1;
  }
  if (before && after) {
    // The common suffix can start inside different clusters in each version.
    // Advance both ends together until both cuts are at boundaries.
    while (to < a.length) {
      const left = before.containing(to - 1);
      const right = after.containing(end - 1);
      const extra = Math.max(
        left ? left.index + left.segment.length - to : 0,
        right ? right.index + right.segment.length - end : 0,
      );
      if (!extra) break;
      to += extra;
      end += extra;
    }
  } else {
    if (splitsCodePoint(a, from) || splitsCodePoint(b, from)) from -= 1;
    if (splitsCodePoint(a, to) || splitsCodePoint(b, end)) {
      to += 1;
      end += 1;
    }
  }
  return { from, to, insert: b.slice(from, end) };
}

function patches(parts: Part[], length: number) {
  const changesByPosition: { from: number; to: number; insert: string; index: number }[] = [];
  let pos = 0;
  for (const p of parts) {
    const start = pos;
    pos += p.before.reduce((n, line) => n + line.length + 1, 0);
    if (p.index < 0) continue;
    let a = p.before.join('\n');
    let b = p.after.join('\n');
    let offset = start;
    // Insertions and removals own one adjacent line break, including at EOF.
    if (!p.before.length || !p.after.length) {
      if (pos <= length) {
        if (p.before.length) a += '\n';
        else b += '\n';
      } else {
        offset -= 1;
        if (p.before.length) a = `\n${a}`;
        else b = `\n${b}`;
      }
    }
    const change = splice(a, b);
    changesByPosition.push({
      from: offset + change.from,
      to: offset + change.to,
      insert: change.insert,
      index: p.index,
    });
  }
  return changesByPosition;
}

export function rebase(parts: Part[], live: string, choices: Decisions) {
  const base = parts.flatMap((p) => p.before).join('\n');
  if (base === live) return { parts, choices };
  // One editor notification may cover several typing events or a Markdown
  // serializer adding a trailing newline when switching engines.
  const edit = splice(base, live);
  const edits =
    edit.insert.includes('\n') || base.slice(edit.from, edit.to).includes('\n')
      ? patches(compareDocument(base, live), base.length)
      : [edit];
  let last = 0;
  const output: string[] = [];
  const retained: Decisions = {};
  let count = 0;
  let delta = 0;
  let i = 0;
  for (const patch of patches(parts, base.length)) {
    while (
      i < edits.length &&
      edits[i].to <= patch.from &&
      !(patch.from === patch.to && edits[i].from === patch.from)
    ) {
      delta += edits[i].insert.length - (edits[i].to - edits[i].from);
      i += 1;
    }
    if (i < edits.length && (edits[i].from < patch.to || edits[i].from === patch.from)) continue;
    const from = patch.from + delta;
    const to = patch.to + delta;
    if (from < last || live.slice(from, to) !== base.slice(patch.from, patch.to)) continue;
    output.push(live.slice(last, from), patch.insert);
    last = to;
    if (choices[patch.index]) retained[count] = choices[patch.index];
    count += 1;
  }
  const next = compareDocument(live, output.join('') + live.slice(last));
  // A line merge can change hunk boundaries. Require a fresh decision then.
  return { parts: next, choices: next.filter((p) => p.index >= 0).length === count ? retained : {} };
}
