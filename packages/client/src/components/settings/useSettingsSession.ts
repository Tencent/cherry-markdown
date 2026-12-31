import { createModelStatus } from '@/composables/modelStatus';
import { updateCredential } from '@/services/ai/client';
import { t } from '@/i18n';
import { useAi } from '@/composables/useAi';
import { cloneAi, modelIssue, type AiSettings } from '@/services/ai/settings';
import { inject, provide, reactive, watch, type InjectionKey } from 'vue';
import { useImageBedStore, usePreferencesStore } from '@/store';
import { saveSettings } from '@/store/settings';

interface SkillConfirmation {
  title: string;
  message: string;
  confirm: string;
  cancel?: string;
  danger: boolean;
  run: () => void;
}

function readSettings(ai: AiSettings) {
  const prefs = usePreferencesStore();
  const { provider, picgo, custom } = useImageBedStore();
  return {
    ai: cloneAi(ai),
    keyTests: createModelStatus(),
    credential: { change: 'keep' as 'keep' | 'replace' | 'delete', input: '', checking: false },
    skillEditor: undefined as { dirty: () => boolean; reset: () => void } | undefined,
    skillConfirmation: undefined as SkillConfirmation | undefined,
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

export function draftModelIssue({ ai, credential }: ReturnType<typeof readSettings>, vaultError = '') {
  if (credential.change === 'delete') return t('ai.pendingDelete');
  if (credential.checking) return t('ai.checkingKey');
  return vaultError || modelIssue(ai.config, credential.input, credential.change === 'replace');
}

export function leaveSkill(draft: ReturnType<typeof readSettings>, next?: () => void) {
  if (draft.skillConfirmation) return;
  const editor = draft.skillEditor;
  const leave = () => {
    editor?.reset();
    next?.();
  };
  if (!editor?.dirty()) return leave();
  const skillConfirmation: SkillConfirmation = {
    title: t('ai.unsavedSkill'),
    message: t('ai.discardHint'),
    confirm: t('ai.discard'),
    cancel: t('ai.continueEdit'),
    danger: true,
    run: leave,
  };
  Object.assign(draft, { skillConfirmation });
}

export function useSettingsSession(visible: () => boolean, customizeWidth: () => boolean) {
  const preferences = usePreferencesStore();
  const ai = useAi();
  const draft = reactive(readSettings(ai.preferences.value));
  provide(draftKey, draft);
  function snapshot() {
    const {
      ai: { config, completion, modelEnabled },
      display,
      hosting,
      credential,
    } = draft;
    return JSON.stringify({
      config,
      models: draft.ai.models,
      completion,
      modelEnabled,
      display,
      hosting,
      change: credential.change,
      input: !!credential.input,
    });
  }
  let initial = '';
  const dirty = () => snapshot() !== initial || !!draft.skillEditor?.dirty();
  function close(done: () => void) {
    leaveSkill(draft, () => {
      if (snapshot() === initial) return done();
      draft.skillConfirmation = {
        title: t('ai.discardSettings'),
        message: t('ai.discardBody'),
        confirm: t('ai.discard'),
        danger: true,
        run: done,
      };
    });
  }

  watch(
    visible,
    (open, _, onCleanup) => {
      if (!open) return;
      Object.assign(draft, readSettings(ai.preferences.value));
      initial = snapshot();
      // 从自定义宽度入口打开时直接预览固定宽度，取消仍恢复原来的自适应模式。
      if (customizeWidth()) draft.display.widthMode = 'fixed';
      // 表单与预览共享同一份临时数据。图床仅在保存时应用。
      preferences.preview = draft.display;
      onCleanup(() => {
        draft.credential.input = '';
        preferences.preview = null;
      });
    },
    { immediate: true },
  );

  async function save() {
    const { credential } = draft;
    if (credential.checking) throw new Error(t('ai.checkingKey'));
    const next = cloneAi(draft.ai);
    const key = credential.input.trim();
    if (credential.change === 'replace' && !key) throw new Error(t('ai.needKey'));
    const remove = credential.change === 'delete';
    if (remove) {
      next.modelEnabled = false;
      next.config.hasKey = false;
      next.completion.enabled = false;
    } else if (key) next.config.hasKey = true;
    const persist = remove || key ? () => updateCredential(next.config, remove ? null : key) : undefined;
    const tested = key ? draft.keyTests.status(next.config) : undefined;
    await ai.save(next, () => saveSettings(draft.hosting, persist), !!persist);
    if (persist)
      ai.requests.replaceCredential(next.config, tested, key ? draft.keyTests.observed(next.config) : undefined);
  }
  return { draft, save, close, dirty };
}
