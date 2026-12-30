import { createPinia, setActivePinia } from 'pinia';
import { effectScope, nextTick, ref } from 'vue';
import type { EditorSession } from '@/composables/useEditorAdapter';
import { useViewMode } from '@/composables/useViewMode';
import { afterEach, expect, it, vi } from 'vitest';
import { saveSettings } from '@/store/settings';
import { UI_PREFERENCES_STORAGE_KEY } from '@/store/preferenceStorage';
import { IMAGE_BED_STORAGE_KEY } from '@/store/imageBed';
import { useImageBedStore, usePreferencesStore } from '@/store';

afterEach(() => vi.unstubAllGlobals());

it('keeps preview changes out of unrelated writes until settings are saved', () => {
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem });
  const prefs = usePreferencesStore(createPinia());
  const stored = () => JSON.parse(setItem.mock.lastCall![1]);
  const original = prefs.display;
  prefs.preview = { ...original, fixedWidthValue: 640, contentFontSize: 20 };
  prefs.setFocusMode(true);
  expect(stored()).toMatchObject({ ...original, focusMode: true });
  expect(stored()).not.toHaveProperty('preview');
  const preview = prefs.display;
  expect(preview.fixedWidthValue).toBe(640);
  saveSettings(useImageBedStore().$state);
  prefs.preview = null;
  expect(prefs.display).toEqual(preview);
  expect(stored()).toMatchObject(preview);
});

it('keeps the selected view across focus mode and restart', () => {
  let saved: string | null = null;
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      saved = value;
    },
  });
  const prefs = usePreferencesStore(createPinia());
  prefs.setEditorMode('edit&preview');
  prefs.setToolbarVisible(false);
  prefs.setFocusMode(true);
  expect(prefs.editorMode).toBe('edit&preview');
  prefs.setEditorMode('previewOnly');
  const restored = usePreferencesStore(createPinia());
  restored.setFocusMode(false);
  expect(restored.editorMode).toBe('previewOnly');
  expect(restored.toolbarVisible).toBe(false);
  expect(JSON.parse(saved!)).not.toHaveProperty('beforeFocus');
});

it('recovers the split layout forced into source mode by an older client', () => {
  const stored = {
    focusMode: true,
    editorMode: 'editOnly',
    toolbarVisible: false,
    beforeFocus: { mode: 'edit&preview', toolbar: true },
  };
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(stored), setItem: vi.fn() });
  const prefs = usePreferencesStore(createPinia());
  expect(prefs).toMatchObject({ focusMode: true, editorMode: 'edit&preview', toolbarVisible: true });
  prefs.setEngine('milkdown');
  prefs.setFocusMode(false);
  expect(prefs.engine).toBe('milkdown');
});

it.each([IMAGE_BED_STORAGE_KEY, UI_PREFERENCES_STORAGE_KEY])(
  'keeps settings editable after a failed write to %s',
  (key) => {
    const storage = new Map<string, string>();
    let fail = true;
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => storage.get(name) ?? null,
      removeItem: (name: string) => storage.delete(name),
      setItem: (name: string, value: string) => {
        if (fail && name === key) throw new Error('Storage full');
        storage.set(name, value);
      },
    });
    const prefs = usePreferencesStore(createPinia());
    const hosting = useImageBedStore();
    const original = prefs.explorerShowHiddenItems;
    prefs.preview = { ...prefs.display, explorerShowHiddenItems: !original };
    const draft = { ...hosting.$state, provider: 'picgo' as const };
    expect(() => saveSettings(draft)).toThrow('Storage full');
    expect(storage.size).toBe(0);
    expect(hosting.provider).toBe('none');
    expect(prefs.explorerShowHiddenItems).toBe(original);
    expect(prefs.display.explorerShowHiddenItems).toBe(!original);
    fail = false;
    saveSettings(draft);
    expect(hosting.provider).toBe('picgo');
    expect(prefs.explorerShowHiddenItems).toBe(!original);
  },
);

it('starts at 960px and keeps the last fixed width when switching to adaptive', () => {
  let stored: string | null = null;
  vi.stubGlobal('localStorage', {
    getItem: () => stored,
    setItem: (_key: string, value: string) => {
      stored = value;
    },
  });
  const prefs = usePreferencesStore(createPinia());
  expect(prefs.display.fixedWidthValue).toBe(960);
  prefs.setFocusWidth(1200);
  prefs.setFocusWidth('auto');
  expect(usePreferencesStore(createPinia()).display).toMatchObject({ widthMode: 'auto', fixedWidthValue: 1200 });
  prefs.setFocusWidth(760);
  expect(prefs.display).toMatchObject({ widthMode: 'fixed', fixedWidthValue: 760 });
});

it('restores focus width after the editor container first renders', async () => {
  const saved = { focusMode: true, editorMode: 'editOnly', widthMode: 'fixed', fixedWidthValue: 760 };
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
  const style = { setProperty: vi.fn(), removeProperty: vi.fn() };
  const classList = { toggle: vi.fn(), remove: vi.fn() };
  const getElementById = vi.fn();
  vi.stubGlobal('document', { body: { style, classList }, getElementById });
  setActivePinia(createPinia());
  const scope = effectScope();
  try {
    const editor = { activeEngine: ref('cherry'), refresh: vi.fn() };
    scope.run(() => useViewMode(editor as EditorSession));
    getElementById.mockImplementation((id) => (id === 'markdown-editor' ? { classList } : null));
    await nextTick();
    expect(classList.toggle).toHaveBeenCalledWith('fixed-width', true);
    expect(style.setProperty).toHaveBeenCalledWith('--client-fixed-content-width', '760px');
    usePreferencesStore().editorMode = 'edit&preview';
    await nextTick();
    expect(classList.toggle).toHaveBeenCalledWith('fixed-width', false);
  } finally {
    scope.stop();
  }
});
it('rolls back both settings records when the credential store is locked', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  const prefs = usePreferencesStore(createPinia());
  const hosting = useImageBedStore();
  prefs.preview = { ...prefs.display };
  await expect(
    saveSettings({ ...hosting.$state, provider: 'picgo' }, () => Promise.reject(new Error('locked'))),
  ).rejects.toThrow('locked');
  expect(storage.size).toBe(0);
  expect(hosting.provider).toBe('none');
});
