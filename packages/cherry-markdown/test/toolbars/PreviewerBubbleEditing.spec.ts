import { history, redo, undo } from '@codemirror/commands';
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
    const editor = attachEditor(bubble, 'before\n![alt #100px #border #center](photo.png)\nafter');
    previewerDom.innerHTML = '<img src="photo.png" alt="alt">';
    const image = previewerDom.querySelector('img');
    bubble.totalImgs = 1;
    bubble.imgIndex = 0;

    expect(bubble.beginChangeImgValue(image)).toBe(true);

    expect(bubble.imgSize.trim()).toBe('#100px');
    expect(bubble.imgDeco).toBe('#border');
    expect(bubble.imgAlign).toBe('#center');
    expect(bubble.imgHasExtend).toBe(true);
    expect(bubble.imgLeadingSpacePos).toBe(bubble.imgExtendFrom - 1);
    expect(editor.view.state.selection.main.from).toBe(bubble.imgExtendFrom);
    expect(editor.view.state.selection.main.to).toBe(bubble.imgExtendTo);
  });

  it('records an empty extension range and rejects a mismatched image', () => {
    const { bubble, previewerDom } = fixture;
    attachEditor(bubble, '![alt](photo.png)');
    previewerDom.innerHTML = '<img src="photo.png"><img src="other.png">';
    bubble.totalImgs = 1;
    bubble.imgIndex = 0;

    expect(bubble.beginChangeImgValue(previewerDom.querySelector('img'))).toBe(true);
    expect(bubble.imgHasExtend).toBe(false);
    expect(bubble.imgLeadingSpacePos).toBe(-1);

    bubble.totalImgs = 2;
    expect(bubble.beginChangeImgValue(previewerDom.querySelectorAll('img')[1])).toBe(false);
  });

  it('skips earlier image syntax while selecting a later image', () => {
    const { bubble, previewerDom } = fixture;
    const editor = attachEditor(bubble, '![first](one.png)\n![second #80px](two.png)');
    previewerDom.innerHTML = '<img src="one.png"><img src="two.png">';
    bubble.totalImgs = 2;
    bubble.imgIndex = 1;

    expect(bubble.beginChangeImgValue(previewerDom.querySelectorAll('img')[1])).toBe(true);
    expect(bubble.imgSize.trim()).toBe('#80px');
    expect(editor.view.state.selection.main.to).toBeGreaterThan(editor.view.state.selection.main.from);
  });

  it.each([
    {
      attrs: '#120px #90px #B',
      content: [114, 84],
      initial: [120, 90],
      current: [120, 90],
      expected: '#140px #90px #B',
    },
    {
      attrs: '#30% #auto',
      content: [158, 118],
      initial: [158, 118],
      current: [121.5, 91.125],
      expected: '#142px #91px',
    },
  ] as const)('横向拖动 $attrs 以按下时的渲染尺寸为准', ({ attrs, content, initial, current, expected }) => {
    const { bubble, cherry, previewerDom, wrapperDom } = fixture;
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({}));
    const markdown = `![dog ${attrs}](photo.png)`;
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    // 带边框时内容尺寸小于外框，百分比图片则在气泡打开后随容器变窄。
    [image.width, image.height] = content;
    const rect = vi.spyOn(image, 'getBoundingClientRect');
    rect.mockReturnValue(createRect(0, 0, initial[0], initial[1]));
    bubble.$showImgPreviewerBubbles(image, new MouseEvent('click'));
    rect.mockReturnValue(createRect(0, 0, current[0], current[1]));
    const point = wrapperDom.querySelector('.cherry-previewer-img-size-handler__points-rightMiddle')!;
    const drag = (...moves: number[]) => {
      point.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      for (const clientX of moves) document.dispatchEvent(new MouseEvent('mousemove', { clientX }));
      document.dispatchEvent(new MouseEvent('mouseup'));
    };
    drag(20, 0);
    expect(editor.getMarkdown()).toBe(markdown);
    drag(20);
    expect(editor.getMarkdown()).toBe(`![dog ${expected}](photo.png)`);
  });

  it('拖动图片只在松手时写回，支持一步撤销和重做', () => {
    const { bubble, cherry, previewerDom, wrapperDom } = fixture;
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({}));
    const markdown = '![dog](photo.png)';
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, 120, 90));
    bubble.$showImgPreviewerBubbles(image, new MouseEvent('click'));
    const point = wrapperDom.querySelector('.cherry-previewer-img-size-handler__points-rightBottom')!;
    point.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    for (const clientX of [20, 40]) {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX }));
      expect(editor.getMarkdown()).toBe(markdown);
    }
    document.dispatchEvent(new MouseEvent('mouseup'));
    const resized = '![dog #160px #120px](photo.png)';
    expect(editor.getMarkdown()).toBe(resized);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
    expect(redo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(resized);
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
  it('replaces and then clears an existing extension selection', () => {
    const { bubble } = fixture;
    const editor = attachEditor(bubble, '![alt #border](photo.png)');
    bubble.imgExtendFrom = 6;
    bubble.imgExtendTo = 13;
    bubble.imgLeadingSpacePos = 5;
    bubble.imgHasExtend = true;
    bubble.imgChangeBaseState = editor.view.state;
    bubble.imgSize = '#120px';
    bubble.imgAlign = '#center';

    bubble.changeImgValue();
    expect(editor.getMarkdown()).toBe('![alt #120px #center](photo.png)');
    expect(bubble.imgExtendTo - bubble.imgExtendFrom).toBe('#120px #center'.length);

    bubble.imgSize = '';
    bubble.imgAlign = '';
    bubble.changeImgValue();
    expect(editor.getMarkdown()).toBe('![alt](photo.png)');
    expect(bubble.imgHasExtend).toBe(false);
  });

  it('inserts extension syntax when the image has no existing extension', () => {
    const { bubble } = fixture;
    const editor = attachEditor(bubble, '![alt](photo.png)');
    bubble.imgExtendFrom = 5;
    bubble.imgExtendTo = 5;
    bubble.imgHasExtend = false;
    bubble.imgSize = '#80px';
    bubble.imgDeco = '#R';

    bubble.changeImgValue();

    expect(editor.getMarkdown()).toBe('![alt #80px #R](photo.png)');
    expect(bubble.imgLeadingSpacePos).toBe(5);
    expect(bubble.imgHasExtend).toBe(true);
  });

  it('clears an extension using its range when no leading-space position is recorded', () => {
    const { bubble } = fixture;
    const editor = attachEditor(bubble, '![alt #B](photo.png)');
    bubble.imgExtendFrom = 6;
    bubble.imgExtendTo = 8;
    bubble.imgLeadingSpacePos = -1;
    bubble.imgHasExtend = true;

    bubble.changeImgValue();

    expect(editor.getMarkdown()).toBe('![alt ](photo.png)');
    expect(bubble.imgExtendFrom).toBe(6);
  });
});
