import { createModelStatus } from './modelStatus';
import { computed, inject, provide, ref, shallowRef, watch, type InjectionKey } from 'vue';
import { cloneAi, readAi, saveAi, type AiSettings } from '@/services/aiSettings';
import { needsKey } from '@/services/ai';
import { notifyError } from '@/utils/notifications';
import { useFileStore } from '@/store';
import { t } from '@/i18n';
import type { ClientEditor } from './useEditorAdapter';
import { useCompletion } from './useCompletion';

const key: InjectionKey<ReturnType<typeof provideAi>> = Symbol('ai');
export function provideAi(editor: ClientEditor, open: (section: 'ai' | 'skills') => void) {
  const requests = createModelStatus();
  const preferences = shallowRef(readAi());
  const config = computed(() => preferences.value.config);
  const modelEnabled = computed(() => preferences.value.modelEnabled);
  const completion = computed(() => preferences.value.completion);
  const enabled = computed(() => modelEnabled.value && completion.value.enabled);
  const visible = ref(false);
  const busy = ref(false);
  const files = useFileStore();
  const revision = ref(0);
  watch(
    [editor.documentVersion, editor.switching, editor.activeViewMode, () => files.currentFilePath],
    () => {
      revision.value += 1;
    },
    { flush: 'sync' },
  );
  async function save(value: AiSettings, saveOther: () => void | Promise<void> = () => {}) {
    const next = cloneAi(value);
    next.config.model = next.config.model.trim();
    next.config.endpoint = next.config.endpoint.trim();
    await saveAi(next, saveOther);
    preferences.value = next;
  }
  async function setEnabled(value: boolean) {
    const next = cloneAi(preferences.value);
    next.completion.enabled = value;
    try {
      await save(next);
    } catch {
      if (!value) preferences.value = next;
      notifyError(t('settings.saveFailed'));
    }
  }
  const { completing } = useCompletion(
    editor,
    config,
    enabled,
    busy,
    revision,
    () => void setEnabled(false),
    completion,
    requests.run,
  );
  function toggle() {
    const c = config.value;
    if (!enabled.value && (!modelEnabled.value || !c.model || needsKey(c))) {
      open('ai');
      return;
    }
    void setEnabled(!enabled.value);
  }
  const ai = {
    requests,
    config,
    modelEnabled,
    visible,
    enabled,
    completing,
    busy,
    revision,
    preferences,
    open,
    save,
    toggle,
  };
  provide(key, ai);
  return ai;
}
export function useAi() {
  const ai = inject(key);
  if (!ai) throw new Error('Missing AI provider');
  return ai;
}
