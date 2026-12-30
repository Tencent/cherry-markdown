import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { createModelStatus } from '@/composables/modelStatus';
import { useAi } from '@/composables/useAi';
import { t } from '@/i18n';
import { endpoint } from '@/services/ai/protocol';
import { hasCredential, listModels } from '@/services/ai/client';
import { draftModelIssue, useSettingsDraft } from './useSettingsSession';

export function useModelSettings() {
  const ai = useAi();
  const settings = useSettingsDraft();
  const draft = computed(() => settings.ai);
  const initialConnection = {
    firstTextMs: undefined as number | undefined,
    elapsedMs: 0,
    testing: false,
    error: '',
    success: false,
  };
  const connection = reactive({ ...initialConnection });
  let request: AbortController | undefined;
  function resetTest() {
    request?.abort();
    request = undefined;
    Object.assign(connection, initialConnection);
  }
  watch(() => draft.value.config, resetTest, { deep: true, flush: 'sync' });

  const vaultError = ref('');
  const retry = ref(0);
  watch(
    [() => draft.value.config.protocol, () => draft.value.config.endpoint, () => draft.value.config.exact, retry],
    (_, __, cleanup) => {
      const { credential } = settings;
      const { config } = draft.value;
      credential.change = 'keep';
      credential.input = '';
      vaultError.value = '';
      resetTest();
      let live = true;
      credential.checking = true;
      async function checkCredential() {
        try {
          endpoint({ ...config, model: 'probe' });
          const stored = await hasCredential(config);
          if (live) {
            if (config.hasKey && !stored) {
              draft.value.modelEnabled = false;
              draft.value.completion.enabled = false;
            }
            config.hasKey = stored;
          }
        } catch (e) {
          if (live)
            vaultError.value = e instanceof Error && e.message === t('ai.invalid') ? e.message : t('ai.vaultError');
        } finally {
          if (live) credential.checking = false;
        }
      }
      const timer = setTimeout(() => void checkCredential(), 220);
      cleanup(() => {
        live = false;
        clearTimeout(timer);
        credential.checking = false;
      });
    },
    { immediate: true, flush: 'sync' },
  );
  watch(
    () => [settings.credential.input, settings.credential.change],
    () => {
      settings.keyTests = createModelStatus();
      resetTest();
    },
    { flush: 'sync' },
  );
  const requests = computed(() => (settings.credential.input.trim() ? settings.keyTests : ai.requests));
  onBeforeUnmount(resetTest);

  async function testConnection() {
    resetTest();
    const controller = new AbortController();
    request = controller;
    connection.testing = true;
    const start = performance.now();
    const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), 120000);
    try {
      await requests.value.run(
        { ...draft.value.config },
        [{ role: 'user', content: 'Reply only with OK.' }],
        controller.signal,
        {
          testKey: settings.credential.input.trim() || undefined,
          onDelta: (text) => {
            if (text && request === controller) connection.firstTextMs ??= performance.now() - start;
          },
        },
      );
      if (request === controller) connection.success = true;
    } catch (e) {
      if (request === controller)
        connection.error = controller.signal.aborted ? t('ai.timeout') : String(e instanceof Error ? e.message : e);
    } finally {
      clearTimeout(timer);
      if (request === controller) {
        connection.testing = false;
        connection.elapsedMs = performance.now() - start;
      }
    }
  }

  const catalog = reactive<{
    models: string[];
    loading: boolean;
    error?: 'ai.listUnsupported' | 'ai.listFailed';
    expanded: boolean;
  }>({ models: [], loading: false, expanded: false });
  let catalogVersion = 0;
  function resetCatalog() {
    catalogVersion += 1;
    catalog.models = [];
    catalog.expanded = false;
    catalog.loading = false;
    catalog.error = undefined;
  }
  watch(
    [
      () => draft.value.config,
      () => draft.value.config.endpoint,
      () => settings.credential.input,
      () => settings.credential.change,
    ],
    resetCatalog,
    { flush: 'sync' },
  );
  onBeforeUnmount(resetCatalog);
  async function fetchModels() {
    catalogVersion += 1;
    const id = catalogVersion;
    catalog.loading = true;
    catalog.error = undefined;
    try {
      const ids = await listModels(draft.value.config, settings.credential.input);
      if (id !== catalogVersion) return;
      catalog.models = ids;
      catalog.expanded = true;
    } catch (cause) {
      if (id === catalogVersion)
        catalog.error = cause === 'catalog_unsupported' ? 'ai.listUnsupported' : 'ai.listFailed';
    } finally {
      if (id === catalogVersion) catalog.loading = false;
    }
  }

  const issue = computed(() => draftModelIssue(settings, vaultError.value));
  const available = computed(() => draft.value.modelEnabled && !issue.value);
  const active = computed(() => {
    const { config } = draft.value;
    const saved = ai.config.value;
    return (
      ai.modelEnabled.value &&
      settings.credential.change === 'keep' &&
      !settings.credential.input &&
      saved.protocol === config.protocol &&
      saved.endpoint === config.endpoint &&
      !!saved.exact === !!config.exact &&
      saved.model === config.model.trim() &&
      saved.effort === config.effort &&
      saved.output === config.output
    );
  });

  function retryCredential() {
    retry.value += 1;
  }

  return {
    ai,
    settings,
    draft,
    connection,
    catalog,
    vaultError,
    retryCredential,
    requests,
    testConnection,
    fetchModels,
    issue,
    available,
    active,
  };
}
