// @vitest-environment jsdom
import { it, expect, afterEach, vi } from 'vitest';
import { listModels, hasCredential, updateCredential, generate } from '@/services/ai/client';
import { requestFor, responseText, endpoint, services } from '@/services/ai/protocol';
import { parseSkills } from '@/services/ai/skills';
import { createModelStatus } from '@/composables/modelStatus';
import { efforts } from '@/services/ai/reasoning';
import { changeModel, modelIssue, newConfig, readAi, saveAi, AI_STORAGE } from '@/services/ai/settings';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});
it('defaults only empty TokenHub models to hy4-flash', () => {
  expect(newConfig('openai').model).toBe('');
  expect(newConfig('tokenhub').model).toBe('hy4-flash');
  for (const model of ['', 'custom']) {
    localStorage.setItem(AI_STORAGE, JSON.stringify({ config: { ...newConfig('tokenhub'), model } }));
    expect(readAi().config.model).toBe(model || 'hy4-flash');
  }
});

const messages = [
  { role: 'system', content: 'rewrite' },
  { role: 'user', content: 'draft' },
];
it.each(['openai', 'tokenhub'] as const)('uses chat completions for %s', (protocol) => {
  const config = { ...newConfig(protocol), model: 'demo', hasKey: true };
  const r = requestFor(config, messages);
  expect(r.url.href).toBe(`${services[protocol].base}/chat/completions`);
  expect(r.headers).not.toHaveProperty('Authorization');
  expect(r.body).toMatchObject({ messages, model: 'demo' });
  expect(responseText(protocol, { choices: [{ message: { content: 'ok' } }] })).toBe('ok');
});
it('locks TokenHub to its own endpoint and rejects query secrets', () => {
  expect(() => endpoint({ ...newConfig('tokenhub'), model: 'demo', endpoint: 'https://other.test' })).toThrow();
  expect(() => endpoint({ ...newConfig('openai'), model: 'demo', endpoint: 'https://other.test?secret=k' })).toThrow();
});
it('maps the Anthropic request and only returns complete text', () => {
  const r = requestFor({ ...newConfig('anthropic'), model: 'demo', hasKey: true }, messages);
  expect(r.url.pathname).toBe('/v1/messages');
  expect(r.headers).not.toHaveProperty('x-api-key');
  expect(r.body).toMatchObject({ system: 'rewrite', messages: [messages[1]] });
  const content = [
    { type: 'thinking', text: 'ignored' },
    { type: 'text', text: 'answer' },
  ];
  expect(responseText('anthropic', { content, stop_reason: 'end_turn' })).toBe('answer');
  expect(() => responseText('anthropic', { content, stop_reason: 'max_tokens' })).toThrow();
});
it('maps Gemini and drops thought parts and blocked answers', () => {
  const r = requestFor({ ...newConfig('gemini'), model: 'demo-2.0', hasKey: true }, messages);
  expect(r.url.pathname).toBe('/v1beta/models/demo-2.0:generateContent');
  expect(r.headers).not.toHaveProperty('x-goog-api-key');
  expect(r.body).toMatchObject({
    systemInstruction: { parts: [{ text: 'rewrite' }] },
    contents: [{ role: 'user', parts: [{ text: 'draft' }] }],
  });
  const content = { parts: [{ text: 'ignored', thought: true }, { text: 'ok' }] };
  expect(responseText('gemini', { candidates: [{ content, finishReason: 'STOP' }] })).toBe('ok');
  expect(() => responseText('gemini', { candidates: [{ content, finishReason: 'SAFETY' }] })).toThrow();
});
it('never contacts a cloud provider without a key', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(
    generate({ ...newConfig('tokenhub'), model: 'demo' }, messages, new AbortController().signal),
  ).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
it('migrates legacy skills and full URLs, keeps keys out of storage and backs out failed saves', () => {
  const skill = { name: 'short', mode: 'polish', prompt: 'shorten' };
  localStorage.setItem('cherry_markdown_ai_skills', JSON.stringify([skill]));
  localStorage.setItem(
    'cherry_markdown_ai_model',
    JSON.stringify({ endpoint: 'https://custom.test/v1/chat/completions', model: 'demo' }),
  );
  const prefs = readAi();
  expect(prefs.config.endpoint).toBe('https://custom.test/v1');
  expect(prefs.skills[0]).toMatchObject(skill);
  Object.assign(prefs.config, { key: 'never-persist', hasKey: true });
  prefs.builtins[1].prompt = 'custom';
  prefs.builtins[2].enabled = false;
  prefs.completion = { enabled: true, delay: 800, length: 10, context: 300, code: true };
  saveAi(prefs, () => {});
  const saved = localStorage.getItem(AI_STORAGE);
  expect(saved).not.toContain('never-persist');
  const restored = readAi();
  expect(restored.config).not.toHaveProperty('key');
  expect(restored.config.hasKey).toBe(true);
  expect(restored.completion).toEqual(prefs.completion);
  expect(restored.builtins[2].enabled).toBe(false);
  expect(restored.builtins[1].prompt).toBe('custom');
  restored.skills = [];
  expect(() =>
    saveAi(restored, () => {
      throw new Error();
    }),
  ).toThrow();
  expect(localStorage.getItem(AI_STORAGE)).toBe(saved);
});
it('imports only known fields and rejects unsupported modes', () => {
  const skill = { name: 'test', mode: 'write', prompt: 'clear', enabled: false };
  expect(parseSkills([{ ...skill, key: 'private' }])).toEqual([skill]);
  expect(() => parseSkills([{ ...skill, mode: 'script' }])).toThrow();
});
it('routes official endpoints through cancellable desktop IPC without sending a stored key', async () => {
  vi.stubGlobal('isTauri', true);
  let reject: () => void = () => {};
  const invoke = vi.fn((command: string, _params: Record<string, unknown>) => {
    if (command === 'cancel_ai') {
      reject();
      return Promise.resolve();
    }
    return new Promise((_, fail) => {
      reject = () => fail(new Error('cancelled'));
    });
  });
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke });
  const controller = new AbortController();
  const task = generate({ ...newConfig('tokenhub'), model: 'demo', hasKey: true }, messages, controller.signal);
  const [command, args] = invoke.mock.calls[0];
  expect(command).toBe('generate_ai');
  expect(args.service).toMatchObject({ protocol: 'tokenhub', endpoint: services.tokenhub.base });
  expect(args).not.toHaveProperty('key');
  expect(args).not.toHaveProperty('testKey');
  controller.abort();
  await expect(task).rejects.toThrow();
  expect(invoke.mock.calls[1].slice(0, 2)).toEqual(['cancel_ai', { id: args.id }]);
});
it('only queries the OS for status and never falls back to HTTP when the key store fails', async () => {
  vi.stubGlobal('isTauri', true);
  const invoke = vi.fn().mockResolvedValueOnce(true).mockRejectedValue('credential_unavailable');
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke });
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const config = { ...newConfig('openai'), endpoint: 'https://custom.example/v1', model: 'demo', hasKey: true };
  await expect(hasCredential(config)).resolves.toBe(true);
  await expect(generate(config, messages, new AbortController().signal)).rejects.toThrow();
  await expect(updateCredential(config, null)).rejects.toThrow();
  expect(invoke.mock.calls.map(([name]) => name)).toEqual(['ai_key_saved', 'generate_ai', 'update_ai_key']);
  expect(fetch).not.toHaveBeenCalled();
});
it('rolls back the AI configuration when credential storage fails asynchronously', async () => {
  const original = readAi();
  saveAi(original, () => {});
  const previous = localStorage.getItem(AI_STORAGE);
  original.config = { ...newConfig('gemini'), hasKey: true, model: 'test' };
  await expect(saveAi(original, () => Promise.reject(new Error('locked')))).rejects.toThrow('locked');
  expect(localStorage.getItem(AI_STORAGE)).toBe(previous);
});

