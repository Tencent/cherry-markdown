import { editorViewCtx } from '@milkdown/kit/core';
import { NodeSelection, TextSelection } from '@milkdown/kit/prose/state';
import { DOMParser, DOMSerializer } from '@milkdown/kit/prose/model';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CherryVisualRenderer } from '../src/types';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import {
  editorShadow,
  createTestEditor as cherryMilkdown,
  type TestCherryMilkdownInstance as CherryMilkdownInstance,
} from './helpers/create-editor';

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async () => ({ svg: '<svg data-rendered-mermaid="true"></svg>' })),
  },
}));

vi.mock('mathlive', () => ({}));

const instances: CherryMilkdownInstance[] = [];
const fullManual = readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8');

beforeAll(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverMock);
});

afterEach(async () => {
  await Promise.all(instances.splice(0).map((instance) => instance.destroy()));
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function root() {
  const element = document.createElement('div');
  document.body.append(element);
  return element;
}

function selectNode(instance: CherryMilkdownInstance, typeName: string) {
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  let target = -1;
  view.state.doc.descendants((node, position) => {
    if (target < 0 && node.type.name === typeName) target = position;
  });
  if (target >= 0) view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, target)));
  return view;
}

function replaceText(instance: CherryMilkdownInstance, before: string, after: string) {
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  let from = -1;
  view.state.doc.descendants((node, position) => {
    const offset = node.isText ? (node.text?.indexOf(before) ?? -1) : -1;
    if (from < 0 && offset >= 0) from = position + offset;
  });
  if (from < 0) throw new Error(`Missing document text: ${before}`);
  view.dispatch(view.state.tr.insertText(after, from, from + before.length));
  return view;
}

