// @vitest-environment jsdom
import { computed, createApp, h, nextTick, ref } from 'vue';
import { expect, it, vi } from 'vitest';
import { provideAi } from '@/composables/useAi';
import { useGenerationSession } from '@/components/ai/useGenerationSession';
import { AI_STORAGE } from '@/services/ai/settings';
import type { ClientEditor } from '@/composables/useEditorAdapter';

vi.mock('@/store', () => ({ useFileStore: () => ({ currentFilePath: 'test.md' }) }));

it('runs inline completion alongside writing with independent cancellation and toggles', async () => {
  vi.useFakeTimers();
  localStorage.setItem(
    AI_STORAGE,
    JSON.stringify({
      config: { protocol: 'openai', model: 'mock', endpoint: 'https://example.test/v1' },
      modelEnabled: true,
      completion: { enabled: true, delay: 100 },
    }),
  );
  const pending: { signal: AbortSignal; stream: boolean; reply: (text: string) => void }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url, init) =>
        new Promise((resolve) => {
          pending.push({
            signal: init.signal,
            stream: JSON.parse(init.body).stream,
            reply: (text) => resolve(new Response(JSON.stringify({ choices: [{ message: { content: text } }] }))),
          });
        }),
    ),
  );
  const suggest = vi.fn(() => vi.fn());
  const editor = {
    switching: ref(false),
    activeViewMode: ref('editOnly'),
    documentVersion: ref(0),
    captureRange: () => ({ selection: '' }),
    getMarkdown: () => '深圳天气',
    isBodyInput: () => true,
    completionPoint: () => ({ prefix: '深圳天气', position: 4, doc: 'doc', suggest }),
  } as unknown as ClientEditor;
  const reviewing = ref(false);
  let ai!: ReturnType<typeof provideAi>;
  let writing!: ReturnType<typeof useGenerationSession>['panes']['write'];
  const panel = {
    setup() {
      writing = useGenerationSession(
        editor,
        computed(() => true),
        vi.fn(),
      ).panes.write;
      return () => h('div', { id: 'markdown-editor' }, [h('div', { class: 'cm-content' })]);
    },
  };
  const app = createApp({
    setup() {
      ai = provideAi(editor, vi.fn(), () => reviewing.value);
      return () => h(panel);
    },
  });
  const root = document.createElement('div');
  document.body.append(root);
  try {
    app.mount(root);
    const type = async () => {
      root.querySelector('.cm-content')!.dispatchEvent(new InputEvent('input', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(100);
    };
    writing.instruction.value = '写一篇随笔';
    const first = writing.run();
    reviewing.value = true;
    await type();
    reviewing.value = false;
    await vi.advanceTimersByTimeAsync(150);
    expect(pending).toHaveLength(1);
    root.querySelector('.cm-content')!.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(50);
    ai.invalidateCompletion();
    await vi.advanceTimersByTimeAsync(100);
    expect(pending).toHaveLength(1);
    await type();
    expect(pending.map((p) => p.stream)).toEqual([true, false]);
    await type();
    expect(pending[1].signal.aborted).toBe(true);
    expect(pending[0].signal.aborted).toBe(false);
    pending[2].reply('太冷了');
    await vi.advanceTimersByTimeAsync(0);
    expect(suggest).toHaveBeenCalledWith('太冷了');
    expect(writing.busy.value).toBe(true);
    ai.toggle();
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();
    expect(ai.enabled.value).toBe(false);
    expect(pending[0].signal.aborted).toBe(false);
    ai.toggle();
    await vi.advanceTimersByTimeAsync(0);
    await type();
    writing.stop();
    expect(pending[0].signal.aborted).toBe(true);
    expect(pending[3].signal.aborted).toBe(false);
    expect(ai.completing.value).toBe(true);
    pending[0].reply('已取消');
    pending[1].reply('过期建议');
    await first;
    const second = writing.run();
    expect(pending[3].signal.aborted).toBe(false);
    pending[4].reply('随笔正文');
    await second;
    expect(writing.current.value?.text).toBe('随笔正文');
    pending[3].reply('有点凉');
    await vi.advanceTimersByTimeAsync(0);
    expect(suggest).toHaveBeenLastCalledWith('有点凉');
    expect(suggest).toHaveBeenCalledTimes(2);
  } finally {
    app.unmount();
    root.remove();
    localStorage.removeItem(AI_STORAGE);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
