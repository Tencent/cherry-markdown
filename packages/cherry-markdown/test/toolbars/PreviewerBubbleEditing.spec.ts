import { history, undo } from '@codemirror/commands';
import { EditorState, Transaction, type TransactionSpec } from '@codemirror/state';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import { hashHex } from '../../src/utils/hash';
import { ImageSource } from '../../src/utils/imageSource';
import { createRect } from '../helpers/previewer';
import { createPreviewerBubble } from '../helpers/previewerBubble';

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
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('toggles the matching unchecked checkbox through real CodeMirror state', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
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
});

describe('toolbars/PreviewerBubble image Markdown selection', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('finds image extension syntax and records its exact editor range', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, 'before\n![alt #100px #border #center](photo.png)\nafter');

    const image = previewerDom.querySelector('img');

    expect(bubble.beginChangeImgValue(image)).toBe(true);

    const { from, to } = editor.view.state.selection.main;
    expect(editor.view.state.doc.sliceString(from, to)).toBe('#100px #border #center');
  });

  it('records an empty extension range and rejects a mismatched image', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, '![alt](photo.png)');
    previewerDom.insertAdjacentHTML('beforeend', '<img src="other.png" alt="other">');

    expect(bubble.beginChangeImgValue(previewerDom.querySelector('img'))).toBe(true);
    expect(editor.view.state.selection.main.empty).toBe(true);
    expect(editor.view.state.selection.main.from).toBe(5);

    expect(bubble.beginChangeImgValue(previewerDom.querySelectorAll('img')[1])).toBe(false);
  });

  it.each([
    ['空格', 'one', ' ', 0],
    ['制表符', 'one', '\t', 1],
    ['软换行', 'one\n first', '', 0],
    ['三行描述', 'one\n first\n end', '  ', 1],
    ['完全相同的图片', 'two', '', 1],
  ] as const)('只修改点击的同地址图片并可撤销：%s', (_, first, space, index) => {
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
    const image = '![same](photo.png)';
    const html = '<img src="photo.png" alt="same">';
    const markdown = [code, image, html, image].join('\n\n');
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({ callback: { beforeImageMounted: () => ({ src: 'cdn/photo.png' }) } });
    Reflect.set(bubble.$cherry, 'engine', engine);
    Object.assign(engine.$cherry, { editor: editor.editor });
    bubble.previewer.refresh(engine.makeHtml(markdown));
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
    const { bubble, previewerDom } = createPreviewerBubble();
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
    ['数字实体', '![a &#38; b](dog.png)', 'a & b'],
    ['数字实体与公式', '$$\n![a & b](dog.png)\n$$\n\n![a &#38; b](dog.png)', 'a & b'],
    ['数字实体与 HTML 属性', '<div title="![a & b](dog.png)">abc</div>\n\n![a &#38; b](dog.png)', 'a & b'],
    ['嵌套描述', '![x ![y] z](dog.png)', 'x ![y] z'],
    ['转义描述', '![a \\![b\\] c](dog.png)', 'a ![b] c'],
    ['公式在后', '![x](dog.png)\n\n$$\n![x](dog.png)\n$$', 'x'],
    ['公式在前', '$$\n![x](dog.png)\n$$\n\n![x](dog.png)', 'x'],
    ['HTML 属性在后', '![x](dog.png)\n\n<div title="![x](dog.png)">abc</div>', 'x'],
    ['HTML 属性在前', '<div title="![x](dog.png)">abc</div>\n\n![x](dog.png)', 'x'],
  ])('按实际渲染的图片定位并撤销：%s', (_, markdown, alt) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    expect(image.alt).toBe(alt);
    if (markdown.includes('<div'))
      expect(previewerDom.querySelector('div[title]')?.getAttribute('title')).toBe(`![${alt}](dog.png)`);
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    const end = markdown.startsWith('!') ? markdown.indexOf('](dog.png)') : markdown.lastIndexOf('](dog.png)');
    expect(editor.getMarkdown()).toBe(`${markdown.slice(0, end)} #B${markdown.slice(end)}`);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['列表', '- ![x](dog.png)'],
    ['表格', '| a | b |\n|---|---|\n| c | ![x](dog.png) |'],
    ['行内代码描述', '![x `#center`](dog.png)'],
    ['行内注释符号', '`<!--` ![other](dog.png) `-->`'],
  ])('公式和 HTML 属性不占用正文图片位置：%s', (_, body) => {
    const prefix = '$$\n![other](dog.png)\n$$\n\n<div title="![other](dog.png)">text</div>\n\n';
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, prefix + body);
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(prefix + body.replace('](dog.png)', ' #B](dog.png)'));
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(prefix + body);
  });

  it.each([
    'img.png?a=2&b=3',
    'img.png?a=$test',
    'img.png?a=~test',
    'img.png?a=1&amp;b=2',
    'data:image/png;base64,YWJj',
  ])('使用转换前的地址定位并保留原文 %s', (url) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const markdown = `![x](other.png) ![x](${url})`;
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({ callback: { beforeImageMounted: () => ({ src: 'cdn.png' }) } });
    Reflect.set(bubble.$cherry, 'engine', engine);
    Object.assign(engine.$cherry, { editor: editor.editor });
    bubble.previewer.refresh(engine.makeHtml(markdown));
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
    const { bubble, previewerDom } = createPreviewerBubble();
    const body = '[price $$](demo) ![x](dog.png) [cost $$](demo)';
    const markdown = `${hidden}\n\n${body}`;
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(`${hidden}\n\n${body.replace('![x]', '![x #B]')}`);
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  const hidden = '<!-- <div> ![x](dog.png) </div> -->';
  const direct = '![x](dog.png)';
  const escaped = '\\` ![x](dog.png) \\`';
  it.each([
    [[hidden, escaped], 0, 1],
    [[escaped, hidden], 0, 0],
    [[hidden, direct, escaped], 0, 1],
    [[hidden, direct, escaped], 1, 2],
    [[hidden, escaped, direct], 0, 1],
    [['<!-- <img> ![x](dog.png) -->', escaped], 0, 1],
  ] as const)('相同图片与嵌套注释不能抵消候选位置 %#', (input, index, target) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const parts: string[] = [...input];
    const markdown = parts.join('\n\n');
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelectorAll('img')[index];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    parts[target] = parts[target].replace('![x]', '![x #B]');
    expect(editor.getMarkdown()).toBe(parts.join('\n\n'));
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['实体', '!&#91;x](dog.png) ', ''],
    ['HTML 实体', '<span title="!&#91;">y</span> ', ''],
    ['表格', '| a | b | c |\n|---|---|---|\n| ` | ', ' | ` |'],
    ['Front Matter', '---\ntitle: "`"\n---\n', ' `tail`'],
    ['重复脚注', 'test[^a]\n\n[^a]: ![y](dog.png)\n\n[^a]: ', ''],
    ['同名重复脚注', 'test[^a]\n\n[^a]: ![x](dog.png)\n\n[^a]: ', ''],
  ])('按生效的来源编辑 %s', (_, before, after) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, before + direct + after);
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(`${before}![x #B](dog.png)${after}`);
  });

  it('额外渲染不覆盖正在显示的图片来源，公开 HTML 不带内部标记', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, direct);
    const image = previewerDom.querySelector('img')!;
    const html = editor.engine.makeHtml('other ![y](cat.png)');
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    expect(html).not.toContain('data-cherryimg');
    expect(editor.engine.makeHtml('![x](dog.png "![x](dog.png)") ![x](dog.png)')).not.toContain('data-cherryimg');
  });

  it('隐藏预览期间更新后保留来源，不移除正文中的同名文本', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const markdown = `text data-cherryimg="abcdef0123456789" ${direct}`;
    const editor = renderEditor(bubble, markdown);
    previewerDom.classList.add('cherry-previewer--hidden');
    const html = editor.engine.makeHtml(markdown);
    expect(html).toContain('text data-cherryimg="abcdef0123456789"');
    bubble.previewer.update(html);
    expect(bubble.previewer.getValue(false)).not.toContain('<img data-cherryimg');
    previewerDom.classList.remove('cherry-previewer--hidden');
    bubble.previewer.update(bubble.previewer.options.previewerCache.html);
    expect(bubble.beginChangeImgValue(previewerDom.querySelector('img'))).toBe(true);
  });

  it('相同的缓存块重复出现，插入前文后重新计算位置', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
    const markdown = '`![x](dog.png)` ![x](dog.png)';
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({ engine: { syntax: { codeBlock: false, footnote: false } } });
    Object.assign(bubble.$cherry, { engine, options: engine.$cherry.options });
    Object.assign(engine.$cherry, { editor: editor.editor });
    bubble.previewer.refresh(engine.makeHtml(markdown));
    const images = previewerDom.querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect(bubble.beginChangeImgValue(images[0])).toBe(true);
    bubble.changeImgStyle(images[0], 'border');
    expect(editor.getMarkdown()).toBe('`![x #B](dog.png)` ![x](dog.png)');
  });

  it.each([0, 1])('展示标题相同的脚注按原始定义区分，点击第 %i 张', (index) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const parts = [`one[^a"] two[^a']`, '[^a"]: ![x](dog.png)', "[^a']: ![x](dog.png)"];
    const editor = renderEditor(bubble, parts.join('\n\n'));
    const image = previewerDom.querySelectorAll('img')[index];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    parts[index + 1] = parts[index + 1].replace('![x]', '![x #B]');
    expect(editor.getMarkdown()).toBe(parts.join('\n\n'));
  });

  it.each([
    ['标题', '![x](dog.png "$$") ![x](dog.png) ![y](dog.png "$$")', 1],
    ['描述', '![price $$](dog.png) and ![price $$](dog.png)', 1],
    ['HTML 属性', '<span title="<!--">x</span> ![x](dog.png) <span title="-->">y</span>', 0],
  ] as const)('不把%s中的符号当作公式或注释的边界', (_, markdown, index) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelectorAll('img')[index];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    expect(editor.getMarkdown()).toBe(markdown.replace(/\]\(dog.png\)(?!.*\]\(dog.png\))/, ' #B](dog.png)'));
  });

  it.each([0, 1, 2])('脚注按引用顺序移到文末后仍只修改第 %i 张同名同地址图片', (index) => {
    const md = '![x](dog.png)';
    const parts = ['word[^b][^a]', `[^a]: ${md}`, `[^b]: ${md}`, md];
    const markdown = parts.join('\n\n');
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelectorAll('img')[index];
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    parts[3 - index] = parts[3 - index].replace(md, '![x #B](dog.png)');
    expect(editor.getMarkdown()).toBe(parts.join('\n\n'));
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it.each([
    ['', -1],
    [' #right', 5],
    [' #float-left', 6],
    [' #float-right', 7],
  ] as const)('对齐按钮忽略代码中的 #center，实际对齐为 %s', (align, active) => {
    const { bubble, cherry, previewerDom, wrapperDom } = createPreviewerBubble();
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({}));
    const markdown = `![a \`#center\` b${align}](dog.png)`;
    const editor = renderEditor(bubble, markdown);
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, 120, 80));
    try {
      bubble.$showImgPreviewerBubbles(previewerDom.querySelector('img')!, new MouseEvent('click'));
      const buttons = Array.from(wrapperDom.querySelectorAll<HTMLElement>('.img-tool-button'));
      expect(buttons.findIndex((el) => el.classList.contains('active'))).toBe(active);
      buttons[4].click();
      expect(editor.getMarkdown()).toBe('![a `#center` b #center](dog.png)');
    } finally {
      bubble.destroy();
    }
  });

  it('同名候选数量碰巧相等时不能把未识别的正文图片定位到公式中', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const markdown = '$$\n![x](dog.png)\n$$\n\n![other](dog.png)';
    const editor = renderEditor(bubble, markdown);
    const image = previewerDom.querySelector('img')!;
    image.alt = 'x';
    expect(bubble.beginChangeImgValue(image)).toBe(false);
    expect(editor.dispatch).not.toHaveBeenCalled();
  });

  it.each(['`#B`', '``#B #center #90px``'])('行内代码 %s 中的指令不参与选区和属性写回', (code) => {
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, previewerDom } = createPreviewerBubble();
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
    const { bubble, cherry, previewer, previewerDom, wrapperDom } = createPreviewerBubble();
    document.body.append(wrapperDom);
    Reflect.set(cherry, 'getLocales', () => ({}));
    const markdown = '![same](a.png) ![same](b.png)';
    const reordered = '![same](b.png) ![same](a.png)';
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({});
    Reflect.set(bubble.$cherry, 'engine', engine);
    Object.assign(engine.$cherry, { editor: editor.editor });
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, 120, 80));
    const open = () =>
      bubble.$showImgPreviewerBubbles(previewerDom.querySelectorAll('img')[1], new MouseEvent('click'));
    try {
      previewer.refresh(engine.makeHtml(markdown));
      editor.view.dispatch({ changes: { from: 0, to: markdown.length, insert: reordered } });
      open();
      expect(wrapperDom.querySelector('.img-tool-button')).toBeNull();
      Reflect.set(cherry, 'lastMarkdownText', reordered);
      previewer.refresh(engine.makeHtml(reordered));
      open();
      wrapperDom.querySelector<HTMLElement>('.img-tool-button')!.click();
      expect(editor.getMarkdown()).toBe('![same](b.png) ![same #B](a.png)');
      expect(undo(editor.view)).toBe(true);
      expect(editor.getMarkdown()).toBe(reordered);
      previewer.afterUpdate();
      expect(wrapperDom.querySelector('.img-tool-button')).toBeNull();
    } finally {
      bubble.destroy();
    }
  });

  it('异步 URL 刷新替换节点后，已打开的工具栏仍编辑第二张图', async () => {
    const { bubble, previewer, previewerDom, wrapperDom, cherry, on } = createPreviewerBubble();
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
      bubble.destroy();
    }
  });

  it('selects draw.io payloads and requests special-word refresh', () => {
    const markdown = [
      'prefix',
      '![diagram](data:image/png;base64,AAAA){data-type=drawio data-xml=%3CmxGraphModel%3E}',
    ].join('\n');
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = attachEditor(bubble, markdown);
    previewerDom.innerHTML = '<img data-type="drawio" src="data:image/png;base64,AAAA" data-xml="%3CmxGraphModel%3E">';

    expect(bubble.beginChangeDrawioImg(previewerDom.querySelector('img'))).toBe(true);
    expect(editor.editor.dealSpecialWords).toHaveBeenCalledOnce();
    expect(editor.view.state.selection.main.from).toBeGreaterThan(markdown.indexOf('!['));
    expect(editor.view.state.selection.main.to).toBeGreaterThan(editor.view.state.selection.main.from);
  });

  it('returns false when a draw.io preview has no matching Markdown payload', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    attachEditor(bubble, '![diagram](data:image/png;base64,AAAA){data-type=drawio data-xml=one}');
    previewerDom.innerHTML = [
      '<img data-type="drawio" src="different">',
      '<img data-type="drawio" src="another">',
    ].join('');

    expect(bubble.beginChangeDrawioImg(previewerDom.querySelector('img'))).toBe(false);
  });
});

describe('toolbars/PreviewerBubble image Markdown updates', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  function editImage(alt: string) {
    const { bubble, previewerDom } = createPreviewerBubble();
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
      const spec = editor.dispatch.mock.calls[1][0];
      expect(spec instanceof Transaction && spec.annotation(Transaction.userEvent)).toBe('api');
    },
  );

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
