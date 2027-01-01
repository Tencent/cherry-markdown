import { describe, expect, it, vi } from 'vite-plus/test';
import { editorViewCtx } from '@milkdown/kit/core';
import { redo, undo } from '@milkdown/kit/prose/history';
import { NodeSelection, TextSelection } from '@milkdown/kit/prose/state';
import { supportsTextFormatting } from '../src/wysiwyg/text-bubble';
import { createEChartsRenderers } from '../src/renderers/echarts';
const { echarts } = createEChartsRenderers();
import { editorShadow, useTestEditors, replaceText } from './helpers/create-editor';

vi.mock('mathlive', () => ({}));
const cherryMilkdown = useTestEditors();

function create(value: string, options = {}) {
  const el = document.createElement('div');
  document.body.append(el);
  return cherryMilkdown({ el, value, ...options });
}

describe('standalone contracts', () => {
  it('keeps drag feedback local when another editor is destroyed during a drag', async () => {
    const first = await create('One\nTwo');
    const second = await create('Other');
    const firstView = first.editor.action((ctx) => ctx.get(editorViewCtx));
    const secondView = second.editor.action((ctx) => ctx.get(editorViewCtx));
    const indicator = (root: ParentNode) => root.querySelector<HTMLElement>('.milkdown-drop-indicator')!;
    const drag = () => new MouseEvent('dragover', { clientX: 10, clientY: 10 });
    secondView.dom.dispatchEvent(drag());
    expect(indicator(secondView.root).style.display).not.toBe('none');
    expect(indicator(firstView.root).style.display).toBe('none');
    secondView.dom.dispatchEvent(new Event('dragleave'));
    await second.destroy();
    firstView.dom.dispatchEvent(drag());
    expect(indicator(firstView.root).style.display).not.toBe('none');
    expect(first.getMarkdown()).toBe('One\nTwo');
  });

  it('maps an external prepend to the live paragraph in a document ending with a diagram', async () => {
    const value = '# Heading\n\nFirst\n\n```mermaid\ngraph LR\n A-->B\n```';
    const instance = await create(value, { renderers: { mermaid: () => '<svg></svg>' } });
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let end = 0;
    view.state.doc.descendants((node, position) => {
      if (node.isText && node.text === 'First') end = position + node.nodeSize;
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
    instance.setMarkdown(`Remote\n\n${value}`, { emit: false });
    expect(view.state.selection.$from.parent.textContent).toBe('First');
    expect(view.state.selection.$from.parentOffset).toBe('First'.length);
    view.dispatch(view.state.tr.insertText(' edited'));
    expect(instance.getMarkdown()).toContain('First edited');
  });

  it('isolates throwing cleanup/error callbacks across diagram and table renderers', async () => {
    const cleanup = vi.fn(() => {
      throw new Error('Cleanup failed');
    });
    const onError = vi.fn(() => {
      throw new Error('Reporter failed');
    });
    const renderer = ({ container }: { container: HTMLElement }) => {
      container.innerHTML = '<svg></svg>';
      return cleanup;
    };
    const instance = await create('```business-chart\nsource\n```\n\n| :line: | Jan |\n| --- | --- |\n| Sales | 1 |', {
      renderers: { 'business-chart': renderer, tableChart: renderer },
      onError,
    });
    await vi.waitFor(() => expect(editorShadow().querySelectorAll('svg')).toHaveLength(2));
    instance.setMarkdown('Replacement');
    await vi.waitFor(() => expect(cleanup).toHaveBeenCalledTimes(2));
    expect(onError).toHaveBeenCalledTimes(2);
    expect(instance.getMarkdown()).toBe('Replacement');
    await expect(instance.destroy()).resolves.toBeUndefined();
  });

  it('refreshes only the themed instance and preserves an open Mermaid source editor', async () => {
    const renderer = vi.fn(({ container }: { container: HTMLElement }) => {
      container.innerHTML = '<svg></svg>';
    });
    const value = '```mermaid\ngraph LR\n A-->B\n```';
    const first = await create(value, { renderers: { mermaid: renderer } });
    const second = await create(value, { renderers: { mermaid: renderer } });
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
    const view = first.editor.action((ctx) => ctx.get(editorViewCtx));
    const sourcePanel = view.dom.querySelector<HTMLElement>('.cherry-embed__source')!;
    view.dom.querySelector<HTMLButtonElement>('.cherry-embed__controls button')!.click();
    const source = sourcePanel.firstElementChild as HTMLElement;
    source.tabIndex = 0; // jsdom does not make contentEditable properties focusable.
    source.focus();
    expect(editorShadow().activeElement).toBe(source);
    const { selection } = view.state;
    first.setTheme('dark');
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(3));
    expect(sourcePanel.hidden).toBe(false);
    expect(editorShadow().activeElement).toBe(source);
    expect(view.state.selection.eq(selection)).toBe(true);
    expect(first.getMarkdown()).toBe(value);
    expect(second.getMarkdown()).toBe(value);
    first.setTheme('dark');
    await Promise.resolve();
    expect(renderer).toHaveBeenCalledTimes(3);
  });
  it('keeps Cherry layout directives engine-owned instead of rebuilding their DOM', async () => {
    const source = ':::timeline History\n:: [done] 2025 First\nDescription\n:::';
    const instance = await create(source);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    expect(view.state.doc.firstChild?.type.name).toBe('cherry_native_block');
    expect(instance.getMarkdown()).toBe(source);
  });

  it('mounts nested table charts through package-owned descriptors', async () => {
    const chart = ['| :line:{"title":"Nested"} | Jan | Feb |', '| --- | --- | --- |', '| Sales | 1 | 2 |'].join('\n');
    const renderer = vi.fn(({ container }: { container: HTMLElement }) => {
      container.innerHTML = '<svg data-nested-table-chart="true"></svg>';
    });
    await create(['::: 2cols', 'Example', '::', chart, ':::'].join('\n'), { renderers: { tableChart: renderer } });

    await vi.waitFor(() => expect(editorShadow().querySelector('[data-nested-table-chart]')).not.toBeNull());
    expect(renderer).toHaveBeenCalledTimes(1);
    expect(renderer.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ syntax: 'line', source: expect.stringContaining(':line:{"title":"Nested"}') }),
    );
    expect(editorShadow().querySelector('.cherry-panel-cols__2cols')).not.toBeNull();
  });

  it('cleans completed nested renderers when a sibling chart fails', async () => {
    const cleanup = vi.fn();
    const onError = vi.fn();
    let call = 0;
    const renderer = vi.fn(() => {
      call += 1;
      if (call === 1) return cleanup;
      return new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('Nested failure')), 0));
    });
    const chart = (title: string) =>
      [`| :line:{"title":"${title}"} | Jan |`, '| --- | --- |', '| Sales | 1 |'].join('\n');
    await create(['::: 2cols', chart('First'), '::', chart('Second'), ':::'].join('\n'), {
      renderers: { tableChart: renderer },
      onError,
    });

    await vi.waitFor(() => expect(onError).toHaveBeenCalled());
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(
      document.querySelector('[data-cherry-milkdown]')?.shadowRoot?.querySelector('[data-render-pending]') ?? null,
    ).toBeNull();
  });

  it.each(['sibling failure', 'replacement', 'destruction'])(
    'cleans a late nested renderer exactly once after %s',
    async (action) => {
      const cleanup = vi.fn();
      const onError = vi.fn();
      let finish!: (cleanup: () => void) => void;
      let call = 0;
      const renderer = vi.fn(() => {
        call += 1;
        if (call === 1 && action === 'sibling failure') return Promise.reject(new Error('Sibling failed'));
        if (call === 2)
          return new Promise<() => void>((resolve) => {
            finish = resolve;
          });
        return () => {};
      });
      const chart = (title: string) =>
        [`| :line:{"title":"${title}"} | Jan |`, '| --- | --- |', '| Sales | 1 |'].join('\n');
      const instance = await create(['::: 2cols', chart('First'), '::', chart('Second'), ':::'].join('\n'), {
        renderers: { tableChart: renderer },
        onError,
      });
      await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
      if (action === 'sibling failure') await vi.waitFor(() => expect(onError).toHaveBeenCalled());
      if (action === 'replacement') instance.setMarkdown('Replacement');
      if (action === 'destruction') await instance.destroy();
      finish(cleanup);
      await vi.waitFor(() => expect(cleanup).toHaveBeenCalledTimes(1));
      await instance.destroy();
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(
        document.querySelector('[data-cherry-milkdown]')?.shadowRoot?.querySelector('[data-render-pending]') ?? null,
      ).toBeNull();
    },
  );

  it('unlinks annotated text and restores both the link and its target in one undo', async () => {
    const original = 'Before [**Link**](https://example.com){target=_blank} after.';
    const instance = await create(original);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 9)));
    view.focus();
    editorShadow().querySelector<HTMLButtonElement>('.cherry-milkdown-link-bubble [aria-label="取消链接"]')!.click();
    expect(instance.getMarkdown().trimEnd()).toBe('Before **Link** after.');
    expect(editorShadow().querySelector('.cherry-link-target')).toBeNull();
    expect(undo(view.state, view.dispatch)).toBe(true);
    expect(instance.getMarkdown()).toBe(original);
    expect(editorShadow().querySelector('.ProseMirror strong')?.textContent).toBe('Link');
    expect(redo(view.state, view.dispatch)).toBe(true);
    expect(instance.getMarkdown().trimEnd()).toBe('Before **Link** after.');
  });

  it('gives each link form its own validation description', async () => {
    await create('[first](https://one.example)');
    await create('[second](https://two.example)');
    const inputs = [...document.querySelectorAll('[data-cherry-milkdown]')].flatMap((host) => [
      ...host.shadowRoot!.querySelectorAll<HTMLInputElement>('.cherry-milkdown-link-editor input[name="href"]'),
    ]);
    expect(inputs).toHaveLength(2);
    const ids = inputs.map((input) => input.getAttribute('aria-describedby'));
    expect(new Set(ids).size).toBe(2);
    for (const input of inputs) {
      const description = (input.getRootNode() as ShadowRoot).getElementById(input.getAttribute('aria-describedby')!);
      expect(description?.closest('form')).toBe(input.closest('form'));
    }
  });

  it('keeps a draft link edit in the viewport after its anchor scrolls offscreen', async () => {
    const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(360);
    const height = vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(640);
    try {
      const instance = await create('[Link](https://example.com)');
      const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
      const anchor = view.dom.querySelector('a')!;
      vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue({
        left: 10,
        top: -200,
        bottom: -180,
        width: 50,
      } as DOMRect);
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
      view.focus();
      view.dom.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }),
      );
      const form = editorShadow().querySelector<HTMLFormElement>('.cherry-milkdown-link-editor')!;
      const input = form.querySelector<HTMLInputElement>('input[name="href"]')!;
      input.value = './draft.md';
      await vi.waitFor(() => expect(editorShadow().activeElement).toBe(input));
      window.dispatchEvent(new Event('scroll'));
      window.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => expect(form.style.top).toBe('8px'));
      expect(form.hidden).toBe(false);
      expect(form.style.width).toBe('344px');
      expect(input.value).toBe('./draft.md');
      expect(editorShadow().activeElement).toBe(input);
      expect(instance.getMarkdown()).toBe('[Link](https://example.com)');
      form.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      expect(form.hidden).toBe(true);
      expect(instance.getMarkdown()).toBe('[Link](https://example.com)');
    } finally {
      width.mockRestore();
      height.mockRestore();
    }
  });

  it('sanitizes configured fenced renderer strings on creation and hot updates', async () => {
    const instance = await create('```business-chart\nfirst\n```', {
      renderers: {
        'business-chart': ({ source }: { source: string }) =>
          `<img src="image.png" onerror="alert(1)"><script>alert(1)</script><p>${source}</p>`,
      },
    });
    for (const source of ['first', 'second']) {
      if (source === 'second') instance.setMarkdown('```business-chart\nsecond\n```');
      await vi.waitFor(() =>
        expect(editorShadow().querySelector('.cherry-embed__preview p')?.textContent).toBe(source),
      );
      expect(editorShadow().querySelector('.cherry-embed__preview img')?.hasAttribute('onerror')).toBe(false);
      expect(editorShadow().querySelector('.cherry-embed__preview script')).toBeNull();
    }
  });

  it('uses Cherry native preview structure without duplicating its layout styles', async () => {
    await create('# Native preview');
    const surface = editorShadow().querySelector<HTMLElement>('.cherry.cherry-milkdown');
    const editor = surface?.querySelector<HTMLElement>('.ProseMirror.cherry-previewer.cherry-markdown');
    expect(editor).not.toBeNull();
    expect(editor?.style.padding).toBe('');
    expect(editor?.style.backgroundColor).toBe('');
  });

  it('isolates synchronous renderer failures and clears the error after a valid update', async () => {
    const onError = vi.fn();
    const renderer = vi.fn(({ source }: { source: string }) => {
      if (source.includes('invalid')) throw new Error('Invalid chart');
      return '<div data-chart="valid">Valid chart</div>';
    });
    const instance = await create('```echarts\ninvalid\n```', { renderers: { echarts: renderer }, onError });
    await vi.waitFor(() => expect(onError).toHaveBeenCalled());
    instance.setMarkdown('```echarts\nvalid\n```');
    await vi.waitFor(() => expect(editorShadow().querySelector('[data-chart="valid"]')).not.toBeNull());
    expect(editorShadow().querySelector('[data-render-error]')).toBeNull();
  });

  it('prevents a late diagram renderer from overwriting a newer chart', async () => {
    let completeOld: (() => void) | undefined;
    const cleanup = vi.fn();
    const renderer = vi.fn(({ source, container }: { source: string; container: HTMLElement }) => {
      if (source.includes('old')) {
        return new Promise<() => void>((resolve) => {
          completeOld = () => {
            container.textContent = 'Old chart';
            resolve(cleanup);
          };
        });
      }
      container.textContent = 'New chart';
      return undefined;
    });
    const instance = await create('```echarts\nold\n```', { renderers: { echarts: renderer } });
    await vi.waitFor(() => expect(completeOld).toBeDefined());
    instance.setMarkdown('```echarts\nnew\n```');
    await vi.waitFor(() =>
      expect(editorShadow().querySelector('.cherry-embed__preview')?.textContent).toBe('New chart'),
    );
    completeOld?.();
    await vi.waitFor(() => expect(cleanup).toHaveBeenCalledTimes(1));
    expect(editorShadow().querySelector('.cherry-embed__preview')?.textContent).toBe('New chart');
  });

  it('aborts replaced and destroyed renderer revisions', async () => {
    const signals: AbortSignal[] = [];
    const renderer = vi.fn(({ signal }: { signal?: AbortSignal }) => {
      signals.push(signal!);
      return () => undefined;
    });
    const instance = await create('```echarts\nold\n```', { renderers: { echarts: renderer } });
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    expect(signals[0]?.aborted).toBe(false);

    instance.setMarkdown('```echarts\nnew\n```');
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    await instance.destroy();
    expect(signals[1]?.aborted).toBe(true);
  });

  it('hot edits a configured custom fenced renderer and preserves its markdown', async () => {
    const renderer = vi.fn(({ source, container }: { source: string; container: HTMLElement }) => {
      container.textContent = `Custom: ${source.trim()}`;
    });
    const instance = await create('```custom-chart\nold\n```', {
      debounce: 0,
      renderers: { 'custom-chart': renderer },
    });
    await vi.waitFor(() =>
      expect(editorShadow().querySelector('.cherry-embed__preview')?.textContent).toBe('Custom: old'),
    );

    editorShadow().querySelector<HTMLButtonElement>('[aria-label="在节点内编辑源码"]')?.click();
    const source = editorShadow().querySelector<HTMLElement>('.cherry-embed__source code')!;
    source.textContent = 'new';
    source.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'new' }));

    await vi.waitFor(() =>
      expect(editorShadow().querySelector('.cherry-embed__preview')?.textContent).toBe('Custom: new'),
    );
    expect(renderer).toHaveBeenLastCalledWith(expect.objectContaining({ syntax: 'custom-chart', source: 'new' }));
    expect(instance.getMarkdown()).toBe('```custom-chart\nnew\n```');
  });

  it('keeps the previous diagram visible until an asynchronous redraw succeeds', async () => {
    let complete: ((value: string) => void) | undefined;
    const renderer = ({ source }: { source: string }) =>
      source.includes('old')
        ? '<span>Old chart</span>'
        : new Promise<string>((resolve) => {
            complete = resolve;
          });
    const instance = await create('```echarts\nold\n```', { renderers: { echarts: renderer } });
    await vi.waitFor(() =>
      expect(editorShadow().querySelector('.cherry-embed__preview')?.textContent).toBe('Old chart'),
    );
    instance.setMarkdown('```echarts\nnew\n```');
    await vi.waitFor(() => expect(complete).toBeDefined());
    expect(editorShadow().querySelector('.cherry-embed > .cherry-embed__preview')?.textContent).toBe('Old chart');
    complete?.('<span>New chart</span>');
    await vi.waitFor(() =>
      expect(editorShadow().querySelector('.cherry-embed > .cherry-embed__preview')?.textContent).toBe('New chart'),
    );
    expect(
      document.querySelector('[data-cherry-milkdown]')?.shadowRoot?.querySelector('[data-render-pending]') ?? null,
    ).toBeNull();
  });

  it('preserves renderer-owned styles and avoids redrawing unchanged diagram content', async () => {
    const renderer = vi.fn(({ container }: { container: HTMLElement }) => {
      container.style.backgroundColor = 'rgb(1, 2, 3)';
      return '<svg data-chart="styled"></svg>';
    });
    const instance = await create('```mermaid #100px\ngraph LR\n A-->B\n```', { renderers: { mermaid: renderer } });
    await vi.waitFor(() => expect(editorShadow().querySelector('.cherry-embed [data-chart="styled"]')).not.toBeNull());
    const preview = editorShadow().querySelector<HTMLElement>('.cherry-embed > .cherry-embed__preview')!;
    expect(preview.style.backgroundColor).toBe('rgb(1, 2, 3)');
    instance.setMarkdown('```mermaid #200px\ngraph LR\n A-->B\n```');
    await Promise.resolve();
    expect(renderer).toHaveBeenCalledTimes(1);
    expect(editorShadow().querySelector<HTMLElement>('.cherry-embed')?.style.width).toBe('200px');
    expect(editorShadow().querySelector('.cherry-embed > .cherry-embed__preview')).toBe(preview);
  });

  it('keeps a failed table chart local and clears its status when repaired', async () => {
    const renderer = vi.fn(({ source }: { source: string }) => {
      if (source.includes('Broken')) throw new Error('Invalid table chart');
      return '<span data-chart="repaired">Repaired</span>';
    });
    const value = '| :line:{} | A |\n| --- | --- |\n| Broken | 1 |';
    const instance = await create(value, { renderers: { tableChart: renderer } });
    await vi.waitFor(() => expect(editorShadow().querySelector('.cherry-table-chart [role="alert"]')).not.toBeNull());
    instance.setMarkdown(value.replace('Broken', 'Repaired'));
    await vi.waitFor(() => expect(editorShadow().querySelector('[data-chart="repaired"]')).not.toBeNull());
    expect(editorShadow().querySelector('[role="alert"], [data-render-error]')).toBeNull();
  });

  it('recognizes table chart options containing an external URL', async () => {
    const renderer = vi.fn(() => '<span data-map-chart="true">Map</span>');
    await create(
      '| :map:{"title":"China","mapDataSource":"https://maps.example/china.json"} | Value |\n' +
        '| --- | --- |\n' +
        '| 北京 | 100 |',
      { renderers: { tableChart: renderer } },
    );
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(1));
    expect(renderer).toHaveBeenCalledWith(expect.objectContaining({ syntax: 'map' }));
  });

  it('synchronizes table chart source immediately while coalescing expensive redraws', async () => {
    const renderer = vi.fn(() => '<span data-chart="coalesced">Chart</span>');
    const value = '| :line:{"title":"Before"} | A |\n| --- | --- |\n| Row | 1 |';
    const instance = await create(value, { renderers: { tableChart: renderer }, debounce: 20 });
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(1));
    let current = 'Before';
    for (const title of ['One', 'Two', 'Final']) {
      replaceText(instance, current, title);
      current = title;
    }
    await vi.waitFor(() => expect(instance.getMarkdown()).toContain('Final'));
    expect(renderer).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
  });

  it('routes table cell edits through Milkdown history', async () => {
    const value = '| :line:{"title":"Before"} | A |\n| --- | --- |\n| Row | 1 |';
    const instance = await create(value, { renderers: { tableChart: () => '<span>Chart</span>' }, debounce: 0 });
    const view = replaceText(instance, 'Before', 'After');
    expect(instance.getMarkdown()).toContain('After');

    undo(view.state, view.dispatch);
    await vi.waitFor(() => expect(instance.getMarkdown()).toContain('Before'));

    redo(view.state, view.dispatch);
    await vi.waitFor(() => expect(instance.getMarkdown()).toContain('After'));
  });

  it('keeps the native table mounted while chart data redraws', async () => {
    const renderer = vi.fn(() => '<span>Chart</span>');
    const value = '| :line:{"title":"Before"} | A |\n| --- | --- |\n| Row | 1 |';
    const instance = await create(value, { renderers: { tableChart: renderer }, debounce: 10 });
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(1));
    const table = editorShadow().querySelector('.milkdown-table-block');
    replaceText(instance, 'Before', '输入中');
    expect(instance.getMarkdown()).toContain('输入中');
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
    expect(editorShadow().querySelector('.milkdown-table-block')).toBe(table);
  });

  it('keeps the last valid chart through an incomplete descriptor without remounting its widget', async () => {
    const renderer = vi.fn(() => '<svg data-chart="draft"></svg>');
    const descriptor = ':line:{"title":"Before"}';
    const value = `| ${descriptor} | A |\n| --- | --- |\n| Row | 1 |`;
    const instance = await create(value, { renderers: { tableChart: renderer }, debounce: 0 });
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(1));
    const widget = editorShadow().querySelector('[data-cherry-milkdown-table-chart-widget]');
    replaceText(instance, descriptor, ':bar:{');
    expect(instance.getMarkdown()).toContain(':bar:{');
    expect(editorShadow().querySelector('[data-cherry-milkdown-table-chart-widget]')).toBe(widget);

    replaceText(instance, ':bar:{', ':bar:{"title":"After"}');
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
    expect(editorShadow().querySelector('[data-cherry-milkdown-table-chart-widget]')).toBe(widget);
    expect(renderer).toHaveBeenLastCalledWith(
      expect.objectContaining({ syntax: 'bar', source: expect.stringContaining('After') }),
    );
  });

  it('does not mistake an ordinary non-history edit for an authoritative external write', async () => {
    const descriptor = ':line:{"title":"Before"}';
    const value = `| ${descriptor} | A |\n| --- | --- |\n| Row | 1 |`;
    const instance = await create(value, { renderers: { tableChart: () => '<svg></svg>' }, debounce: 0 });
    await vi.waitFor(() => expect(editorShadow().querySelector('.cherry-table-chart svg')).not.toBeNull());
    const view = replaceText(instance, descriptor, ':bar:{');
    const widget = editorShadow().querySelector('.cherry-table-chart');
    view.dispatch(view.state.tr.insertText('"title":').setMeta('addToHistory', false));
    expect(editorShadow().querySelector('.cherry-table-chart')).toBe(widget);
  });

  it.each(['selection', 'blur', 'external', 'delete'])(
    'releases an incomplete chart descriptor on %s instead of keeping a stale preview',
    async (boundary) => {
      const cleanup = vi.fn();
      const renderer = ({ container }: { container: HTMLElement }) => {
        container.innerHTML = '<svg></svg>';
        return cleanup;
      };
      const descriptor = ':line:{"title":"Before"}';
      const value = `| ${descriptor} | A |\n| --- | --- |\n| Row | 1 |`;
      const instance = await create(value, { renderers: { tableChart: renderer }, debounce: 0 });
      await vi.waitFor(() => expect(editorShadow().querySelector('.cherry-table-chart svg')).not.toBeNull());
      const view = replaceText(instance, descriptor, ':bar:{');
      expect(editorShadow().querySelector('.cherry-table-chart svg')).not.toBeNull();

      if (boundary === 'selection') {
        view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
      } else if (boundary === 'blur') {
        view.dom.dispatchEvent(new FocusEvent('blur'));
      } else if (boundary === 'external') {
        instance.setMarkdown(value.replace(descriptor, 'Series'));
        expect(instance.getMarkdown()).toContain('Series');
      } else {
        view.dispatch(view.state.tr.delete(0, view.state.doc.firstChild!.nodeSize));
      }

      await vi.waitFor(() => expect(editorShadow().querySelector('.cherry-table-chart')).toBeNull());
      expect(cleanup).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps an external table chart revision authoritative', async () => {
    const renderer = vi.fn(() => '<span>Chart</span>');
    const value = '| :line:{"title":"Before"} | A |\n| --- | --- |\n| Row | 1 |';
    const external = value.replace('Before', 'External');
    const instance = await create(value, { renderers: { tableChart: renderer }, debounce: 0 });
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(1));
    replaceText(instance, 'Before', 'Local');
    instance.setMarkdown(external);

    expect(instance.getMarkdown()).toContain('External');
    expect(instance.getMarkdown()).not.toContain('Local');
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    expect(view.state.doc.textContent).toContain('External');
    expect(editorShadow().querySelectorAll('[data-cherry-milkdown-table-chart-widget]')).toHaveLength(1);
    await vi.waitFor(() =>
      expect(renderer).toHaveBeenLastCalledWith(
        expect.objectContaining({ source: expect.stringContaining('External') }),
      ),
    );
  });

  it('rejects executable chart code before importing or mounting ECharts', async () => {
    const container = document.createElement('div');
    await expect(
      echarts({
        container,
        source: '({ title: (() => { throw new Error("executed") })() })',
        syntax: 'echarts',
        signal: new window.AbortController().signal,
        onError: vi.fn(),
      }),
    ).rejects.toThrow();
    expect(container.childElementCount).toBe(0);
  });

  it('cleans late renderer results after node removal', async () => {
    let finish: ((cleanup: () => void) => void) | undefined;
    const cleanup = vi.fn();
    const renderer = vi.fn(
      () =>
        new Promise<() => void>((resolve) => {
          finish = resolve;
        }),
    );
    const instance = await create('| :line:{} | A |\n| --- | --- |\n| Row | 1 |', {
      renderers: { tableChart: renderer },
    });
    await vi.waitFor(() => expect(renderer).toHaveBeenCalled());
    instance.setMarkdown('Removed');
    finish?.(cleanup);
    await vi.waitFor(() => expect(cleanup).toHaveBeenCalledTimes(1));
  });

  it('does not format code or atomic selections but permits ordinary text', async () => {
    const instance = await create('Text\n\n```js\ncode\n```');
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
    expect(supportsTextFormatting(view.state)).toBe(true);
    const codeStart = view.state.doc.firstChild!.nodeSize;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, codeStart + 1, codeStart + 3)));
    expect(supportsTextFormatting(view.state)).toBe(false);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, codeStart)));
    expect(supportsTextFormatting(view.state)).toBe(false);
  });

  it('allows formatting selections containing invisible link target metadata', async () => {
    const instance = await create('[**Link**](https://example.com){target=_blank}');
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    view.dispatch(
      view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, view.state.doc.firstChild!.nodeSize - 1)),
    );
    expect(supportsTextFormatting(view.state)).toBe(true);
  });

  it('keeps readonly editors presentation-only', async () => {
    const value = '[Link](https://example.com)\n\n- [ ] Task\n\nMovable';
    const instance = await create(value, { readonly: true });
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    expect(view.editable).toBe(false);
    expect(editorShadow().querySelector('.cherry-milkdown-text-bubble')).toBeNull();
    expect(editorShadow().querySelector('.cherry-milkdown-link-bubble')).toBeNull();
    expect(editorShadow().querySelector('.cherry-milkdown-image-controls')).toBeNull();
    expect(editorShadow().querySelector('[data-cherry-block-drag-handle]')).toBeNull();
    const checkbox = editorShadow().querySelector<HTMLElement>('[data-cherry-task-checkbox]')!;
    checkbox.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    expect(instance.getMarkdown()).toBe(value);
  });

  it('switches Cherry theme scopes without changing document state', async () => {
    const instance = await create('# Theme', { theme: 'dark' });
    const surface = editorShadow().querySelector<HTMLElement>('.cherry.cherry-milkdown');
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    expect(surface?.classList.contains('theme__dark')).toBe(true);
    expect(view.dom.classList.contains('theme__dark')).toBe(true);

    instance.setTheme('red');

    expect(surface?.classList.contains('theme__dark')).toBe(false);
    expect(surface?.classList.contains('theme__red')).toBe(true);
    expect(view.dom.classList.contains('theme__red')).toBe(true);
    expect(instance.getMarkdown()).toBe('# Theme');

    expect(() => instance.setTheme('unknown' as 'default')).toThrow('theme');
    expect(surface?.classList.contains('theme__red')).toBe(true);
  });

  it('retries failed uploads and saves a URL without changing image layout', async () => {
    const value = '![dog#120px#border](dog.png)';
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce('javascript:alert(1)')
      .mockResolvedValueOnce('uploaded.png');
    const instance = await create(value, { fileUpload: upload });
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let imagePosition = -1;
    view.state.doc.descendants((node, position) => {
      if (node.type.name === 'image') imagePosition = position;
    });
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, imagePosition)));
    editorShadow().querySelector<HTMLButtonElement>('[aria-label="编辑图片"]')!.click();
    const form = editorShadow().querySelector<HTMLFormElement>('.cherry-milkdown-image-source')!;
    const input = form.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['image'], 'dog.png')] });
    for (let attempt = 0; attempt < 3; attempt++) {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await vi.waitFor(() => expect(form.textContent).toContain(attempt < 2 ? '图片上传失败' : '图片上传完成'));
      expect(instance.getMarkdown()).toBe(value);
      expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    }
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(instance.getMarkdown()).toBe('![dog#120px#border](uploaded.png)');
    expect(undo(view.state, view.dispatch)).toBe(true);
    expect(instance.getMarkdown()).toBe(value);
  });

  it.each([
    ['x \\#B', false, 'x \\#B#B'],
    ['x \\\\#B', true, 'x \\\\ '],
    ['x \\#left #B', true, 'x \\#left'],
    ['x `#B`', false, 'x `#B`#B'],
    ['x \\`#B`', true, 'x \\``'],
    ['x #B#Blue', true, 'x #Blue'],
    ['**dog** \\#B', false, '**dog** \\#B#B'],
    ['dog &#35;B', false, 'dog &#35;B#B'],
    ['**dog**#B', true, '**dog**'],
  ] as const)('keeps escaped alt text and button state in sync for %s', async (alt, active, expected) => {
    const instance = await create(`![${alt}](dog.png)`);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 1)));
    const button = editorShadow().querySelector<HTMLButtonElement>('[data-image-action="border"]')!;
    const image = editorShadow().querySelector('img.ProseMirror-selectednode')!;
    expect(image.classList.contains('cherry-img-deco-border')).toBe(active);
    expect(button.getAttribute('aria-pressed')).toBe(String(active));
    button.click();
    expect(instance.getMarkdown().trimEnd()).toBe(`![${expected}](dog.png)`);
  });

  it('leaves Escape outside the image editor to the host page', async () => {
    const instance = await create('![dog](dog.png)');
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 1)));
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
  });

  it.each(['cancel', 'replace'])('aborts an in-flight image upload on %s', async (action) => {
    let uploadSignal: AbortSignal | undefined;
    let completeUpload: ((url: string) => void) | undefined;
    const instance = await create('![dog](dog.png)', {
      fileUpload: async (_file: File, { signal }: { signal: AbortSignal }) => {
        uploadSignal = signal;
        return new Promise<string>((resolve) => {
          completeUpload = resolve;
        });
      },
    });
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let imagePosition = -1;
    view.state.doc.descendants((node, position) => {
      if (node.type.name === 'image') imagePosition = position;
    });
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, imagePosition)));
    editorShadow().querySelector<HTMLButtonElement>('[aria-label="编辑图片"]')?.click();
    const input = editorShadow().querySelector<HTMLInputElement>('.cherry-milkdown-image-source input[type="file"]');
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['image'], 'dog.png')] });
    input?.dispatchEvent(new Event('change', { bubbles: true }));

    expect(uploadSignal?.aborted).toBe(false);
    if (action === 'replace') {
      const tr = view.state.tr.setNodeMarkup(imagePosition, undefined, {
        src: 'cat.png',
        alt: 'cat',
      });
      view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, imagePosition)));
    } else {
      editorShadow()
        .querySelector<HTMLButtonElement>('.cherry-milkdown-image-source__actions button[type="button"]')
        ?.click();
    }
    expect(editorShadow().querySelector<HTMLFormElement>('.cherry-milkdown-image-source')!.hidden).toBe(true);
    expect(uploadSignal?.aborted).toBe(true);
    completeUpload?.('late.png');
    await Promise.resolve();
    expect(instance.getMarkdown()).toBe(action === 'replace' ? '![cat](cat.png)' : '![dog](dog.png)');
  });

  it('repeated creation and destruction removes owned DOM', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    for (let index = 0; index < 10; index++) {
      const instance = await cherryMilkdown({ el: container, value: 'Text' });
      instance.setMarkdown('Changed');
      await instance.destroy();
      expect(container.childElementCount).toBe(0);
    }
  });
});
