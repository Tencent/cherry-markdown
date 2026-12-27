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
