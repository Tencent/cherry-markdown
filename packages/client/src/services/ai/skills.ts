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
