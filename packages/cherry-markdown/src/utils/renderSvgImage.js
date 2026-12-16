import { Parser } from 'htmlparser2';
import { escapeHTMLSpecialChar } from './sanitize';
import { svgLimits } from './svgSource';

// Only canonical names from these maps are emitted. XML names are case-sensitive.
function names(list) {
  return new Map(
    list
      .join(' ')
      .split(' ')
      .map((name) => [name.toLowerCase(), name]),
  );
}

const tags = names([
  'svg g defs title desc path rect circle ellipse line polyline polygon text tspan',
  'linearGradient radialGradient stop clipPath marker',
]);
const attributes = names([
  'viewBox preserveAspectRatio width height id transform opacity',
  'x y x1 x2 y1 y2 dx dy cx cy r rx ry fx fy d points',
  'stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity',
  'fill fill-opacity fill-rule text-anchor dominant-baseline font-family font-size font-weight',
  'offset stop-color stop-opacity gradientUnits gradientTransform clip-path clip-rule',
  'marker-start marker-mid marker-end markerWidth markerHeight markerUnits orient refX refY',
]);
const referenceAttributes = new Set(['clip-path', 'marker-start', 'marker-mid', 'marker-end']);
const localReference = /^url\(#[\w.-]+\)$/i;
const color = /^(?:[a-z]+|#[a-f\d]{3,8}|(?:rgb|hsl)a?\([\d.,% +/-]+\))$/i;
export const unavailable = '<span class="cherry-svg-error">⚠ SVG</span>';

function validSize(value) {
  const size = /^(\d+(?:\.\d+)?)(px|%|em|rem)?$/i.exec(value.trim());
  if (!size) return false;
  const unit = size[2]?.toLowerCase();
  if (unit === '%') return Number(size[1]) <= 100;
  if (unit === 'em' || unit === 'rem') return Number(size[1]) <= 512;
  return Number(size[1]) <= svgLimits.dimension;
}

function encodeImage(xml) {
  const bytes = new TextEncoder().encode(xml);
  if ('toBase64' in bytes && typeof bytes.toBase64 === 'function') return bytes.toBase64();
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function serializeAttributes(attrs, root) {
  let result = '';
  for (const key of Object.keys(attrs)) {
    const attr = attributes.get(key);
    if (!attr) continue;
    const value = attrs[key];
    if (root && (attr === 'width' || attr === 'height') && !validSize(value)) return null;
    if ((attr === 'd' || attr === 'points') && value.length > svgLimits.path) return null;
    if (referenceAttributes.has(attr) && !localReference.test(value.trim())) continue;
    if (attr === 'fill' || attr === 'stroke' || attr === 'stop-color') {
      const paint = value.trim();
      if (!localReference.test(paint) && !color.test(paint)) continue;
    }
    result += ` ${attr}="${escapeHTMLSpecialChar(value)}"`;
  }
  return result;
}

// HtmlBlock cleans the outer image, but cannot inspect the encoded XML.
// Write only static drawing primitives, never copy raw source into the image.
// Avoid creating and walking a second DOM for each message in a conversation.
export function renderSvgImage(source) {
  let xml = '';
  // Delay the closing bracket so empty elements use compact XML syntax.
  let open = false;
  let skipped = 0;
  let title = '';
  let inTitle = false;
  let invalid = false;
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        const tag = tags.get(name);
        if (skipped || !tag) {
          skipped += 1;
          return;
        }
        const root = !xml;
        const properties = serializeAttributes(attrs, root);
        if ((root && tag !== 'svg') || properties === null) {
          invalid = true;
          parser.pause();
          return;
        }
        if (tag === 'title' && !title) inTitle = true;
        const namespace = root ? ' xmlns="http://www.w3.org/2000/svg"' : '';
        if (open) xml += '>';
        xml += `<${tag}${namespace}${properties}`;
        open = true;
      },
      ontext(text) {
        if (skipped) return;
        if (open) xml += '>';
        open = false;
        if (inTitle && title.length < 256) title += text.slice(0, 256 - title.length);
        xml += escapeHTMLSpecialChar(text, true);
      },
      onclosetag(name) {
        if (skipped) {
          skipped -= 1;
          return;
        }
        if (name === 'title') inTitle = false;
        xml += open ? '/>' : `</${tags.get(name)}>`;
        open = false;
      },
    },
    { xmlMode: true, lowerCaseTags: true, lowerCaseAttributeNames: true },
  );
  parser.end(source.replace(/&nbsp;/g, '&#160;'));
  if (invalid || !xml) return unavailable;
  const alt = escapeHTMLSpecialChar(title.trim() || 'SVG').replace(/~/g, '~T');
  return `<img class="cherry-svg" alt="${alt}" src="data:image/svg+xml;base64,${encodeImage(xml)}">`;
}
