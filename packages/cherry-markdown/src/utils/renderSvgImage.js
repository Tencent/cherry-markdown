import { escapeHTMLSpecialChar } from './sanitize';
import { svgLimits } from './svgSource';
import { sanitizer } from '@/Sanitizer';

const tags = [
  '#text svg g defs title desc path rect circle ellipse line polyline polygon text tspan',
  'lineargradient radialgradient stop clippath marker',
]
  .join(' ')
  .split(' ');
const attributes = [
  'viewbox preserveaspectratio width height id transform opacity',
  'x y x1 x2 y1 y2 dx dy cx cy r rx ry fx fy d points',
  'stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity',
  'fill fill-opacity fill-rule text-anchor dominant-baseline font-family font-size font-weight',
  'offset stop-color stop-opacity gradientunits gradienttransform clip-path clip-rule',
  'marker-start marker-mid marker-end markerwidth markerheight markerunits orient refx refy',
]
  .join(' ')
  .split(' ');
const referenceAttributes = ['clip-path', 'marker-start', 'marker-mid', 'marker-end'];
const localReference = /^url\(#[\w.-]+\)$/i;
const color = /^(?:[a-z]+|#[a-f\d]{3,8}|(?:rgb|hsl)a?\([\d.,% +/-]+\))$/i;
const svgNamespace = 'http://www.w3.org/2000/svg';
const invalid = '<span class="cherry-svg-error">⚠ SVG</span>';

// SVG paint servers and markers can point outside the document even without href.
// Only allow local fragment references. Do not accept arbitrary CSS expressions.
function restrictReferences(node) {
  for (const attribute of [...node.attributes]) {
    const { name, value } = attribute;
    const paint = name === 'fill' || name === 'stroke' || name === 'stop-color';
    if (!paint && !referenceAttributes.includes(name)) continue;
    const token = value.trim();
    if (localReference.test(token) || (paint && color.test(token))) continue;
    node.removeAttribute(name);
  }
}

function encodeImage(xml) {
  const bytes = new TextEncoder().encode(xml);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

/** Keep model-generated graphics isolated from the host document and its IDs. */
export function renderSvgImage(source) {
  const fragment = sanitizer.sanitize(source, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: tags,
    ALLOWED_ATTR: attributes,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    KEEP_CONTENT: false,
  });
  const svg = fragment.firstElementChild;
  if (fragment.childElementCount !== 1 || svg?.namespaceURI !== svgNamespace || svg.localName !== 'svg') return invalid;
  for (const name of ['width', 'height']) {
    const attr = svg.getAttribute(name);
    if (!attr) continue;
    const size = /^(\d+(?:\.\d+)?)(px|%|em|rem)?$/i.exec(attr.trim());
    if (!size) return invalid;
    const unit = size[2]?.toLowerCase();
    let limit = svgLimits.dimension;
    if (unit === '%') limit = 100;
    if (unit === 'em' || unit === 'rem') limit = 512;
    if (Number(size[1]) > limit) return invalid;
  }
  svg.setAttribute('xmlns', svgNamespace);
  for (const node of fragment.querySelectorAll('*')) {
    if (node.namespaceURI !== svgNamespace) return invalid;
    if ((node.getAttribute('d') || node.getAttribute('points') || '').length > svgLimits.path) return invalid;
    restrictReferences(node);
  }
  // HTML serialization uses &nbsp; but a standalone SVG document is XML.
  const xml = svg.outerHTML.replace(/&nbsp;/g, '&#160;');
  const label = svg.querySelector('title')?.textContent?.trim().slice(0, 256) || 'SVG';
  const alt = escapeHTMLSpecialChar(label).replace(/~/g, '~T');
  return `<img class="cherry-svg" alt="${alt}" src="data:image/svg+xml;base64,${encodeImage(xml)}">`;
}
