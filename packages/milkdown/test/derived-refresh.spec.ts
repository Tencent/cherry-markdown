import { editorViewCtx } from '@milkdown/kit/core';
import { afterEach, expect, it } from 'vite-plus/test';
import { createTestEditor, editorShadow } from './helpers/create-editor';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];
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
