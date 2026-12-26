import { expect, it, vi } from 'vitest';
import { createEditorSession, createSerialQueue } from '../src/services/editorSession';

function createAdapter() {
  let content = '';
  const setMarkdown = vi.fn((text: string, _reset?: boolean) => {
    content = text;
  });
  return {
    focus: vi.fn(),
    rememberCursor: vi.fn<() => (() => void) | undefined>(),
    mount: vi.fn(async (text: string) => {
      setMarkdown(text);
    }),
    destroy: vi.fn(async () => undefined),
    setMarkdown,
    getMarkdown: () => content,
    toggleToolbar: vi.fn(),
    scrollPreviewToTop: vi.fn(),
  };
}
function setup() {
  const cherry = createAdapter();
  const milkdown = createAdapter();
  const edit = vi.fn();
  const show = vi.fn();
  const session = createEditorSession({ cherry, milkdown }, show, edit, vi.fn());
  return { cherry, milkdown, session, edit, show };
}
it('ignores programmatic changes but accepts immediate edits and undo to a previous value', async () => {
  const { session, cherry, edit } = setup();
  await session.switchEngine('cherry');
  session.setMarkdown('A', true);
  expect(cherry.setMarkdown).toHaveBeenLastCalledWith('A', true);
  session.capture();
  cherry.setMarkdown('B');
  session.capture();
  cherry.setMarkdown('A');
  session.capture();
  expect(edit.mock.calls).toEqual([['B'], ['A']]);
});

it('preserves the original source on a round trip through a normalizing engine', async () => {
  const { session, milkdown, edit } = setup();
  milkdown.mount.mockImplementation(async (text) => {
    milkdown.setMarkdown(text.trim());
  });
  await session.switchEngine('cherry');
  session.setMarkdown('hello\n\n');
  await session.switchEngine('milkdown');
  await session.switchEngine('cherry');
  expect(session.capture()).toBe('hello\n\n');
  expect(edit).not.toHaveBeenCalled();
});

it('serializes rapid switches and keeps edits made before mount completes', async () => {
  const { session, cherry, milkdown } = setup();
  const run = createSerialQueue();
  let finish!: () => void;
  const ready = new Promise<void>((resolve) => {
    finish = resolve;
  });
  milkdown.mount.mockImplementation(async () => ready);
  await session.switchEngine('cherry');
  const first = run(() => session.switchEngine('milkdown'));
  const second = run(() => session.switchEngine('cherry'));
  await Promise.resolve();
  expect(cherry.destroy).not.toHaveBeenCalled();
  cherry.setMarkdown('last input');
  finish();
  await Promise.all([first, second]);
  expect(session.capture()).toBe('last input');
  expect(cherry.destroy).toHaveBeenCalledOnce();
  expect(milkdown.destroy).toHaveBeenCalledOnce();
});

it('restores the previous editor on mount failure and lets the next operation run', async () => {
  const { session, cherry, milkdown, show } = setup();
  const run = createSerialQueue();
  await session.switchEngine('cherry');
  cherry.setMarkdown('safe');
  milkdown.mount.mockRejectedValueOnce(Error('mount failed'));
  await expect(run(() => session.switchEngine('milkdown'))).rejects.toThrow('mount failed');
  expect(show).toHaveBeenLastCalledWith('cherry');
  expect(cherry.destroy).not.toHaveBeenCalled();
  expect(session.capture()).toBe('safe');
  await run(() => session.switchEngine('milkdown'));
  expect(session.capture()).toBe('safe');
});

it('restores the cursor on a round trip but never carries it into a new document', async () => {
  const { session, cherry } = setup();
  const restore = vi.fn();
  cherry.rememberCursor.mockReturnValue(restore);
  await session.switchEngine('cherry');
  await session.switchEngine('milkdown');
  await session.switchEngine('cherry');
  expect(restore).toHaveBeenCalledOnce();
  await session.switchEngine('milkdown');
  session.setMarkdown('another file', true);
  await session.switchEngine('cherry');
  expect(restore).toHaveBeenCalledOnce();
});
