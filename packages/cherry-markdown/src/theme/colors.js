/** @param {string} role */
export function themeColor(role) {
  return `var(${role})`;
}

/**
 * @template T
 * @param {string} role
 * @param {(name: string) => string | undefined} read
 * @param {T} fallback
 */
export function readThemeColor(role, read, fallback) {
  return read(role) || fallback;
}
