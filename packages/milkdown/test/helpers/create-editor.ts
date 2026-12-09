import { cherryWysiwygConfigCtx } from '../../src/wysiwyg/config';
import type { CherryEngineLike } from '../../src/types';
import type { Editor } from '@milkdown/kit/core';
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
