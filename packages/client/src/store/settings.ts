import { UI_PREFERENCES_STORAGE_KEY, serializePreferences } from './preferenceStorage';
import { IMAGE_BED_STORAGE_KEY, useImageBedStore, type ImageBedState } from './imageBed';
import { usePreferencesStore } from './preferences';

export function saveSettings(hosting: ImageBedState, persistCredential?: () => Promise<void>) {
  const preferences = usePreferencesStore();
  const imageBed = useImageBedStore();
  if (!preferences.preview) throw new Error('No active settings preview');

  const { display } = preferences;
  const previous = localStorage.getItem(IMAGE_BED_STORAGE_KEY);
  const next = JSON.stringify(hosting);
  const oldPreferences = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
  const updated = serializePreferences(preferences.$state, display);

  // 两项配置都写入成功后再更新正式状态，失败时保留弹窗中的预览供重试。
  if (previous !== next) localStorage.setItem(IMAGE_BED_STORAGE_KEY, next);
  try {
    localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, updated);
  } catch (error) {
    if (previous === null) localStorage.removeItem(IMAGE_BED_STORAGE_KEY);
    else if (previous !== next) localStorage.setItem(IMAGE_BED_STORAGE_KEY, previous);
    throw error;
  }
  function commit() {
    imageBed.$patch(JSON.parse(next));
    preferences.$patch(display);
  }
  if (!persistCredential) return commit();
  return persistCredential().then(commit, (error) => {
    if (previous === null) localStorage.removeItem(IMAGE_BED_STORAGE_KEY);
    else if (previous !== next) localStorage.setItem(IMAGE_BED_STORAGE_KEY, previous);
    if (oldPreferences === null) localStorage.removeItem(UI_PREFERENCES_STORAGE_KEY);
    else localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, oldPreferences);
    throw error;
  });
}
