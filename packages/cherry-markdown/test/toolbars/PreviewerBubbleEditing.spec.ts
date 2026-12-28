import { history, undo } from '@codemirror/commands';
import { EditorState, Transaction, type TransactionSpec } from '@codemirror/state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import { createRect } from '../helpers/previewer';
import { createPreviewerBubble } from '../helpers/previewerBubble';

let fixture: ReturnType<typeof createPreviewerBubble>;

beforeEach(() => {
  fixture = createPreviewerBubble();
});

afterEach(() => {
  fixture.bubble.destroy();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function attachEditor(bubble: ReturnType<typeof createPreviewerBubble>['bubble'], markdown: string) {
  let state = EditorState.create({ doc: markdown, extensions: [history()] });
  const dispatch = vi.fn((spec: TransactionSpec) => {
    state = spec instanceof Transaction ? spec.state : state.update(spec).state;
  });
  const view = {
    get state() {
      return state;
    },
    dispatch,
  };
  const editor = {
    editor: { view },
    dealSpecialWords: vi.fn(),
  };
  Reflect.set(bubble.$cherry, 'lastMarkdownText', markdown);
  Reflect.set(bubble, 'editor', editor);
  Reflect.set(bubble.previewer, 'editor', editor);
  return { editor, view, dispatch, getMarkdown: () => state.doc.toString() };
}

function renderEditor(bubble: ReturnType<typeof createPreviewerBubble>['bubble'], markdown: string) {
  const editor = attachEditor(bubble, markdown);
  const engine = new CherryEngine({});
  Reflect.set(bubble.$cherry, 'engine', engine);
  Object.assign(engine.$cherry, { editor: editor.editor });
  bubble.previewer.refresh(engine.makeHtml(markdown));
  return { ...editor, engine };
}

describe('toolbars/PreviewerBubble checkbox editing', () => {
  it('toggles the matching unchecked checkbox through real CodeMirror state', () => {
    const { bubble, previewerDom } = fixture;
    const editor = attachEditor(bubble, '- [ ] first\n- [x] second');
    previewerDom.innerHTML = [
      '<ul>',
      '<li><i class="ch-icon ch-icon-square"></i></li>',
      '<li><i class="ch-icon ch-icon-check"></i></li>',
      '</ul>',
    ].join('');
    const checkbox = previewerDom.querySelector('.ch-icon-square');

    bubble.$dealCheckboxClick({ target: checkbox });

    expect(editor.getMarkdown()).toBe('- [x] first\n- [x] second');
    expect(editor.dispatch).toHaveBeenCalledTimes(2);
  });

  it('toggles the matching checked checkbox off and ignores unmatched DOM checkboxes', () => {
    const { bubble, previewerDom } = fixture;
    const editor = attachEditor(bubble, '- [ ] first\n- [x] second');
    previewerDom.innerHTML = [
      '<ul>',
      '<li><i class="ch-icon ch-icon-square"></i></li>',
      '<li><i class="ch-icon ch-icon-check"></i></li>',
      '</ul>',
      '<p><i class="ch-icon ch-icon-square"></i></p>',
    ].join('');
    const listIcons = previewerDom.querySelectorAll('li .ch-icon-square, li .ch-icon-check');

    bubble.$dealCheckboxClick({ target: listIcons[1] });
    expect(editor.getMarkdown()).toBe('- [ ] first\n- [ ] second');

    editor.dispatch.mockClear();
    bubble.$dealCheckboxClick({ target: previewerDom.querySelector('p .ch-icon-square') });
    expect(editor.dispatch).not.toHaveBeenCalled();
  });

  it('ignores inline prose checkbox icons when mapping click index to markdown', () => {
    const { bubble, previewerDom } = fixture;
    const editor = attachEditor(bubble, '说明：本单使用可勾选复选框（- [ ]）记录\n- [ ] first\n- [ ] second');
    previewerDom.innerHTML = [
      '<p>说明：本单使用可勾选复选框（- <i class="ch-icon ch-icon-square"></i> ）记录</p>',
      '<ul>',
      '<li class="check-list-item"><i class="ch-icon ch-icon-square"></i> first</li>',
      '<li class="check-list-item"><i class="ch-icon ch-icon-square"></i> second</li>',
      '</ul>',
    ].join('');
    const firstListCheckbox = previewerDom.querySelector('li .ch-icon-square');

    bubble.$dealCheckboxClick({ target: firstListCheckbox });

    expect(editor.getMarkdown()).toBe('说明：本单使用可勾选复选框（- [ ]）记录\n- [x] first\n- [ ] second');
  });

  // taskLines: the source line (from 0) of each checkbox in the rendered preview, -1 if the click changes nothing
  it.each([
    ['uppercase X', '- [X] first\n- [x] second\n- [ ] third', [1, 2]],
    ['asterisk list', '* [ ] first\n* [x] second', [0, 1]],
    ['nested list', '- [ ] first\n    * [ ] child\n    + [x] done\n- [ ] second', [0, 1, 2, 3]],
    ['two lists with a paragraph between them', '* [ ] first\n\ntext\n\n- [ ] second\n- [ ] third', [0, 4, 5]],
    ['quoted task', '> - [ ] quote\n\n- [ ] next\n- [ ] last', [0, 2, 3]],
    ['quoted uppercase X', '> - [X] quote\n\n- [ ] next\n- [ ] last', [2, 3]],
    ['indented code', 'text\n\n    * [ ] code\n\n- [ ] next\n- [ ] last', [4, 5]],
    ['formula and one-line details', '$$\n* [ ] hidden\n$$\n\n- [ ] live\n\n<details open><summary>More</summary>- [ ] inside</details>', [4, -1]],
    ['formula and a task split over two lines', '$$\n* [ ] hidden\n$$\n\n- [ ] live\n\n* \n[ ] split', [4, -1]],
    ['uppercase X and a formula', '- [X] first\n- [ ] second\n\n$$\n* [ ] hidden\n$$', [1]],
    ['tab in the brackets', '- [\t] first\n- [ ] second', [0, 1]],
    ['full-width space in the brackets', '- [\u3000] first\n- [ ] second', [0, 1]],
    ['items with the same text', '* [ ] task\n* [ ] task\n* [ ] task 10', [-1, -1, 2]],
    ['text that starts another text', '* [ ] task 1\n* [ ] task 10', [0, 1]],
    ['split item and a hidden copy', '$$\n* [ ] task\n$$\n\n* \n[ ] task', [-1]],
    ['text with markup', '- [X] first\n- [ ] **bold** `code`\n- [ ] [link](https://example.com)', [1, 2]],
    ['text with a time and an exclamation mark', '- [X] first\n- [ ] call (at 10:30), now!\n- [ ] last', [1, 2]],
    ['text with an HTML tag', '- [X] first\n- [ ] <b>second</b>\n- [ ] last', [1, 2]],
    ['colored text and a hidden copy', '$$\n* [ ] red\n$$\n\n- [ ] !!#f00 red!!', [4]],
    ['emoji code and a hidden copy', '$$\n* [ ] 😄 task\n$$\n\n- [ ] :smile: task', [4]],
    ['asterisk item with an emoji code and a hidden copy', '$$\n* [ ] 😄 task\n$$\n\n* [ ] :smile: task', [-1]],
    ['link in angle brackets and a hidden copy', '$$\n* [ ] https://a.example\n$$\n\n- [ ] <https://a.example>', [4]],
    ['asterisk item with a link in angle brackets and a hidden copy', '$$\n* [ ] https://a.example\n$$\n\n* [ ] <https://a.example>', [-1]],
    ['link with an uppercase scheme and a hidden copy', '$$\n* [ ] https://a.example\n$$\n\n- [ ] HTTPS://a.example', [4]],
    ['text on the next line', '* [ ] first\n  more\n* [ ] second', [0, 2]],
    ['image description that is not in the preview text', '- [ ] Pack ![red](red.svg) shirts\n- [ ] Pack ![shirts](shirts.svg)', [0, 1]],
    ['indented code with the text of a colored task', 'text\n\n    * [ ] Send report\n\n- [ ] Send !!#f00 report!!', [4]],
    ['indented code with the text of a task with a spaced link', 'text\n\n    * [ ] Send it now\n\n- [ ] Send [it] (https://a.example) now', [4]],
    ['text with a color name and a hidden copy', '$$\n* [ ] Send report\n$$\n\n- [ ] Send !!red report!!', [4]],
    ['reference link and a hidden copy', '$$\n* [ ] Send report now\n$$\n\n- [ ] Send [report][name] now\n\n[name]: https://a.example', [4]],
    ['HTML attribute with > and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read <b title="x>y">the guide</b> now', [4]],
    ['link address with brackets and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read [the guide](https://a.example/a_(b)c) now', [4]],
    ['link title with a bracket and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read [the guide](https://a.example "a) b") now', [4]],
    ['link with a target and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read [the guide](https://a.example){target=_blank} now', [4]],
    ['link with a space before the address and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read [the guide] (https://a.example) now', [4]],
    ['escaped bracket before the address and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read [the guide]\\(url) now', [4]],
    ['escaped bracket in the address and a hidden copy', '$$\n* [ ] Read the guide now\n$$\n\n- [ ] Read [the guide](https://a.example/a\\)b) now', [4]],
    ['link words that are also a reference name and a hidden copy', '$$\n* [ ] Read the guide(https://a.example) now\n$$\n\n- [ ] Read [the guide](https://a.example) now\n\n[the guide]: https://b.example', [4]],
    ['short link and indented code with its text', 'text\n\n    * [ ] Read a.example now\n\n- [ ] Read https://a.example now', [4], { engine: { syntax: { autoLink: { enableShortLink: true } } } }],
    ['footnote', 'text[^1]\n\n[^1]: note\n* [ ] note task\n\n- [ ] next\n- [ ] last', [5, 6, 3]],
  ])('changes only the source line of the clicked checkbox: %s', (_name, markdown, taskLines, options) => {
    const { bubble, previewerDom } = fixture;
    previewerDom.innerHTML = new CherryEngine(options ?? {}).makeHtml(markdown);
    const checkboxes = previewerDom.querySelectorAll('li .ch-icon-square, li .ch-icon-check');

    expect(checkboxes).toHaveLength(taskLines.length);
    taskLines.forEach((taskLine, index) => {
      const editor = attachEditor(bubble, markdown);
      const expected = markdown.split('\n');
      if (taskLine !== -1) {
        expected[taskLine] = expected[taskLine].replace(/\[(.)\]/, (_mark, state) => (/\s/.test(state) ? '[x]' : '[ ]'));
      }

      bubble.$dealCheckboxClick({ target: checkboxes[index] });

      expect(editor.getMarkdown()).toBe(expected.join('\n'));
    });
  });
});

describe('toolbars/PreviewerBubble image Markdown selection', () => {
  it('finds image extension syntax and records its exact editor range', () => {
    const { bubble, previewerDom } = fixture;
    const editor = renderEditor(bubble, 'before\n![alt #100px #border #center](photo.png)\nafter');

    const image = previewerDom.querySelector('img');

    expect(bubble.beginChangeImgValue(image)).toBe(true);

    const { from, to } = editor.view.state.selection.main;
    expect(editor.view.state.doc.sliceString(from, to)).toBe('#100px #border #center');
  });

  it('records an empty extension range and rejects a mismatched image', () => {
    const { bubble, previewerDom } = fixture;
    const editor = renderEditor(bubble, '![alt](photo.png)');
    previewerDom.insertAdjacentHTML('beforeend', '<img src="other.png" alt="other">');

    expect(bubble.beginChangeImgValue(previewerDom.querySelector('img'))).toBe(true);
    expect(editor.view.state.selection.main.empty).toBe(true);
    expect(editor.view.state.selection.main.from).toBe(5);

    expect(bubble.beginChangeImgValue(previewerDom.querySelectorAll('img')[1])).toBe(false);
  });

  it.each([
    ['', null],
    [' #right', 'right'],
    [' #float-left', 'float-left'],
    [' #float-right', 'float-right'],
  ] as const)('对齐按钮忽略代码中的 #center，实际对齐为 %s', (align, active) => {
    const { bubble, cherry, previewerDom, wrapperDom } = fixture;
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({
      alignCenter: 'center',
      alignRight: 'right',
      alignFloatLeft: 'float-left',
      alignFloatRight: 'float-right',
    }));
    const markdown = `![a \`#center\` b${align}](dog.png)`;
    const editor = renderEditor(bubble, markdown);
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, 120, 80));
    bubble.$showImgPreviewerBubbles(previewerDom.querySelector('img')!, new MouseEvent('click'));
    const selected = wrapperDom.querySelector('.img-tool-button.active');
    expect(selected?.getAttribute('title') ?? null).toBe(active);
    wrapperDom.querySelector<HTMLElement>('.img-tool-button[title="center"]')!.click();
    expect(editor.getMarkdown()).toBe('![a `#center` b #center](dog.png)');
  });

  it.each(['`#B`', '``#B #center #90px``'])('行内代码 %s 中的指令不参与选区和属性写回', (code) => {
    const { bubble, previewerDom } = fixture;
    const markdown = `![a ${code} b](dog.png)`;
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    expect(editor.view.state.selection.main.empty).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(`![a ${code} b #B](dog.png)`);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(markdown);
    bubble.changeImgStyle(image, 'right');
    bubble.changeImgSize(image, { width: 120, height: 70 });
    expect(editor.getMarkdown()).toBe(`![a ${code} b #right #120px #70px](dog.png)`);
  });

  it('selects draw.io payloads and requests special-word refresh', () => {
    const markdown = [
      'prefix',
      '![diagram](data:image/png;base64,AAAA){data-type=drawio data-xml=%3CmxGraphModel%3E}',
    ].join('\n');
    const { bubble, previewerDom } = fixture;
    const editor = attachEditor(bubble, markdown);
    previewerDom.innerHTML = '<img data-type="drawio" src="data:image/png;base64,AAAA" data-xml="%3CmxGraphModel%3E">';

    expect(bubble.beginChangeDrawioImg(previewerDom.querySelector('img'))).toBe(true);
    expect(editor.editor.dealSpecialWords).toHaveBeenCalledOnce();
    expect(editor.view.state.selection.main.from).toBeGreaterThan(markdown.indexOf('!['));
    expect(editor.view.state.selection.main.to).toBeGreaterThan(editor.view.state.selection.main.from);
  });

  it('returns false when a draw.io preview has no matching Markdown payload', () => {
    const { bubble, previewerDom } = fixture;
    attachEditor(bubble, '![diagram](data:image/png;base64,AAAA){data-type=drawio data-xml=one}');
    previewerDom.innerHTML = [
      '<img data-type="drawio" src="different">',
      '<img data-type="drawio" src="another">',
    ].join('');

    expect(bubble.beginChangeDrawioImg(previewerDom.querySelector('img'))).toBe(false);
  });
});

