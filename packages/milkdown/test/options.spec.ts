import { describe, expect, it, vi } from 'vite-plus/test';
import { cherryMilkdown, type CherryMilkdownOptions } from '../src';
import { validateOptions } from '../src/options';
import { createEChartsRenderers } from '../src/renderers/echarts';
import { OPTION_DEFAULTS } from '../src/option-contract';
import { cherryWysiwygConfigCtx } from '../src/wysiwyg/config';
import { editorViewCtx } from '@milkdown/kit/core';
import { createTestEditor } from './helpers/create-editor';

describe('public configuration boundary', () => {
  it.each([
    [{}, OPTION_DEFAULTS],
    [{ value: 'Configured', theme: 'dark' as const, bubble: false, readonly: true, debounce: 0 },
      { value: 'Configured', theme: 'dark', bubble: false, readonly: true, debounce: 0 }],
  ])('uses shared defaults while preserving explicit overrides: %s', async (options, expected) => {
    const root = document.body.appendChild(document.createElement('div'));
    const instance = await createTestEditor({ el: root, ...options });
    try {
      expect(instance.getMarkdown()).toBe(expected.value);
      instance.editor.action((ctx) => {
        const config = ctx.get(cherryWysiwygConfigCtx.key);
        expect({ readonly: config.readonly, bubble: config.bubble, debounce: config.debounce }).toEqual({
          readonly: expected.readonly, bubble: expected.bubble, debounce: expected.debounce,
        });
        const view = ctx.get(editorViewCtx);
        expect(view.editable).toBe(!expected.readonly);
        expect(view.dom.classList.contains(`theme__${expected.theme}`)).toBe(true);
      });
    } finally {
      await instance.destroy();
      root.remove();
    }
  });

  it.each([
    [{ toolbar: {} }, 'options.toolbar'],
    [{ bubble: {} }, 'bubble'],
    [{ debounce: -1 }, 'debounce'],
    [{ debounce: NaN }, 'debounce'],
    [{ theme: 'night' }, 'theme'],
    [{ value: 123 }, 'value'],
    [{ plugins: [{}] }, 'plugins'],
    [{ plugins: [] }, 'plugins'],
    [{ renderers: { echarts: {} } }, 'renderers.echarts'],
    [{ engineOptions: { engine: {} } }, 'engineOptions.engine'],
    [{ engineOptions: { callback: { afterChange() {} } } }, 'engineOptions.callback.afterChange'],
    [{ engine: {} }, 'engine.makeHtml'],
    [{ engine: { makeHtml() {} }, engineOptions: {} }, 'engineOptions'],
    [{ mathlive: { macros: { foo: 12 } } }, 'mathlive.macros.foo'],
    [{ mathlive: { virtualKeyboardMode: 'never' } }, 'mathlive.virtualKeyboardMode'],
    [{ mathlive: { color: 'red' } }, 'mathlive.color'],
  ])('rejects unsupported or invalid configuration at %s', async (input, field) => {
    const root = document.body.appendChild(document.createElement('div'));
    const onError = vi.fn();
    try {
      await expect(cherryMilkdown({ root, ...input, onError } as CherryMilkdownOptions)).rejects.toThrow(field);
      expect(root.children).toHaveLength(0);
      expect(onError).toHaveBeenCalledWith(expect.any(TypeError), 'create');
    } finally {
      root.remove();
    }
  });

  it('accepts supported render hooks and optional defaults', () => {
    expect(() =>
      validateOptions({
        root: '#editor',
        engineOptions: {
          callback: { urlProcessor: (url) => url, beforeImageMounted: (srcProp, src) => ({ srcProp, src }) },
        },
      }),
    ).not.toThrow();
  });

  it('rejects ECharts renderer configuration mistakes', () => {
    expect(() => createEChartsRenderers({ data: [] } as never)).toThrow('echarts.data');
    expect(() => createEChartsRenderers({ transformOption: true } as never)).toThrow('echarts.transformOption');
  });
});
