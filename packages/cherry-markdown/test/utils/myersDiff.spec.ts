import { describe, expect, it } from 'vite-plus/test';
import MyersDiff from '@/utils/myersDiff';

describe('utils/myersDiff edge cases', () => {
  it('only updates changed content when every block matches', () => {
    const diff = new MyersDiff(['a2', 'b1', 'c2'], ['a1', 'b1', 'c1'], (list: string[], i: number) => list[i][0]);
    expect(diff.doDiff()).toEqual([]);
    expect(diff.doDiff((prev, next) => prev !== next)).toEqual([
      { type: 'update', oldIndex: 0, newIndex: 0 },
      { type: 'update', oldIndex: 2, newIndex: 2 },
    ]);
  });

  it('updates matches before and after insertions and deletions', () => {
    const diff = new MyersDiff(
      ['a2', 'b2', 'x2', 'c2'],
      ['a1', 'y1', 'b1', 'c1'],
      (list: string[], i: number) => list[i][0],
    );
    expect(diff.doDiff((a, b) => a !== b).filter((item) => item.type === 'update')).toEqual([
      { type: 'update', oldIndex: 0, newIndex: 0 },
      { type: 'update', oldIndex: 2, newIndex: 1 },
      { type: 'update', oldIndex: 3, newIndex: 3 },
    ]);
  });

  it('treats values without a length as empty sequences', () => {
    expect(new MyersDiff({}, {}).doDiff()).toEqual([]);
  });

  it('keeps preceding deletes and merges the final delete with an insertion', () => {
    expect(new MyersDiff('ax', 'abcd').doDiff()).toEqual([
      { type: 'delete', oldIndex: 1, newIndex: 0 },
      { type: 'delete', oldIndex: 2, newIndex: 0 },
      { type: 'update', oldIndex: 3, newIndex: 1 },
    ]);
  });
});
