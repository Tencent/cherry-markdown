import { createPinia, setActivePinia } from 'pinia';
import { effectScope, ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useContextMenu } from '@/composables/useContextMenu';
import { useSidePanelState } from '@/composables/useSidePanelState';

afterEach(() => vi.unstubAllGlobals());
it.each([
  [null, 340],
  ['420', 420],
  ['999', 520],
] as const)('keeps the preferred panel width for %s when the viewport changes', (saved, expected) => {
  const viewport = Object.assign(new EventTarget(), { innerWidth: 1280 });
  vi.stubGlobal('window', viewport);
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'cherry-sidebar-width' ? saved : null), setItem });
  setActivePinia(createPinia());
  const scope = effectScope();
  const panel = scope.run(() => useSidePanelState({ panelIds: ref(['explorer', 'recent']) }))!;
  expect(panel.panelWidth.value).toBe(expected);
  viewport.innerWidth = 800;
  viewport.dispatchEvent(new Event('resize'));
  expect(panel.panelWidth.value).toBe(320);
  viewport.innerWidth = 1280;
  viewport.dispatchEvent(new Event('resize'));
  expect(panel.panelWidth.value).toBe(expected);
  expect(setItem).not.toHaveBeenCalled();
  scope.stop();
});

it('cancels pending menu listeners and releases the current listener on disposal', () => {
  vi.useFakeTimers();
  const doc = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('document', doc);
  const scope = effectScope();
  try {
    const menu = scope.run(useContextMenu)!;
    const event = { preventDefault: vi.fn(), clientX: 3, clientY: 7 };
    menu.showContextMenu(event, '/a', true);
    expect(menu.contextMenu.value.folder).toBe(true);
    menu.hideContextMenu();
    menu.showContextMenu(event, '/b.md');
    vi.runAllTimers();
    expect(menu.contextMenu.value).toEqual({ visible: true, x: 3, y: 7, path: '/b.md', folder: false });
    expect(doc.addEventListener).toHaveBeenCalledTimes(1);
    doc.removeEventListener.mockClear();
    scope.stop();
    expect(doc.removeEventListener).toHaveBeenLastCalledWith('click', doc.addEventListener.mock.calls[0][1]);
  } finally {
    vi.useRealTimers();
  }
});
