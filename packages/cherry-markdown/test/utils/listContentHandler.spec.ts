import { EditorState } from '@codemirror/state';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import ListHandler from '../../src/utils/listContentHandler';

const createEditor = (doc: string, cursor = 0) => {
  let state = EditorState.create({ doc, selection: { anchor: cursor } });
  const dispatch = vi.fn((spec) => {
    state = state.update(spec).state;
  });
  const focus = vi.fn();
  const makeMarkdown = vi.fn((html: string) => html);

  return {
    editor: {
      editor: {
        view: {
          get state() {
            return state;
          },
          dispatch,
          focus,
        },
      },
      $cherry: { engine: { makeMarkdown } },
    },
    dispatch,
    focus,
    makeMarkdown,
    getState: () => state,
  };
};

const createPreview = (items: string[]) => {
  const preview = document.createElement('div');
  const targets = items.map((content) => {
    const li = document.createElement('li');
    li.className = 'cherry-list-item';
    const paragraph = document.createElement('p');
    paragraph.innerHTML = content;
    li.appendChild(paragraph);
    preview.appendChild(li);
    return paragraph;
  });
  return { preview, targets };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('utils/listContentHandler', () => {
  it('degrades safely when an editor is unavailable', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const target = document.createElement('p');
    target.contentEditable = 'true';

    const handler = new ListHandler(
      'click',
      target,
      document.createElement('div'),
      document.createElement('div'),
      null,
    );
    handler.remove();

    expect(warning).toHaveBeenCalledWith('ListHandler: editor is not available, list editing is disabled');
    expect(target.hasAttribute('contenteditable')).toBe(false);
  });

  it('maps the selected preview list item to its Markdown content', () => {
    const context = createEditor('- first\n- second');
    const { preview, targets } = createPreview(['first', 'second']);

    const handler = new ListHandler(
      'click',
      targets[1],
      document.createElement('div'),
      preview,
      context.editor as never,
    );

    expect(handler.range).toEqual([10, 16]);
    expect(context.getState().selection.main.from).toBe(10);
    expect(context.getState().selection.main.to).toBe(16);
    expect(handler.position).toBe(16);
  });

  it('does not dispatch a selection when the preview item cannot be mapped', () => {
    const context = createEditor('ordinary text');
    const { preview, targets } = createPreview(['not a list']);

    const handler = new ListHandler(
      'click',
      targets[0],
      document.createElement('div'),
      preview,
      context.editor as never,
    );

    expect(handler.range).toEqual([]);
    expect(context.dispatch).not.toHaveBeenCalled();
  });

  it('removes listeners, editability, and bubble state', () => {
    const context = createEditor('- item');
    const { preview, targets } = createPreview(['item']);
    const removeListener = vi.spyOn(targets[0], 'removeEventListener');
    targets[0].contentEditable = 'true';
    const handler = new ListHandler(
      'click',
      targets[0],
      document.createElement('div'),
      preview,
      context.editor as never,
    );
    const bubble = document.createElement('div');
    const textarea = document.createElement('textarea');
    textarea.value = 'temporary';
    bubble.appendChild(textarea);
    handler.bubbleContainer = bubble;

    handler.remove();

    expect(bubble.style.display).toBe('none');
    expect(textarea.value).toBe('');
    expect(targets[0].hasAttribute('contenteditable')).toBe(false);
    expect(removeListener).toHaveBeenCalledTimes(2);
  });

  it('routes remove events and ignores unknown event types', () => {
    const handler = Object.create(ListHandler.prototype) as ListHandler;
    const remove = vi.spyOn(handler, 'remove').mockImplementation(() => {});

    expect(handler.emit('unknown', new Event('unknown'))).toBeUndefined();
    handler.emit('remove', new Event('remove'));

    expect(remove).toHaveBeenCalledOnce();
  });

  it('marks paragraph and line-break input without propagating it', () => {
    const handler = Object.create(ListHandler.prototype) as ListHandler & { insertLineBreak: boolean };
    handler.input = false;
    handler.insertLineBreak = false;
    const insertLineBreak = vi.spyOn(handler, 'handleInsertLineBreak').mockImplementation(() => {});
    const target = document.createElement('p');
    const event = {
      target,
      inputType: 'insertParagraph',
      stopPropagation: vi.fn(),
      preventDefault: vi.fn(),
    };

    handler.handleEditablesInput(event as never);

    expect(handler.input).toBe(true);
    expect(handler.insertLineBreak).toBe(true);
    expect(insertLineBreak).toHaveBeenCalledWith(event);
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it('converts edited checkbox HTML back to Markdown on focusout', () => {
    const context = createEditor('- [x] old');
    context.makeMarkdown.mockReturnValue('- [x] updated');
    const handler = Object.create(ListHandler.prototype) as ListHandler & {
      insertLineBreak: boolean;
    };
    handler.editor = context.editor as never;
    handler.range = [0, 9];
    handler.input = true;
    handler.insertLineBreak = false;
    handler.isCheckbox = true;
    const remove = vi.spyOn(handler, 'remove').mockImplementation(() => {});
    const target = document.createElement('p');
    target.innerHTML = '<span class="ch-icon ch-icon-check"></span>updated';
    const event = {
      target,
      stopPropagation: vi.fn(),
      preventDefault: vi.fn(),
    };

    handler.handleEditablesUnfocus(event as never);

    expect(context.makeMarkdown).toHaveBeenCalledWith('updated', 'preview');
    expect(context.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ changes: { from: 0, to: 9, insert: '- [x] updated' } }),
    );
    expect(handler.input).toBe(false);
    expect(handler.isCheckbox).toBe(false);
    expect(remove).toHaveBeenCalledOnce();
  });

  it('writes ordinary edited list content back through the bound focusout listener', () => {
    const context = createEditor('- old');
    context.makeMarkdown.mockReturnValue('**updated**');
    const { preview, targets } = createPreview(['old']);
    const handler = new ListHandler(
      'click',
      targets[0],
      document.createElement('div'),
      preview,
      context.editor as never,
    );
    const remove = vi.spyOn(handler, 'remove').mockImplementation(() => {});
    targets[0].innerHTML = '<strong>updated</strong>';

    targets[0].dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText' }));
    targets[0].dispatchEvent(new FocusEvent('focusout', { bubbles: true, cancelable: true }));

    expect(context.makeMarkdown).toHaveBeenCalledWith('<strong>updated</strong>', 'preview');
    expect(context.getState().doc.toString()).toBe('- **updated**');
    expect(remove).toHaveBeenCalledOnce();
  });

  it.each([
    '- 买 *苹果* 和 /牛奶/ 回家',
    '- !!#ff0000 苹果!! 和 !24 牛奶! 还有 !!!#000aff 背景!!!',
    '- [文档](https://example.com/ "说明"){target=_blank} 和 [主页](/home)',
    '- [https://example.com/](https://example.com/){target=_blank} 和 https://example.com/ 结束',
    '- **粗体** 和 ~~删除线~~ 以及 `code`',
    '- [x] 买 *苹果* 和 /牛奶/ 回家\n- [ ] 第二项',
    '1. ==重点== 和 *斜体* 结束\n2. 第二项',
    '1. 只有 *一项* 的列表',
  ])('preserves the Markdown around a preview edit: %s', (doc) => {
    const context = createEditor(doc);
    const engine = new CherryEngine();
    const preview = document.createElement('div');
    preview.innerHTML = engine.makeHtml(doc);
    const target = preview.querySelector<HTMLParagraphElement>('li.cherry-list-item p')!;
    const editor = { ...context.editor, $cherry: { engine } };
    new ListHandler('click', target, document.createElement('div'), preview, editor as never);

    target.append('!');
    target.dispatchEvent(new InputEvent('input', { inputType: 'insertText' }));
    target.dispatchEvent(new FocusEvent('focusout'));

    const lines = doc.split('\n');
    lines[0] += '!';
    expect(context.getState().doc.toString()).toBe(lines.join('\n'));
  });

  it.each(['insertParagraph', 'insertLineBreak'])('keeps formatting on both sides of %s', (inputType) => {
    const context = createEditor('- [x] *苹果牛奶*\n- next');
    const {
      preview,
      targets: [target],
    } = createPreview(['<span class="ch-icon ch-icon-check"></span> <em>苹果牛奶</em>']);
    const editor = { ...context.editor, $cherry: { engine: new CherryEngine() } };
    new ListHandler('click', target, document.createElement('div'), preview, editor as never);
    document.body.append(preview);
    try {
      target.innerHTML =
        inputType === 'insertParagraph'
          ? '<span class="ch-icon ch-icon-check"></span> <em>苹果</em><div><em>牛奶</em></div>'
          : '<span class="ch-icon ch-icon-check"></span> <em>苹果<br>牛奶</em>';
      const right = target.querySelector('em:last-child')!.lastChild!;
      document.getSelection()!.collapse(right, 0);
      target.dispatchEvent(new InputEvent('input', { inputType }));

      expect(context.getState().doc.toString()).toBe('- [x] *苹果*\n- [ ] *牛奶*\n- next');
      expect(context.focus).toHaveBeenCalledOnce();
    } finally {
      document.getSelection()?.removeAllRanges();
      preview.remove();
    }
  });

  it('splits an edited list item and returns focus to the editor', () => {
    const context = createEditor('- item', 6);
    const handler = Object.create(ListHandler.prototype) as ListHandler;
    handler.editor = context.editor as never;
    handler.range = [2, 6];
    const remove = vi.spyOn(handler, 'remove').mockImplementation(() => {});
    const target = document.createElement('p');
    Object.defineProperty(target, 'innerText', { configurable: true, value: 'before\nafter' });

    const event = { target };
    handler.handleInsertLineBreak(event as never);

    expect(context.getState().doc.toString()).toBe('- before\n- after');
    expect(context.getState().selection.main.head).toBe(16);
    expect(context.focus).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });
});
