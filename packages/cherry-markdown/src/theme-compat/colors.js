export const aliases = {
  '--cherry-brand-color': '--primary-color',
  '--cherry-brand-color-light': '--secondary-color',
  '--cherry-text-color-primary': '--base-font-color',
  '--cherry-editor-bg': '--base-editor-bg',
  '--cherry-previewer-bg': '--base-previewer-bg',
  '--cherry-border-color': '--base-border-color',
  '--cherry-text-color-secondary': '--base-sub-font-color',
  '--cherry-text-color-link': '--md-link-color',
  '--cherry-text-color-link-hover': '--md-link-hover-color',
};

/** @param {keyof typeof aliases} role */
export function themeColor(role) {
  return `var(${aliases[role]}, var(${role}))`;
}

/**
 * @template T
 * @param {keyof typeof aliases} role
 * @param {(name: string) => string | undefined} read
 * @param {T} fallback
 * @returns {string | T}
 */
export function readThemeColor(role, read, fallback) {
  return read(aliases[role]) || read(role) || fallback;
}