describe('cherryMilkdown WYSIWYG', () => {
  it('does not emit an old draft after a silent API update', async () => {
    const onChange = vi.fn();
    const instance = await cherryMilkdown({ el: root(), value: 'Before', debounce: 10, onChange });
    instances.push(instance);
    instance.setMarkdown('Pending');
    instance.setMarkdown('Latest', { emit: false });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(onChange).not.toHaveBeenCalled();
    expect(instance.getMarkdown()).toBe('Latest');
  });

  it('keeps sibling DOM and isolated instances intact during destruction', async () => {
    const container = root();
    const sibling = document.createElement('span');
    sibling.textContent = 'Consumer-owned';
    container.append(sibling);
    const first = await cherryMilkdown({ el: container, value: 'One' });
    const second = await cherryMilkdown({ el: root(), value: 'Two' });
    instances.push(first, second);
    await first.destroy();
    await first.destroy();
    expect(container.textContent).toBe('Consumer-owned');
    expect(second.getMarkdown()).toBe('Two');
    second.setMarkdown('Independent');
    expect(second.getMarkdown()).toBe('Independent');
  });
  it('keeps 50 rapid inline-code edits monotonic while public notifications stay debounced', async () => {
    const element = root();
    const onChange = vi.fn();
    const instance = await cherryMilkdown({
      el: element,
      value: 'Use `x` here.',
      debounce: 1000,
      onChange,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let position = -1;
    view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'x') position = pos + 1;
    });

    for (let index = 0; index < 50; index += 1) {
      view.dispatch(view.state.tr.insertText(String(index % 10), position + index));
      await Promise.resolve();
      expect(instance.getMarkdown()).toContain(`\`x${Array.from({ length: index + 1 }, (_, i) => i % 10).join('')}\``);
    }

    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders a single editable content surface with no raw cards or preview pane', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '# Hello\n\n[[toc]]\n\nText !!red color!!, ==highlight== and $E=mc^2$.',
    });
    instances.push(instance);

    expect(editorShadow(element).querySelector('h1')?.textContent).toBe('Hello');
    expect(editorShadow(element).querySelector('.toc')).not.toBeNull();
    expect(editorShadow(element).querySelector('.cherry-wysiwyg-color')?.textContent).toBe('color');
    expect(editorShadow(element).querySelector('.cherry-wysiwyg-highlight')?.textContent).toBe('highlight');
    expect(editorShadow(element).querySelector('math-field')).not.toBeNull();
    expect(editorShadow(element).querySelector('[data-cherry-raw]')).toBeNull();
    expect(editorShadow(element).querySelector('.cherry-editor, .cm-editor')).toBeNull();
    expect(editorShadow(element).querySelectorAll('.ProseMirror')).toHaveLength(1);
  });

  it('keeps native controls limited to compound labels', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: [
        '---',
        'title: Cherry',
        '---',
        '',
        ':::warning Notice',
        'Body',
        ':::',
        '',
        '[ref]: https://example.com',
        '',
        '```mermaid',
        'graph TD; A-->B;',
        '```',
      ].join('\n'),
    });
    instances.push(instance);

    expect(editorShadow(element).querySelectorAll('input')).not.toHaveLength(0);
    expect(editorShadow(element).querySelector('.ProseMirror select, .ProseMirror textarea')).toBeNull();
    expect(editorShadow(element).querySelector('.cherry-milkdown-node-controls')).toBeNull();
    expect(editorShadow(element).querySelectorAll('[contenteditable="true"]')).not.toHaveLength(0);
  });

  it('keeps Cherry visual syntax reversible through Markdown serialization', async () => {
    const element = root();
    const value = [
      '[[toc]]',
      '',
      'Text !!#f00 red!!, !!!#fff bg!!!, !18 size!, ^^sub^^, ^sup^, {字|zi}, /under/, ==mark==.',
    ].join('\n');
    const instance = await cherryMilkdown({ el: element, value });
    instances.push(instance);
    const markdown = instance.getMarkdown();

    for (const syntax of ['[[toc]]', '!!#f00 red!!', '!!!#fff bg!!!', '!18 size!', '^^sub^^', '^sup^']) {
      expect(markdown).toContain(syntax);
    }
    expect(markdown).toContain('{字|zi}');
    expect(markdown).toContain('/under/');
    expect(markdown).toContain('==mark==');
  });

  it('keeps Cherry link attributes out of the visible text and round-trips them', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '[Cherry](https://example.com){target=\\_blank}',
    });
    instances.push(instance);

    const link = editorShadow(element).querySelector<HTMLAnchorElement>('.ProseMirror a');
    expect(editorShadow(element).querySelector('.ProseMirror')?.textContent).toBe('Cherry');
    expect(link?.target).toBe('');
    const paragraphHtml = link?.parentElement?.innerHTML;
    link?.addEventListener('click', (event) => event.preventDefault());
    link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(link?.target).toBe('');
    expect(link?.rel).toBe('');
    expect(link?.parentElement?.innerHTML).toBe(paragraphHtml);

    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(open).toHaveBeenCalledWith('https://example.com/', '_blank', 'noopener');
    expect(instance.getMarkdown()).toContain('{target=\\_blank}');
  });

  it('edits Cherry typography directly while preserving its Markdown mark', async () => {
    const element = root();
    const instance = await cherryMilkdown({ el: element, value: 'Text !!red color!!.' });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let colorTextPosition = 0;
    view.state.doc.descendants((node, position) => {
      if (node.isText && node.text === 'color') colorTextPosition = position;
    });

    view.dispatch(view.state.tr.insertText(' vivid', colorTextPosition + 2));

    expect(editorShadow(element).querySelector('.cherry-wysiwyg-color')?.textContent).toBe('co vividlor');
    expect(instance.getMarkdown()).toContain('!!red co vividlor!!');
  });

  it('preserves parameterized Cherry marks when parsing editor DOM', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '!!#f00 red!! !20 large! {字|zi}',
    });
    instances.push(instance);

    const color = editorShadow(element).querySelector('.cherry-wysiwyg-color');
    const size = editorShadow(element).querySelector('.cherry-wysiwyg-size');
    const ruby = editorShadow(element).querySelector('.cherry-wysiwyg-ruby');
    expect(color?.getAttribute('data-cherry-color')).toBe('#f00');
    expect(size?.getAttribute('data-cherry-size')).toBe('20');
    expect(ruby?.getAttribute('data-cherry-annotation')).toBe('zi');
  });

  it('renders and round-trips nested foreground and background colors', async () => {
    const element = root();
    const value = '[!!#ffffff !!!#000000 black on white!!!!!](https://example.com)';
    const instance = await cherryMilkdown({ el: element, value });
    instances.push(instance);

    const foreground = editorShadow(element).querySelector<HTMLElement>('.cherry-wysiwyg-color');
    const background = editorShadow(element).querySelector<HTMLElement>('.cherry-wysiwyg-bg');
    expect(foreground?.textContent).toBe('black on white');
    expect(background?.textContent).toBe('black on white');
    expect(foreground?.style.color).toBe('rgb(255, 255, 255)');
    expect(background?.style.backgroundColor).toBe('rgb(0, 0, 0)');
    expect(instance.getMarkdown()).toContain('!!#ffffff !!!#000000 black on white!!!!!');
  });

  it('uses native editable GFM table nodes', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '| Name | Value |\n| --- | --- |\n| Milkdown | WYSIWYG |',
    });
    instances.push(instance);
    expect(editorShadow(element).querySelector('.ProseMirror table')).not.toBeNull();
    expect(editorShadow(element).querySelectorAll('.ProseMirror td')).toHaveLength(2);
    expect(editorShadow(element).querySelector('.ProseMirror table')?.closest('[data-cherry-visual]')).toBeNull();
  });

  it('uses Cherry icon-font task markers instead of Unicode checkbox glyphs', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '- [ ] todo\n- [x] done',
    });
    instances.push(instance);

    const items = [...editorShadow(element).querySelectorAll<HTMLLIElement>('li[data-item-type="task"]')];
    expect(items).toHaveLength(2);
    expect(items.every((item) => item.classList.contains('cherry-list-item'))).toBe(true);
    expect(items.every((item) => item.classList.contains('check-list-item'))).toBe(true);
    expect(items.map((item) => item.querySelector('.ch-icon')?.className)).toEqual([
      expect.stringContaining('ch-icon-square'),
      expect.stringContaining('ch-icon-check'),
    ]);
  });

  it('keeps task pointer handling isolated across multiple preview editors', async () => {
    const firstRoot = root();
    const secondRoot = root();
    const first = await cherryMilkdown({ el: firstRoot, value: '- [ ] first', debounce: 0 });
    const second = await cherryMilkdown({ el: secondRoot, value: '- [ ] second', debounce: 0 });
    instances.push(first, second);
    editorShadow(firstRoot)
      .querySelector<HTMLElement>('[data-cherry-task-checkbox]')
      ?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    await vi.waitFor(() => expect(first.getMarkdown()).toContain('- [x] first'));
    expect(second.getMarkdown()).toContain('- [ ] second');
  });

  it('renders a table chart from the native editable table and cleans rendered resources', async () => {
    const element = root();
    const value = ['| :line:{"title":"Trend"} | Jan | Feb |', '| --- | ---: | ---: |', '| Sales | 1 | 2 |'].join('\n');
    const cleanup = vi.fn();
    const renderer = vi.fn(({ container }: { container: HTMLElement }) => {
      container.innerHTML = '<svg data-table-chart="true"></svg>';
      return cleanup;
    });
    const instance = await cherryMilkdown({ el: element, value, renderers: { tableChart: renderer }, debounce: 0 });
    instances.push(instance);

    expect(instance.getMarkdown().trim()).toBe(value);
    await vi.waitFor(() => expect(editorShadow(element).querySelector('[data-table-chart]')).not.toBeNull());
    expect(editorShadow(element).querySelector('.milkdown-table-block')).not.toBeNull();
    replaceText(instance, 'Trend', 'Updated');
    replaceText(instance, 'Sales', 'Revenue');

    expect(instance.getMarkdown()).toContain('"title":"Updated"');
    expect(instance.getMarkdown()).toContain('Revenue');
    await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
    await instance.destroy();
    instances.splice(instances.indexOf(instance), 1);
    expect(cleanup).toHaveBeenCalled();
  });

  it('does not insert a synthetic paragraph between a table chart and the following Cherry block', async () => {
    const element = root();
    const value = [
      '| :line:{"title":"Trend"} | Jan | Feb |',
      '| --- | ---: | ---: |',
      '| Sales | 1 | 2 |',
      '',
      ':::warning Notice',
      'Panel body.',
      ':::',
    ].join('\n');
    const instance = await cherryMilkdown({
      el: element,
      value,
      renderers: { tableChart: () => '<svg data-table-chart="true"></svg>' },
    });
    instances.push(instance);

    const chart = editorShadow(element).querySelector('.cherry-table-chart');
    expect(chart).not.toBeNull();
    expect(chart?.nextElementSibling?.classList.contains('milkdown-table-block')).toBe(true);
    expect(chart?.nextElementSibling?.nextElementSibling?.classList.contains('cherry-panel')).toBe(true);
    expect(editorShadow(element).querySelector('.milkdown-table-block + p:empty + .cherry-panel')).toBeNull();
  });

  it('does not patch Cherry-owned column DOM to mount or edit a nested table chart', async () => {
    const element = root();
    const chart = ['| :line:{"title":"Real"} | Jan | Feb |', '| --- | --- | --- |', '| Sales | 1 | 2 |'].join('\n');
    const value = ['::: 2cols', '```markdown', chart.replace('Real', 'Example'), '```', '::', chart, ':::'].join('\n');
    const renderer = vi.fn(({ container }) => {
      container.innerHTML = '<svg data-nested-table-chart="true"></svg>';
    });
    const engine = {
      makeHtml: vi.fn(
        () =>
          '<div class="cherry-panel-cols cherry-panel-cols__2cols"><pre><code>example</code></pre><div class="cherry-table-wrapper"><table><thead><tr><th>Ordinary</th></tr></thead></table></div><div class="cherry-table-wrapper" data-chart-table><table><thead><tr><th>:line:{"title":"Real"}</th></tr></thead></table></div></div>',
      ),
    };
    const instance = await cherryMilkdown({ el: element, value, engine, renderers: { tableChart: renderer } });
    instances.push(instance);

    expect(renderer).not.toHaveBeenCalled();
    expect(editorShadow(element).querySelector('[data-nested-table-chart]')).toBeNull();
    expect(editorShadow(element).querySelector('.cherry-native-table-chart__controls')).toBeNull();
    expect(editorShadow(element).querySelector<HTMLButtonElement>('[aria-label="编辑整个区块源码"]')).not.toBeNull();
  });

  it('mounts the complete Cherry manual once without an initial synchronization write', async () => {
    const element = root();
    const onChange = vi.fn();
    const instance = await cherryMilkdown({
      el: element,
      value: fullManual,
      debounce: 0,
      onChange,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let frontmatterCount = 0;
    view.state.doc.descendants((node) => {
      if (node.type.name === 'cherry_frontmatter') frontmatterCount += 1;
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(frontmatterCount).toBe(0);
    expect(onChange.mock.calls.length).toBe(0);
    expect(editorShadow(element).querySelectorAll('.milkdown-table-block')).toHaveLength(12);

    await instance.destroy();
    instances.splice(instances.indexOf(instance), 1);
  }, 15_000);

  it('updates the visual TOC when a heading is edited', async () => {
    const element = root();
    const instance = await cherryMilkdown({ el: element, value: '# Before\n\n[[toc]]' });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let headingTextPosition = 0;
    view.state.doc.descendants((node, position) => {
      if (node.isText && node.text === 'Before') headingTextPosition = position;
    });

    view.dispatch(view.state.tr.insertText('After', headingTextPosition, headingTextPosition + 'Before'.length));

    expect(editorShadow(element).querySelector('.toc')?.textContent).toContain('After');
  });

  it('shows Cherry panels and Mermaid as rendered visual nodes by default', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '::: warning\nPanel body\n:::\n\n```mermaid\ngraph TD; A-->B;\n```',
    });
    instances.push(instance);
    const nodes = editorShadow(element).querySelectorAll<HTMLElement>(
      '.cherry-compound, .cherry-embed--cherry_diagram',
    );
    expect(nodes).toHaveLength(2);
    expect(nodes[0]?.textContent).toContain('Panel body');
    expect(nodes[0]?.classList.contains('cherry-panel')).toBe(true);
    expect(nodes[0]?.querySelector('.cherry-panel--title')).not.toBeNull();
    expect(nodes[0]?.querySelector('.cherry-panel--body')).not.toBeNull();
    expect(nodes[0]?.querySelector('.cherry-compound__title')).not.toBeNull();
    expect(nodes[0]?.querySelector('select, textarea')).toBeNull();
    expect(nodes[0]?.querySelector<HTMLButtonElement>('[title="增加项目"]')?.hidden).toBe(true);
    expect(nodes[1]?.dataset.type).toBe('mermaid');
    expect(nodes[1]?.querySelector<HTMLElement>('.cherry-embed__source')?.hidden).toBe(true);
    await vi.waitFor(() => expect(nodes[1]?.querySelector('[data-rendered-mermaid]')).not.toBeNull());
  });

  it('canonicalizes Cherry panel aliases instead of treating them as raw HTML', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: ':::p Alias title\nPanel body\n:::',
    });
    instances.push(instance);

    const panel = editorShadow(element).querySelector<HTMLElement>('.cherry-compound');
    expect(panel).not.toBeNull();
    expect(panel?.classList.contains('cherry-panel__primary')).toBe(true);
    expect(panel?.querySelector('[title="在节点内编辑源码"]')).toBeNull();
    expect((panel?.querySelector('.cherry-compound__title') as HTMLInputElement | null)?.value).toBe('Alias title');
    expect(instance.getMarkdown()).toContain(':::p Alias title');
  });

  it('uses a custom renderer for other visual diagram nodes', async () => {
    const element = root();
    const renderer = vi.fn(async () => '<div data-rendered-echarts="true">Chart</div>');
    const instance = await cherryMilkdown({
      el: element,
      value: '```echarts\n{"series": []}\n```',
      renderers: { echarts: renderer },
    });
    instances.push(instance);

    await vi.waitFor(() => expect(editorShadow(element).querySelector('[data-rendered-echarts]')).not.toBeNull());
    expect(renderer).toHaveBeenCalledWith(
      expect.objectContaining({ syntax: 'echarts', source: expect.stringContaining('"series"') }),
    );
  });

  it.each([
    ['echarts', '```echarts\n{"series": []}\n```'],
    ['tableChart', '| :line: | Jan |\n| --- | --- |\n| Sales | 1 |'],
    ['tableChart', '::: cols\n| :line: | Jan |\n| --- | --- |\n| Sales | 1 |\n::\nOther\n:::'],
  ])('forwards recoverable %s errors and ignores callbacks after destroy', async (syntax, value) => {
    const element = root();
    const error = new Error('Deferred renderer error');
    const onError = vi.fn(() => {
      throw new Error('Consumer reporter failed');
    });
    let report: ((error: unknown) => void) | undefined;
    const renderer: CherryVisualRenderer = vi.fn((context) => {
      report = context.onError;
      context.container.textContent = 'Valid preview';
      return () => {};
    });
    const instance = await cherryMilkdown({ el: element, value, renderers: { [syntax]: renderer }, onError });
    instances.push(instance);
    await vi.waitFor(() => expect(report).toBeTypeOf('function'));
    expect(() => report!(error)).not.toThrow();
    expect(onError).toHaveBeenCalledExactlyOnceWith(error, 'render');
    expect(editorShadow(element).querySelector('[role="alert"]')).toBeNull();
    await instance.destroy();
    report!(error);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('edits panel content directly without opening a source editor', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '::: warning\nBefore\n:::',
      debounce: 0,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let position = -1;
    view.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'Before') position = pos;
    });
    view.dispatch(view.state.tr.insertText('After', position, position + 'Before'.length));
    expect(instance.getMarkdown()).toContain('After');
    expect(editorShadow(element).querySelector('.cherry-compound textarea')).toBeNull();
  });

  it('edits compound titles in place with native text controls', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: ':::warning Before\nBody\n:::',
    });
    instances.push(instance);
    const title = editorShadow(element).querySelector<HTMLInputElement>('.cherry-compound__title');

    expect(title?.readOnly).toBe(false);
    if (title) {
      title.value = 'After';
      title.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(instance.getMarkdown()).toContain(':::warning After');
  });

  it('selects Detail from real header mouse input while its title remains directly editable', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '+++ 更多能力\n正文\n+++',
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const detail = editorShadow(element).querySelector<HTMLElement>('[data-role="detail-item"]');
    const header = detail?.querySelector<HTMLElement>('.cherry-compound-item__header');
    const label = detail?.querySelector<HTMLElement>('.cherry-compound-item__label');
    const disclosure = detail?.querySelector<HTMLButtonElement>('.cherry-compound-item__disclosure');

    expect(detail?.dataset.open).toBe('false');
    header?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(view.state.selection).toBeInstanceOf(NodeSelection);
    expect((view.state.selection as NodeSelection).node.type.name).toBe('cherry_compound_item');

    label?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(detail?.dataset.open).toBe('false');
    if (label) {
      (label as HTMLInputElement).value = '直接编辑后的更多能力';
      label.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(instance.getMarkdown()).toContain('+++ 直接编辑后的更多能力');

    disclosure?.click();
    expect(detail?.dataset.open).toBe('true');
  });

  it('keeps ordinary fenced code directly editable with Cherry code-block chrome', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '```js\nconst value = 1;\n```',
      debounce: 0,
    });
    instances.push(instance);

    const codeBlock = editorShadow(element).querySelector<HTMLElement>('.cherry-milkdown-code-block');
    expect(codeBlock).not.toBeNull();
    expect(codeBlock?.classList.contains('cherry-milkdown-code-block')).toBe(true);
    expect(codeBlock?.closest('.cherry-embed')).toBeNull();
    expect(codeBlock?.querySelector('code')?.textContent).toBe('const value = 1;');

    const native = document.createElement('div');
    native.innerHTML = instance.engine.makeHtml('```js\nconst value = 1;\n```');
    const tokens = (root: Element) =>
      Array.from(root.querySelectorAll('.token'), (token) => [token.className, token.textContent]);
    expect(tokens(codeBlock!)).toEqual(tokens(native));

    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let codePosition = -1;
    view.state.doc.descendants((node, position) => {
      if (node.type.name === 'code_block') codePosition = position;
    });
    view.dispatch(view.state.tr.insertText('\nconst next = 2;', codePosition + 'const value = 1;'.length + 1));
    await vi.waitFor(() => expect(instance.getMarkdown()).toContain('const next = 2;'));
  });

  it.each([
    ['typescript', 'const answer: number = 42;'],
    ['json', '{"answer":42}'],
    ['python', 'print("hello")'],
    ['html', '<strong>Hello</strong>'],
    ['ts', 'const answer: number = 42;'],
    ['TS', 'const answer: number = 42;'],
    ['tsx', 'const view = <div>Hello</div>;'],
    ['py', 'print("hello")'],
    ['bash', 'tar -czvf archive.tar.gz directory'],
    ['shell', 'tar -czvf archive.tar.gz directory'],
    ['json5', '{answer: 42}'],
    ['yaml', 'answer: true'],
    ['sql', 'SELECT answer FROM results;'],
    ['php', '<?php echo true; ?>'],
    ['javascript', 'const view = html`<div>Hello</div>`;'],
    ['csharp', '/// <summary>Hello</summary>'],
    ['unknown-language', 'const fallback = 1;'],
  ])('matches Cherry token styling for %s code', async (language, code) => {
    const markdown = `\`\`\`${language}\n${code}\n\`\`\``;
    const element = root();
    const instance = await cherryMilkdown({ el: element, value: markdown });
    instances.push(instance);
    const native = document.createElement('div');
    native.innerHTML = instance.engine.makeHtml(markdown);
    const styledCharacters = (root: Element) => {
      const codeElement = root.querySelector('code');
      if (!codeElement) return [];
      const walker = document.createTreeWalker(codeElement, NodeFilter.SHOW_TEXT);
      const characters: Array<[string, string]> = [];
      let textNode: Node | null;
      while ((textNode = walker.nextNode())) {
        const classes = new Set<string>();
        for (let parent = textNode.parentElement; parent && parent !== codeElement; parent = parent.parentElement) {
          if (!parent.classList.contains('token')) continue;
          for (const name of parent.classList) if (name !== 'token') classes.add(name);
        }
        for (const character of textNode.textContent ?? '') characters.push([character, [...classes].sort().join(' ')]);
      }
      return characters;
    };
    const editable = editorShadow(element).querySelector('.cherry-milkdown-code-block');
    expect(editable).not.toBeNull();
    expect(styledCharacters(editable!)).toEqual(styledCharacters(native));
  });

  it('edits inline math in place through MathLive input events', async () => {
    const element = root();
    const instance = await cherryMilkdown({ el: element, value: 'Formula $x+1$.' });
    instances.push(instance);
    const field = editorShadow(element).querySelector<HTMLElement & { value: string }>('math-field');
    expect(field?.textContent).toBe('x+1');
    if (field) {
      field.value = '\\frac{a}{b}';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(instance.getMarkdown()).toContain('$\\frac{a}{b}$');
  });

  it('exposes Milkdown table row and column controls', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '| A | B |\n| --- | --- |\n| 1 | 2 |',
    });
    instances.push(instance);
    expect(editorShadow(element).querySelector('.milkdown-table-block')).not.toBeNull();
  });

  it('keeps frontmatter compact and edits its source in place', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '---\ntitle: Before\nowner: Cherry\n---\n\nBody',
    });
    instances.push(instance);
    expect(editorShadow(element).querySelector('.cherry-source-node--cherry_frontmatter input')).toBeNull();
    editorShadow(element)
      .querySelector<HTMLElement>('.cherry-source-node--cherry_frontmatter .cherry-source-node__header')
      ?.click();
    const source = editorShadow(element).querySelector<HTMLElement>('.cherry-source-node--cherry_frontmatter code');
    expect(source?.hidden).toBe(false);
    if (source) {
      source.textContent = source.textContent?.replace('Before', 'After') ?? '';
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(instance.getMarkdown()).toContain('title: After');
  });

  it('keeps Tabs native and source-stable while editing inside the node', async () => {
    const element = root();
    const value = ':::tabs\n:: First\nOne\n:::\n';
    const instance = await cherryMilkdown({ el: element, value });
    instances.push(instance);
    expect(instance.getMarkdown().trim()).toBe(value.trim());
    expect(editorShadow(element).querySelector('.cherry-embed--cherry_native_block .cherry-tabs')).not.toBeNull();
    editorShadow(element).querySelector<HTMLButtonElement>('.cherry-embed__controls button')?.click();
    const source = editorShadow(element).querySelector<HTMLElement>('.cherry-embed__source code');
    expect(source).not.toBeNull();
    if (source) {
      source.textContent = source.textContent?.replace('First', 'Renamed') ?? '';
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(instance.getMarkdown()).toContain(':: Renamed');
  });

  it('opens diagram source inside the selected node only when requested', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '```mermaid\ngraph TD; A-->B;\n```\n\n+++ More\nBody\n+++',
      debounce: 0,
    });
    instances.push(instance);
    selectNode(instance, 'cherry_diagram');
    const sourcePanel = editorShadow(element).querySelector<HTMLElement>('.cherry-embed__source');
    expect(sourcePanel?.hidden).toBe(true);
    const toggle = editorShadow(element).querySelector<HTMLButtonElement>('.cherry-embed__controls button');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle?.click();
    expect(sourcePanel?.hidden).toBe(false);
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle?.classList.contains('is-active')).toBe(true);
    const source = sourcePanel?.querySelector<HTMLElement>('code');
    expect(source?.textContent).toContain('A-->B');
    if (source) {
      source.textContent = 'graph TD; B-->C;';
      source.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(instance.getMarkdown()).toContain('B-->C');
    expect(sourcePanel?.hidden).toBe(false);

    const disclosure = editorShadow(element).querySelector<HTMLButtonElement>('.cherry-compound-item__disclosure');
    disclosure?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    disclosure?.click();
    expect(sourcePanel?.hidden).toBe(false);
    toggle?.click();
    expect(sourcePanel?.hidden).toBe(true);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
  });

  it('uses the sanitized Cherry engine shell for HTML and keeps source editing next to the selected node', async () => {
    const element = root();
    const makeHtml = vi.fn(
      (source: string) => `<div class="cherry-native-html" onclick="window.__bad=true">${source}</div>`,
    );
    const instance = await cherryMilkdown({
      el: element,
      value:
        '<div>\nsafe\n<script>window.__bad = true</script>\n<a href="java&#x0A;script:alert(1)">bad</a>\n<a href="https://example.com">safe link</a>\n<span style="background:url(https://tracker.example/pixel)">styled</span>\n</div>',
      engine: { makeHtml },
    });
    instances.push(instance);
    selectNode(instance, 'cherry_html_block');
    const shell = editorShadow(element).querySelector<HTMLElement>('.cherry-native-html');
    expect(makeHtml).toHaveBeenCalledWith(expect.stringContaining('<div>'));
    expect(shell).not.toBeNull();
    expect(shell?.hasAttribute('onclick')).toBe(false);
    expect(shell?.querySelector('script')).toBeNull();
    expect(editorShadow(element).querySelector('iframe')).toBeNull();
    const links = shell?.querySelectorAll('a');
    expect(links?.[0]?.hasAttribute('href')).toBe(false);
    expect(links?.[1]?.getAttribute('href')).toBe('https://example.com');
    expect(shell?.querySelector('span')?.hasAttribute('style')).toBe(false);
    editorShadow(element).querySelector<HTMLButtonElement>('.cherry-embed__controls button')?.click();
    expect(editorShadow(element).querySelector('.cherry-embed__source code')).not.toBeNull();
    expect(editorShadow(element).querySelector('.cherry-embed textarea')).toBeNull();
    expect((window as typeof window & { __bad?: boolean }).__bad).toBeUndefined();
  });

  it('keeps unknown business directives intact and edits them in the native Cherry shell', async () => {
    const element = root();
    const source = ':::business-card\nOpaque source\n:::';
    const instance = await cherryMilkdown({
      el: element,
      value: source,
      engine: { makeHtml: (value: string) => value },
    });
    instances.push(instance);
    expect(editorShadow(element).querySelector('.cherry-embed--cherry_native_block')).not.toBeNull();
    selectNode(instance, 'cherry_native_block');
    editorShadow(element).querySelector<HTMLButtonElement>('.cherry-embed__controls button')?.click();
    const editor = editorShadow(element).querySelector<HTMLElement>('.cherry-embed__source code');
    expect(editor).not.toBeNull();
    if (editor) {
      editor.textContent = ':::business-card\nUpdated source\n:::';
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    }
    await vi.waitFor(() => expect(instance.getMarkdown()).toContain('Updated source'));
  });

  it('preserves an opaque business directive while adjacent standard Markdown is edited', async () => {
    const element = root();
    const opaqueSource = ':::business-card custom=value  \n  Opaque source  \n:::';
    const instance = await cherryMilkdown({
      el: element,
      value: `# Before\n\n${opaqueSource}\n\nAfter`,
      engine: { makeHtml: (value: string) => value },
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let headingTextPosition = -1;
    let nativeSource = '';
    view.state.doc.descendants((node, position) => {
      if (node.type.name === 'heading') headingTextPosition = position + 1;
      if (node.type.name === 'cherry_native_block') nativeSource = String(node.attrs.source);
    });

    expect(nativeSource).toBe(opaqueSource);
    view.dispatch(view.state.tr.insertText('After', headingTextPosition, headingTextPosition + 'Before'.length));
    await vi.waitFor(() => expect(instance.getMarkdown()).toContain('# After'));
    expect(instance.getMarkdown()).toContain(opaqueSource);
  });

  it('updates Markdown and emits debounced changes without rendering a second pane', async () => {
    const element = root();
    const onChange = vi.fn();
    const instance = await cherryMilkdown({ el: element, debounce: 0, onChange });
    instances.push(instance);
    instance.setMarkdown('# Updated\n\n$E=mc^2$');
    await vi.waitFor(() => {
      expect(editorShadow(element).querySelector('h1')?.textContent).toBe('Updated');
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ markdown: expect.stringContaining('# Updated') }),
      );
    });
  });

  it('preserves original list markers when editing repeated text', async () => {
    const element = root();
    const instance = await cherryMilkdown({ el: element, value: '* repeated\n* repeated', debounce: 0 });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const positions: number[] = [];
    view.state.doc.descendants((node, position) => {
      if (node.isText && node.text === 'repeated') positions.push(position);
    });
    expect(positions).toHaveLength(2);
    view.dispatch(view.state.tr.insertText('changed', positions[1], positions[1] + 'repeated'.length));
    await vi.waitFor(() => expect(instance.getMarkdown()).toBe('* repeated\n* changed'));
  });

  it.each(['mermaid', 'echarts', 'business-chart'])(
    'preserves %s attributes through clipboard DOM serialization',
    async (language) => {
      const instance = await cherryMilkdown({
        el: root(),
        value: `\`\`\`${language}\nsource\n\`\`\``,
        renderers: { [language]: () => '<span>Rendered</span>' },
      });
      instances.push(instance);
      const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
      const container = document.createElement('div');
      container.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
      expect(container.firstElementChild?.getAttribute('data-diagram-type')).toBe(language);
      const reparsed = DOMParser.fromSchema(view.state.schema).parse(container);
      expect(reparsed.firstChild?.attrs).toEqual(view.state.doc.firstChild?.attrs);
    },
  );

  it.each(['edit', 'delete'])('keeps a repeated footnote body intact during a paragraph %s', async (operation) => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '[^note]: repeated\n\nText repeated.[^note]',
      debounce: 0,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    let position = -1;
    view.state.doc.descendants((node, offset) => {
      if (node.isText && node.text?.includes('Text repeated.')) position = offset + node.text.indexOf('repeated');
    });
    expect(position).toBeGreaterThan(0);
    const replacement = operation === 'edit' ? 'changed' : '';
    view.dispatch(view.state.tr.insertText(replacement, position, position + 'repeated'.length));
    expect(instance.getMarkdown()).toBe(`[^note]: repeated\n\nText ${replacement}.[^note]`);
  });

  it('preserves the active text selection across API/source Markdown synchronization', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: 'Before selected text after.',
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const paragraph = view.state.doc.firstChild;
    const start = (paragraph?.textContent.indexOf('selected text') ?? 0) + 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, start, start + 13)));

    instance.setMarkdown('Prefix.\n\nBefore selected text after.', { emit: false });

    const { selection } = view.state;
    expect(view.state.doc.textBetween(selection.from, selection.to)).toBe('selected text');
  });

  it('applies external Markdown as a minimal ProseMirror transaction', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: 'Stable paragraph.\n\nBefore.',
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const unchangedParagraph = view.state.doc.firstChild;

    instance.setMarkdown('Stable paragraph.\n\nAfter.', { emit: false });

    expect(view.state.doc.firstChild).toBe(unchangedParagraph);
    expect(view.state.doc.lastChild?.textContent).toBe('After.');
  });

  it('keeps embedded source editing disabled in readonly mode', async () => {
    const element = root();
    const instance = await cherryMilkdown({
      el: element,
      value: '```mermaid\ngraph TD; A-->B;\n```',
      readonly: true,
    });
    instances.push(instance);
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    expect(view.editable).toBe(false);
    selectNode(instance, 'cherry_diagram');
    expect(editorShadow(element).querySelector('.cherry-milkdown-toolbar')).toBeNull();
    expect(editorShadow(element).querySelector<HTMLElement>('.cherry-embed__source')?.hidden).toBe(true);
    expect(editorShadow(element).querySelector<HTMLButtonElement>('.cherry-embed__controls button')?.hidden).toBe(true);
  });

  it('focuses and destroys the editor cleanly', async () => {
    const element = root();
    const instance = await cherryMilkdown({ el: element, value: '# Cleanup' });
    instance.focus();
    expect(instance.editor.action((ctx) => ctx.get(editorViewCtx)).hasFocus()).toBe(true);
    await instance.destroy();
    expect(element.childElementCount).toBe(0);
  });

  it('rejects invalid roots', async () => {
    await expect(cherryMilkdown({ el: null as unknown as HTMLElement })).rejects.toThrow(TypeError);
  });
});
