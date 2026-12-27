import { nextTick } from 'vue';
import type { MenuItemOptions } from '@tauri-apps/api/menu';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { afterEach, expect, it, vi } from 'vitest';
import { listen } from '@tauri-apps/api/event';
import { getUILocale, setUILocale } from '../src/i18n';
import { installFileMenu, watchTrayLocale } from '../src/services/fileMenu';
import { useFileMenuEvents } from '../src/composables/useFileMenuEvents';

vi.mock('@tauri-apps/api/core', () => ({ isTauri: vi.fn(() => false), invoke: vi.fn(async () => {}) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
const nativeMenu = vi.hoisted(() => ({
  insert: vi.fn<(items: MenuItemOptions[], position: number) => void>(),
  restore: vi.fn(),
}));

vi.mock('@tauri-apps/api/menu', () => {
  class Submenu {
    setText = vi.fn();
    insert = nativeMenu.insert;
    text = () => 'File';
  }
  return {
    Menu: {
      default: () => ({
        items: () => [new Submenu()],
        setAsAppMenu: () => ({ setAsAppMenu: nativeMenu.restore }),
      }),
    },
    Submenu,
    MenuItem: { new: (options: MenuItemOptions) => options },
    PredefinedMenuItem: { new: () => ({ id: 'separator' }) },
  };
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('installs native file shortcuts once and restores the previous menu on cleanup', async () => {
  vi.mocked(isTauri).mockReturnValueOnce(true);
  const dispatch = vi.fn();
  const cleanup = await installFileMenu(dispatch);
  try {
    expect(nativeMenu.insert).toHaveBeenCalledOnce();
    const [items, position] = nativeMenu.insert.mock.calls[0];
    expect(position).toBe(0);
    const commands = items.filter((item) => item.action);
    expect(commands.map(({ id, accelerator }) => [id, accelerator])).toEqual([
      ['new_file', 'CmdOrCtrl+N'],
      ['open_file', 'CmdOrCtrl+O'],
      ['save', 'CmdOrCtrl+S'],
      ['save_as', 'CmdOrCtrl+Shift+S'],
    ]);
    for (const { id, action } of commands) {
      if (id) action?.(id);
    }
    expect(dispatch.mock.calls).toEqual(commands.map(({ id }) => [id]));
  } finally {
    await cleanup();
  }
  expect(nativeMenu.restore).toHaveBeenCalledOnce();
});

it('routes file events and fallback shortcuts once and removes shortcuts on cleanup', async () => {
  vi.stubGlobal('window', new EventTarget());
  const calls: string[] = [];
  const record = (id: string) => async () => {
    calls.push(id);
  };
  const openDocument = vi.fn(async (_path: string) => {});
  let enabled = true;
  const events = useFileMenuEvents({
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
