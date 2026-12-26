import { ref } from 'vue';

import zh_CN from './locales/zh_CN';
import en_US, { singular } from './locales/en_US';

export type UILocale = 'zh_CN' | 'en_US';

export const UI_PREFERENCES_STORAGE_KEY = 'cherry_markdown_ui_preferences';

export const LOCALE_OPTIONS: Array<{ value: UILocale; label: string }> = [
  { value: 'zh_CN', label: '中文' },
  { value: 'en_US', label: 'English' },
];

export const isUILocale = (value: unknown): value is UILocale => value === 'zh_CN' || value === 'en_US';

const detectDefaultLocale = (): UILocale => {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('zh') ? 'zh_CN' : 'en_US';
  }
  return 'zh_CN';
};

const readStoredLocale = (): UILocale => {
  try {
    if (typeof localStorage === 'undefined') return detectDefaultLocale();
    const raw = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    if (!raw) return detectDefaultLocale();
    const parsed = JSON.parse(raw) as { locale?: unknown };
    if (isUILocale(parsed.locale)) return parsed.locale;
  } catch {
    // 隐私模式 / 非法 JSON：回退系统语言
  }
  return detectDefaultLocale();
};

export const currentLocale = ref<UILocale>(readStoredLocale());

export const getUILocale = (): UILocale => currentLocale.value;

const syncHtmlLang = (locale: UILocale): void => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'zh_CN' ? 'zh-CN' : 'en-US';
  }
};

syncHtmlLang(currentLocale.value);

export const setUILocale = (locale: UILocale): void => {
  if (!isUILocale(locale)) return;
  currentLocale.value = locale;
  syncHtmlLang(locale);
};

const messages = { zh_CN, en_US };
export type MessageKey = keyof typeof zh_CN;
type Placeholders<S extends string> = S extends `${string}{${infer Key}}${infer Rest}`
  ? Key | Placeholders<Rest>
  : never;
type Params<K extends MessageKey> = Placeholders<(typeof zh_CN)[K]>;

export function t<K extends MessageKey>(
  key: K,
  ...args: Params<K> extends never ? [] : [Record<Params<K>, string | number>]
): string {
  const locale = currentLocale.value;
  const message = messages[locale][key];
  const params: Record<string, string | number> | undefined = args[0];
  if (!params) return message;
  const template = locale === 'en_US' && params.count === 1 ? (singular[key] ?? message) : message;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
}
