import { t } from '@/i18n';
import { reasoningParams, type Effort } from './reasoning';

export type Messages = { role: string; content: string }[];
export const services = {
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1' },
  anthropic: { name: 'Anthropic · Messages', base: 'https://api.anthropic.com/v1' },
  gemini: { name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta' },
  tokenhub: { name: '腾讯云 · TokenHub', base: 'https://tokenhub.tencentmaas.com/v1' },
};
export type Protocol = keyof typeof services;
export type OutputMode = 'auto' | 'stream' | 'full';
export interface ModelConfig {
  output?: OutputMode;
  protocol: Protocol;
  endpoint: string;
  model: string;
  hasKey?: boolean;
  effort?: Effort;
  // Retain exact endpoints configured by older clients.
  exact?: boolean;
}

export function endpoint(config: ModelConfig) {
  const { protocol } = config;
  const model = config.model.trim();
  try {
    const url = new URL(config.endpoint);
    if (
      !Object.keys(services).includes(protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !model ||
      (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    )
      throw new Error();
    const base = url.href.replace(/\/+$/, '');
    if (protocol === 'tokenhub' && base !== services.tokenhub.base) throw new Error();
    if (protocol === 'gemini') {
      if (!/^[\w.-]+$/.test(model)) throw new Error();
      return new URL(`${base}/models/${model}:generateContent`);
    }
    const path = protocol === 'anthropic' ? '/messages' : '/chat/completions';
    if ((config.exact && protocol === 'openai') || base.endsWith(path)) return url;
    return new URL(base + path);
  } catch {
    throw new Error(t('ai.invalid'));
  }
}

export function usesNativeEndpoint(config: ModelConfig) {
  return !config.exact && config.endpoint.trim().replace(/\/+$/, '') === services[config.protocol].base;
}
export function needsKey(config: ModelConfig) {
  return !config.hasKey && (config.protocol !== 'openai' || usesNativeEndpoint(config));
}

export function requestFor(config: ModelConfig, messages: Messages, inline = false) {
  const { protocol } = config;
  const model = config.model.trim();
  const url = endpoint(config);
  const reasoning = reasoningParams(config, inline);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n');
  const user = messages.filter((m) => m.role === 'user');
  if (protocol === 'anthropic') {
    return { url, headers, body: { model, system, messages: user, max_tokens: 8192, ...reasoning } };
  }
  if (protocol === 'gemini') {
    return {
      url,
      headers,
      body: {
        ...reasoning,
        systemInstruction: { parts: [{ text: system }] },
        contents: user.map(({ content }) => ({ role: 'user', parts: [{ text: content }] })),
      },
    };
  }
  return {
    url,
    headers,
    body: { model, messages, stream: false, ...reasoning },
  };
}

export interface ResponseBody {
  content?: { type: string; text?: string }[];
  stop_reason?: string;
  candidates?: { finishReason: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  choices?: { finish_reason?: string; message?: { content?: string } }[];
}
export function responseText(protocol: Protocol, data: ResponseBody | null) {
  let result: string | undefined;
  if (protocol === 'anthropic') {
    if (data?.stop_reason === 'end_turn' || data?.stop_reason === 'stop_sequence')
      result = data.content
        ?.filter((p) => p.type === 'text')
        .map((p) => p.text)
        .join('');
  } else if (protocol === 'gemini') {
    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason === 'STOP')
      result = candidate.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text)
        .join('');
  } else {
    const choice = data?.choices?.[0];
    if (!choice?.finish_reason || choice.finish_reason === 'stop') result = choice?.message?.content;
  }
  if (typeof result !== 'string' || !result.trim()) throw new Error(t('ai.incomplete'));
  return result;
}
