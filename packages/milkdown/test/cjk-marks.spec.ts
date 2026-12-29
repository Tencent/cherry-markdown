import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { editorViewCtx } from '@milkdown/kit/core';
import CherryEngine from '../src/cherry-engine';
import { createTestEditor, type TestCherryMilkdownInstance } from './helpers/create-editor';

vi.mock('mathlive', () => ({}));
const instances: TestCherryMilkdownInstance[] = [];
afterEach(async () => {
  await Promise.all(instances.splice(0).map((editor) => editor.destroy()));
  document.body.replaceChildren();
});

async function create(value: string) {
  const el = document.createElement('div');
  document.body.append(el);
  const instance = await createTestEditor({ el, value });
  instances.push(instance);
  return instance;
}

function markedText(instance: TestCherryMilkdownInstance, mark: string) {
  const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
  const texts: string[] = [];
  view.state.doc.descendants((node) => {
    if (node.isText && node.marks.some((candidate) => candidate.type.name === mark)) texts.push(node.text ?? '');
  });
  return texts;
}

describe('marks next to CJK text', () => {
  it.each([
    ['x**注意：**后文', 'strong', '注意：'],
    ['这是*强调：*内容', 'emphasis', '强调：'],
    ['**粗体。**下一句', 'strong', '粗体。'],
  ])('reads %s as Cherry Engine renders it', async (markdown, mark, text) => {
    const tag = mark === 'strong' ? 'strong' : 'em';
    expect(new CherryEngine({}).makeHtml(markdown)).toContain(`<${tag}>${text}</${tag}>`);
    const instance = await create(markdown);
    expect(markedText(instance, mark)).toEqual([text]);
    expect(instance.getMarkdown()).toBe(markdown);
  });

  it('writes a mark that ends in fullwidth punctuation without character references', async () => {
    const instance = await create('x后文');
    const view = instance.editor.action((ctx) => ctx.get(editorViewCtx));
    const { schema } = view.state;
    view.dispatch(view.state.tr.insert(2, schema.text('注意：', [schema.marks.strong!.create()])));
    const markdown = instance.getMarkdown();
    expect(markdown.trim()).toBe('x**注意：**后文');
    expect(markedText(await create(markdown), 'strong')).toEqual(['注意：']);
  });
});