it('keeps an existing model active and remembers disabling it without losing the credential reference', () => {
  const config = { ...newConfig('tokenhub'), hasKey: true };
  localStorage.setItem(AI_STORAGE, JSON.stringify({ config, completion: { enabled: true } }));
  const prefs = readAi();
  expect(prefs.modelEnabled).toBe(true);
  prefs.modelEnabled = false;
  saveAi(prefs, () => {});
  expect(readAi()).toMatchObject({ config, modelEnabled: false, completion: { enabled: false } });
});

it('starts disabled and requires a configured model to enable AI', () => {
  const prefs = readAi();
  expect(prefs.modelEnabled).toBe(false);
  prefs.modelEnabled = true;
  prefs.config = newConfig('tokenhub');
  expect(() => saveAi(prefs, () => {})).toThrow();
  prefs.config.hasKey = true;
  saveAi(prefs, () => {});
  expect(readAi().modelEnabled).toBe(true);
});

it('validates the selected protocol and pending credential before activation', () => {
  const tokenhub = newConfig('tokenhub');
  expect(modelIssue(tokenhub, '  ', false)).toBeTruthy();
  expect(modelIssue(tokenhub, 'temporary', false)).toBe('');
  const saved = { ...tokenhub, hasKey: true };
  expect(modelIssue(saved, '', false)).toBe('');
  expect(modelIssue(saved, '', true)).toBeTruthy();
  expect(modelIssue({ ...saved, model: ' ' }, '', false)).toBeTruthy();
  expect(modelIssue({ ...saved, endpoint: 'https://other.test' }, '', false)).toBeTruthy();
  expect(modelIssue({ ...newConfig('gemini'), model: 'bad/model' }, 'temporary', false)).toBeTruthy();
  expect(modelIssue({ ...newConfig('openai'), endpoint: 'http://localhost:8080', model: 'local' }, '', false)).toBe('');
});

