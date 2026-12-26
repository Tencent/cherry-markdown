// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { DomUtils, parseDocument } from 'htmlparser2';
import { createFont, woff2 } from 'fonteditor-core';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { tdesignIcons } from '../../build/tdesign-icons.js';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('generated iconfont metrics', () => {
  beforeAll(async () => {
    execFileSync(process.execPath, [resolve(projectRoot, 'build/run-iconfont.js')]);
    await woff2.init();
  }, 15000);

  it('uses the mapped glyphs without filling their holes', () => {
    const svg = readFileSync(resolve(projectRoot, 'dist/fonts/ch-icon.svg'), 'utf8');
    const doc = parseDocument(svg, { xmlMode: true });
    const glyphs = DomUtils.getElementsByTagName('glyph', doc.children);
    const paths = new Map(glyphs.map(({ attribs }) => [attribs['glyph-name'], attribs.d]));
    expect(Object.keys(tdesignIcons)).toHaveLength(72);
    for (const name of Object.keys(tdesignIcons)) {
      expect(paths.get(name), name).toBeTruthy();
    }

    // 同一 TD 资源复用到不同码位，预览开关则必须保持可区分。
    expect(paths.get('question')).toBe(paths.get('help'));
    expect(paths.get('preview')).not.toBe(paths.get('previewClose'));

    // 检查最终字体内外轮廓的方向，尤其是饼图大扇区和文件夹内部。
    const ctx = createCanvas(1, 1).getContext('2d');
    const em = Number(DomUtils.getElementsByTagName('font-face', doc.children)[0].attribs['units-per-em']);
    for (const name of ['folder', 'insertPie', 'square']) {
      const path = new Path2D(paths.get(name));
      expect(ctx.isPointInPath(path, em * 0.3, em * 0.5), name).toBe(false);
      expect(ctx.isPointInPath(path, em * 0.08, em * 0.5), name).toBe(true);
    }
  });

  it('writes consistent hhea and OS/2 baseline and line metrics', () => {
    for (const type of ['ttf', 'woff', 'woff2', 'eot']) {
      const font = createFont(readFileSync(resolve(projectRoot, `dist/fonts/ch-icon.${type}`)), { type }).get();
      const metrics = font['OS/2'];
      expect(metrics.sTypoAscender, type).toBe(font.hhea.ascent);
      expect(metrics.sTypoDescender, type).toBe(font.hhea.descent);
      expect(metrics.sTypoLineGap, type).toBe(font.hhea.lineGap);
      expect(metrics.usWinAscent, type).toBe(font.hhea.ascent);
      expect(metrics.usWinDescent, type).toBe(Math.abs(font.hhea.descent));
    }
  }, 15000);
});
