import { inject, provide, reactive, watch, type InjectionKey } from 'vue';
import { useImageBedStore, usePreferencesStore } from '../../../store';
import { saveSettings } from '../../../store/settings';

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

export function useSettingsSession(visible: () => boolean, customizeWidth: () => boolean) {
  const preferences = usePreferencesStore();
  const draft = reactive(readSettings());
  provide(draftKey, draft);

  watch(
    visible,
    (open, _, onCleanup) => {
      if (!open) return;
      Object.assign(draft, readSettings());
      // 从自定义宽度入口打开时直接预览固定宽度，取消仍恢复原来的自适应模式。
      if (customizeWidth()) draft.display.widthMode = 'fixed';
      // 表单与预览共享同一份临时数据。图床仅在保存时应用。
      preferences.preview = draft.display;
      onCleanup(() => {
        preferences.preview = null;
      });
    },
    { immediate: true },
  );

  return () => saveSettings(draft.hosting);
}
