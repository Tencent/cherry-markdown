import type { ModelConfig } from './protocol';

export type Effort = 'minimal' | 'max' | 'xhigh' | 'off' | 'low' | 'medium' | 'high';
const levels: Effort[] = ['low', 'medium', 'high'];
const optional: Effort[] = ['off', ...levels];

// Catalog endpoints generally list model IDs without their accepted reasoning parameters.
// An empty list means known non-reasoning, undefined means no verified mapping.
export function efforts(config: ModelConfig): Effort[] | undefined {
  const id = config.model.trim();
  switch (config.protocol) {
    case 'tokenhub':
      if (['hy4-flash', 'hy4'].includes(id)) return ['off', 'high'];
      if (id === 'deepseek-v4-pro') return ['off', 'low', 'high', 'max'];
      if (id === 'hy3') return ['off', 'low', 'high'];
      if (id === 'glm-5.2') return ['off', 'minimal', ...levels, 'xhigh', 'max'];
      if (['glm-5.3', 'glm-5.3-flash', 'glm-5.3-flashx', 'glm-5.4', 'kimi-k3'].includes(id))
        return ['low', 'high', 'max'];
      break;
    case 'openai':
      if (/^gpt-5\.[124](?:-\d{4}-\d{2}-\d{2})?$/.test(id)) return optional;
      if (/^(?:o3|o3-mini|o4-mini|gpt-5(?:-mini|-nano)?)(?:-\d{4}-\d{2}-\d{2})?$/.test(id)) return levels;
      if (/^gpt-4(?:o|\.1)(?:-|$)/.test(id)) return [];
      break;
    case 'anthropic':
      if (/^claude-(opus|sonnet)-4-6(?:-\d{8})?$/.test(id)) return optional;
      if (/^claude-opus-4-[78](?:-\d{8})?$/.test(id)) return levels;
      break;
    case 'gemini':
      if (/^gemini-(3-flash|3\.1-pro)(-preview)?$/.test(id)) return levels;
      if (/^gemini-3-pro(-preview)?$/.test(id)) return ['low', 'high'];
      if (/^gemini-2\.0-flash(-lite)?$/.test(id)) return [];
      break;
  }
  return undefined;
}

export function validEffort(config: ModelConfig, value: Effort | undefined = config.effort) {
  return value && efforts(config)?.includes(value) ? value : undefined;
}

export function reasoningParams(config: ModelConfig, inline: boolean) {
  const effort = inline ? efforts(config)?.[0] : validEffort(config);
  if (!effort) return {};
  switch (config.protocol) {
    case 'anthropic':
      return effort === 'off'
        ? { thinking: { type: 'disabled' } }
        : { thinking: { type: 'adaptive' }, output_config: { effort } };
    case 'gemini':
      return { generationConfig: { thinkingConfig: { thinkingLevel: effort.toUpperCase() } } };
    case 'tokenhub':
      if (effort === 'off' && config.model.trim().startsWith('hy')) return { thinking: { type: 'disabled' } };
      return { reasoning_effort: effort === 'off' ? 'none' : effort };
    case 'openai':
      return { reasoning_effort: effort === 'off' ? 'none' : effort };
  }
}
