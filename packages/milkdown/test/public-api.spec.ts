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
} from '@cherry-markdown/milkdown';
import { createEChartsRenderers } from '@cherry-markdown/milkdown/echarts';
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

  it('creates and destroys the documented editor through the published entry', async () => {
    const root = document.body.appendChild(document.createElement('div'));
    const upload: CherryMilkdownFileUpload = async (_file, { signal }) => (signal.aborted ? '' : 'image.png');
    const options = {
      root,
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
    const instance = await cherryMilkdown(options);
    try {
      expect(instance.getMarkdown()).toBe(options.value);
      expect(Object.keys(instance).sort()).toEqual(['destroy', 'focus', 'getMarkdown', 'setMarkdown', 'setTheme']);
    } finally {
      await Promise.all([instance.destroy(), instance.destroy()]);
      expect(root.querySelector('[data-cherry-milkdown]')).toBeNull();
      root.remove();
    }
  });

  it('limits default Engine options to the supported rendering hooks', async () => {
    const options: CherryMilkdownOptions = {
      root: '#editor',
      engineOptions: {
        // @ts-expect-error Cherry syntax settings require a custom engine.
        engine: { syntax: {} },
      },
    };
    await expect(cherryMilkdown(options)).rejects.toThrow('engineOptions.engine');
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
