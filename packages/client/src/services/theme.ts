import { readonly, ref } from 'vue';
import { t } from '../i18n';

export const THEMES = ['default', 'dark', 'green', 'red', 'violet', 'blue'] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = 'violet';
const storageKey = 'cherry-theme';
const selected = ref<Theme>(DEFAULT_THEME);
export const currentTheme = readonly(selected);
export const isTheme = (name: unknown): name is Theme => THEMES.some((theme) => theme === name);
export const buildThemeList = () =>
  THEMES.map((className) => ({
    className,
    label: t(className === 'default' ? 'editor.light' : `editor.${className}`),
  }));

const tokens = ['primary-color', 'base-editor-bg', 'toolbar-bg', 'base-font-color'] as const;
type Palette = Record<(typeof tokens)[number], string>;
const palettes = new Map<Theme, Palette>();

// 从已注入的 Cherry 样式表读取主题，无需创建编辑器。
function getPalette(name: Theme): Palette {
  const cached = palettes.get(name);
  if (cached) return cached;
  const probe = document.createElement('div');
  probe.className = `cherry theme__${name}`;
  probe.style.display = 'none';
  document.body.append(probe);
  try {
    const style = getComputedStyle(probe);
    const colors = Object.fromEntries(tokens.map((key) => [key, style.getPropertyValue(`--${key}`).trim()])) as Palette;
    palettes.set(name, colors);
    return colors;
  } finally {
    probe.remove();
  }
}

export function applyTheme(name: Theme) {
  const colors = getPalette(name);
  document.body.dataset.cherryTheme = name;
  document.documentElement.setAttribute('theme-mode', name === 'dark' ? 'dark' : 'light');
  for (const key of tokens) document.body.style.setProperty(`--client-${key}`, colors[key]);
  selected.value = name;
}

export function selectTheme(name: Theme, editor: { setTheme(theme: Theme): void } | null) {
  if (editor) {
    editor.setTheme(name);
    return;
  }
  applyTheme(name);
  try {
    localStorage.setItem(storageKey, name);
  } catch (error) {
    console.warn('[theme] Save failed', error);
  }
}

export function initTheme() {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(storageKey);
  } catch {
    // 存储不可用时沿用默认主题。
  }
  if (stored && !isTheme(stored)) {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // 存储只读时仍使用默认主题。
    }
  }
  applyTheme(isTheme(stored) ? stored : DEFAULT_THEME);
}
