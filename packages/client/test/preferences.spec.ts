import { createPinia } from 'pinia';
import { afterEach, expect, it, vi } from 'vitest';
import { usePreferencesStore } from '../src/store';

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
  prefs.savePreview();
  prefs.preview = null;
  expect(prefs.display).toEqual(preview);
  expect(stored()).toMatchObject(preview);
});
