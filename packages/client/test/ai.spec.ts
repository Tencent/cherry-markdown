// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { defaults, prepare, parseSkills } from '@/services/ai/skills';
import { generate } from '@/services/ai/client';
import { endpoint } from '@/services/ai/protocol';
import { changes } from '@/services/review';
import { preview } from '@/services/reviewPreview';
import { createModelStatus } from '@/composables/modelStatus';
import { isBodyInput } from '@/adapters/editorInput';
import { useCompletion } from '@/composables/useCompletion';
import type { ClientEditor } from '@/composables/useEditorAdapter';

const config = {
  protocol: 'openai' as const,
  model: 'mock',
  endpoint: 'http://localhost:1234/v1/chat/completions',
  hasKey: false,
};
const [write, polish, summary] = defaults();
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
  document.body.replaceChildren();
});
it('only sends the writing brief, even when text is selected', () => {
  expect(prepare(write, ' brief ', 'private', 'selection', false)).toEqual({
    target: 'insert',
    messages: [
      { role: 'system', content: write.prompt },
      { role: 'user', content: 'brief' },
    ],
  });
  expect(() => prepare(write, ' ', 'doc', '', true)).toThrow();
});
it('keeps selection, article and read-only review scopes separate without truncating', () => {
  const doc = `${'A'.repeat(12000)}tail`;
  const selected = prepare(polish, 'clear', doc, 'part', false);
  expect(selected.target).toBe('selection');
  expect(JSON.parse(selected.messages[1].content)).toEqual({ instruction: 'clear', markdown: 'part' });
  const whole = prepare(polish, '', doc, 'part', true);
  expect(whole.target).toBe('document');
  const review = prepare(summary, '', doc, 'part', false);
  expect(review.target).toBe('preview');
  for (const output of [review, whole]) expect(JSON.parse(output.messages[1].content).markdown).toBe(doc);
  expect(() => prepare(polish, '', doc, '', false)).toThrow();
  expect(() => prepare(summary, '', ' ', 'part', false)).toThrow();
});
it('round trips skill instructions and ignores malformed storage', () => {
  const custom = { ...polish, name: '精简', prompt: '保留关键词' };
  expect(parseSkills([custom])).toEqual([{ ...custom, enabled: true }]);
  expect(() => parseSkills([null, {}])).toThrow();
  expect(parseSkills([])).toEqual([]);
});
it('validates endpoints and rejects incomplete model output', async () => {
  expect(() => endpoint({ ...config, endpoint: 'http://remote.example/chat' })).toThrow();
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ choices: [{ finish_reason: 'length', message: { content: 'partial' } }] }),
  });
  vi.stubGlobal('fetch', fetch);
  await expect(generate(config, [], new AbortController().signal)).rejects.toThrow();
  expect(fetch.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
});
it('renders markdown without active content or remote resources', () => {
  const html = preview('## Title\n\n<img src="https://example.test" onerror="bad()">[click](javascript:bad)');
  expect(html).toContain('<h2>Title</h2>');
  expect(html).not.toMatch(/img|href|onerror|javascript/);
});
it('diff reconstructs both versions including repeated words and emoji', () => {
  const before = '深圳天气，深圳天气☀️';
  const after = '深圳天气太冷了❄️';
  const parts = changes(before, after);
  expect(
    parts
      .filter((p) => p.type !== 'insert')
      .map((p) => p.text)
      .join(''),
  ).toBe(before);
  expect(
    parts
      .filter((p) => p.type !== 'delete')
      .map((p) => p.text)
      .join(''),
  ).toBe(after);
});
it('debounces, dismisses and accepts virtual completions only at the original cursor', async () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="markdown-editor"><div class="cm-content"></div></div>';
  const dom = document.querySelector<HTMLElement>('.cm-content')!;
  const point = {
    dom,
    position: 4,
    doc: {},
    prefix: '深圳天气',
    suggest: vi.fn(() => vi.fn()),
    insert: vi.fn(),
  };
  const editor = {
    switching: ref(false),
    activeViewMode: ref('editOnly'),
    isBodyInput: () => true,
    completionPoint: () => ({ ...point }),
    getMarkdown: vi.fn(),
  } as unknown as ClientEditor;
  const fetch = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: '太冷了' } }] }) });
  vi.stubGlobal('fetch', fetch);
  const scope = effectScope();
  const enabled = ref(true);
  const options = ref({ enabled: true, delay: 500, context: 500, length: 30, code: false });
  const accepted = vi.fn();
  const { ghost, completing } = scope.run(() =>
    useCompletion(editor, ref(config), enabled, ref(0), vi.fn(), options, undefined, accepted),
  )!;
  const input = () => dom.dispatchEvent(new InputEvent('input', { bubbles: true }));
  const key = (key: string) =>
    dom.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  input();
  await vi.advanceTimersByTimeAsync(100);
  point.doc = {};
  await vi.advanceTimersByTimeAsync(500);
  expect(fetch).not.toHaveBeenCalled();
  input();
  input();
  await vi.advanceTimersByTimeAsync(499);
  expect(fetch).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(ghost.value?.text).toBe('太冷了');
  expect(point.insert).not.toHaveBeenCalled();
  key('Escape');
  expect(ghost.value).toBeUndefined();
  expect(point.suggest.mock.results[0].value).toHaveBeenCalledOnce();
  input();
  await vi.advanceTimersByTimeAsync(500);
  point.position += 1;
  expect(key('Tab')).toBe(true);
  expect(point.insert).not.toHaveBeenCalled();
  input();
  await vi.advanceTimersByTimeAsync(500);
  expect(accepted).not.toHaveBeenCalled();
  vi.mocked(editor.getMarkdown).mockReturnValueOnce('深圳天气').mockReturnValueOnce('深圳天气太冷了');
  expect(key('Tab')).toBe(false);
  expect(accepted).toHaveBeenCalledWith('深圳天气太冷了', 'mock');
  expect(point.insert).toHaveBeenCalledWith('太冷了');
  enabled.value = false;
  input();
  await vi.advanceTimersByTimeAsync(500);
  expect(fetch).toHaveBeenCalledTimes(3);
  options.value = { enabled: true, delay: 800, context: 100, length: 5, code: true };
  enabled.value = true;
  point.prefix = 'A'.repeat(500);
  fetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: '一二三四😀六' } }] }),
  });
  input();
  await vi.advanceTimersByTimeAsync(799);
  expect(fetch).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(JSON.parse(fetch.mock.calls[3][1].body).messages[1].content).toBe('A'.repeat(100));
  expect(ghost.value?.text).toBe('一二三四😀');
  expect(completing.value).toBe(false);
  // Text services may insert more text without a preceding keydown.
  dom.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText', data: '真' }));
  expect(ghost.value).toBeUndefined();
  let finish!: () => void;
  fetch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ ok: true, json: async () => ({ choices: [{ message: { content: 'late' } }] }) });
      }),
  );
  fetch.mockImplementationOnce(() => new Promise(() => {}));
  input();
  expect(completing.value).toBe(false);
  await vi.advanceTimersByTimeAsync(800);
  expect(completing.value).toBe(true);
  input();
  expect(completing.value).toBe(false);
  await vi.advanceTimersByTimeAsync(800);
  finish();
  await vi.advanceTimersByTimeAsync(0);
  expect(completing.value).toBe(true);
  await vi.advanceTimersByTimeAsync(15000);
  expect(completing.value).toBe(false);
  scope.stop();
});

