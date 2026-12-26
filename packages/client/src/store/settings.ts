import { UI_PREFERENCES_STORAGE_KEY } from '../i18n';
import { IMAGE_BED_STORAGE_KEY, useImageBedStore, type ImageBedState } from './modal/imageBed';
import { usePreferencesStore } from './modal/preferences';

export function saveSettings(hosting: ImageBedState) {
  const preferences = usePreferencesStore();
  const imageBed = useImageBedStore();
  const { preview, ...current } = preferences.$state;
  if (!preview) throw new Error('No active settings preview');

  const { display } = preferences;
  const previous = localStorage.getItem(IMAGE_BED_STORAGE_KEY);
  const next = JSON.stringify(hosting);
  const updated = JSON.stringify({ ...current, ...display });

  // 两项配置都写入成功后再更新正式状态，失败时保留弹窗中的预览供重试。
  if (previous !== next) localStorage.setItem(IMAGE_BED_STORAGE_KEY, next);
  try {
    localStorage.setItem(UI_PREFERENCES_STORAGE_KEY, updated);
  } catch (error) {
    if (previous === null) localStorage.removeItem(IMAGE_BED_STORAGE_KEY);
    else if (previous !== next) localStorage.setItem(IMAGE_BED_STORAGE_KEY, previous);
    throw error;
  }
  imageBed.$patch(JSON.parse(next));
  preferences.$patch(display);
}
