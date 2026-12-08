import { editorViewCtx, parserCtx, serializerCtx } from '@milkdown/kit/core';
import { afterEach, expect, it } from 'vite-plus/test';
import { withEditableTail } from '../src/document-update';
import { createTestEditor } from './helpers/create-editor';
import { $prose } from '@milkdown/kit/utils';
import { Plugin } from '@milkdown/kit/prose/state';

const instances: Awaited<ReturnType<typeof createTestEditor>>[] = [];
afterEach(async () => {
  for (const instance of instances.splice(0)) await instance.destroy();
  document.body.replaceChildren();
});

it.each([
  '# Cherry Markdown  { 简明手册 | jiǎn míng shǒu cè }',
  '- 使用`^(或^^)`表示^上标^或^^下标^^',
  '大头 ^`儿子`^ 和小头 ^^`爸爸`^^',
  '[Before !!red color!! after](https://example.com)',
  '**Before !!red color!! after**',
  '!!red Before **bold** after!!',
  'Before { 注音 | annotation } after',
  'Before { `字` | `zi` } after',
  'Literal `^code^` and ^sup^',
  '\\^literal\\^ and \\!24 literal\\!',
  '\\{字|zi\\} /normal/ ==highlight==',
  '\\/literal\\/ and \\=\\=literal\\=\\=',
  '!!red red!! !!blue blue!!',
  '+++ Title\nBody\n\n++ Second\nSecond body\n+++',
])('preserves the actual model through canonical serialization: %s', async (value) => {
  const instance = await createTestEditor({ el: document.body.appendChild(document.createElement('div')), value });
  instances.push(instance);
  instance.editor.action((ctx) => {
    const document = ctx.get(editorViewCtx).state.doc;
    if (value.includes('`zi`')) {
      const annotations: unknown[] = [];
      document.descendants((node) => {
        annotations.push(
          ...node.marks.filter((mark) => mark.type.name === 'cherry_ruby').map((mark) => mark.attrs.annotation),
        );
      });
      expect(annotations).toContain(' `zi` ');
    }
    if (value.startsWith('大头')) {
      const marks: Record<string, string[]> = {};
      document.descendants((node) => {
        if (node.isText) marks[node.text!] = node.marks.map((mark) => mark.type.name);
      });
      expect(marks['儿子']).toEqual(expect.arrayContaining(['inlineCode', 'cherry_superscript']));
      expect(marks['爸爸']).toEqual(expect.arrayContaining(['inlineCode', 'cherry_subscript']));
      expect(marks[' 和小头 ']).toEqual([]);
    }
    const source = ctx.get(serializerCtx)(document);
    const restored = withEditableTail(ctx.get(parserCtx)(source)!);
    expect(restored.toJSON(), source).toEqual(document.toJSON());
  });
});

it('preserves untouched source while a public plugin observes unfinished mark input', async () => {
  // The directive splits one raw paragraph and forces recursive parsing.
  // Complete-manual keyboard coverage lives in the independent Chrome run.
  const prefix = '# Keep\n\n[[toc]]\nNative preceding\n\n';
  const suffix = '\n\nAfter';
  const value = `${prefix}Acceptance format placeholder${suffix}`;
  let fullParses = 0;
  const instance = await createTestEditor({
    el: document.body.appendChild(document.createElement('div')),
    value,
    plugins: [$prose(() => new Plugin({}))],
  });
  instances.push(instance);
  const view = instance.editor.action((ctx) => {
    const parse = ctx.get(parserCtx);
    ctx.set(parserCtx, (source) => {
      if (source.includes('[[toc]]')) fullParses += 1;
      return parse(source);
    });
    return ctx.get(editorViewCtx);
  });
  let position = -1;
  view.state.doc.descendants((node, from) => {
    if (node.isText && node.text === 'Acceptance format placeholder') position = from;
  });
  let end = position + 'Acceptance format placeholder'.length;
  for (const character of '!!!yellow Accent!!') {
    const parsedBefore = fullParses;
    view.dispatch(view.state.tr.insertText(character, position, end));
    position += character.length;
    end = position;
    const saved = instance.getMarkdown();
    expect(fullParses).toBeGreaterThan(parsedBefore);
    expect(saved.startsWith(prefix)).toBe(true);
    expect(saved.endsWith(suffix)).toBe(true);
  }
});