it('disables deep thinking only for TokenHub hy4-flash inline suggestions', () => {
  const config = newConfig('tokenhub');
  expect(requestFor(config, messages, true).body).toMatchObject({ thinking: { type: 'disabled' } });
  expect(requestFor(config, messages).body).not.toHaveProperty('thinking');
  expect(requestFor({ ...config, model: 'other' }, messages, true).body).not.toHaveProperty('thinking');
  const compatible = { ...newConfig('openai'), model: config.model };
  expect(requestFor(compatible, messages, true).body).not.toHaveProperty('thinking');
});

it('loads model names using a scoped key reference and no document content', async () => {
  const invoke = vi.fn().mockResolvedValue(['hy4-flash']);
  vi.stubGlobal('__TAURI_INTERNALS__', { invoke });
  const config = { ...newConfig('tokenhub'), hasKey: true };
  expect(await listModels(config, '')).toEqual(['hy4-flash']);
  expect(invoke.mock.calls[0][0]).toBe('list_ai_models');
  expect(invoke.mock.calls[0][1]).toEqual({
    service: { protocol: 'tokenhub', endpoint: services.tokenhub.base, exact: false },
    useSaved: true,
  });
  invoke.mockResolvedValueOnce([]);
  await expect(listModels(config, '')).rejects.toThrow();
});

it('sends only supported effort parameters for each protocol', () => {
  expect(requestFor({ ...newConfig('openai'), model: 'gpt-5.1', effort: 'medium' }, messages).body).toMatchObject({
    reasoning_effort: 'medium',
  });
  expect(
    requestFor({ ...newConfig('anthropic'), model: 'claude-sonnet-4-6', effort: 'low' }, messages).body,
  ).toMatchObject({ thinking: { type: 'adaptive' }, output_config: { effort: 'low' } });
  expect(
    requestFor({ ...newConfig('gemini'), model: 'gemini-3-flash-preview', effort: 'medium' }, messages).body,
  ).toMatchObject({ generationConfig: { thinkingConfig: { thinkingLevel: 'MEDIUM' } } });
  const config = { ...newConfig('tokenhub'), effort: 'high' as const };
  expect(requestFor(config, messages).body).toMatchObject({ reasoning_effort: 'high' });
  expect(requestFor(config, messages, true).body).not.toHaveProperty('reasoning_effort');
  expect(requestFor({ ...config, effort: 'medium' }, messages).body).not.toHaveProperty('reasoning_effort');
  expect(requestFor({ ...config, model: 'custom' }, messages).body).not.toHaveProperty('reasoning_effort');
});

it('persists valid effort and discards stale choices', () => {
  const prefs = readAi();
  prefs.config = { ...newConfig('tokenhub'), effort: 'off' };
  saveAi(prefs, () => {});
  expect(readAi().config.effort).toBe('off');
  prefs.config.effort = 'medium';
  saveAi(prefs, () => {});
  expect(readAi().config.effort).toBeUndefined();
});

it.each([true, false])('streams public writing text and rejects unfinished replies (finished=%s)', async (finished) => {
  const frame = 'data: {"choices":[{"delta":{"content":"深圳","reasoning_content":"hidden"}}]}\r\n\r\n';
  const bytes = new TextEncoder().encode(frame + (finished ? 'data: [DONE]\n\n' : ''));
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ body, ok: true, status: 200, headers: { get: () => 'text/event-stream' } })),
  );
  const onDelta = vi.fn();
  const pending = generate(
    { ...newConfig('openai'), model: 'test', endpoint: 'https://example.test' },
    [],
    new AbortController().signal,
    { onDelta },
  );
  if (finished) await expect(pending).resolves.toBe('深圳');
  else await expect(pending).rejects.toThrow();
  expect(onDelta.mock.calls).toEqual([['深圳']]);
});