describe('toolbars/PreviewerBubble image Markdown updates', () => {
  function editImage(alt: string) {
    const { bubble, previewerDom } = fixture;
    const markdown = `![${alt}](photo.png#right "title #B"){loading=lazy}`;
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    return { bubble, image, editor, markdown };
  }

  it.each(['dog#Blue', 'dog#100pxwide', 'dog#left中文', 'dog#right-aligned', '🐶 #Shadow #RIGHT'])(
    '保留描述 %s 以及地址和标题中的标签',
    (alt) => {
      const { bubble, image, editor, markdown } = editImage(alt);
      bubble.changeImgSize(image, { width: 150, height: 75 });
      expect(editor.getMarkdown()).toBe(markdown.replace(alt, `${alt} #150px #75px`));
    },
  );

  it.each([1, 2, 3, 4])('连续 %i 个反斜杠只在奇数时转义指令', (count) => {
    const prefix = 'x ' + '\\'.repeat(count);
    const { bubble, image, editor, markdown } = editImage(prefix + '#B');
    expect(image.classList.contains('cherry-img-deco-border')).toBe(count % 2 === 0);
    bubble.changeImgStyle(image, 'border');
    const expected = count % 2 ? prefix + '#B #B' : prefix + ' ';
    expect(editor.getMarkdown()).toBe(markdown.replace(prefix + '#B', expected));
    bubble.previewer.refresh(editor.engine.makeHtml(editor.getMarkdown()));
    expect(bubble.previewerDom.querySelector('img')?.getAttribute('src')).toContain('photo.png');
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['x \\#border #B', 'x \\#border'],
    ['x \\ #B', 'x \\ '],
    ['x #B#Blue', 'x #Blue'],
    ['x #B#S#left', 'x #S#left'],
    ['x #B#border', 'x'],
    ['x \\\\#B #border', 'x \\\\ '],
    ['x #B 说明', 'x 说明'],
    ['x \\`#B`', 'x \\``'],
  ])('关闭边框时保留分隔和转义文本 %s', (alt, expected) => {
    const { bubble, image, editor, markdown } = editImage(alt);
    expect(image.classList.contains('cherry-img-deco-border')).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(markdown.replace(alt, expected));
    bubble.previewer.refresh(editor.engine.makeHtml(editor.getMarkdown()));
    expect(bubble.previewerDom.querySelector('img')?.getAttribute('src')).toContain('photo.png');
  });

  it('转义的尺寸、对齐和装饰不参与选择或连续写回', () => {
    const alt = 'x \\#left \\#100px \\#shadow \\#R';
    const { bubble, image, editor, markdown } = editImage(alt);
    expect(image.className).toBe('');
    expect(image.style.width).toBe('');
    expect(editor.view.state.selection.main.empty).toBe(true);
    bubble.changeImgStyle(image, 'center');
    bubble.changeImgSize(image, { width: 120, height: 60 });
    expect(editor.getMarkdown()).toBe(markdown.replace(alt, alt + ' #center #120px #60px'));
  });

  it('关闭边框时只删除完整的 #B 和 #border，保留同前缀描述及其他指令', () => {
    const { bubble, image, editor, markdown } = editImage('图#Blue#B猫#B#bordered#border#S');
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(markdown.replace('#B#bordered#border#S', '#bordered#S'));
  });

  it('空描述可以连续插入和删除属性', () => {
    const { bubble, image, editor, markdown } = editImage('');
    bubble.changeImgStyle(image, 'border');
    bubble.changeImgStyle(image, 'center');
    expect(editor.getMarkdown()).toBe(markdown.replace('![]', '![#B #center]'));
    bubble.changeImgStyle(image, 'clear-align');
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it('一次撤销恢复原始尺寸和描述，下一次操作使用恢复后的源码', () => {
    const { bubble, image, editor, markdown } = editImage('dog#Blue#auto#100px#left');
    bubble.changeImgSize(image, { width: 150, height: 75 });
    const change = editor.dispatch.mock.calls.find(([spec]) => spec instanceof Transaction && spec.docChanged)?.[0];
    expect(change instanceof Transaction && change.annotation(Transaction.userEvent)).toBe('api');
    expect(editor.getMarkdown()).toContain('[dog#Blue#150px #75px#left]');
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'clear-align');
    expect(editor.getMarkdown()).toBe(markdown.replace('#left', ''));
  });

  it('连续修改只替换目标指令，保留中间描述和其他指令的原始写法', () => {
    const { bubble, image, editor } = editImage('dog#centered#left#B#100px#200px 描述 #shadow');
    bubble.changeImgSize(image, { width: 150, height: 75 });
    expect(editor.getMarkdown()).toContain('[dog#centered#left#B#150px #75px 描述 #shadow]');
    bubble.changeImgStyle(image, 'border');
    bubble.changeImgStyle(image, 'right');
    expect(editor.getMarkdown()).toContain('[dog#centered#right#150px #75px 描述 #shadow]');
    bubble.changeImgStyle(image, 'clear-align');
    bubble.changeImgStyle(image, 'shadow');
    expect(editor.getMarkdown()).toContain('[dog#centered#150px #75px 描述]');
  });

  it.each(['border', 'shadow', 'radius', 'float-left', 'center'])('添加再清除 %s 后恢复原文', (type) => {
    const { bubble, image, editor, markdown } = editImage('dog#Blue');
    bubble.changeImgStyle(image, type);
    expect(editor.getMarkdown()).not.toBe(markdown);
    bubble.changeImgStyle(image, ['center', 'float-left'].includes(type) ? 'clear-align' : type);
    expect(editor.getMarkdown()).toBe(markdown);
  });
});
