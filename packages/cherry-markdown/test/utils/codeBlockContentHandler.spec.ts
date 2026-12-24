import { describe, expect, it, vi } from 'vite-plus/test';
import { undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { copyToClip } from '@/utils/copy';
import CodeBlockHandler from '../../src/utils/codeBlockContentHandler';

vi.mock('@/utils/copy', () => ({
  copyToClip: vi.fn(),
}));

const createHandler = (content = '') => {
  const handler = Object.create(CodeBlockHandler.prototype) as CodeBlockHandler & {
    codeBlockEditor: {
      info: Record<string, object | number | string | undefined>;
      editorDom: {
        inputDom?: {
          destroy: () => void;
          dom?: HTMLElement;
          dispatch?: (spec: { changes: { from: number; to?: number; insert: string } }) => void;
        };
        inputDiv?: HTMLElement;
      };
    };
    codeMirror: {
      view: { state: EditorState };
      state?: {
        doc: { sliceString: (from: number, to: number) => string };
        selection: { main: { from: number; to: number } };
      };
      dispatch?: ReturnType<typeof vi.fn>;
      setSelection: ReturnType<typeof vi.fn>;
      replaceSelection: ReturnType<typeof vi.fn>;
    };
    editing?: boolean;
    target: HTMLElement;
    container: HTMLElement;
    previewerDom: HTMLElement;
    parent: {
      $removeAllPreviewerBubbles: ReturnType<typeof vi.fn>;
      showCodeBlockPreviewerBubbles: ReturnType<typeof vi.fn>;
    };
    $cherry: {
      options: {
        engine: { syntax: { codeBlock: object } };
        callback: {
          onCopyCode: ReturnType<typeof vi.fn>;
          onExpandCode: ReturnType<typeof vi.fn>;
          onUnExpandCode: ReturnType<typeof vi.fn>;
        };
      };
    };
  };

  handler.codeBlockEditor = {
    info: {},
    editorDom: {},
  };
  const view = { state: EditorState.create({ doc: content }) };
  handler.codeMirror = {
    view,
    setSelection: vi.fn((anchor: number, head: number) => {
      view.state = view.state.update({ selection: { anchor, head } }).state;
    }),
    replaceSelection: vi.fn((text: string) => {
      view.state = view.state.update(view.state.replaceSelection(text)).state;
    }),
  };
  handler.container = document.createElement('div');
  handler.previewerDom = document.createElement('div');
  const previewerParent = document.createElement('div');
  previewerParent.appendChild(handler.previewerDom);
  handler.target = document.createElement('div');
  handler.parent = {
    $removeAllPreviewerBubbles: vi.fn(),
    showCodeBlockPreviewerBubbles: vi.fn(),
  };
  handler.$cherry = {
    options: {
      engine: { syntax: { codeBlock: {} } },
      callback: {
        onCopyCode: vi.fn((_event: Event | undefined, code: string) => code),
        onExpandCode: vi.fn(),
        onUnExpandCode: vi.fn(),
      },
    },
  };

  return handler;
};

const mockedCopyToClip = vi.mocked(copyToClip);

const setInnerText = (element: HTMLElement, value: string) => {
  Object.defineProperty(element, 'innerText', {
    configurable: true,
    value,
  });
};

const createRect = (rect: Partial<DOMRect>): DOMRect => ({
  bottom: 0,
  height: 0,
  left: 0,
  right: 0,
  top: 0,
  width: 0,
  x: 0,
  y: 0,
  toJSON: () => ({}),
  ...rect,
});

const setupCodeBlockTarget = (handler: ReturnType<typeof createHandler>, code = 'console.log(1);') => {
  Object.assign(handler.target.dataset, {
    changeLang: 'true',
    editCode: 'true',
    copyCode: 'true',
    expandCode: 'true',
    lang: 'js',
    type: 'codeBlock',
  });
  const pre = document.createElement('pre');
  setInnerText(pre, code);
  handler.target.appendChild(pre);
  handler.previewerDom.appendChild(handler.target);
  return pre;
};

describe('utils/codeBlockContentHandler', () => {
  it('initializes from constructor arguments', () => {
    const target = document.createElement('div');
    const container = document.createElement('div');
    const previewerDom = document.createElement('div');
    const codeMirror = {
      view: { state: EditorState.create({ doc: '```js\ncode\n```' }) },
      setSelection: vi.fn(),
      replaceSelection: vi.fn(),
    };
    const cherry = {
      options: {
        engine: { syntax: { codeBlock: {} } },
        callback: {
          onCopyCode: vi.fn(),
          onExpandCode: vi.fn(),
          onUnExpandCode: vi.fn(),
        },
      },
    };
    const parent = {
      previewer: { $cherry: cherry },
    };

    const handler = new CodeBlockHandler('hover', target, container, previewerDom, codeMirror, parent);

    expect(handler.trigger).toBe('hover');
    expect(handler.target).toBe(target);
    expect(handler.container).toBe(container);
    expect(handler.previewerDom).toBe(previewerDom);
    expect(handler.codeMirror).toBe(codeMirror);
    expect(handler.$cherry).toBe(cherry);
    expect(handler.codeBlockEditor).toEqual({ info: {}, editorDom: {} });
  });

  describe('emit', () => {
    it('dispatches simple event types to their handlers', () => {
      const handler = createHandler();
      handler.$remove = vi.fn();
      handler.$updateContainerPosition = vi.fn();
      handler.$tryRemoveMe = vi.fn();
      const event = { target: document.createElement('div') };
      const callback = vi.fn();

      handler.emit('remove');
      handler.emit('scroll');
      handler.emit('previewUpdate');
      handler.emit('resize');
      handler.emit('mouseup', event, callback);

      expect(handler.$remove).toHaveBeenCalledTimes(1);
      expect(handler.$updateContainerPosition).toHaveBeenCalledTimes(3);
      expect(handler.$tryRemoveMe).toHaveBeenCalledWith(event, callback);
    });

    it('updates input offset during preview updates while editing', () => {
      const handler = createHandler();
      handler.editing = true;
      handler.$updateContainerPosition = vi.fn();
      handler.$setInputOffset = vi.fn();

      handler.emit('previewUpdate');

      expect(handler.$updateContainerPosition).toHaveBeenCalledTimes(1);
      expect(handler.$setInputOffset).toHaveBeenCalledTimes(1);
    });

    it('uses the default mouseup callback when removing from an outside click', () => {
      const handler = createHandler();
      handler.editing = true;
      handler.codeBlockEditor.editorDom.inputDiv = document.createElement('div');
      handler.$remove = vi.fn();

      handler.emit('mouseup', { target: document.createElement('button') });

      expect(handler.editing).toBe(false);
      expect(handler.$remove).toHaveBeenCalledTimes(1);
    });
  });

  describe('预览区编辑代码块', () => {
    it.each([
      ['列表围栏结束前空行', '- 项目\n    ```js', '    x\n\n', '    ```\n- 下一项'],
      ['列表围栏内部空行', '- 项目\n    ```js', '    x\n\n    next\n', '    ```\n- 下一项'],
      ['引用内深缩进反引号', '> ```js', '> x\n>\n>     ```\n> next\n', '> ```'],
      ['引用内深缩进波浪线', '>> ~~~js', '>> x\n>>     ~~~\n>> next\n', '>> ~~~'],
      ['结束前空行', '> ```js', '> x\n\n', '> ```'],
      ['空行后短围栏', '> ````js', '> x\n\n> ```\n> y\n', '> ````'],
      ['空行后异类围栏', '> ```js', '> x\n\n> ~~~\n> y\n', '> ```'],
      ['空行后深层引用正文', '> ```js', '> x\n\n> > ```\n> y\n', '> ```'],
      ['引用', '> ```js', '> const x = 1;\n> >\n', '> ```\n后文'],
      ['多层引用', '> > ~~~js', '> > abc\n', '>>~~~~'],
      ['文首', '```js', 'const a = 1;\nconst b = 2;\n', '```'],
      ['段落后', 'intro\n~~~js', 'longline\n\n', '~~~~~  \nAFTERTEXT'],
      ['缩进', '  ```js', '  const x = 123;\n', '  ```\n后文'],
    ])('%s的代码块从下往上选中正文及末尾换行，排除首尾围栏', (_, opening, body, closing) => {
      const handler = createHandler(`${opening}\n${body}${closing}`);
      setupCodeBlockTarget(handler);
      handler.$findCodeInEditor();
      const { selection, doc } = handler.codeMirror.view.state;
      expect(selection.main.anchor).toBeGreaterThan(selection.main.head);
      expect(doc.sliceString(selection.main.from, selection.main.to)).toBe(body);
    });

    it.each([
      '> ```js\n> a\n\n> ```js\n> b\n> ```',
      '> ~~~js\n> a\n \t\n> ~~~ts\n> b\n> ~~~',
      '> ```js\nplain\n```',
      '>> ```js\n>> a\n> b\n>> ```',
      '> ```js\n> a\n\noutside\n> ```',
      '- A\n  ```js\n  x\n\n    ```\n- next',
      '- A\n  - child\n\n  ```js\n  x\n\n    ```\n- next',
      '- A\n  ```js\n  x\n\n    ```\n  - next\n  ```',
      '- A\n  ```js\n  x\n\n    ```\n  keep\n  ```',
    ])('引用或缩进边界不确定时禁止编辑正文和语言 %j', (source) => {
      const handler = createHandler(source);
      setupCodeBlockTarget(handler);
      expect(handler.$findCodeInEditor()).toBe(false);
      expect(handler.$findCodeInEditor(true)).toBe(false);
      expect(handler.codeMirror.setSelection).not.toHaveBeenCalled();
      expect(handler.codeMirror.view.state.doc.toString()).toBe(source);
    });

    it('歧义围栏后疑似误开的未闭合块不能选中后文', () => {
      const handler = createHandler('- A\n  ```js\n  x\n\n    ```\n  - next\n\n  ```\n  other\n  ```\n\nafter');
      handler.$cherry.options.engine.syntax.codeBlock = { selfClosing: true };
      setupCodeBlockTarget(handler);
      handler.target.dataset.lang = '';
      expect(handler.$findCodeInEditor()).toBe(false);
      expect(handler.$findCodeInEditor(true)).toBe(false);
      expect(handler.codeMirror.setSelection).not.toHaveBeenCalled();
    });

    it.each(['> ```js\nplain\n```', '- A\n  ```js\n  x\n\n    ```\n- next'])(
      '同语言第一块存在歧义时仍能定位第二块 %j',
      (first) => {
        const handler = createHandler(`${first}\n\n\`\`\`js\nsecond\n\`\`\``);
        setupCodeBlockTarget(handler);
        handler.previewerDom.prepend(handler.target.cloneNode());
        expect(handler.$findCodeInEditor()).toBe(true);
        const { selection, doc } = handler.codeMirror.view.state;
        expect(doc.sliceString(selection.main.from, selection.main.to)).toBe('second\n');
      },
    );

    it.each(['', 'js'])('普通围栏缩进改变后，选中后一个 %j 围栏时排除中间标题', (lang) => {
      const handler = createHandler(
        ['  ```html', '  x', '', '    ```', '  <svg/>', '```', '', '# tail', '', `\`\`\`${lang}`, 'other', '```'].join(
          '\n',
        ),
      );
      setupCodeBlockTarget(handler);
      handler.target.dataset.lang = lang;
      expect(handler.$findCodeInEditor()).toBe(true);
      const { selection, doc } = handler.codeMirror.view.state;
      expect(doc.sliceString(selection.main.from, selection.main.to)).toBe('other\n');
    });

    it('同语言混排时只选中第二个引用块的正文', () => {
      const body = '> > a\n> > >\n';
      const handler = createHandler(`~~~js\nfirst\n~~~\n\n>>\`\`\`js\n${body}> > \`\`\`\`\n后文`);
      setupCodeBlockTarget(handler);
      handler.previewerDom.prepend(handler.target.cloneNode());
      expect(handler.$findCodeInEditor()).toBe(true);
      const { selection, doc } = handler.codeMirror.view.state;
      expect(doc.sliceString(selection.main.from, selection.main.to)).toBe(body);
    });

    it.each([
      ['~~~#center c', 'c', '~~~#center python'],
      ['``` #300px #right r #auto', 'r', '``` #300px #right python #auto'],
    ])('切换 %s 的语言时跳过扩展标记中的同名字符', (opening, lang, expected) => {
      const rest = `\nabc\n${opening.slice(0, 3)}`;
      const handler = createHandler(opening + rest);
      setupCodeBlockTarget(handler);
      handler.target.dataset.lang = lang;
      handler.$changeLang('python');
      expect(handler.codeMirror.view.state.doc.toString()).toBe(expected + rest);
    });

    it.each(['  ```', '  ~~~~'])('在空围栏 %s 后插入语言，保留缩进和首行正文', (opening) => {
      const content = [opening, 'const x = 1;', opening].join('\n');
      const handler = createHandler(content);
      setupCodeBlockTarget(handler);
      handler.target.dataset.lang = '';
      handler.$changeLang('ts');
      expect(handler.codeMirror.view.state.doc.toString()).toBe(content.replace(opening, `${opening}ts`));
    });

    it.each([
      [1, 'JS', 'python'],
      [2, 'js', 'c++'],
    ] as const)('混排时只修改第 %i 个同语言代码块，保留扩展标记', (index, label, next) => {
      const content = [
        '~~~ JS #300px #left',
        'first',
        '~~~~~  ',
        '```latex',
        'x',
        '```',
        '```mermaid',
        'graph TD',
        '```',
        '````js',
        'second',
        '````',
      ].join('\n');
      const handler = createHandler(content);
      setupCodeBlockTarget(handler);
      const diagram = handler.target.cloneNode() as HTMLElement;
      diagram.dataset.lang = 'mermaid';
      const second = handler.target.cloneNode() as HTMLElement;
      handler.previewerDom.append(diagram, second);
      if (index === 2) handler.target = second;
      handler.$changeLang(next);
      expect(handler.codeMirror.view.state.doc.toString()).toBe(content.replace(label, next));
      expect(handler.codeMirror.replaceSelection).toHaveBeenCalledWith(next, 'around');
    });

    it('切换回退为源码的 flow 时保留前面已渲染的 Mermaid 图表', () => {
      const content = ['```mermaid #left', 'graph TD', '```', '```flow LR #center', 'C-->D', '```'].join('\n');
      const handler = createHandler(content);
      handler.previewerDom.innerHTML = '<figure data-type="mermaid"></figure><figure data-type="mermaid"></figure>';
      setupCodeBlockTarget(handler);
      handler.target.dataset.lang = 'mermaid';
      handler.previewerDom.querySelectorAll('figure')[1].append(handler.target);
      handler.$changeLang('python');
      expect(handler.codeMirror.view.state.doc.toString()).toBe(content.replace('flow LR', 'python'));
    });

    it('预览数量不符或目标已移除时不写入源码', () => {
      const handler = createHandler('```js\nfirst\n```\n```js\nsecond\n```');
      setupCodeBlockTarget(handler);
      handler.$changeLang('go');
      handler.previewerDom.replaceChildren(handler.target.cloneNode(), handler.target.cloneNode());
      handler.$changeLang('go');
      expect(handler.codeMirror.replaceSelection).not.toHaveBeenCalled();
    });
  });

  describe('lifecycle helpers', () => {
    it('shows hover buttons, handles wheel scrolling, and routes edit clicks into click-mode editor', () => {
      const handler = createHandler('```js\nconsole.log(1)\n```');
      setupCodeBlockTarget(handler);
      handler.trigger = 'hover';
      handler.$updateContainerPosition = vi.fn();
      handler.$expandCodeBlock = vi.fn();
      handler.$hideAllBtn = vi.fn();

      handler.showBubble();
      handler.container.dispatchEvent(new WheelEvent('wheel', { deltaY: 30 }));
      const editButton = handler.container.querySelector('.cherry-edit-code-block') as HTMLElement;
      editButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(handler.$updateContainerPosition).toHaveBeenCalledTimes(1);
      expect(handler.container.querySelector('#code-preview-lang-select')).toBeTruthy();
      expect(handler.container.querySelector('.cherry-copy-code-block')).toBeTruthy();
      expect(handler.container.querySelector('.cherry-unExpand-code-block')).toBeTruthy();
      expect(handler.previewerDom.scrollTop).toBe(10);
      expect(handler.$expandCodeBlock).toHaveBeenCalled();
      expect(handler.$hideAllBtn).toHaveBeenCalled();
      expect(handler.parent.$removeAllPreviewerBubbles).toHaveBeenCalledWith('click');
      expect(handler.parent.showCodeBlockPreviewerBubbles).toHaveBeenCalledWith('click', handler.target);
    });

    it('shows the click editor entry path without constructing CodeMirror in the test', () => {
      const handler = createHandler();
      handler.trigger = 'click';
      handler.$updateContainerPosition = vi.fn();
      handler.$showContentEditor = vi.fn();

      handler.showBubble(false);

      expect(handler.$updateContainerPosition).toHaveBeenCalledTimes(1);
      expect(handler.$showContentEditor).toHaveBeenCalledTimes(1);
    });

    it('sets editing state before drawing the content editor', () => {
      const handler = createHandler();
      handler.$findCodeInEditor = vi.fn().mockReturnValue(true);
      handler.$drawEditor = vi.fn();

      handler.$showContentEditor();

      expect(handler.editing).toBe(true);
      expect(handler.$findCodeInEditor).toHaveBeenCalledTimes(1);
      expect(handler.$drawEditor).toHaveBeenCalledTimes(1);
    });

    it('hides only buttons that are currently displayed', () => {
      const handler = createHandler();
      const changeLangDom = document.createElement('select');
      const editDom = document.createElement('div');
      const copyDom = document.createElement('div');
      const unExpandDom = document.createElement('div');
      changeLangDom.style.display = 'block';
      editDom.style.display = 'inline-block';
      copyDom.style.display = 'flex';
      unExpandDom.style.display = 'grid';
      handler.changeLangDom = changeLangDom;
      handler.editDom = editDom;
      handler.copyDom = copyDom;
      handler.unExpandDom = unExpandDom;

      handler.$hideAllBtn();

      expect(changeLangDom.style.display).toBe('none');
      expect(editDom.style.display).toBe('none');
      expect(copyDom.style.display).toBe('none');
      expect(unExpandDom.style.display).toBe('none');
    });

    it('destroys the nested editor view when removing the handler', () => {
      const handler = createHandler();
      const destroy = vi.fn();
      handler.codeBlockEditor.editorDom.inputDom = { destroy };

      handler.$remove();

      expect(destroy).toHaveBeenCalledTimes(1);
      expect(handler.codeBlockEditor).toEqual({ info: {}, editorDom: {} });
    });

    it('logs destroy failures and still clears handler state', () => {
      const handler = createHandler();
      const error = new Error('destroy failed');
      handler.codeBlockEditor.editorDom.inputDom = {
        destroy: () => {
          throw error;
        },
      };

      handler.$remove();
      expect(handler.codeBlockEditor).toEqual({ info: {}, editorDom: {} });
    });

    it('does not remove while clicking inside the active editor', () => {
      const handler = createHandler();
      const inputDiv = document.createElement('div');
      const target = document.createElement('button');
      inputDiv.appendChild(target);
      handler.codeBlockEditor.editorDom.inputDiv = inputDiv;
      handler.editing = true;
      handler.$remove = vi.fn();
      const callback = vi.fn();

      handler.$tryRemoveMe({ target }, callback);

      expect(handler.$remove).not.toHaveBeenCalled();
      expect(callback).not.toHaveBeenCalled();
    });

    it('removes and calls back when clicking outside the active editor', () => {
      const handler = createHandler();
      handler.codeBlockEditor.editorDom.inputDiv = document.createElement('div');
      handler.editing = true;
      handler.$remove = vi.fn();
      const callback = vi.fn();

      handler.$tryRemoveMe({ target: document.createElement('button') }, callback);

      expect(handler.editing).toBe(false);
      expect(handler.$remove).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('copies code through the configured callback and restores the copy icon', () => {
      vi.useFakeTimers();
      mockedCopyToClip.mockClear();
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'const copied = true;');
      const copyDom = document.createElement('div');
      copyDom.innerHTML = '<i class="ch-icon ch-icon-copy"></i>';
      handler.copyDom = copyDom;
      handler.$cherry.options.callback.onCopyCode.mockReturnValue('final code');

      handler.$copyCodeBlock();

      const icon = copyDom.querySelector('i') as HTMLElement;
      expect(handler.$cherry.options.callback.onCopyCode).toHaveBeenCalledWith(
        { target: handler.target },
        'const copied = true;',
      );
      expect(icon.className).toContain('ch-icon-ok');
      expect(mockedCopyToClip).toHaveBeenCalledWith('final code');

      vi.advanceTimersByTime(1000);
      expect(icon.className).toContain('ch-icon-copy');
      vi.useRealTimers();
    });

    it('does not copy when the configured copy callback returns false', () => {
      mockedCopyToClip.mockClear();
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'blocked();');
      handler.copyDom = document.createElement('div');
      handler.$cherry.options.callback.onCopyCode.mockReturnValue(false);

      expect(handler.$copyCodeBlock()).toBe(false);
      expect(mockedCopyToClip).not.toHaveBeenCalled();
    });

    it('copies callback output even when the copy icon is absent', () => {
      mockedCopyToClip.mockClear();
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'copy without icon');
      handler.copyDom = document.createElement('div');
      handler.$cherry.options.callback.onCopyCode.mockReturnValue('no icon result');

      handler.$copyCodeBlock();

      expect(mockedCopyToClip).toHaveBeenCalledWith('no icon result');
    });

    it('expands and collapses code blocks through configured callbacks', () => {
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'expandable();');
      const unExpandDom = document.createElement('div');
      unExpandDom.className = 'hidden';
      handler.unExpandDom = unExpandDom;
      const event = new MouseEvent('click');

      handler.$expandCodeBlock(true, event);
      expect(handler.target.classList.contains('cherry-code-expand')).toBe(true);
      expect(unExpandDom.classList.contains('hidden')).toBe(false);
      expect(handler.$cherry.options.callback.onUnExpandCode).toHaveBeenCalledWith(event, 'expandable();');

      handler.$expandCodeBlock(false, event);
      expect(handler.target.classList.contains('cherry-code-unExpand')).toBe(true);
      expect(unExpandDom.classList.contains('hidden')).toBe(true);
      expect(handler.$cherry.options.callback.onExpandCode).toHaveBeenCalledWith(event, 'expandable();');
    });

    it('skips expand handling until the collapse button exists', () => {
      const handler = createHandler();
      setupCodeBlockTarget(handler);

      handler.$expandCodeBlock(true, new MouseEvent('click'));

      expect(handler.target.classList.contains('cherry-code-expand')).toBe(false);
      expect(handler.$cherry.options.callback.onUnExpandCode).not.toHaveBeenCalled();
    });
  });

  describe('position helpers', () => {
    it('renders custom buttons and language changes from hover toolbar', () => {
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'custom();');
      const onClick = vi.fn();
      handler.$cherry.options.engine.syntax.codeBlock = {
        customBtns: [{ html: '<span class="custom">C</span>', onClick }],
      };
      handler.$changeLang = vi.fn();

      handler.$showBtn(true);
      const select = handler.container.querySelector('#code-preview-lang-select') as HTMLSelectElement;
      const customButton = handler.container.querySelector('.cherry-code-block-custom-btn') as HTMLElement;
      select.value = 'go';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      customButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(handler.$changeLang).toHaveBeenCalledWith('go');
      expect(handler.parent.$removeAllPreviewerBubbles).toHaveBeenCalledWith('click');
      expect(onClick).toHaveBeenCalledWith(expect.any(MouseEvent), 'custom();', 'js', handler.target);
    });

    it('uses an empty custom button language when the target has no lang dataset', () => {
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'custom();');
      delete handler.target.dataset.lang;
      const onClick = vi.fn();
      handler.$cherry.options.engine.syntax.codeBlock = {
        customBtns: [{ html: '<span class="custom">C</span>', onClick }],
      };

      handler.$showBtn(false);
      const customButton = handler.container.querySelector('.cherry-code-block-custom-btn') as HTMLElement;
      customButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(onClick).toHaveBeenCalledWith(expect.any(MouseEvent), 'custom();', '', handler.target);
      expect(handler.container.querySelector('#code-preview-lang-select')).toBeNull();
      expect(handler.container.querySelector('.cherry-edit-code-block')).toBeNull();
    });

    it('routes copy and collapse button clicks through their toolbar handlers', () => {
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'toolbar();');
      handler.target.classList.add('cherry-code-expand');
      const mask = document.createElement('div');
      mask.className = 'cherry-mask-code-block';
      handler.target.appendChild(mask);
      handler.$copyCodeBlock = vi.fn();
      handler.$expandCodeBlock = vi.fn();

      handler.$showBtn(true);
      const copyButton = handler.container.querySelector('.cherry-copy-code-block') as HTMLElement;
      const collapseButton = handler.container.querySelector('.cherry-unExpand-code-block') as HTMLElement;
      copyButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      collapseButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));

      expect(handler.parent.$removeAllPreviewerBubbles).toHaveBeenCalledWith('click');
      expect(handler.$copyCodeBlock).toHaveBeenCalledTimes(1);
      expect(handler.$expandCodeBlock).toHaveBeenCalledWith(false, expect.any(MouseEvent));
      expect(collapseButton.classList.contains('hidden')).toBe(false);
    });

    it.each([
      ['> // ```\n> next', ''],
      ['> > ```\n> next', ''],
      ['> // ```\n> next\n', '\nafter'],
      ['> > ```\n> next\n', 'after'],
      ['> > ```\n> next\n', '\n```js\nother\n```'],
    ])('未闭合引用围栏只替换原文并精确撤销 %j %j', (body, tail) => {
      const open = '> ```js\n';
      const source = open + body + tail;
      const handler = createHandler(source);
      handler.$cherry.options.engine.syntax.codeBlock = { selfClosing: true };
      setupCodeBlockTarget(handler);
      if (tail.includes('```js')) handler.previewerDom.append(handler.target.cloneNode());
      expect(handler.$findCodeInEditor()).toBe(true);
      const { view } = handler.codeMirror;
      handler.codeMirror.state = view.state;
      handler.codeMirror.dispatch = vi.fn((spec) => {
        view.state = view.state.update(spec).state;
      });
      handler.codeBlockEditor.info.codeBlockNode = handler.target;
      handler.$drawEditor();
      const input = handler.codeBlockEditor.editorDom.inputDom as EditorView;
      expect(input.state.doc.toString()).toBe(body);
      input.dispatch({ changes: { from: 0, to: body.length, insert: '> edited' } });
      expect(view.state.doc.toString()).toBe(`${open}> edited${tail ? '\n' : ''}${tail}`);
      expect(undo(input)).toBe(true);
      expect(view.state.doc.toString()).toBe(source);
      handler.$remove();
    });

    it.each([
      ['~~~js', 'selected\n\n', '~~~', 'changed'],
      ['> ```js', '> selected\n> >\n', '>```', '> changed'],
      ['>>~~~js', '>> selected\n', '> > ~~~~', '> > changed'],
      ['>```js', '', '> ```', '> added'],
    ])('预览框 %s 全选替换和撤销时保留结束围栏及后文', (open, body, close, replacement) => {
      const source = `${open}\n${body}${close}\n后文`;
      const handler = createHandler(source);
      setupCodeBlockTarget(handler);
      handler.$findCodeInEditor();
      const { view } = handler.codeMirror;
      handler.codeMirror.state = view.state;
      handler.codeMirror.dispatch = vi.fn((spec) => {
        view.state = view.state.update(spec).state;
      });
      handler.codeBlockEditor.info.codeBlockNode = handler.target;
      handler.$drawEditor();
      const input = handler.codeBlockEditor.editorDom.inputDom as EditorView;
      expect(handler.container.contains(input.dom)).toBe(true);
      expect(input.state.doc.toString()).toBe(body);
      input.dispatch({ changes: { from: 0, to: input.state.doc.length, insert: replacement } });
      expect(view.state.doc.toString()).toBe(`${open}\n${replacement}\n${close}\n后文`);
      expect(undo(input)).toBe(true);
      expect(view.state.doc.toString()).toBe(source);
      handler.$remove();
    });

    it('suppresses editor controls for mermaid source toolbar panels', () => {
      const handler = createHandler();
      setupCodeBlockTarget(handler, 'graph TD;');
      const panel = document.createElement('div');
      panel.className = 'cherry-mermaid-source-toolbar-panel';
      panel.appendChild(handler.target);
      handler.previewerDom.appendChild(panel);

      handler.$showBtn(true);

      expect(handler.container.querySelector('#code-preview-lang-select')).toBeNull();
      expect(handler.container.querySelector('.cherry-edit-code-block')).toBeNull();
      expect(handler.container.querySelector('.cherry-copy-code-block')).toBeTruthy();
    });

    it('updates container and nested editor dimensions from measured positions', () => {
      const handler = createHandler();
      const parent = handler.previewerDom.parentNode as HTMLElement;
      handler.codeBlockEditor.info.codeBlockNode = handler.target;
      const inputDiv = document.createElement('div');
      const editorWrapper = document.createElement('div');
      handler.codeBlockEditor.editorDom.inputDiv = inputDiv;
      handler.codeBlockEditor.editorDom.inputDom = { dom: editorWrapper, destroy: vi.fn() };
      handler.target.style.fontSize = '18px';
      handler.target.style.fontFamily = 'monospace';
      handler.target.getBoundingClientRect = vi.fn(() => createRect({ top: 50, left: 70, width: 180, height: 60 }));
      parent.getBoundingClientRect = vi.fn(() => createRect({ top: 10, left: 20, height: 300 }));

      handler.$updateContainerPosition();
      handler.$updateEditorPosition();

      expect(handler.container.style.width).toBe('180px');
      expect(handler.container.style.top).toBe('40px');
      expect(handler.container.style.left).toBe('50px');
      expect(inputDiv.style.width).toBe('180px');
      expect(inputDiv.style.height).toBe('70px');
      expect(editorWrapper.style.fontSize).toBe('18px');
      expect(editorWrapper.style.lineHeight).toBe('1.8em');
      expect(editorWrapper.style.zIndex).toBe('1');
    });

    it('sets style only when the measured value differs', () => {
      const handler = createHandler();
      const element = document.createElement('div');
      const rect = { width: 20 };
      element.getBoundingClientRect = vi.fn(() => rect as DOMRect);

      handler.setStyle(element, 'width', '40px');

      expect(element.style.width).toBe('40px');
    });

    it('calculates code block position relative to the preview parent', () => {
      const handler = createHandler();
      const parent = handler.previewerDom.parentNode as HTMLElement;
      handler.codeBlockEditor.info.codeBlockNode = handler.target;
      const targetRect = { top: 30, left: 50, width: 120, height: 40 };
      const parentRect = { top: 10, left: 20, height: 300 };
      handler.target.getBoundingClientRect = vi.fn(() => targetRect as DOMRect);
      parent.getBoundingClientRect = vi.fn(() => parentRect as DOMRect);

      expect(handler.$getPosition()).toEqual({
        top: 20,
        height: 40,
        width: 120,
        left: 30,
        maxHeight: 300,
      });
    });
  });
});