it('stops the OpenAI stream at [DONE] without waiting for the connection to close', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const frame = 'data: {"choices":[{"delta":{"content":"完成"}}]}\r\n\r\n';
      controller.enqueue(new TextEncoder().encode(frame + 'data: [DO'));
      controller.enqueue(new TextEncoder().encode('NE]\r\n\r\ndata: {"error":"after completion"}\n\n'));
    },
    cancel,
  });
  vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));
  const onDelta = vi.fn();
  const result = await generate(
    { ...newConfig('openai'), model: 'test', endpoint: 'https://example.test' },
    [],
    new AbortController().signal,
    { onDelta },
  );
  expect(result).toBe('完成');
  expect(onDelta.mock.calls).toEqual([['完成']]);
  expect(cancel).toHaveBeenCalledOnce();
});

it('delivers Tauri 2.9 index and legacy id frames in order before native completion', async () => {
  vi.stubGlobal('isTauri', true);
  let frame: (event: object) => void = () => {};
  const onDelta = vi.fn();
  const unregisterCallback = vi.fn();
  vi.stubGlobal('__TAURI_INTERNALS__', {
    transformCallback(fn: typeof frame) {
      frame = fn;
      return 27;
    },
    unregisterCallback,
    invoke: async (command: string, args: { onDelta: string; body: { stream: boolean } }) => {
      expect(command).toBe('generate_ai');
      expect(args.onDelta).toBe('__CHANNEL__:27');
      expect(args.body.stream).toBe(true);
      frame({ index: 1, message: '圳' });
      expect(onDelta).not.toHaveBeenCalled();
      frame({ index: 0, message: '深' });
      frame({ id: 2, message: '天气' });
      frame({ index: 3, end: true });
      expect(onDelta.mock.calls).toEqual([['深'], ['圳'], ['天气']]);
      return [200, '深圳天气'];
    },
  });
  expect(
    await generate({ ...newConfig('tokenhub'), hasKey: true }, [], new AbortController().signal, { onDelta }),
  ).toBe('深圳天气');
  expect(unregisterCallback).toHaveBeenCalledWith(27);
});

it('remembers output and thinking per model and endpoint across restarts', () => {
  const prefs = readAi();
  prefs.config = { ...newConfig('tokenhub'), output: 'full', effort: 'off' };
  changeModel(prefs, { ...prefs.config, model: 'glm-5.2' });
  expect(prefs.config.effort).toBeUndefined();
  expect(prefs.config.output).toBeUndefined();
  prefs.config.effort = 'xhigh';
  prefs.config.output = 'stream';
  saveAi(prefs, () => {});
  const next = readAi();
  changeModel(next, newConfig('tokenhub'));
  expect(next.config).toMatchObject({ effort: 'off', output: 'full' });
  changeModel(next, { ...next.config, model: 'glm-5.2' });
  expect(next.config).toMatchObject({ effort: 'xhigh', output: 'stream' });
  changeModel(next, { ...newConfig('openai'), model: 'glm-5.2', endpoint: 'https://example.test/v1' });
  expect(next.config.output).toBeUndefined();
  expect(next.config.effort).toBeUndefined();
});
it('only offers documented reasoning levels and uses the lowest allowed effort for completion', () => {
  const base = newConfig('tokenhub');
  expect(efforts(base)).toEqual(['off', 'high']);
  expect(efforts({ ...base, model: 'glm-5.2' })).toEqual(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
  expect(efforts({ ...base, model: 'unknown' })).toBeUndefined();
  expect(efforts({ ...newConfig('openai'), model: 'gpt-4o' })).toEqual([]);
  const always = { ...base, model: 'glm-5.3', effort: 'max' as const };
  expect(requestFor(always, messages).body).toMatchObject({ reasoning_effort: 'max' });
  expect(requestFor(always, messages, true).body).toMatchObject({ reasoning_effort: 'low' });
  expect(requestFor({ ...always, effort: 'off' }, messages).body).not.toHaveProperty('reasoning_effort');
});
it('learns full responses without retrying and preserves explicit stream and non-stream choices', async () => {
  const tracker = createModelStatus();
  const config = { ...newConfig('openai'), endpoint: 'https://example.test', model: 'demo' };
  const fetch = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] })));
  vi.stubGlobal('fetch', fetch);
  const delta = vi.fn();
  const run = (output: 'full' | 'auto' | 'stream', inline = false) =>
    tracker.run({ ...config, output }, messages, new AbortController().signal, { onDelta: delta, inline });
  await run('full');
  expect(tracker.observed(config)).toBeUndefined();
  await run('auto');
  expect(tracker.observed(config)).toBe(false);
  await run('auto');
  await run('stream');
  await run('stream', true);
  expect(fetch.mock.calls.map(([, init]) => JSON.parse(init.body).stream)).toEqual([false, true, false, true, false]);
  expect(delta).not.toHaveBeenCalled();
  tracker.replaceCredential(config);
  expect(tracker.observed(config)).toBeUndefined();
});
