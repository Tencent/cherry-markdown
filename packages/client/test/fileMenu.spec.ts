import { invoke } from '@tauri-apps/api/core';
import { nextTick } from 'vue';
import { getUILocale, setUILocale } from '../src/i18n';
import { watchTrayLocale } from '../src/services/fileMenu';
import { afterEach, expect, it, vi } from 'vitest';
import { listen } from '@tauri-apps/api/event';
import { useAppEvents } from '../src/components/composables/useAppEvents';

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => false, invoke: vi.fn(async () => {}) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
afterEach(() => vi.unstubAllGlobals());

it('routes file events and fallback shortcuts once and removes shortcuts on cleanup', async () => {
  vi.stubGlobal('window', new EventTarget());
  const calls: string[] = [];
  const record = (id: string) => async () => {
    calls.push(id);
  };
  const openDocument = vi.fn(async (_path: string) => {});
  let enabled = true;
  const events = useAppEvents({
    canUseFileMenu: () => enabled,
    openDocument,
    commands: {
      new_file: record('new_file'),
      open_file: record('open_file'),
      save: record('save'),
      save_as: record('save_as'),
    },
  });
  await events.registerTauriEvents();
  const press = (key: string, shiftKey = false) =>
    window.dispatchEvent(Object.assign(new Event('keydown'), { key, shiftKey, ctrlKey: true, metaKey: false }));
  const actions = ['new_file', 'open_file', 'save', 'save_as'];
  expect(listen).toHaveBeenCalledTimes(1);
  const [event, handler] = vi.mocked(listen).mock.calls[0];
  expect(event).toBe('open_file_path');
  handler({ event, id: 1, payload: '/test.md' });
  expect(openDocument).toHaveBeenCalledWith('/test.md');
  enabled = false;
  press('s');
  enabled = true;
  press('n');
  press('o');
  press('s');
  press('S', true);
  await events.cleanupAll();
  press('s');
  expect(calls).toEqual(actions);
});

it('updates the tray label on language preview and cancellation', async () => {
  const initial = getUILocale();
  setUILocale('zh_CN');
  const stop = watchTrayLocale();
  try {
    setUILocale('en_US');
    await nextTick();
    setUILocale('zh_CN');
    await nextTick();
    expect(vi.mocked(invoke).mock.calls).toEqual(
      ['退出', 'Quit', '退出'].map((label) => ['set_tray_quit_label', { label }]),
    );
  } finally {
    stop();
    setUILocale(initial);
  }
});
