import { effectScope, ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useImageBedConnection } from '../src/components/composables/useImageBedConnection';
import type { ImageBedState } from '../src/store';

afterEach(() => vi.unstubAllGlobals());

it('keeps the latest image bed result when an aborted request finishes last', async () => {
  const draft = ref<ImageBedState>({
    provider: 'picgo',
    picgo: { url: 'https://old.invalid' },
    custom: { url: '', fieldName: 'file', responseUrlPath: '', headers: [] },
  });
  // 即使底层请求忽略取消信号并返回成功，旧结果也不能覆盖新结果。
  let finishOld!: (response: Response) => void;
  const old = new Promise<Response>((resolve) => {
    finishOld = resolve;
  });
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockReturnValueOnce(old)
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  const scope = effectScope();
  try {
    const { handleTest, testResult, testing } = scope.run(() => useImageBedConnection(draft, () => 'zh_CN'))!;
    const first = handleTest();
    draft.value.picgo.url = 'https://new.invalid';
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await handleTest();
    expect(testResult.value?.ok).toBe(false);
    finishOld(Response.json({ success: true, result: ['old.png'] }));
    await first;
    expect(testResult.value?.ok).toBe(false);
    expect(testing.value).toBe(false);
  } finally {
    scope.stop();
  }
});
