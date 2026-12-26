import { createPinia, setActivePinia } from 'pinia';
import { afterEach, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { useSidePanelState } from '../src/components/composables/useSidePanelState';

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
