import fs from 'node:fs';
import { FillType, Path2D, PathOp, StrokeCap } from '@napi-rs/canvas';
import { Parser } from 'htmlparser2';

// 仅替换图形。名称、码位和未映射的图标仍由 src/sass/icons 决定。
export const tdesignIcons = {
  check: 'check-rectangle',
  square: 'rectangle',
  bold: 'textformat-bold',
  code: 'code',
  color: 'textformat-color',
  header: 'letters-h',
  image: 'image',
  italic: 'textformat-italic',
  link: 'link-1',
  ol: 'list-numbered',
  size: 'text',
  strike: 'textformat-strikethrough',
  table: 'table',
  ul: 'bulletpoint',
  underline: 'textformat-underline',
  word: 'file-word',
  blockquote: 'quote',
  insertFormula: 'formula',
  insertPie: 'chart-pie',
  preview: 'browse',
  previewClose: 'browse-off',
  toc: 'catalog',
  sub: 'subscript',
  sup: 'superscript',
  video: 'video',
  pdf: 'file-pdf',
  close: 'close',
  fullscreen: 'fullscreen',
  minscreen: 'fullscreen-exit',
  question: 'help-circle',
  settings: 'setting-1',
  ok: 'check-1',
  undo: 'rollback',
  redo: 'rollfront',
  copy: 'copy',
  'cherry-table-delete': 'delete',
  create: 'file-add',
  download: 'download',
  export: 'export',
  'folder-open': 'folder-open',
  folder: 'folder',
  help: 'help-circle',
  'pen-fill': 'edit-filled',
  pen: 'edit',
  warn: 'error-triangle',
  mistake: 'close-circle',
  success: 'check-circle',
  danger: 'close-circle',
  warning: 'error-triangle',
  justifyCenter: 'format-vertical-align-center',
  justifyLeft: 'format-vertical-align-left',
  justifyRight: 'format-vertical-align-right',
  chevronsLeft: 'chevron-left-double',
  chevronsRight: 'chevron-right-double',
  trendingUp: 'trending-up',
  expand: 'chevron-down',
  unExpand: 'chevron-up',
  'swap-vert': 'arrow-up-down-1',
  swap: 'arrow-left-right-1',
  keyboard: 'keyboard',
  command: 'command',
  search: 'search',
  alignCenter: 'format-vertical-align-center',
  alignLeft: 'format-vertical-align-left',
  alignRight: 'format-vertical-align-right',
  insertLineChart: 'chart-line',
  insertBarChart: 'chart-bar',
  insertRadarChart: 'chart-radar',
  insertMapChart: 'map-bubble',
  insertPieChart: 'chart-pie-filled',
  insertScatterChart: 'chart-scatter',
  menu: 'ellipsis',
};

// TD 0.4.8 的这组图标仅使用 path 和 circle。透明辅助面不能进入单色字体。
function convertIcon(svg) {
  // 在较大的坐标系展开描边，避免小尺寸曲线在布尔运算时丢失精度。
  const scale = 100;
  const outline = new Path2D();
  const parser = new Parser(
    {
      onopentag(tag, attrs) {
        if (tag === 'svg' || tag === 'g') return;
        if (attrs.fill === 'transparent' && !attrs.stroke) return;

        let shape;
        if (tag === 'path') {
          shape = new Path2D(attrs.d);
        } else if (tag === 'circle') {
          shape = new Path2D();
          shape.arc(+attrs.cx, +attrs.cy, +attrs.r, 0, 2 * Math.PI);
          shape.closePath();
        } else {
          throw new Error(`不支持的图形: ${tag}`);
        }

        shape.transform({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 });
        if (attrs.stroke) {
          const cap = attrs['stroke-linecap'] === 'square' ? StrokeCap.Square : StrokeCap.Butt;
          shape.stroke({ width: +attrs['stroke-width'] * scale, cap });
        } else if (attrs['fill-rule'] === 'evenodd') {
          shape.setFillType(FillType.EvenOdd);
        }
        outline.op(shape, PathOp.Union);
      },
    },
    { xmlMode: true },
  );
  parser.end(svg);

  // 与 normalize-icons.js 一致，按可见边界居中，四周各留 5%。
  const [left, top, right, bottom] = outline.computeTightBounds();
  const size = Math.max(right - left, bottom - top) * 1.1;
  if (!(size > 0)) throw new Error('图标轮廓为空');
  const x = (right + left - size) / 2;
  const y = (bottom + top - size) / 2;
  // 字体采用非零环绕规则，内外轮廓需要反向，否则文件夹等镂空会被填实。
  const d = outline.asWinding().toSVGString();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${size} ${size}"><path d="${d}"/></svg>`;
}

export function loadTDesignIcons(entries) {
  const names = new Set(entries.map(({ iconName }) => iconName));
  for (const name of Object.keys(tdesignIcons)) {
    if (!names.has(name)) throw new Error(`找不到映射对应的 Cherry 图标: ${name}`);
  }

  const icons = new Map();
  for (const name of new Set(Object.values(tdesignIcons))) {
    try {
      const url = new URL(import.meta.resolve(`tdesign-icons-svg/src/${name}.svg`));
      icons.set(name, convertIcon(fs.readFileSync(url, 'utf8')));
    } catch (error) {
      throw new Error(`无法生成 TDesign 图标 ${name}`, { cause: error });
    }
  }
  return icons;
}
