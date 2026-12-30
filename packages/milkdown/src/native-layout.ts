import { image as cherryImage } from './generated/cherry-helpers.js';

export interface NativeLayoutChange {
  type?: string;
  width?: number | string;
  height?: number | string;
}

const SIZE = cherryImage.patterns.size.source;
const ALIGNMENT = cherryImage.patterns.alignment.source;

export function readMermaidLayout(source: string) {
  const opener = source.split(/\r?\n/, 1)[0] ?? '';
  const sizes = opener.match(new RegExp(SIZE, 'giu')) ?? [];
  const alignment = opener.match(new RegExp(ALIGNMENT, 'iu'))?.[0].slice(1) ?? '';
  return {
    width: sizes[0]?.slice(1) ?? '',
    height: sizes[1]?.slice(1) ?? '',
    alignment,
  };
}

function sizeToken(value: unknown) {
  const raw = String(value).trim();
  if (new RegExp(`^${SIZE}$`, 'iu').test(`#${raw}`)) return `#${raw}`;
  const number = Math.round(Number.parseFloat(raw));
  return Number.isFinite(number) ? `#${number}px` : '';
}

export function imageLayoutState(source: string) {
  return cherryImage.layoutState(source);
}

export function updateImageLayout(source: string, change: NativeLayoutChange) {
  let alt = source;
  function update(attribute: { size: string } | { type: string }) {
    const edits = cherryImage.imageChanges(alt, attribute, { separator: '' });
    for (const { from, to, insert } of edits.reverse()) alt = alt.slice(0, from) + insert + alt.slice(to);
  }
  if (change.width !== undefined || change.height !== undefined) {
    update({ size: sizeToken(change.width) + sizeToken(change.height) });
  }
  if (change.type) update({ type: change.type });
  return alt;
}

function trimImageText(text: string) {
  const trimmed = text.trimEnd();
  return trimmed.endsWith('\\') ? `${trimmed} ` : trimmed;
}

export function imageAltText(source: string) {
  return trimImageText(cherryImage.parseAlt(source).text);
}

export function replaceImageAltText(source: string, text: string) {
  const parsed = cherryImage.parseAlt(source);
  if (text === trimImageText(parsed.text)) return source;
  return trimImageText(text) + parsed.directives.join('');
}

export function updateMermaidLayout(source: string, change: NativeLayoutChange) {
  const lines = source.split(/\r?\n/);
  const layout = new RegExp(`${SIZE}|${ALIGNMENT}`, 'giu');
  const opener = lines[0] ?? '```mermaid';
  const tokens = opener.match(layout) ?? [];
  let sizes = tokens.filter((token) => new RegExp(`^${SIZE}$`, 'iu').test(token));
  let alignment = tokens.find((token) => new RegExp(`^${ALIGNMENT}$`, 'iu').test(token));

  if (change.width !== undefined || change.height !== undefined) {
    sizes = [sizeToken(change.width), sizeToken(change.height)].filter(Boolean);
  }
  const type = String(change.type ?? '');
  if (type === 'clear-align') alignment = undefined;
  else if (/^(?:left|right|center|float-left|float-right)$/.test(type)) alignment = `#${type}`;
  const suffix = [...sizes, ...(alignment ? [alignment] : [])].join(' ');
  lines[0] = `${opener.replace(layout, '').trimEnd()}${suffix ? ` ${suffix}` : ''}`;
  return lines.join('\n');
}
