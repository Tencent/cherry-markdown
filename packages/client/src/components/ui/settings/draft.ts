import { inject, type InjectionKey } from 'vue';
import { useImageBedStore, usePreferencesStore } from '../../../store';

export function readSettings() {
  const prefs = usePreferencesStore();
  const { provider, picgo, custom } = useImageBedStore();
  return {
    locale: prefs.locale,
    showHidden: prefs.explorerShowHiddenItems,
    widthMode: prefs.widthMode,
    width: prefs.fixedWidthValue,
    size: prefs.contentFontSize,
    hosting: {
      provider,
      picgo: { ...picgo },
      custom: { ...custom, headers: custom.headers.map((header) => ({ ...header })) },
    },
  };
}
export const draftKey: InjectionKey<ReturnType<typeof readSettings>> = Symbol('settingsDraft');
export function useSettingsDraft() {
  const draft = inject(draftKey);
  if (!draft) throw new Error('Missing settings dialog');
  return draft;
}
