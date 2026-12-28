import { reasoningParams, type Effort } from './reasoning';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { t } from '@/i18n';

const modes = ['write', 'polish', 'summary'] as const;
export type Mode = (typeof modes)[number];
export interface Skill {
  name: string;
  mode: Mode;
  prompt: string;
  enabled?: boolean;
}

export function defaults(): Skill[] {
  return modes.map((mode) => ({ name: t(`ai.${mode}`), mode, prompt: t(`ai.${mode}Prompt`) }));
}

export function parseSkills(data: unknown): Skill[] {
  if (!Array.isArray(data)) throw new Error(t('ai.badSkill'));
  return data.map((item) => {
    if (
      !modes.includes(item?.mode) ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.trim().length > 32 ||
      typeof item.prompt !== 'string' ||
      !item.prompt.trim() ||
      (item.enabled !== undefined && typeof item.enabled !== 'boolean')
    )
      throw new Error(t('ai.badSkill'));
    return { name: item.name.trim(), mode: item.mode, prompt: item.prompt.trim(), enabled: item.enabled !== false };
  });
}

export type Target = 'insert' | 'selection' | 'document' | 'preview';
export function prepare(skill: Skill, instruction: string, markdown: string, selection: string, whole: boolean) {
  const targets: Record<Mode, Target> = {
    write: 'insert',
    summary: 'preview',
    polish: whole ? 'document' : 'selection',
  };
  const target = targets[skill.mode];
  const source = target === 'selection' ? selection : markdown;
  const request = instruction.trim();
  if (target === 'insert' && !request) throw new Error(t('ai.needRequest'));
  if (target !== 'insert' && !source.trim()) throw new Error(t('ai.empty'));
  const content = target === 'insert' ? request : JSON.stringify({ instruction: request, markdown: source });
  return {
    target,
    messages: [
      { role: 'system', content: skill.prompt },
      { role: 'user', content },
    ],
  };
}

export const services = {
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1' },
  anthropic: { name: 'Anthropic · Messages', base: 'https://api.anthropic.com/v1' },
  gemini: { name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta' },
  tokenhub: { name: '腾讯云 · TokenHub', base: 'https://tokenhub.tencentmaas.com/v1' },
};
export type Protocol = keyof typeof services;
export interface ModelConfig {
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

export function requestFor(config: ModelConfig, messages: ReturnType<typeof prepare>['messages'], inline = false) {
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

interface ResponseBody {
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
  return ids;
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

export async function generate(
  config: ModelConfig,
  messages: ReturnType<typeof prepare>['messages'],
  signal: AbortSignal,
  { testKey, inline }: { testKey?: string; inline?: boolean } = {},
) {
  const { url, body, headers } = requestFor(config, messages, inline);
  const { protocol } = config;
  if (!testKey && needsKey(config)) throw new Error(t('ai.needKey'));
  let status: number;
  let data: ResponseBody | null;
  signal.throwIfAborted();
  if ((config.hasKey || testKey) && !isTauri()) throw new Error(t('ai.vaultError'));
  try {
    if (config.hasKey || testKey) {
      const id = crypto.randomUUID();
      const cancel = () => void invoke('cancel_ai', { id }).catch(() => undefined);
      signal.addEventListener('abort', cancel, { once: true });
      try {
        [status, data] = await invoke<[number, ResponseBody]>('generate_ai', {
          id,
          service: serviceFor(config),
          model: config.model.trim(),
          ...(testKey ? { testKey } : {}),
          body,
        });
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    } else {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        signal,
        redirect: 'error',
        credentials: 'omit',
        body: JSON.stringify(body),
      });
      status = response.status;
      data = response.ok ? await response.json() : null;
    }
  } catch (error) {
    if (error === 'credential_unavailable') throw new Error(t('ai.vaultError'));
    if (error === 'credential_missing') throw new Error(t('ai.needKey'));
    throw new Error(t('ai.network'));
  }
  signal.throwIfAborted();
  if (status < 200 || status >= 300) throw new Error(t('ai.http', { status }));
  return responseText(protocol, data);
}
