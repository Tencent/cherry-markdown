import { editorViewCtx } from '@milkdown/kit/core';
import { TextSelection } from '@milkdown/kit/prose/state';
import { afterEach, expect, it } from 'vite-plus/test';
import { openSelectionLinkEditor } from '../src/wysiwyg/link-editor';
import { createTestEditor, editorShadow } from './helpers/create-editor';

let instance: Awaited<ReturnType<typeof createTestEditor>> | undefined;
afterEach(async () => {
  await instance?.destroy();
  instance = undefined;
  document.body.replaceChildren();
});

it('opens ready for input and never steals focus back from a chosen field on the next frame', async () => {
  const root = document.body.appendChild(document.createElement('div'));
  instance = await createTestEditor({ el: root, value: '[Original](https://example.com)' });
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
  expect(openSelectionLinkEditor(view)).toBe(true);
  const shadow = editorShadow(root);
  const text = shadow.querySelector<HTMLInputElement>('[name="text"]')!;
  const href = shadow.querySelector<HTMLInputElement>('[name="href"]')!;
  expect(shadow.activeElement).toBe(href);
  text.focus();
  text.value = 'Edited';
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(shadow.activeElement).toBe(text);
  const form = text.closest('form')!;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(instance.getMarkdown()).toBe('[Edited](https://example.com)');
});
