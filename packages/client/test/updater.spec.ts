// @vitest-environment jsdom
import { notifyAction } from '@/utils/notifications';
import { ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { createUpdater } from '@/composables/useUpdater';
import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), Channel: class {}, isTauri: () => true }));
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl: vi.fn() }));
vi.mock('@/utils/notifications', () => ({ notifyAction: vi.fn(), notifyError: vi.fn(), notifyInfo: vi.fn() }));
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  localStorage.clear();
});

function setup(canPrompt = () => true) {
  const documents = {
    dirty: ref(false),
    closing: ref(false),
    saveMarkdown: vi.fn(async () => ({ success: false })),
    prepareClose: vi.fn(async () => {
      documents.closing.value = true;
      return true;
    }),
  };
  const blocked = vi.fn(() => false);
  const update = createUpdater(ref(false), { enabled: () => true, canPrompt, blocked, documents });
  update.mode = 'automatic';
  vi.mocked(invoke).mockResolvedValue({ version: '0.7.0', notes: 'changes' });
  return { documents, blocked, update };
}

it('delays startup, respects the daily interval and skips only automatic prompts', async () => {
  vi.useFakeTimers();
  const { update } = setup();
  vi.mocked(invoke).mockResolvedValueOnce('automatic');
  await update.start();
  expect(update.visible).toBe(false);
  await vi.advanceTimersByTimeAsync(10000);
  expect(update.visible).toBe(true);
  update.dismiss(true);
  vi.mocked(invoke).mockClear();
  await update.check(false);
  expect(invoke).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(86400000);
  await update.check(false);
  expect(update.visible).toBe(false);
  await update.check(true);
  expect(update.visible).toBe(true);
});

it('blocks AI activity, cancelled saves and failed snapshots before installation', async () => {
  const { update, blocked, documents } = setup();
  await update.check(true);
  blocked.mockReturnValueOnce(true);
  await update.install();
  expect(invoke).toHaveBeenCalledTimes(1);
  documents.dirty.value = true;
  await update.install();
  expect(documents.prepareClose).not.toHaveBeenCalled();
  documents.dirty.value = false;
  documents.prepareClose.mockResolvedValueOnce(false);
  await update.install();
  expect(invoke).not.toHaveBeenCalledWith('install_update');
});

it('flushes after download and releases the editor if installation fails', async () => {
  const { update, documents } = setup();
  await update.check(true);
  vi.mocked(invoke).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('install'));
  await update.install();
  expect(vi.mocked(invoke).mock.calls.map(([name]) => name)).toEqual([
    'check_update',
    'download_update',
    'install_update',
  ]);
  const order = documents.prepareClose.mock.invocationCallOrder[0];
  expect(order).toBeGreaterThan(vi.mocked(invoke).mock.invocationCallOrder[1]);
  expect(order).toBeLessThan(vi.mocked(invoke).mock.invocationCallOrder[2]);
  expect(documents.closing.value).toBe(false);
  expect(update.busy).toBe(false);
});

it('opens the specific release for manual installations without downloading', async () => {
  const { update } = setup();
  update.mode = 'manual';
  await update.check(true);
  await update.install();
  expect(openUrl).toHaveBeenCalledWith(expect.stringContaining('client%400.7.0'));
  expect(invoke).toHaveBeenCalledTimes(1);
});

it('retries a startup check after the settings dialog closes', async () => {
  vi.useFakeTimers();
  const canPrompt = vi.fn().mockReturnValue(false);
  const { update } = setup(canPrompt);
  vi.mocked(invoke).mockResolvedValueOnce('automatic');
  await update.start();
  await vi.advanceTimersByTimeAsync(10000);
  expect(update.visible).toBe(false);
  canPrompt.mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(10000);
  expect(update.visible).toBe(true);
});

it('rechecks settings after a manual request and before install', async () => {
  const { update } = setup();
  const check = update.check(true);
  update.settingsPending = true;
  await check;
  expect(update.visible).toBe(false);
  update.settingsPending = false;
  await update.check(true);
  const download = update.install();
  update.settingsPending = true;
  await download;
  expect(invoke).not.toHaveBeenCalledWith('install_update');
  expect(update.error).toBeTruthy();
});

it('cancels the native transfer and ignores late completion', async () => {
  const { update, documents } = setup();
  await update.check(true);
  const download = update.install();
  update.cancel();
  await download;
  expect(invoke).toHaveBeenCalledWith('cancel_update');
  expect(documents.prepareClose).not.toHaveBeenCalled();
  expect(update.visible).toBe(false);
  expect(update.busy).toBe(false);
});

it('reports an interrupted installer once when the previous version starts again', async () => {
  const { update } = setup();
  localStorage.setItem('cherry.update.pending', `${update.current}:0.7.0`);
  vi.mocked(invoke).mockResolvedValueOnce('automatic');
  await update.start();
  expect(notifyAction).toHaveBeenCalledOnce();
  expect(localStorage.getItem('cherry.update.pending')).toBeNull();
});
