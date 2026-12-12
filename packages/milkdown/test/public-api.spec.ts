import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it, vi } from 'vite-plus/test';
import {
  cherryMilkdown,
  type CherryEngineLike,
  type CherryMilkdownChange,
  type CherryMilkdownErrorPhase,
  type CherryMilkdownFileUpload,
  type CherryMilkdownFileUploadContext,
  type CherryMilkdownInstance,
  type CherryMilkdownMathliveOptions,
  type CherryMilkdownOptions,
  type CherryMilkdownTheme,
  type CherryVisualRenderContext,
  type CherryVisualRenderer,
  type CherryVisualRendererResult,
} from '../src';
import { createEChartsRenderers } from '../src/renderers/echarts';
const { echarts, tableChart } = createEChartsRenderers();

type StablePublicTypes = {
  engine: CherryEngineLike;
  errorPhase: CherryMilkdownErrorPhase;
  uploadContext: CherryMilkdownFileUploadContext;
  mathlive: CherryMilkdownMathliveOptions;
  visualContext: CherryVisualRenderContext;
  renderer: CherryVisualRenderer;
  rendererResult: CherryVisualRendererResult;
};

describe('public API contract', () => {
  it('keeps the documented runtime entry points available', () => {
    expect(cherryMilkdown).toBeTypeOf('function');
    expect(echarts).toBeTypeOf('function');
    expect(tableChart).toBeTypeOf('function');
  });

  it('keeps the built public entries and declarations available', async () => {
    const manifest = JSON.parse(readFileSync(resolve(import.meta.dirname, '../package.json'), 'utf8')) as {
      exports: Record<string, string | { types: string; import: string }>;
      dependencies: Record<string, string>;
      peerDependencies: Record<string, string>;
    };
    expect(Object.keys(manifest.exports)).toEqual(['.', './echarts', './package.json']);
    expect(Object.keys(await import('cherry-markdown/shared.js')).sort()).toEqual([
      'chartLocale',
      'copyToClip',
      'encodeURIOnce',
      'imageLayoutState',
      'imagePatterns',
      'inlineRules',
      'isValidScheme',
    ]);
    expect(Object.keys(await import('cherry-markdown/prism.js')).sort()).toEqual([
      'highlightCode',
      'resolveCodeLanguage',
      'tokenizeCode',
    ]);
    for (const dependency of ['@milkdown/kit', 'cherry-markdown']) {
      expect(manifest.peerDependencies).not.toHaveProperty(dependency);
      expect(manifest.dependencies[dependency]).toMatch(/^\d+\.\d+\.\d+$/);
    }
    for (const name of ['.', './echarts']) {
      const entry = manifest.exports[name];
      if (typeof entry === 'string') throw new Error(`Missing typed entry ${name}`);
      const root = resolve(import.meta.dirname, '..');
      expect(existsSync(resolve(root, entry.types))).toBe(true);
      const module = await import(/* @vite-ignore */ pathToFileURL(resolve(root, entry.import)).href);
      if (name === '.') {
        expect(Object.keys(module)).toEqual(['cherryMilkdown']);
        expect(module.cherryMilkdown).toBeTypeOf('function');
      } else {
        expect(Object.keys(module)).toEqual(['createEChartsRenderers']);
        expect(module.createEChartsRenderers).toBeTypeOf('function');
      }
    }
  });

  it('accepts the stable option, callback and instance shapes', () => {
    const upload: CherryMilkdownFileUpload = async (_file, { signal }) => (signal.aborted ? '' : 'image.png');
    const options = {
      root: '#editor',
      value: '# Stable',
      readonly: false,
      bubble: true,
      theme: 'dark',
      fileUpload: upload,
      onChange: (_change: CherryMilkdownChange) => undefined,
    } satisfies CherryMilkdownOptions;
    const { theme }: { theme: CherryMilkdownTheme } = options;

    expectTypeOf(cherryMilkdown).parameter(0).toMatchTypeOf<CherryMilkdownOptions>();
    expectTypeOf(cherryMilkdown).returns.resolves.toMatchTypeOf<CherryMilkdownInstance>();
    expectTypeOf<StablePublicTypes>().toBeObject();
    expectTypeOf(theme).toMatchTypeOf<CherryMilkdownTheme>();
    expect(options.fileUpload).toBe(upload);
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

    expect(Object.keys(instance).sort()).toEqual(['destroy', 'focus', 'getMarkdown', 'setMarkdown', 'setTheme'].sort());
    expect(instance).not.toHaveProperty('editor');
    expect(instance).not.toHaveProperty('engine');
    expect(instance).not.toHaveProperty('trackSelection');

    const firstDestroy = instance.destroy();
    await instance.destroy();
    expect(root.querySelector('[data-cherry-milkdown]')).toBeNull();
    await firstDestroy;
    root.remove();
  });
});

it('snapshots creation callbacks instead of exposing live configuration mutation', async () => {
  const root = document.body.appendChild(document.createElement('div'));
  const original = vi.fn();
  const replaced = vi.fn();
  const options: CherryMilkdownOptions = { root, value: 'Before', onChange: original, debounce: 0 };
  const instance = await cherryMilkdown(options);
  try {
    options.onChange = replaced;
    instance.setMarkdown('After');
    await vi.waitFor(() => expect(original).toHaveBeenCalledWith({ markdown: 'After' }));
    expect(replaced).not.toHaveBeenCalled();
  } finally {
    await instance.destroy();
    root.remove();
  }
});

it('provides only revision-owned rendering data and cancels it on destruction', async () => {
  const root = document.body.appendChild(document.createElement('div'));
  let context: CherryVisualRenderContext | undefined;
  const instance = await cherryMilkdown({
    root,
    value: '```contract\npayload\n```',
    renderers: {
      contract: (current) => {
        context = current;
        current.container.textContent = current.source;
      },
    },
  });
  try {
    await vi.waitFor(() => expect(context).toBeDefined());
    expect(Object.keys(context!).sort()).toEqual(['container', 'onError', 'signal', 'source', 'syntax']);
    expect(context!.signal.aborted).toBe(false);
    expect(context!.onError).toBeTypeOf('function');
  } finally {
    await instance.destroy();
    root.remove();
  }
  expect(context!.signal.aborted).toBe(true);
});
