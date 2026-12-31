import { it, expect, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import { compareDocument, project, rebase, type Decisions } from '@/services/review';
import { useComparison } from '@/components/review/useComparison';
import type { Review } from '@/composables/useReview';

vi.mock('@/services/localVersions', () => ({
  listVersions: async () => [
    { id: 'latest', content: 'a\nb' },
    { id: 'old', content: 'c\nd' },
    { id: 'older', content: 'e\nf' },
  ],
}));
it.each([
  ['', 'a\n'],
  ['a\n', ''],
  ['a\n\nb', 'a\nb\n'],
  ['a\nb', 'a\nx\nb'],
  ['foo\nfoo\nbar', 'foo\nxyz\nbar'],
  ['文😀字\r\n', '文🎨字\r\n'],
  ['old\n'.repeat(7000), 'new\n'.repeat(7000)],
])('preserves both documents and exact line boundaries %#', (a, b) => {
  const parts = compareDocument(a, b);
  expect(project(parts, {})).toBe(a);
  expect(project(parts, {}, true)).toBe(b);
  const decisions: Decisions = {};
  for (const p of parts) if (p.index >= 0) decisions[p.index] = 'keep';
  expect(project(parts, decisions)).toBe(a);
});
it('can keep only the second change and preserve a repeated passage', () => {
  const parts = compareDocument('x\ny\nx', 'X\ny\nX');
  expect(project(parts, { 0: 'accept', 1: 'keep' })).toBe('X\ny\nx');
});
it('compares adjacent versions and isolates the draft baseline from the cached snapshot diff', async () => {
  const scope = effectScope();
  const review = {
    session: shallowRef({ baseline: 'live', filePath: '/a.md' }),
    live: ref('live'),
    history: ref(true),
    remove: vi.fn(),
  } as unknown as Review;
  try {
    const c = scope.run(() => useComparison(review))!;
    await vi.waitFor(() => expect(c.history.activeId.value).toBe('latest'));
    expect(project(c.parts.value, {})).toBe('c\nd');
    expect(project(c.parts.value, {}, true)).toBe('a\nb');
    c.history.activeId.value = 'old';
    await nextTick();
    expect(project(c.parts.value, {})).toBe('e\nf');
    c.compareLive.value = true;
    await nextTick();
    expect(project(c.parts.value, {})).toBe('live');
    expect(project(c.parts.value, {}, true)).toBe('c\nd');
    c.compareLive.value = false;
    await nextTick();
    expect(project(c.parts.value, {})).toBe('e\nf');
    c.history.activeId.value = 'older';
    await nextTick();
    expect(c.parts.value[0].before).toEqual([]);
    expect(project(c.parts.value, {}, true)).toBe('e\nf');
  } finally {
    scope.stop();
  }
});
it('compares history with the live draft and remembers separate decisions per source and snapshot', async () => {
  const scope = effectScope();
  const review = {
    session: shallowRef({ baseline: 'a\nb', filePath: '/a.md', proposal: { before: 'a\nb', after: 'A\nB' } }),
    live: ref('a\nb'),
    history: ref(false),
    remove: vi.fn(),
  } as unknown as Review;
  try {
    const session = scope.run(() => useComparison(review))!;
    expect(session.history.activeId.value).toBeNull();
    expect(session.result.value).toBe('a\nb');
    expect(session.count.value).toBe(0);
    session.decide('keep');
    session.decide('accept');
    expect(session.count.value).toBe(1);
    expect(session.result.value).toBe('a\nB');
    review.history.value = true;
    await vi.waitFor(() => expect(session.history.versions.value).toHaveLength(3));
    expect(session.history.activeId.value).toBe('latest');
    session.compareLive.value = true;
    session.history.activeId.value = 'old';
    await nextTick();
    expect(session.result.value).toBe('a\nb');
    session.decide('accept');
    session.jump(1);
    session.decide('keep');
    expect(session.result.value).toBe('c\nb');
    session.history.activeId.value = 'older';
    await nextTick();
    expect(session.result.value).toBe('a\nb');
    session.selectAll();
    expect(session.result.value).toBe('e\nf');
    session.history.activeId.value = 'old';
    await nextTick();
    expect(session.result.value).toBe('c\nb');
    review.history.value = false;
    await nextTick();
    expect(session.result.value).toBe('a\nB');
    session.reset();
    expect(session.result.value).toBe('a\nb');
    session.selectAll();
    expect(session.result.value).toBe('A\nB');
    review.history.value = true;
    await vi.waitFor(() => expect(session.history.versions.value).toHaveLength(3));
    session.compareLive.value = true;
    session.history.activeId.value = 'old';
    await nextTick();
    review.live.value = 'typed\nb';
    await nextTick();
    expect(session.count.value).toBe(0);
    session.selectAll();
    expect(session.result.value).toBe('c\nd');
  } finally {
    scope.stop();
  }
});
it.each([
  ['a\nb', 'A\nB', 'user\na\nb', 'user\nA\nB'],
  ['a\nb', 'A\nB', 'edited\nb', 'edited\nB'],
  ['a\nb', 'a\nx\nb', 'first\na\nb', 'first\na\nx\nb'],
  ['a\nb', 'a', 'X\na\nb', 'X\na'],
  ['a', 'a\nb', 'X\na', 'X\na\nb'],
  ['first\nword\nlast', 'first\nworld\nlast', 'new\nfirst\nword\nlast\n', 'new\nfirst\nworld\nlast\n'],
  ['hello word', 'hello world', 'my hello word', 'my hello world'],
  // The target differs in the low surrogate and the live edit in the high one.
  ['😀', '😁', '🈀', '🈀'],
  ['😀', '🈀', '😁', '😁'],
  ['😀\nkeep\nold', '😁\nkeep\nnew', '🈀\nkeep\nold', '🈀\nkeep\nnew'],
  ['😀😃', '😁😃', '😀😄', '😁😄'],
  // Changing separate code points within one grapheme is still a conflict.
  ['👩‍💻', '👩‍🔧', '👨‍💻', '👨‍💻'],
  ['👩‍💻', '👨‍💻', '👩‍🔧', '👩‍🔧'],
  ['👍🏻', '👍🏽', '👎🏻', '👎🏻'],
  ['🇨🇦', '🇨🇳', '🇺🇦', '🇺🇦'],
  // Removing the first regional indicator also changes the next flag's pairing.
  ['🇨🇦🇯🇵', '🇦🇯🇵', '🇨🇦🇯🇲', '🇨🇦🇯🇲'],
  ['e\u0301', 'e\u0300', 'a\u0301', 'a\u0301'],
  ['cafe', 'cafe\u0301', 'cafa', 'cafa'],
  ['👩‍💻👍🏻', '👩‍🔧👍🏻', '👩‍💻👍🏽', '👩‍🔧👍🏽'],
  ['👍🏻👩‍💻', '👍🏻👩‍🔧', '👍👩‍💻', '👍👩‍🔧'],
  // A skin tone and the first code point of the flag share a high surrogate.
  ['👨🏾🇯🇵', '👨🇯🇵', '👨🏾🇯🇲', '👨🇯🇲'],
])('rebases review without overwriting typing %#', (base, target, live, expected) => {
  const next = rebase(compareDocument(base, target), live, {});
  expect(project(next.parts, next.choices, true)).toBe(expected);
});
it('highlights the whole changed grapheme in the review', () => {
  const [part] = compareDocument('A👩‍💻B', 'A👩‍🔧B');
  expect(part.spans).toEqual([
    { type: 'equal', text: 'A' },
    { type: 'delete', text: '👩‍💻' },
    { type: 'insert', text: '👩‍🔧' },
    { type: 'equal', text: 'B' },
  ]);
});

it('keeps decisions associated with the remaining suggestions', () => {
  const next = rebase(compareDocument('a\nb\nc', 'A\nB\nC'), 'user\nb\nc', { 1: 'keep' });
  expect(project(next.parts, next.choices)).toBe('user\nb\nc');
  expect(project(next.parts, next.choices, true)).toBe('user\nb\nC');
});
