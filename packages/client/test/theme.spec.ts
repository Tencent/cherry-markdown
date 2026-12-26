import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { applyTheme, currentTheme, DEFAULT_THEME, initTheme, selectTheme } from '../src/services/theme';

const setProperty = vi.fn();
const setAttribute = vi.fn();
const setItem = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('document', {
    body: { dataset: {}, append: vi.fn(), style: { setProperty } },
    documentElement: { setAttribute },
    createElement: () => ({ style: {}, remove: vi.fn() }),
  });
  vi.stubGlobal('getComputedStyle', (el: HTMLElement) => ({
    getPropertyValue: (key: string) => `${el.className}:${key}`,
  }));
});
afterEach(() => vi.unstubAllGlobals());
it('initializes the persisted palette before any editor mounts', () => {
  vi.stubGlobal('localStorage', { getItem: () => 'blue', setItem });
  initTheme();
  expect(currentTheme.value).toBe('blue');
  expect(setProperty).toHaveBeenCalledWith('--client-primary-color', 'cherry theme__blue:--primary-color');
  expect(setAttribute).toHaveBeenCalledWith('theme-mode', 'light');
  expect(setItem).not.toHaveBeenCalled();
});
it('mirrors editor theme changes without writing a second preference', () => {
  vi.stubGlobal('localStorage', { getItem: () => 'blue', setItem });
  initTheme();
  applyTheme('dark');
  expect(currentTheme.value).toBe('dark');
  expect(setAttribute).toHaveBeenLastCalledWith('theme-mode', 'dark');
  applyTheme('green');
  expect(document.body.dataset.cherryTheme).toBe('green');
  expect(setAttribute).toHaveBeenLastCalledWith('theme-mode', 'light');
  expect(setItem).not.toHaveBeenCalled();
});
it('discards unknown theme keys before Cherry consumes them', () => {
  const removeItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem: () => 'missing', removeItem });
  initTheme();
  expect(currentTheme.value).toBe(DEFAULT_THEME);
  expect(removeItem).toHaveBeenCalledWith('cherry-theme');
});

it('shares the editor theme key and delegates persistence to Cherry when mounted', () => {
  vi.stubGlobal('localStorage', { setItem });
  selectTheme('dark', null);
  expect(currentTheme.value).toBe('dark');
  expect(setItem).toHaveBeenCalledWith('cherry-theme', 'dark');
  const editor = { setTheme: vi.fn() };
  selectTheme('green', editor);
  expect(editor.setTheme).toHaveBeenCalledWith('green');
  expect(setItem).toHaveBeenCalledOnce();
});
