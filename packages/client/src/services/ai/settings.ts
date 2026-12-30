import { validEffort } from './reasoning';
import { defaults, parseSkills, type Skill } from './skills';
import { endpoint, needsKey, services, type ModelConfig, type Protocol } from './protocol';
import { t } from '@/i18n';

export const completionDefaults = { enabled: false, delay: 350, context: 500, length: 30, code: false };
export type CompletionOptions = typeof completionDefaults;
export const ranges = { delay: [100, 2000, 50], context: [100, 2000, 100], length: [5, 100, 5] } as const;
type ModelOptions = Pick<ModelConfig, 'effort' | 'output'>;
export function modelKey(c: ModelConfig) {
  return JSON.stringify([c.protocol, c.endpoint.trim().replace(/\/+$/, ''), !!c.exact, c.model.trim()]);
}
function outputMode(value: unknown) {
  return value === 'stream' || value === 'full' ? value : undefined;
}
function rememberModel(prefs: AiSettings) {
  const c = prefs.config;
  if (!c.model.trim()) return;
  try {
    endpoint(c);
  } catch {
    return;
  }
  const key = modelKey(c);
  const output = outputMode(c.output);
  const effort = validEffort(c);
  if (!output && !effort) {
    const { models } = prefs;
    if (models) delete models[key];
    return;
  }
  const models = prefs.models ?? {};
  models[key] = { output, effort };
  if (!prefs.models) Object.assign(prefs, { models });
}
export function changeModel(prefs: AiSettings, next: ModelConfig) {
  rememberModel(prefs);
  const options = prefs.models?.[modelKey(next)];
  const config = {
    ...next,
    output: outputMode(options?.output),
    effort: options?.effort ? validEffort(next, options.effort) : undefined,
  };
  if (prefs.config.protocol === config.protocol) Object.assign(prefs.config, config);
  else Object.assign(prefs, { config });
}
export interface AiSettings {
  models?: Record<string, ModelOptions>;
  modelEnabled: boolean;
  config: ModelConfig;
  completion: CompletionOptions;
  builtins: Skill[];
  skills: Skill[];
}
export const AI_STORAGE = 'cherry_markdown_ai_settings';
export function newConfig(protocol: Protocol): ModelConfig {
  return {
    protocol,
    endpoint: services[protocol].base,
    hasKey: false,
    model: protocol === 'tokenhub' ? 'hy4-flash' : '',
  };
}
export function modelIssue(config: ModelConfig, input: string, replacing: boolean): string {
  try {
    endpoint({ ...config, model: 'probe' });
  } catch {
    return t('ai.needEndpoint');
  }
  try {
    endpoint(config);
  } catch {
    return t('ai.needModel');
  }
  if (!input.trim() && (replacing || needsKey(config))) return t('ai.needKey');
  return '';
}

export function cloneAi(value: AiSettings): AiSettings {
  return {
    models: { ...value.models },
    modelEnabled: value.modelEnabled,
    config: { ...value.config },
    completion: { ...value.completion },
    builtins: value.builtins.map((s) => ({ ...s })),
    skills: value.skills.map((s) => ({ ...s })),
  };
}
export function readAi(): AiSettings {
  const prefs: AiSettings = {
    modelEnabled: false,
    config: newConfig('openai'),
    completion: { ...completionDefaults },
    builtins: defaults(),
    skills: [],
  };
  try {
    const raw = localStorage.getItem(AI_STORAGE);
    const stored = raw
      ? JSON.parse(raw)
      : {
          config: JSON.parse(localStorage.getItem('cherry_markdown_ai_model') || 'null'),
          skills: JSON.parse(localStorage.getItem('cherry_markdown_ai_skills') || '[]'),
        };
    if (stored.models && typeof stored.models === 'object') {
      prefs.models = {};
      for (const [key, opt] of Object.entries(stored.models as Record<string, ModelOptions>)) {
        try {
          const [protocol, address, exact, model] = JSON.parse(key);
          const c = { protocol, endpoint: address, exact, model };
          if (typeof exact !== 'boolean' || modelKey(c) !== key) continue;
          endpoint(c);
          prefs.models[key] = { output: outputMode(opt.output), effort: validEffort(c, opt.effort) };
        } catch {
          continue;
        }
      }
    }
    if (stored.config) {
      const { endpoint: address, model, protocol = 'openai', exact } = stored.config;
      if (typeof address === 'string' && typeof model === 'string' && Object.keys(services).includes(protocol)) {
        prefs.config = {
          protocol,
          endpoint: address,
          model: model || newConfig(protocol).model,
          hasKey: stored.config.hasKey === true,
          exact: !!exact,
        };
        prefs.config.output = outputMode(stored.config.output);
        prefs.config.effort = validEffort(prefs.config, stored.config.effort);
        if (!raw) {
          prefs.config.endpoint = address.replace(/\/chat\/completions\/?$/, '');
          prefs.config.exact = address === prefs.config.endpoint;
        }
        if (prefs.config.model) endpoint(prefs.config);
        prefs.modelEnabled = stored.modelEnabled !== false && !!prefs.config.model && !needsKey(prefs.config);
      }
    }
    const c = stored.completion;
    if (c) {
      for (const k of Object.keys(ranges) as (keyof typeof ranges)[]) {
        const [min, max] = ranges[k];
        if (Number.isInteger(c[k]) && c[k] >= min && c[k] <= max) prefs.completion[k] = c[k];
      }
      prefs.completion.code = c.code === true;
      prefs.completion.enabled = c.enabled === true && prefs.modelEnabled && !stored.needsKey;
    }
    prefs.builtins = prefs.builtins.map((s) => {
      const saved = stored.builtins?.find((b: Skill) => b.mode === s.mode);
      return saved ? parseSkills([{ ...s, ...saved }])[0] : s;
    });
    prefs.skills = parseSkills(stored.skills ?? []);
  } catch {
    prefs.modelEnabled = false;
    prefs.completion.enabled = false;
    prefs.config = newConfig('openai');
  }
  return prefs;
}

export function saveAi(value: AiSettings, saveOther: () => void | Promise<void>) {
  const { config, completion, skills, builtins } = value;
  const { protocol, endpoint: address, model, exact } = config;
  if (model || value.modelEnabled || config.hasKey) endpoint(config);
  else if (address !== services[protocol].base) endpoint({ ...config, model: 'probe' });
  if (value.modelEnabled && needsKey(config)) throw new Error(t('ai.needKey'));
  rememberModel(value);
  const preset = defaults();
  const json = JSON.stringify({
    modelEnabled: value.modelEnabled,
    models: value.models,
    config: {
      protocol,
      endpoint: address,
      model,
      exact,
      output: outputMode(config.output),
      effort: validEffort(config),
      hasKey: !!config.hasKey,
    },
    completion,
    skills: parseSkills(skills),
    builtins: builtins.map(({ mode, name, prompt, enabled }, i) => ({
      mode,
      enabled,
      name: name === preset[i].name ? undefined : name,
      prompt: prompt === preset[i].prompt ? undefined : prompt,
    })),
  });
  const previous = localStorage.getItem(AI_STORAGE);
  localStorage.setItem(AI_STORAGE, json);
  function rollback(error: unknown): never {
    if (previous === null) localStorage.removeItem(AI_STORAGE);
    else localStorage.setItem(AI_STORAGE, previous);
    throw error;
  }
  try {
    return saveOther()?.catch(rollback);
  } catch (error) {
    return rollback(error);
  }
}
