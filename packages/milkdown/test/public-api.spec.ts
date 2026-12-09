import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vite-plus/test';
import defaultExport, {
  cherryMilkdown,
  type CherryDiagramRenderContext,
  type CherryEngineInput,
  type CherryEngineLike,
  type CherryMilkdownChange,
  type CherryMilkdownErrorPhase,
  type CherryMilkdownFileUpload,
  type CherryMilkdownFileUploadContext,
  type CherryMilkdownFileUploadParams,
  type CherryMilkdownInstance,
  type CherryMilkdownMathliveOptions,
  type CherryMilkdownOptions,
  type CherryMilkdownTheme,
  type CherryVisualRenderContext,
  type CherryVisualRenderer,
  type CherryVisualRendererResult,
} from '../src';
import { echarts, tableChart } from '../src/renderers/echarts';

type StablePublicTypes = {
  engine: CherryEngineLike;
  engineInput: CherryEngineInput;
  diagramContext: CherryDiagramRenderContext;
  errorPhase: CherryMilkdownErrorPhase;
  uploadContext: CherryMilkdownFileUploadContext;
  uploadParams: CherryMilkdownFileUploadParams;
  mathlive: CherryMilkdownMathliveOptions;
  visualContext: CherryVisualRenderContext;
  renderer: CherryVisualRenderer;
  rendererResult: CherryVisualRendererResult;
};

describe('public API compatibility contract', () => {
  it('keeps the documented runtime entry points available', () => {
    expect(defaultExport).toBe(cherryMilkdown);
    expect(cherryMilkdown).toBeTypeOf('function');
    expect(echarts).toBeTypeOf('function');
    expect(tableChart).toBeTypeOf('function');
  });

  it('keeps the built public entries and declarations available', async () => {
    const manifest = JSON.parse(readFileSync(resolve(import.meta.dirname, '../package.json'), 'utf8')) as {
      exports: Record<string, string | { types: string; import: string }>;
    };
    expect(Object.keys(manifest.exports)).toEqual(expect.arrayContaining(['.', './echarts', './package.json']));
    for (const name of ['.', './echarts']) {
      const entry = manifest.exports[name];
      if (typeof entry === 'string') throw new Error(`Missing typed entry ${name}`);
      const root = resolve(import.meta.dirname, '..');
      expect(existsSync(resolve(root, entry.types))).toBe(true);
      const module = await import(/* @vite-ignore */ pathToFileURL(resolve(root, entry.import)).href);
      if (name === '.') {
        expect(module.default).toBe(module.cherryMilkdown);
        expect(module.cherryMilkdown).toBeTypeOf('function');
      } else {
        for (const key of ['createEChartsRenderers', 'echarts', 'tableChart'])
          expect(module[key]).toBeTypeOf('function');
      }
    }
  });

  it('accepts the stable option, callback and instance shapes', () => {
    const uploadWithLegacyArity: CherryMilkdownFileUpload = (_file, done) => done('image.png');
    const options = {
      root: '#editor',
      value: '# Stable',
      readonly: false,
      bubble: true,
      theme: 'dark',
      fileUpload: uploadWithLegacyArity,
      onChange: (_change: CherryMilkdownChange) => undefined,
    } satisfies CherryMilkdownOptions;
    const { theme }: { theme: CherryMilkdownTheme } = options;

    expectTypeOf(cherryMilkdown).parameter(0).toMatchTypeOf<CherryMilkdownOptions>();
    expectTypeOf(cherryMilkdown).returns.resolves.toMatchTypeOf<CherryMilkdownInstance>();
    expectTypeOf<StablePublicTypes>().toBeObject();
    expectTypeOf(theme).toMatchTypeOf<CherryMilkdownTheme>();
    expect(options.fileUpload).toBe(uploadWithLegacyArity);
  });

  it('limits default Engine options to the supported rendering hooks', () => {
    const options: CherryMilkdownOptions = {
      root: '#editor',
      engineOptions: {
        // @ts-expect-error Cherry syntax settings require a custom engine.
        engine: { syntax: {} },
      },
    };
    expect(options.root).toBe('#editor');
  });

  it('keeps the exploratory instance surface compact', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const instance = await cherryMilkdown({ root, value: '# Compact' });

    expect(Object.keys(instance).sort()).toEqual(
      ['destroy', 'engine', 'focus', 'getMarkdown', 'setMarkdown', 'setTheme'].sort(),
    );
    expect(instance).not.toHaveProperty('editor');
    expect(instance).not.toHaveProperty('trackSelection');

    await instance.destroy();
    root.remove();
  });
});
