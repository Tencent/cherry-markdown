import { afterEach, expect, it, vi } from 'vitest';
import { listen } from '@tauri-apps/api/event';
import { useFileEvents } from '@/composables/useFileEvents';

vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([true, false])('routes file events and shortcuts once (metaKey=%s)', async (metaKey) => {
  vi.stubGlobal('window', new EventTarget());
  const calls: string[] = [];
  const record = (id: string) => async () => {
    calls.push(id);
  };
  const openDocument = vi.fn(async (_path: string) => {});
  let enabled = true;
  const events = useFileEvents({
    canUseFileShortcuts: () => enabled,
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
    window.dispatchEvent(Object.assign(new Event('keydown'), { key, shiftKey, ctrlKey: !metaKey, metaKey }));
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
  events.cleanupAll();
  press('s');
  expect(calls).toEqual(actions);
});
