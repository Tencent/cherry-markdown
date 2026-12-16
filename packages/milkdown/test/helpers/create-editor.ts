import { cherryWysiwygConfigCtx } from '../../src/wysiwyg/config';
import type { CherryEngineLike } from '../../src/types';
import { afterEach } from 'vite-plus/test';
import { editorViewCtx, type Editor } from '@milkdown/kit/core';
import { cherryMilkdown, type CherryMilkdownInstance, type CherryMilkdownOptions } from '../../src';
import { getInternalEditor } from '../../src/editor';

interface TestEditorOptions extends Omit<CherryMilkdownOptions, 'root'> {
  el: HTMLElement;
}

/** Test-only alias retaining the existing fixture call shape. */
export async function createTestEditor(options: TestEditorOptions): Promise<TestCherryMilkdownInstance> {
  const { el, ...editorOptions } = options;
  const instance = await cherryMilkdown({ root: el, ...editorOptions });
  const editor = getInternalEditor(instance);
  return Object.assign(instance, {
    editor,
    engine: editor.action((ctx) => ctx.get(cherryWysiwygConfigCtx.key).engine),
  });
}

export type TestCherryMilkdownInstance = CherryMilkdownInstance & { editor: Editor; engine: CherryEngineLike };

export function editorShadow(container: ParentNode = document): ShadowRoot {
  const root = container.querySelector('[data-cherry-milkdown]')?.shadowRoot;
  if (!root) throw new Error('Expected a mounted Milkdown editor');
  return root;
}

/** Register cleanup once per suite, including editors created before an assertion fails. */
export function useTestEditors() {
  const instances: TestCherryMilkdownInstance[] = [];
  afterEach(async () => {
    await Promise.all(instances.splice(0).map((instance) => instance.destroy()));
    document.body.replaceChildren();
  });
  return async (options: TestEditorOptions) => {
    const instance = await createTestEditor(options);
    instances.push(instance);
    return instance;
  };
}

export function replaceText(instance: TestCherryMilkdownInstance, before: string, after: string) {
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
