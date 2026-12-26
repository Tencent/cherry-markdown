import { inject, provide, reactive, watch, type InjectionKey } from 'vue';
import { useImageBedStore, usePreferencesStore } from '../../../store';

function readSettings() {
  const prefs = usePreferencesStore();
  const { provider, picgo, custom } = useImageBedStore();
  return {
    display: { ...prefs.display },
    hosting: {
      provider,
      picgo: { ...picgo },
      custom: { ...custom, headers: custom.headers.map((header) => ({ ...header })) },
    },
  };
}
const draftKey: InjectionKey<ReturnType<typeof readSettings>> = Symbol('settingsDraft');
export function useSettingsDraft() {
  const draft = inject(draftKey);
  if (!draft) throw new Error('Missing settings dialog');
  return draft;
}

export function useSettingsSession(visible: () => boolean) {
  const preferences = usePreferencesStore();
  const imageBed = useImageBedStore();
  const draft = reactive(readSettings());
  provide(draftKey, draft);

  watch(
    visible,
    (open, _, onCleanup) => {
      if (!open) return;
      Object.assign(draft, readSettings());
      // 表单与预览共享同一份临时数据。图床仅在保存时应用。
      preferences.preview = draft.display;
      onCleanup(() => {
        preferences.preview = null;
      });
    },
    { immediate: true },
  );

  return () => {
    imageBed.replaceAll(draft.hosting);
    preferences.savePreview();
  };
}
