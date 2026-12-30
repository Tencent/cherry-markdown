import { useGenerations } from './useGenerations';
import { createModelStatus } from './modelStatus';
import { computed, inject, provide, ref, shallowRef, watch, type InjectionKey } from 'vue';
import { cloneAi, modelKey, readAi, saveAi, type AiSettings } from '@/services/ai/settings';
import { needsKey } from '@/services/ai/protocol';
import { type Mode } from '@/services/ai/skills';
import { notifyError } from '@/utils/notifications';
import { useFileStore } from '@/store';
import { t } from '@/i18n';
import type { ClientEditor } from './useEditorAdapter';
import { useCompletion } from './useCompletion';

const key: InjectionKey<ReturnType<typeof provideAi>> = Symbol('ai');
export function provideAi(
  editor: ClientEditor,
  open: (section: 'ai' | 'completion' | 'skills') => void,
  blocked: () => boolean = () => false,
  onAccepted?: (content: string, model: string) => void,
) {
  const requests = createModelStatus();
  const preferences = shallowRef(readAi());
  const config = computed(() => preferences.value.config);
  const modelEnabled = computed(() => preferences.value.modelEnabled);
  const completion = computed(() => preferences.value.completion);
  const enabled = computed(() => modelEnabled.value && completion.value.enabled);
  const visible = ref(false);
  const files = useFileStore();
  const revision = ref(0);
  watch(
    [editor.documentVersion, editor.switching, editor.activeViewMode, () => files.currentFilePath],
    () => {
      revision.value += 1;
    },
    { flush: 'sync' },
  );
  async function save(value: AiSettings, saveOther: () => void | Promise<void> = () => {}, credentialChanged = false) {
    const next = cloneAi(value);
    next.config.model = next.config.model.trim();
    next.config.endpoint = next.config.endpoint.trim();
    await saveAi(next, saveOther);
    // A completion-only edit must not invalidate running writing requests.
    const current = config.value;
    if (
      !credentialChanged &&
      modelKey(current) === modelKey(next.config) &&
      current.hasKey === next.config.hasKey &&
      current.output === next.config.output &&
      current.effort === next.config.effort
    )
      next.config = current;
    preferences.value = next;
  }
  async function setEnabled(value: boolean) {
    const next = cloneAi(preferences.value);
    next.completion.enabled = value;
    try {
      await save(next);
    } catch {
      if (!value) preferences.value = { ...preferences.value, completion: next.completion };
      notifyError(t('settings.saveFailed'));
    }
  }
  const { completing } = useCompletion(
    editor,
    config,
    computed(() => enabled.value && !blocked()),
    revision,
    () => void setEnabled(false),
    completion,
    requests.run,
    onAccepted,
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
    saveSkills(value: AiSettings) {
      const { skills, builtins } = cloneAi(value);
      const next = { ...preferences.value, skills, builtins };
      saveAi(next, () => {});
      preferences.value = next;
    },
    generations: useGenerations(),
    requestedMode: ref<Mode>(),
    requests,
    config,
    modelEnabled,
    visible,
    enabled,
    completing,
    invalidateCompletion: () => {
      revision.value += 1;
    },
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
