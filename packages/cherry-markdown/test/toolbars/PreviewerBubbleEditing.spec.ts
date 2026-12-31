import { history, redo, undo } from '@codemirror/commands';
import { EditorState, Transaction, type TransactionSpec } from '@codemirror/state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import { hashHex } from '../../src/utils/hash';
import { ImageSource, ImageSourceTracker } from '../../src/utils/imageSource';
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

function renderEditor(
  bubble: typeof fixture.bubble,
  markdown: string,
  options: ConstructorParameters<typeof CherryEngine>[0] = {},
) {
  const editor = attachEditor(bubble, markdown);
  const engine = new CherryEngine(options);
  Object.assign(bubble.$cherry, { engine, options: engine.$cherry.options });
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

  function expectImageEdit(markdown: string, expected: string, index = 0) {
    const { bubble, previewerDom } = fixture;
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelectorAll('img')[index];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(expected);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  }

  it.each([
    ['空格', 'one', ' ', 0],
    ['制表符', 'one', '\t', 1],
    ['软换行', 'one\n first', '', 0],
    ['三行描述', 'one\n first\n end', '  ', 1],
    ['完全相同的图片', 'two', '', 1],
  ] as const)('只修改点击的同地址图片并可撤销：%s', (_, first, space, index) => {
    const { bubble, previewerDom } = fixture;
    const images = [`![${first}#80px]${space}(photo.png)`, '![two#80px](photo.png)'];
    const editor = renderEditor(bubble, images.join(' '));
    const image = previewerDom.querySelectorAll('img')[index];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    const { from, to } = editor.view.state.selection.main;
    expect(editor.view.state.sliceDoc(from, to)).toBe('#80px');
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(
      images.map((md, i) => (i === index ? md.replace('#80px', '#80px #B') : md)).join(' '),
    );
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(images.join(' '));
  });

  it('混排时跳过代码、转义、引用和 HTML，保留外层链接、图片标题及扩展属性', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = [
      '```md',
      '![code](photo.png)',
      '```',
      '`![inline](photo.png)` \\![escaped](photo.png) ![ref][id]',
      '<img src="photo.png" alt="html">',
      '[![one\n  first] (photo.png "title #B"){width=50}](link) ![two](photo.png)',
    ].join('\n');
    const editor = renderEditor(bubble, markdown);

    const image = previewerDom.querySelector<HTMLImageElement>('img[data-cherryimg]')!;
    expect(bubble.beginChangeImgValue(previewerDom.querySelector('img:not([data-cherryimg])'))).toBe(false);
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgSize(image, { width: 120, height: 70 });
    expect(editor.getMarkdown()).toBe(markdown.replace('first]', 'first #120px #70px]'));
  });

  it.each([
    ['注释与 HTML 数量抵消', '<!-- ![real] (photo.png) -->\n\n', 'real', 'real', 'html', 'photo.png'],
    ['同描述不同地址', '', 'same', 'same', 'same', 'photo.png?v=2'],
    ['实体', '', 'a &amp; b', 'a & b', 'html', 'photo.png'],
    ['行内代码', '', 'a `fn(x)` b', 'a <code>fn(x)</code> b', 'html', 'photo.png'],
  ])('混排只允许编辑正文图片并能撤销：%s', (_, prefix, alt, rendered, htmlAlt, src) => {
    const { bubble, previewerDom } = fixture;
    const html = `<img src="${src}" alt="${htmlAlt}">`;
    const markdown = `${prefix}![${alt}](photo.png)\n\n${html}`;
    const editor = renderEditor(bubble, markdown);
    const [image, raw] = previewerDom.querySelectorAll('img');
    expect(image.alt).toBe(rendered);
    expect(bubble.beginChangeImgValue(raw)).toBe(false);
    bubble.changeImgStyle(raw, 'border');
    expect(editor.dispatch).not.toHaveBeenCalled();
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(`${prefix}![${alt} #B](photo.png)\n\n${html}`);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['缩进代码', '    ![same](photo.png)'],
    ['引用围栏', '> ~~~md\n> ![same](photo.png)\n> ~~~'],
  ])('渲染与定位跳过%s和同名 HTML，地址改写后仍能编辑第二张图片', (_, code) => {
    const { bubble, previewerDom } = fixture;
    const image = '![same](photo.png)';
    const html = '<img src="photo.png" alt="same">';
    const markdown = [code, image, html, image].join('\n\n');
    const editor = renderEditor(bubble, markdown, {
      callback: { beforeImageMounted: () => ({ src: 'cdn/photo.png' }) },
    });
    const [first, raw, second] = previewerDom.querySelectorAll('img');
    expect(raw.getAttribute('src')).toBe('photo.png');
    expect(second.getAttribute('src')).toBe('cdn/photo.png');
    expect(bubble.beginChangeImgValue(raw)).toBe(false);
    bubble.changeImgStyle(raw, 'border');
    expect(editor.dispatch).not.toHaveBeenCalled();
    expect(bubble.beginChangeImgValue(first)).toBe(true);
    expect(bubble.beginChangeImgValue(second)).toBe(true);
    bubble.changeImgStyle(first, 'shadow'); // 切换目标后，旧图片的回调不能再写入。
    bubble.changeImgStyle(second, 'border');
    expect(editor.getMarkdown()).toBe([code, image, html, '![same #B](photo.png)'].join('\n\n'));
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['直接地址在前', '![same](a.png) ![same][dog]', 0],
    ['引用在前', '![same][dog] ![same](a.png)', 1],
    ['折叠引用', '![same][] ![same](a.png)', 1],
    ['简写引用', '![same] ![same](a.png)', 1],
    ['公式', '$$\n![same](a.png)\n$$\n\n![same][dog]', -1],
    ['Front Matter', '---\ntitle: ![same](a.png)\n---\n\n![same][dog]', -1],
    ['HTML 属性', '<div title="![same](a.png)">text</div>\n\n![same][dog]', -1],
  ] as const)('引用图片不占用直接地址的编辑位置：%s', (_, body, index) => {
    const { bubble, previewerDom } = fixture;
    const markdown = `${body}\n\n[dog]: a.png\n[same]: b.png`;
    const editor = renderEditor(bubble, markdown);
    const images = previewerDom.querySelectorAll('img');
    expect(images).toHaveLength(index < 0 ? 1 : 2);
    const ref = images[index === 0 ? 1 : 0];
    expect(bubble.beginChangeImgValue(ref)).toBe(false);
    bubble.changeImgStyle(ref, 'border');
    expect(editor.dispatch).not.toHaveBeenCalled();
    if (index < 0) return;
    expect(images[index].getAttribute('src')).toBe('a.png');
    expect(bubble.beginChangeImgValue(images[index])).toBe(true);
    bubble.changeImgStyle(images[index], 'border');
    expect(editor.getMarkdown()).toBe(markdown.replace('![same](a.png)', '![same #B](a.png)'));
  });

  it.each([
    ['a &#38; b', 'a & b'],
    ['x ![y] z', 'x ![y] z'],
    ['a \\![b\\] c', 'a ![b] c'],
  ])('按渲染描述定位，编辑和撤销保留源码 %s', (source, alt) => {
    expectImageEdit(`![${source}](dog.png)`, `![${source} #B](dog.png)`);
    expect(fixture.previewerDom.querySelector('img')?.alt).toBe(alt);
  });

  const formula = '$$\n![a & b](dog.png)\n$$';
  const html = '<div title="![a & b](dog.png)">abc</div>';
  it.each([
    [formula, html],
    [html, formula],
  ])('同名公式和 HTML 属性夹着正文图片时只修改正文 %#', (before, after) => {
    const markdown = [before, '![a &#38; b](dog.png)', after].join('\n\n');
    expectImageEdit(markdown, markdown.replace('&#38; b]', '&#38; b #B]'));
    expect(fixture.previewerDom.querySelector('div[title]')?.getAttribute('title')).toBe('![a & b](dog.png)');
  });

  it('折叠引用和两张同名同地址图片相邻时只改最后一张', () => {
    const body = '![same][] ![same](a.png) ';
    const ref = '\n\n[same]: a.png';
    expectImageEdit(body + '![same](a.png)' + ref, body + '![same #B](a.png)' + ref, 2);
    expect(fixture.previewerDom.querySelectorAll('img')).toHaveLength(3);
  });

  it('嵌套描述与源码定位结果不一致时保留渲染，拒绝写回', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = '![a [b] ![c] d](dog.png)';
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    expect(image.alt).toBe('a [b] ![c] d');
    expect(bubble.beginChangeImgValue(image)).toBe(false);
    bubble.changeImgStyle(image, 'border');
    expect(editor.dispatch).not.toHaveBeenCalled();
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['列表', '- ![x](dog.png)'],
    ['表格', '| a | b |\n|---|---|\n| c | ![x](dog.png) |'],
    ['行内代码描述', '![x `#center`](dog.png)'],
    ['行内注释符号', '`<!--` ![other](dog.png) `-->`'],
  ])('公式和 HTML 属性不占用正文图片位置：%s', (_, body) => {
    const prefix = '$$\n![other](dog.png)\n$$\n\n<div title="![other](dog.png)">text</div>\n\n';
    expectImageEdit(prefix + body, prefix + body.replace('](dog.png)', ' #B](dog.png)'));
  });

  it.each([
    'img.png?a=2&b=3',
    'img.png?a=$test',
    'img.png?a=~test',
    'img.png?a=1&amp;b=2',
    'data:image/png;base64,YWJj',
  ])('使用转换前的地址定位并保留原文 %s', (url) => {
    const { bubble, previewerDom } = fixture;
    const markdown = `![x](other.png) ![x](${url})`;
    const editor = renderEditor(bubble, markdown, { callback: { beforeImageMounted: () => ({ src: 'cdn.png' }) } });
    const [first, second] = previewerDom.querySelectorAll('img');
    expect(first.dataset.cherryimg).not.toBe(second.dataset.cherryimg);
    expect(bubble.beginChangeImgValue(second)).toBe(true);
    bubble.changeImgStyle(second, 'border');
    expect(editor.getMarkdown()).toBe(`![x](other.png) ![x #B](${url})`);
  });

  it.each([
    ['行内公式', '$![x](dog.png)$'],
    ['方括号公式', '\\[\n![x](dog.png)\n\\]'],
    ['Front Matter', '---\ntitle: ![x](dog.png)\n---'],
    ['SVG', '<svg><text>![x](dog.png)</text></svg>'],
    ['代码块', '```md\n![x](dog.png)\n```'],
    ['混合缓存', '$a + `![x](dog.png)`$'],
  ])('复用实际渲染范围，%s 与链接内的 $$ 不得导致误写', (_, hidden) => {
    const body = '[price $$](demo) ![x](dog.png) [cost $$](demo)';
    const markdown = [hidden, body].join('\n\n');
    expectImageEdit(markdown, [hidden, body.replace('![x]', '![x #B]')].join('\n\n'));
  });

  const direct = '![x](dog.png)';

  it.each([
    [1, 3, 2],
    [1, 2, 2],
  ])('行内 SVG 清洗后相同，仍只编辑正文直链（隐藏数量 %i、%i、%i）', (a, b, c) => {
    const svg = (n: number) => `a <svg><style>/* ${direct.repeat(n)} */</style><circle r="2"/></svg>`;
    const parts = [svg(a), direct, svg(b), direct, svg(c)];
    const markdown = parts.join(' ');
    parts[1] = '![x #B](dog.png)';
    expectImageEdit(markdown, parts.join(' '));
  });

  it('同一占位符隐藏数量冲突时，即使总数吻合也拒绝定位', () => {
    const parts = [direct, direct.repeat(3), direct.repeat(2)];
    const tracker = new ImageSourceTracker(parts.join(direct));
    for (const part of parts) tracker.recordPlaceholder('~~same$', part);
    expect(tracker.finish(parts.map(() => '~~same$').join(direct))).toBeNull();
  });

  it('嵌套占位符已记录零张图片，同一内层键再隐藏一张时拒绝定位', () => {
    const tracker = new ImageSourceTracker(`plain ${direct} ${direct}`);
    tracker.recordPlaceholder('~~inner$', 'plain');
    tracker.recordPlaceholder('~~outer$', '~~inner$');
    tracker.recordPlaceholder('~~inner$', direct);
    expect(tracker.finish(`~~outer$ ${direct} ~~inner$`)).toBeNull();
  });

  const hidden = '<!-- <div> ![x](dog.png) </div> -->';
  const escaped = '\\` ![x](dog.png) \\`';
  it.each([
    [[escaped, hidden], 0, 0],
    [[hidden, direct, escaped], 0, 1],
    [[hidden, direct, escaped], 1, 2],
    [[hidden, escaped, direct], 0, 1],
    [['<!-- <img> ![x](dog.png) -->', escaped], 0, 1],
  ] as const)('相同图片与嵌套注释不能抵消候选位置 %#', (input, index, target) => {
    const parts: string[] = [...input];
    parts[target] = parts[target].replace('![x]', '![x #B]');
    expectImageEdit(input.join('\n\n'), parts.join('\n\n'), index);
  });

  it.each([
    ['实体', '!&#91;x](dog.png) ', ''],
    ['HTML 实体', '<span title="!&#91;">y</span> ', ''],
    ['表格', '| a | b | c |\n|---|---|---|\n| ` | ', ' | ` |'],
    ['Front Matter', '---\ntitle: "`"\n---\n', ' `tail`'],
    ['重复脚注', 'test[^a]\n\n[^a]: ![y](dog.png)\n\n[^a]: ', ''],
    ['同名重复脚注', 'test[^a]\n\n[^a]: ![x](dog.png)\n\n[^a]: ', ''],
  ])('按生效的来源编辑 %s', (_, before, after) => {
    expectImageEdit(before + direct + after, before + '![x #B](dog.png)' + after);
  });

  it('增量更新交换引用和直链后删除旧标记，只允许编辑直链', () => {
    const { bubble, previewerDom } = fixture;
    const before = '![same](dog.png) ![same][ref]\n\n[ref]: dog.png';
    const after = '![same][ref] ![same](dog.png)\n\n[ref]: dog.png';
    const editor = renderEditor(bubble, before);
    for (const markdown of [after, before, after]) {
      editor.view.dispatch({ changes: { from: 0, to: editor.view.state.doc.length, insert: markdown } });
      Reflect.set(bubble.$cherry, 'lastMarkdownText', markdown);
      bubble.previewer.update(editor.engine.makeHtml(markdown));
      const images = previewerDom.querySelectorAll('img');
      const ref = markdown === after ? 0 : 1;
      expect(images[ref].hasAttribute('data-cherryimg')).toBe(false);
      expect(bubble.previewer.getValue(false)).not.toContain('data-cherryimg');
      expect(bubble.beginChangeImgValue(images[ref])).toBe(false);
      expect(bubble.beginChangeImgValue(images[1 - ref])).toBe(true);
    }
    bubble.changeImgStyle(previewerDom.querySelectorAll('img')[1], 'border');
    expect(editor.getMarkdown()).toBe(after.replace('same](', 'same #B]('));
  });

  it('引用定义标题中的图片不影响正文直链', () => {
    const ref = `\n\n[ref]: dog.png "${direct}"`;
    expectImageEdit(direct + ref, '![x #B](dog.png)' + ref);
  });

  it('脚注重排后跳过多处引用定义，仍可单独编辑夹在中间的同名直链', () => {
    const parts = ['note[^a]', `[^a]: ${direct}`, `[a]: a.png "${direct}"`, direct, `[b]: b.png "${direct}"`];
    const markdown = parts.join('\n\n');
    parts[3] = '![x #B](dog.png)';
    expectImageEdit(markdown, parts.join('\n\n'));
  });

  it('嵌套渲染后仍能定位外层文档的同地址图片', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = `${direct} ${direct}`;
    const editor = renderEditor(bubble, markdown, {
      callback: {
        beforeImageMounted: (srcProp: string, src: string) => {
          bubble.$cherry.engine.makeHtml('nested text');
          return { srcProp, src };
        },
      },
    });
    const second = previewerDom.querySelectorAll('img')[1];
    expect(bubble.beginChangeImgValue(second)).toBe(true);
    bubble.changeImgStyle(second, 'border');
    expect(editor.getMarkdown()).toBe(`${direct} ${direct.replace('](', ' #B](')}`);
  });

  it('额外渲染不覆盖正在显示的图片来源，公开 HTML 不带内部标记', () => {
    const { bubble, previewerDom } = fixture;
    const editor = renderEditor(bubble, direct);
    const image = previewerDom.querySelector('img')!;
    const html = editor.engine.makeHtml('other ![y](cat.png)');
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    expect(html).not.toContain('data-cherryimg');
    expect(editor.engine.makeHtml('![x](dog.png "![x](dog.png)") ![x](dog.png)')).not.toContain('data-cherryimg');
  });

  it('隐藏预览期间更新后保留来源，不移除正文中的同名文本', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = `text data-cherryimg="abcdef0123456789" ${direct}`;
    const editor = renderEditor(bubble, markdown);
    previewerDom.classList.add('cherry-previewer--hidden');
    const prefix = direct + ' ';
    editor.view.dispatch({ changes: { from: 0, insert: prefix } });
    Reflect.set(bubble.$cherry, 'lastMarkdownText', editor.getMarkdown());
    const html = editor.engine.makeHtml(editor.getMarkdown());
    expect(html).toContain('text data-cherryimg="abcdef0123456789"');
    bubble.previewer.update(html);
    expect(bubble.previewer.getValue(false)).not.toContain('<img data-cherryimg');
    previewerDom.classList.remove('cherry-previewer--hidden');
    bubble.previewer.update(bubble.previewer.options.previewerCache.html);
    const second = previewerDom.querySelectorAll('img')[1];
    expect(bubble.beginChangeImgValue(second)).toBe(true);
    bubble.changeImgStyle(second, 'border');
    expect(editor.getMarkdown()).toBe(prefix + markdown.replace(direct, '![x #B](dog.png)'));
  });

  it('相同的缓存块重复出现，插入前文后重新计算位置', () => {
    const { bubble, previewerDom } = fixture;
    const hidden = '```md\n![x](dog.png)\n```\n\n';
    const markdown = `${hidden.repeat(2)}![x](dog.png)`;
    const editor = renderEditor(bubble, markdown);
    const html = editor.engine.makeHtml(markdown);
    expect(editor.engine.makeHtml(markdown)).toBe(html);
    const prefix = '🐶\n\n';
    editor.view.dispatch({ changes: { from: 0, insert: prefix } });
    Reflect.set(bubble.$cherry, 'lastMarkdownText', editor.getMarkdown());
    bubble.previewer.refresh(editor.engine.makeHtml(editor.getMarkdown()));
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(`${prefix}${hidden.repeat(2)}![x #B](dog.png)`);
  });

  it('关闭代码和脚注语法时，反引号中的图片也能按实际渲染顺序编辑', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = '`![x](dog.png)` ![x](dog.png)';
    const editor = renderEditor(bubble, markdown, { engine: { syntax: { codeBlock: false, footnote: false } } });
    const images = previewerDom.querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect(bubble.beginChangeImgValue(images[0])).toBe(true);
    bubble.changeImgStyle(images[0], 'border');
    expect(editor.getMarkdown()).toBe('`![x #B](dog.png)` ![x](dog.png)');
  });

  it.each([0, 1])('展示标题相同的脚注按原始定义区分，点击第 %i 张', (index) => {
    const parts = [`one[^a"] two[^a']`, '[^a"]: ![x](dog.png)', "[^a']: ![x](dog.png)"];
    const markdown = parts.join('\n\n');
    parts[index + 1] = parts[index + 1].replace('![x]', '![x #B]');
    expectImageEdit(markdown, parts.join('\n\n'), index);
  });

  it.each([
    ['标题', '![x](dog.png "$$") ![x](dog.png) ![y](dog.png "$$")', 1],
    ['描述', '![price $$](dog.png) and ![price $$](dog.png)', 1],
    ['HTML 属性', '<span title="<!--">x</span> ![x](dog.png) <span title="-->">y</span>', 0],
  ] as const)('不把%s中的符号当作公式或注释的边界', (_, markdown, index) => {
    expectImageEdit(markdown, markdown.replace(/\]\(dog.png\)(?!.*\]\(dog.png\))/, ' #B](dog.png)'), index);
  });

  it.each([0, 1, 2])('脚注按引用顺序移到文末后仍只修改第 %i 张同名同地址图片', (index) => {
    const md = '![x](dog.png)';
    const parts = ['word[^b][^a]', `[^a]: ${md}`, `[^b]: ${md}`, md];
    const markdown = parts.join('\n\n');
    parts[3 - index] = parts[3 - index].replace('![x]', '![x #B]');
    expectImageEdit(markdown, parts.join('\n\n'), index);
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

  it('文档在点击后发生变化时拒绝写回同地址的其他图片', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = '![a](dog.png) ![b](dog.png)';
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelectorAll('img')[1];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    editor.view.dispatch({ changes: { from: 0, insert: '![new](dog.png) ' } });
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe('![new](dog.png) ' + markdown);
  });

  it('同名候选数量碰巧相等时不能把未识别的正文图片定位到公式中', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = '$$\n![x](dog.png)\n$$\n\n![other](dog.png)';
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    image.alt = 'x';
    expect(bubble.beginChangeImgValue(image)).toBe(false);
    expect(editor.dispatch).not.toHaveBeenCalled();
  });

  it('转义的强调标记仍按字面量显示和编辑', () => {
    const { bubble, previewerDom } = fixture;
    const markdown = '![\\*dog\\* \\_cat\\_](dog.png)';
    const editor = renderEditor(bubble, markdown);
    const target = previewerDom.querySelector('img')!;
    expect(target.alt).toBe('*dog* _cat_');
    expect(bubble.beginChangeImgValue(target)).toBe(true);
    bubble.changeImgStyle(target, 'border');
    expect(editor.getMarkdown()).toBe(markdown.replace('](dog.png)', ' #B](dog.png)'));
  });

  it.each(['**bold** text', '*dog*', '~~old~~', '__bold__', '*图片*'])(
    '格式化描述 %s 只修改选中的同地址图片并保留原文',
    (alt) => {
      const { bubble, previewerDom } = fixture;
      const image = `![${alt}](dog.png)`;
      const editor = renderEditor(bubble, `${image} ${image}`);
      const target = previewerDom.querySelectorAll('img')[1];
      expect(target.alt).toBe(alt);
      expect(bubble.beginChangeImgValue(target)).toBe(true);
      bubble.changeImgSize(target, { width: 140, height: 90 });
      expect(editor.getMarkdown()).toBe(`${image} ![${alt} #140px #90px](dog.png)`);
    },
  );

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

  it('多行段落与公式同名时校验图片地址标记，只编辑第二张图片', () => {
    const { bubble, previewerDom } = fixture;
    const image = '![x](dog.png)';
    const markdown = `$$\n${image}\n$$\n\n${'text\n'.repeat(10)}${image} ${image}`;
    const editor = renderEditor(bubble, markdown);
    const second = previewerDom.querySelectorAll('img')[1];
    const key = second.dataset.cherryimg!;
    second.dataset.cherryimg = hashHex('other.png');
    expect(bubble.beginChangeImgValue(second)).toBe(false);
    expect(editor.dispatch).not.toHaveBeenCalled();
    second.dataset.cherryimg = key;
    expect(bubble.beginChangeImgValue(second)).toBe(true);
    bubble.changeImgStyle(second, 'border');
    expect(editor.getMarkdown()).toBe(`${markdown.slice(0, -image.length)}![x #B](dog.png)`);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it('同名图片重排时拒绝旧预览，更新后可编辑，撤销后关闭工具栏', () => {
    const { bubble, cherry, previewer, previewerDom, wrapperDom } = fixture;
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({}));
    const markdown = '![same](a.png) ![same](b.png)';
    const reordered = '![same](b.png) ![same](a.png)';
    const editor = renderEditor(bubble, markdown);
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, 120, 80));
    const open = () =>
      bubble.$showImgPreviewerBubbles(previewerDom.querySelectorAll('img')[1], new MouseEvent('click'));
    editor.view.dispatch({ changes: { from: 0, to: markdown.length, insert: reordered } });
    open();
    expect(wrapperDom.querySelector('.img-tool-button')).toBeNull();
    Reflect.set(cherry, 'lastMarkdownText', reordered);
    previewer.refresh(editor.engine.makeHtml(reordered));
    open();
    wrapperDom.querySelector<HTMLElement>('.img-tool-button')!.click();
    expect(editor.getMarkdown()).toBe('![same](b.png) ![same #B](a.png)');
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(reordered);
    previewer.afterUpdate();
    expect(wrapperDom.querySelector('.img-tool-button')).toBeNull();
  });

  it('异步 URL 刷新替换节点后，已打开的工具栏仍编辑第二张图', async () => {
    const { bubble, previewer, previewerDom, wrapperDom, cherry, on } = fixture;
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({}));
    const markdown = '![same](a.png) ![same](a.png)';
    const editor = attachEditor(bubble, markdown);
    let done: (url: string) => void;
    const engine = new CherryEngine({
      callback: {
        urlProcessor(url: string, _type: string, callback: typeof done) {
          done = callback;
          return url;
        },
      },
    });
    const afterChange = on.mock.calls.find(([name]) => name === 'afterChange')![1];
    Reflect.set(bubble.$cherry, 'engine', engine);
    Object.assign(engine.$cherry, { editor: editor.editor, previewer, $event: { emit: afterChange } });
    previewer.refresh(engine.makeHtml(markdown));
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, 120, 80));
    vi.useFakeTimers();
    try {
      bubble.$showImgPreviewerBubbles(previewerDom.querySelectorAll('img')[1], new MouseEvent('click'));
      const button = wrapperDom.querySelector<HTMLElement>('.img-tool-button')!;
      button.click();
      expect(editor.getMarkdown()).toBe('![same](a.png) ![same #B](a.png)');
      const decode = vi.fn().mockResolvedValue(undefined);
      const refresh = previewer.refresh.bind(previewer);
      vi.spyOn(previewer, 'refresh').mockImplementation((html) => {
        refresh(html);
        previewerDom.querySelectorAll('img')[1].decode = decode;
      });
      done!('cdn.png');
      await vi.advanceTimersByTimeAsync(1000);
      expect(previewerDom.querySelectorAll('img')[1].getAttribute('src')).toBe('cdn.png');
      expect(decode).toHaveBeenCalledOnce();
      button.click();
      expect(editor.getMarkdown()).toBe(markdown);
    } finally {
      vi.useRealTimers();
    }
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

  it('空描述的首尾插入和删除只在打开工具栏时定位全文', () => {
    const scan = vi.spyOn(ImageSource.prototype, 'get');
    const { bubble, image, editor, markdown } = editImage('');
    bubble.changeImgStyle(image, 'border');
    bubble.changeImgStyle(image, 'center');
    expect(editor.getMarkdown()).toBe(markdown.replace('![]', '![#B #center]'));
    bubble.changeImgStyle(image, 'clear-align');
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(markdown);
    expect(scan).toHaveBeenCalledOnce();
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

  it('清除紧邻描述的指令不会删掉描述末字，文档变化后重新定位图片', () => {
    const { bubble, image, editor, markdown } = editImage('原图#left');
    const prefix = '前文\n```md\n![demo](example.png)\n```\n';
    editor.view.dispatch({ changes: { from: 0, insert: prefix } });
    bubble.changeImgStyle(image, 'clear-align');
    expect(editor.getMarkdown()).toBe(prefix + markdown);
    Reflect.set(bubble.$cherry, 'lastMarkdownText', editor.getMarkdown());
    expect(bubble.beginChangeImgValue(image)).toBe(false);
    bubble.previewer.refresh(editor.engine.makeHtml(editor.getMarkdown()));
    const refreshed = bubble.previewerDom.querySelector('img');
    expect(bubble.beginChangeImgValue(refreshed)).toBe(true);
    bubble.changeImgStyle(refreshed, 'clear-align');
    expect(editor.getMarkdown()).toBe(prefix + markdown.replace('#left', ''));
  });
});
