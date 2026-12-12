import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { editorViewCtx, parserCtx } from '@milkdown/kit/core';
import { redo, undo } from '@milkdown/kit/prose/history';
import { afterEach, expect, it } from 'vite-plus/test';
import { createTestEditor, editorShadow } from './helpers/create-editor';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];

it('does not reparse an already parsed external value when definitions disappear', async () => {
  const { instance, view } = await fixture('[Audit][ref]\n\n[ref]: /before');
  let parses = 0;
  instance.editor.action((ctx) =>
    ctx.update(parserCtx, (parse) => (value) => {
      parses += 1;
      return parse(value);
    }),
  );
  instance.setMarkdown('Before [**Link**](https://example.com){target=_blank} after.');
  expect(parses).toBe(1);
  expect(view.state.doc.firstChild?.child(2).type.name).toBe('cherry_link_target');
});

it('removing a definition preserves formatted link metadata and restores references on undo', async () => {
  const value = '[**Link**](https://example.com){target=_blank}\n\n[Audit][ref]\n\n[ref]: /before';
  const { instance, view, shadow } = await fixture(value);
  let from = -1;
  let size = 0;
  view.state.doc.forEach((node, position) => {
    if (node.type.name === 'cherry_comment_definition') {
      from = position;
      size = node.nodeSize;
    }
  });
  expect(from).toBeGreaterThan(0);
  view.dispatch(view.state.tr.delete(from, from + size));
  expect(shadow.querySelector('.cherry-link-target')?.getAttribute('data-target')).toBe('_blank');
  expect(instance.getMarkdown()).toContain('[**Link**](https://example.com){target=_blank}');
  expect(undo(view.state, view.dispatch)).toBe(true);
  expect(instance.getMarkdown().trimEnd()).toBe(value);
});

afterEach(async () => {
  for (const instance of instances.splice(0)) await instance.destroy();
  document.body.replaceChildren();
});

async function fixture(value: string) {
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const replace = (before: string, after: string) => {
    let position = -1;
    view.state.doc.descendants((node, from) => {
      if (position < 0 && node.isText && node.text === before) position = from;
    });
    expect(position).toBeGreaterThan(0);
    view.dispatch(view.state.tr.insertText(after, position, position + before.length));
    instance.getMarkdown();
  };
  const settle = async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  };
  return { instance, view, shadow: editorShadow(), replace, settle };
}

it('keeps TOC DOM during body edits and refreshes renamed duplicate headings', async () => {
  const value = '[[toc]]\n\n# Same\n\n# Same\n\nBody';
  const { instance, shadow, replace, settle } = await fixture(value);
  await settle();
  const toc = shadow.querySelector('.toc');
  const link = toc!.querySelector('a');
  replace('Body', 'Updated body');
  await settle();
  expect(shadow.querySelector('.toc')).toBe(toc);
  expect(toc!.querySelector('a')).toBe(link);
  replace('Same', 'Renamed');
  await settle();
  expect(shadow.querySelector('.toc')).not.toBe(toc);
  expect([...shadow.querySelectorAll('.toc a')].map((anchor) => anchor.textContent)).toEqual(['Renamed', 'Same']);
  expect(instance.getMarkdown()).toBe(value.replace('Body', 'Updated body').replace('# Same', '# Renamed'));
});

it('renders a newly inserted TOC even when heading metadata is unchanged', async () => {
  const { view, shadow, settle } = await fixture('# One\n\nBody');
  view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.cherry_toc!.create({ source: '[[toc]]' })));
  await settle();
  expect(shadow.querySelector('.toc a')?.textContent).toBe('One');
  expect(shadow.querySelector('.toc a')?.getAttribute('href')).toBe('#one');
});

