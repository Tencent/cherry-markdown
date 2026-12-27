import { expect, it } from 'vitest';
import { diffLines } from '../src/utils/diffLines';

it('shows disk deletions before version insertions and preserves unchanged lines', () => {
  expect(diffLines('a\nold\nb\nc', 'a\nnew\nb\nextra\nc')).toEqual({
    lines: [
      { type: 'equal', text: 'a' },
      { type: 'delete', text: 'old' },
      { type: 'insert', text: 'new' },
      { type: 'equal', text: 'b' },
      { type: 'insert', text: 'extra' },
      { type: 'equal', text: 'c' },
    ],
    added: 2,
    removed: 1,
    total: 6,
  });
});

it('counts changes beyond the preview limit without rendering them', () => {
  const prefix = 'same\n'.repeat(5000);
  const result = diffLines(`${prefix}old`, `${prefix}new\nextra`);
  expect(result.lines).toHaveLength(5000);
  expect(result).toMatchObject({ added: 2, removed: 1, total: 5003 });
});

it('counts the shared trailing newline once after a complete rewrite', () => {
  const result = diffLines('old\n'.repeat(20000), 'new\n'.repeat(20000));
  expect(result).toMatchObject({ added: 20000, removed: 20000, total: 40001 });
  expect(result.lines).toHaveLength(5000);
});

it('keeps the earlier match when the last line also occurs in the body', () => {
  expect(diffLines('a\nx\nb\nx', 'c\nx').lines).toEqual([
    { type: 'delete', text: 'a' },
    { type: 'insert', text: 'c' },
    { type: 'equal', text: 'x' },
    { type: 'delete', text: 'b' },
    { type: 'delete', text: 'x' },
  ]);
});
