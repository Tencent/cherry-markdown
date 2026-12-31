import { transformCallback, invoke, isTauri } from '@tauri-apps/api/core';
import { t } from '@/i18n';
import { needsKey, requestFor, responseText, type Messages, type ModelConfig, type ResponseBody } from './protocol';

function serviceFor({ protocol, endpoint: address, exact }: ModelConfig) {
  return { protocol, endpoint: address.trim(), exact: !!exact };
}
export async function listModels(config: ModelConfig, input: string) {
  const ids = await invoke<string[]>('list_ai_models', {
    service: serviceFor(config),
    useSaved: !!config.hasKey,
    ...(input.trim() ? { testKey: input.trim() } : {}),
  });
  if (!Array.isArray(ids) || !ids.length) throw new Error();
  const names = [...new Set(ids.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()))];
  if (!names.length) throw new Error();
  return names;
}

export async function hasCredential(config: ModelConfig) {
  if (!isTauri()) return false;
  const saved = await invoke<boolean>('ai_key_saved', { service: serviceFor(config) });
  if (typeof saved !== 'boolean') throw new Error(t('ai.vaultError'));
  return saved;
}

export async function updateCredential(config: ModelConfig, key: string | null) {
  if (!isTauri()) throw new Error(t('ai.vaultError'));
  try {
    await invoke('update_ai_key', { service: serviceFor(config), key });
  } catch {
    throw new Error(t('ai.vaultError'));
  }
}

// @tauri-apps/api 2.2 Channel expects id, whereas our Tauri 2.9 runtime sends index.
// Large IPC messages can arrive out of order. Only emit the contiguous prefix.
interface StreamFrame {
  index?: number;
  id?: number;
  message?: string;
  end?: boolean;
}
function streamChannel(onDelta: (delta: string) => void, signal: AbortSignal) {
  const queue = new Map<number, string>();
  let next = 0;
  const callback = transformCallback<StreamFrame>((frame) => {
    const index = frame.index ?? frame.id;
    if (signal.aborted || frame.end || index === undefined || index < next || typeof frame.message !== 'string') return;
    queue.set(index, frame.message);
    while (queue.has(next)) {
      const delta = queue.get(next)!;
      queue.delete(next);
      next += 1;
      onDelta(delta);
    }
  });
  return {
    token: `__CHANNEL__:${callback}`,
    dispose() {
      const runtime = (window as Window & { __TAURI_INTERNALS__?: { unregisterCallback?: (id: number) => void } })
        .__TAURI_INTERNALS__;
      runtime?.unregisterCallback?.(callback);
      queue.clear();
    },
  };
}
export async function generate(
  config: ModelConfig,
  messages: Messages,
  signal: AbortSignal,
  { testKey, inline, onDelta: receive }: { testKey?: string; inline?: boolean; onDelta?: (text: string) => void } = {},
) {
  const { url, body, headers } = requestFor(config, messages, inline);
  const { protocol } = config;
  if (!testKey && needsKey(config)) throw new Error(t('ai.needKey'));
  let status: number;
  let data: ResponseBody | null | string;
  const onDelta = inline || config.output === 'full' ? undefined : receive;
  const payload = onDelta && protocol !== 'gemini' ? { ...body, stream: true } : body;
  signal.throwIfAborted();
  if ((config.hasKey || testKey) && !isTauri()) throw new Error(t('ai.vaultError'));
  try {
    if (config.hasKey || testKey) {
      const id = crypto.randomUUID();
      const cancel = () => void invoke('cancel_ai', { id }).catch(() => undefined);
      signal.addEventListener('abort', cancel, { once: true });
      const channel = onDelta ? streamChannel(onDelta, signal) : undefined;
      try {
        [status, data] = await invoke<[number, ResponseBody | string]>('generate_ai', {
          id,
          service: serviceFor(config),
          model: config.model.trim(),
          ...(testKey ? { testKey } : {}),
          body: payload,
          ...(channel ? { onDelta: channel.token } : {}),
        });
      } finally {
        channel?.dispose();
        signal.removeEventListener('abort', cancel);
      }
    } else {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        signal,
        redirect: 'error',
        credentials: 'omit',
        body: JSON.stringify(payload),
      });
      status = response.status;
      if (
        onDelta &&
        response.ok &&
        response.body &&
        response.headers.get('content-type')?.includes('text/event-stream')
      ) {
        data = await readOpenAiStream(response.body, onDelta);
      } else data = response.ok ? await response.json() : null;
    }
  } catch (error) {
    if (error === 'incomplete' || (error instanceof Error && error.message === 'incomplete'))
      throw new Error(t('ai.incomplete'));
    if (error === 'credential_unavailable') throw new Error(t('ai.vaultError'));
    if (error === 'credential_missing') throw new Error(t('ai.needKey'));
    throw new Error(t('ai.network'));
  }
  signal.throwIfAborted();
  if (status < 200 || status >= 300) throw new Error(t('ai.http', { status }));
  if (typeof data === 'string') {
    if (!onDelta || !data.trim()) throw new Error(t('ai.incomplete'));
    return data;
  }
  return responseText(protocol, data);
}

// Only keyless OpenAI-compatible endpoints use the browser transport.
async function readOpenAiStream(body: ReadableStream<Uint8Array>, onDelta: (text: string) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let finished = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done }) + (done ? '\n\n' : '');
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop()!;
      for (const event of events) {
        const data = event
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5))
          .join('\n')
          .trim();
        if (!data) continue;
        // The server may keep the HTTP response open after the terminal event.
        if (data === '[DONE]') return text;
        const chunk = JSON.parse(data);
        const choice = chunk.choices?.[0];
        if (chunk.error || (choice?.finish_reason && choice.finish_reason !== 'stop')) throw new Error('incomplete');
        if (choice?.finish_reason === 'stop') finished = true;
        const delta = choice?.delta?.content;
        if (typeof delta === 'string') {
          text += delta;
          onDelta(delta);
        }
      }
      if (done) break;
    }
    if (!finished) throw new Error('incomplete');
    return text;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
