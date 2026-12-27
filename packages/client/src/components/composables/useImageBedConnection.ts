import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';
import type { ImageBedState, UILocale } from '../../store';
import { testImageBedConnection } from '../../services/imageBed/connection';

type TestResult = Awaited<ReturnType<typeof testImageBedConnection>>;

export function useImageBedConnection(draft: Ref<ImageBedState>, locale: () => UILocale) {
  const pending = ref<AbortController | null>(null);
  const testing = computed(() => pending.value !== null);
  const testResult = ref<TestResult | null>(null);
  const canTest = computed(() => draft.value.provider === 'picgo' || draft.value.provider === 'custom');
  const invalidateTest = () => {
    pending.value?.abort();
    pending.value = null;
    testResult.value = null;
  };
  watch([draft, locale], invalidateTest, { deep: true, flush: 'sync' });
  onScopeDispose(invalidateTest);

  const handleTest = async (): Promise<void> => {
    const { provider } = draft.value;
    if (provider === 'none' || testing.value) return;
    const request = new AbortController();
    pending.value = request;
    testResult.value = null;
    try {
      const result = await testImageBedConnection(provider, draft.value, request.signal);
      if (!request.signal.aborted) testResult.value = result;
    } finally {
      if (!request.signal.aborted) pending.value = null;
    }
  };
  return { canTest, testing, testResult, handleTest };
}
