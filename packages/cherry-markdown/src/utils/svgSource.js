import { Parser } from 'htmlparser2';
import { getLinkRule, protectLongLines } from './regexp';

// Bounds apply to encoded input (UTF-16 code units), before creating a DOM.
export const svgLimits = { source: 262144, nodes: 4096, depth: 64, path: 65536, dimension: 8192 };

// Read only the candidate, not the preceding Markdown (which may contain e.g. a<b).
// Do not call end(): it would implicitly close a truncated stream snapshot.
function readGraphic(input, start) {
  let end = -1;
  let depth = 0;
  let nodes = 0;
  let oversized = false;
  const parser = new Parser(
    {
      onopentagname() {
        nodes += 1;
        depth += 1;
        if (nodes > svgLimits.nodes || depth > svgLimits.depth) oversized = true;
      },
      onclosetag(name) {
        depth -= 1;
        if (name !== 'svg' || depth !== 0) return;
        // The parser also reports </svg followed by whitespace, before '>'.
        const close = input.indexOf('>', start + parser.endIndex);
        if (close >= 0) end = close + 1;
        parser.pause();
      },
    },
    { xmlMode: true, lowerCaseTags: true, decodeEntities: false },
  );
  parser.write(input.slice(start));
  return { end, oversized: oversized || (end < 0 ? input.length : end) - start > svgLimits.source };
}

// The mask is only used for finding openers. Read actual graphics from the
// unmodified string, including Markdown-looking text inside <text> elements.
function maskLinks(input) {
  if (!input.includes(']')) return input;
  const { safeStr, restore } = protectLongLines(input);
  return restore(safeStr.replace(getLinkRule().reg, (link) => link.replace(/[<~`\\]/g, ' ')));
}

function closingDelimiter(token) {
  if (token === '\\(') return '\\)';
  if (token === '\\[') return '\\]';
  if (token === '<!--') return '-->';
  return token;
}

/** Visit top-level SVG ranges in document order. All offsets refer to input. */
export function replaceGraphics(input, streaming, render) {
  const mask = maskLinks(input);
  // Skip outer Markdown delimiters only. Once an SVG starts, XML owns its
  // entire range, including literal fences, math and indentation in labels.
  const tokens =
    /<!--|<svg(?=[\s/>]|$)|<\/?[a-z][\w:-]*(?:\s(?:"[^"]*"|'[^']*'|[^'"<>])*)?\/?>|`+|(?:~T){3,}|~D~D|~D|\\[([]/gi;
  const frontMatter = /^[ \t]*---[ \t]*\r?\n[\s\S]*?\n[ \t]*---[ \t]*(?:\r?\n|$)/.exec(mask);
  if (frontMatter) tokens.lastIndex = frontMatter[0].length;
  let offset = 0;
  let output = '';
  let match;
  while ((match = tokens.exec(mask))) {
    const { index } = match;
    const token = match[0];
    if (input[index - 1] === '\\') continue;
    if (token.toLowerCase() !== '<svg') {
      if (token.startsWith('<') && token !== '<!--') {
        if (/^<(pre|code)\b/i.test(token)) {
          const close = /<\/(?:pre|code)\s*>/gi;
          close.lastIndex = tokens.lastIndex;
          if (!close.exec(mask)) break;
          tokens.lastIndex = close.lastIndex;
        }
        continue;
      }
      const delimiter = closingDelimiter(token);
      const close = mask.indexOf(delimiter, tokens.lastIndex);
      if (close >= 0) tokens.lastIndex = close + delimiter.length;
      else if (token === '<!--' || token.startsWith('```') || (streaming && token.startsWith('`'))) break;
      continue;
    }

    const prefix = input.slice(offset, index);
    const line = prefix.slice(prefix.lastIndexOf('\n') + 1);
    const quote = line.match(/^(?:[ \t]*>[ \t]?)+/)?.[0] || '';
    if (/^(?: {4}|\t)/.test(line.slice(quote.length)) && !line.slice(quote.length).trim()) continue;
    const { end, oversized } = readGraphic(input, index);
    const stop = end < 0 ? input.length : end;
    const raw = input.slice(index, stop);
    const level = quote.split('>').length - 1;
    const source = level
      ? raw.replace(/\n(?:[ \t]*>[ \t]?)+/g, (prefix) => {
          const markers = prefix.match(/>/g);
          return markers?.length === level ? '\n' : prefix;
        })
      : raw;
    output += prefix + render(source, end >= 0, oversized);
    offset = stop;
    tokens.lastIndex = stop;
  }
  return output + input.slice(offset);
}
