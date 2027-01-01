/** Per-parse markers must not collide with authored text, even on HTTP origins. */
export function sourceMarker() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-');
}