it('tracks the last model result, ignoring cancellation and older responses', async () => {
  const tracker = createModelStatus();
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
  });
  vi.stubGlobal('fetch', fetch);
  const run = (controller = new AbortController()) => tracker.run(config, [], controller.signal);
  await run();
  expect(tracker.status(config)).toBe('success');
  expect(tracker.status({ ...config, model: 'other' })).toBeUndefined();
  const cancelled = new AbortController();
  const task = run(cancelled);
  cancelled.abort();
  await expect(task).rejects.toThrow();
  expect(tracker.status(config)).toBe('success');
  let finish!: () => void;
  fetch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () =>
          resolve({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'late' } }] }) });
      }),
  );
  const late = run();
  fetch.mockResolvedValueOnce({ ok: false, status: 503 });
  await expect(run()).rejects.toThrow();
  finish();
  await late;
  expect(tracker.status(config)).toBe('error');
  await run();
  expect(tracker.status(config)).toBe('success');
  const timeout = new AbortController();
  const timed = run(timeout);
  timeout.abort(new DOMException('Timeout', 'TimeoutError'));
  await expect(timed).rejects.toThrow();
  expect(tracker.status(config)).toBe('error');
  tracker.replaceCredential(config);
  expect(tracker.status(config)).toBeUndefined();
});

it.each([
  ['markdown-editor', 'cm-content'],
  ['milkdown-editor', 'ProseMirror'],
])('only accepts trusted body typing and completed IME input in %s', (id, cls) => {
  const root = document.createElement('div');
  root.id = id;
  const target = document.createElement('div');
  root.append(target);
  target.className = cls;
  const input = { target, isTrusted: true, type: 'input', inputType: 'insertText', isComposing: false };
  const accepts = (patch: Partial<InputEvent> = {}) => isBodyInput({ ...input, ...patch });
  expect(accepts()).toBe(true);
  expect(accepts({ isTrusted: false })).toBe(false);
  expect(accepts({ target: document.createElement('textarea') })).toBe(false);
  expect(accepts({ inputType: 'historyUndo' })).toBe(false);
  expect(accepts({ inputType: 'historyRedo' })).toBe(false);
  expect(accepts({ isComposing: true })).toBe(false);
  expect(accepts({ type: 'compositionend', data: '' })).toBe(false);
  expect(accepts({ type: 'compositionend', data: '天气' })).toBe(true);
  const commit = { ...input, isTrusted: false, type: 'compositionend', data: '天气' };
  expect(isBodyInput(commit)).toBe(false);
  expect(isBodyInput(commit, document.createElement('div'))).toBe(false);
  expect(isBodyInput(commit, target)).toBe(true);
  expect(isBodyInput({ ...commit, data: '' }, target)).toBe(false);
  expect(isBodyInput({ ...input, isTrusted: false }, target)).toBe(false);
});
