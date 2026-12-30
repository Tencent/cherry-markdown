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
  await vi.advanceTimersByTimeAsync(499);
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
  await vi.advanceTimersByTimeAsync(500);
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

it('waits 500 ms after the last edit and signals success only after it is written', async () => {
  vi.useFakeTimers();
  const states = vi.fn();
  const write = vi.fn(async () => {});
  const queue = createSnapshotQueue(write, vi.fn(), states);
  queue.schedule('A', 'text');
  await vi.advanceTimersByTimeAsync(400);
  queue.schedule('A', 'updated');
  await vi.advanceTimersByTimeAsync(499);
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

it('writes each applied model edit even while another write is pending and typing resumes', async () => {
  const write = vi.fn(async () => undefined);
  const queue = createSnapshotQueue(write, vi.fn());
  queue.schedule('a', 'first');
  queue.schedule('a', 'first', 'model-A');
  expect(write).toHaveBeenCalledTimes(1);
  queue.schedule('a', 'second', 'model-B');
  queue.schedule('a', 'typing');
  queue.schedule('a', 'latest');
  await queue.flushAll();
  expect(write.mock.calls).toEqual([
    ['a', 'first', 'model-A'],
    ['a', 'second', 'model-B'],
    ['a', 'latest'],
  ]);
});