it.each([false, true])(
  'updates reference links and images with their definition in one undoable source edit (manual: %s)',
  async (fullManual) => {
    const fixtureValue =
      '# Keep\n\n[**Audit** link][ref] and [Direct](/before.png)\n\n![photo][ref]\n\n[ref]: /before.png';
    const manual = fullManual
      ? readFileSync(resolve(import.meta.dirname, '../../../examples/assets/markdown/index.md'), 'utf8').trimEnd() +
        '\n\n'
      : '';
    const value = manual + fixtureValue;
    const { instance, view, shadow } = await fixture(value);
    expect(
      [...shadow.querySelectorAll('a')].find((link) => link.textContent?.includes('Audit'))?.getAttribute('href'),
    ).toBe('/before.png');
    const code = [...shadow.querySelectorAll<HTMLElement>('.cherry-source-node__source')].find(
      (node) => node.textContent === '[ref]: /before.png',
    )!;
    code.tabIndex = 0;
    code.focus();
    expect(shadow.activeElement).toBe(code);
    code.textContent = '[ref]: /after.png';
    code.dispatchEvent(new Event('input', { bubbles: true }));
    expect(
      [...shadow.querySelectorAll('a')].find((link) => link.textContent?.includes('Audit'))?.getAttribute('href'),
    ).toBe('/after.png');
    expect([...shadow.querySelectorAll('a')].find((link) => link.textContent === 'Direct')?.getAttribute('href')).toBe(
      '/before.png',
    );
    expect(
      shadow.querySelector('img[alt="photo"]')?.getAttribute('src') ??
        shadow.querySelector('img[alt="photo"]')?.getAttribute('data-src'),
    ).toBe('/after.png');
    expect(shadow.activeElement).toBe(code);
    expect(instance.getMarkdown()).toBe(value.replace('[ref]: /before.png', '[ref]: /after.png'));
    expect(undo(view.state, view.dispatch)).toBe(true);
    expect(
      [...shadow.querySelectorAll('a')].find((link) => link.textContent?.includes('Audit'))?.getAttribute('href'),
    ).toBe('/before.png');
    expect(
      shadow.querySelector('img[alt="photo"]')?.getAttribute('src') ??
        shadow.querySelector('img[alt="photo"]')?.getAttribute('data-src'),
    ).toBe('/before.png');
    expect(instance.getMarkdown().trimEnd()).toBe(value);
    expect(redo(view.state, view.dispatch)).toBe(true);
    expect(
      [...shadow.querySelectorAll('a')].find((link) => link.textContent?.includes('Audit'))?.getAttribute('href'),
    ).toBe('/after.png');
    expect(
      shadow.querySelector('img[alt="photo"]')?.getAttribute('src') ??
        shadow.querySelector('img[alt="photo"]')?.getAttribute('data-src'),
    ).toBe('/after.png');
    let fullParses = 0;
    instance.editor.action((ctx) =>
      ctx.update(parserCtx, (parse) => (source) => {
        fullParses += 1;
        return parse(source);
      }),
    );
    for (let round = 0; round < 4; round += 1) {
      code.textContent = `[ref]: /after-${round}.png`;
      code.dispatchEvent(new Event('input', { bubbles: true }));
      expect(instance.getMarkdown()).toBe(value.replace('[ref]: /before.png', `[ref]: /after-${round}.png`));
    }
    expect(fullParses).toBe(0);
  },
);

it('keeps footnote reference DOM unchanged while editing unrelated body text', async () => {
  const value = 'Text[^note]\n\nBody\n\n[^note]: Definition';
  const { instance, shadow, replace, settle } = await fixture(value);
  await settle();
  const reference = shadow.querySelector('[data-label="note"] a.footnote-ref');
  const label = reference!.firstChild;
  replace('Body', 'Updated body');
  await settle();
  expect(reference!.firstChild).toBe(label);
  expect(reference!.getAttribute('href')).toBe('#fnref:1');
  expect(instance.getMarkdown()).toBe(value.replace('Body', 'Updated body'));
});

it('retains an authored body edit alongside a definition and its derived URL changes', async () => {
  const value = '# Keep\n\n[Audit][ref]\n\nBody\n\n[ref]: /before.png';
  const { instance, view, shadow } = await fixture(value);
  let source = -1;
  let body = -1;
  view.state.doc.forEach((node, position) => {
    if (node.type.name === 'cherry_comment_definition') source = position;
    if (node.textContent === 'Body') body = position + 1;
  });
  const owner = view.state.doc.nodeAt(source)!;
  view.dispatch(
    view.state.tr
      .setNodeMarkup(source, undefined, { ...owner.attrs, source: '[ref]: /after.png' })
      .insertText(' changed', body + 4),
  );
  expect(instance.getMarkdown()).toContain('Body changed');
  expect(instance.getMarkdown()).toContain('[ref]: /after.png');
  expect([...shadow.querySelectorAll('a')].find((link) => link.textContent === 'Audit')?.getAttribute('href')).toBe(
    '/after.png',
  );
});
