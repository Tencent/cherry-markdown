import { afterEach, expect, it, vi } from 'vitest';
import { createSnapshotQueue } from '@/services/snapshotQueue';

afterEach(() => {
  vi.useRealTimers();
});

it('debounces per file and saves empty documents', async () => {
  vi.useFakeTimers();
  const write = vi.fn(async (_key: string, _text: string) => undefined);
  const queue = createSnapshotQueue(write, vi.fn());
  queue.schedule('A', 'first');
  queue.schedule('B', '');
  queue.schedule('A', 'latest');
  await vi.advanceTimersByTimeAsync(999);
  expect(write).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(write).toHaveBeenCalledTimes(2);
  expect(write).toHaveBeenCalledWith('A', 'latest');
  expect(write).toHaveBeenCalledWith('B', '');
});

it('waits for the latest edit while a previous snapshot is in flight', async () => {
  let finish!: () => void;
  const writing = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const write = vi.fn(async (_key: string, _text: string) => writing);
  const queue = createSnapshotQueue(write, vi.fn());
  queue.schedule('A', 'v1');
  const first = queue.flush('A');
  queue.schedule('A', 'v2');
  queue.schedule('A', 'v3');
  const close = queue.flushAll();
  expect(write).toHaveBeenCalledTimes(1);
  finish();
  await Promise.all([first, close]);
  expect(write.mock.calls).toEqual([
    ['A', 'v1'],
    ['A', 'v3'],
  ]);
});

it('retains failed content for retry, even after a timer has fired', async () => {
  vi.useFakeTimers();
  const report = vi.fn();
  const write = vi.fn(async (_key: string, _text: string) => undefined).mockRejectedValueOnce(Error('quota'));
  const queue = createSnapshotQueue(write, report);
  queue.schedule('A', 'unsaved');
  await vi.advanceTimersByTimeAsync(1000);
  expect(report).toHaveBeenCalledOnce();
  await queue.flushAll();
  expect(write.mock.calls).toEqual([
    ['A', 'unsaved'],
    ['A', 'unsaved'],
  ]);
});

it('only acknowledges a failed snapshot if the exact content is safe on disk', async () => {
  const queue = createSnapshotQueue(async () => {
    throw Error('quota');
  }, vi.fn());
  queue.schedule('A', 'v2');
  await queue.savedToDisk('A', 'v1');
  await expect(queue.flushAll()).rejects.toThrow('quota');
  await queue.savedToDisk('A', 'v2');
  await expect(queue.flushAll()).resolves.toBeUndefined();
});

it('reschedules a pending snapshot and signals success only after it is written', async () => {
  vi.useFakeTimers();
  const states = vi.fn();
  const write = vi.fn(async () => {});
  const queue = createSnapshotQueue(write, vi.fn(), 300, states);
  queue.schedule('A', 'text');
  queue.setDelay(2000);
  await vi.advanceTimersByTimeAsync(1999);
  expect(write).not.toHaveBeenCalled();
  expect(states).toHaveBeenLastCalledWith('A', 'pending');
  await vi.advanceTimersByTimeAsync(1);
  expect(states.mock.calls.slice(-2)).toEqual([
    ['A', 'saving'],
    ['A', 'saved'],
  ]);
  write.mockRejectedValueOnce(new Error('full'));
  queue.schedule('B', 'text');
  await vi.advanceTimersByTimeAsync(2000);
  expect(states).toHaveBeenLastCalledWith('B', 'error');
  await queue.flush('B');
  expect(states).toHaveBeenLastCalledWith('B', 'saved');
});
