// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFont, woff2 } from 'fonteditor-core';
import { describe, expect, it } from 'vite-plus/test';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('generated iconfont metrics', () => {
  it('writes consistent hhea and OS/2 baseline and line metrics', async ({ onTestFinished }) => {
    // Keep the test from rewriting a release build's fonts or generated SCSS.
    const fixture = mkdtempSync(resolve(projectRoot, '.iconfont-test-'));
    onTestFinished(() => rmSync(fixture, { recursive: true, force: true }));
    for (const path of ['src/sass/icons', 'build/run-iconfont.js']) {
      cpSync(resolve(projectRoot, path), resolve(fixture, path), { recursive: true });
    }
    const epoch = 1700000000;
    execFileSync(process.execPath, [resolve(fixture, 'build/run-iconfont.js')], {
      env: { ...process.env, SOURCE_DATE_EPOCH: String(epoch) },
    });
    await woff2.init();
    for (const type of ['ttf', 'woff', 'woff2', 'eot']) {
      const font = createFont(readFileSync(resolve(fixture, `dist/fonts/ch-icon.${type}`)), { type }).get();
      expect(+font.head.created, type).toBe(epoch * 1000);
      expect(+font.head.modified, type).toBe(epoch * 1000);
      const metrics = font['OS/2'];
      expect(metrics.sTypoAscender, type).toBe(font.hhea.ascent);
      expect(metrics.sTypoDescender, type).toBe(font.hhea.descent);
      expect(metrics.sTypoLineGap, type).toBe(font.hhea.lineGap);
      expect(metrics.usWinAscent, type).toBe(font.hhea.ascent);
      expect(metrics.usWinDescent, type).toBe(Math.abs(font.hhea.descent));
    }
  }, 15000);
});
