import { history, undo } from '@codemirror/commands';
import { EditorState, Transaction, type TransactionSpec } from '@codemirror/state';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import * as regexp from '../../src/utils/regexp';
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
    const editor = attachEditor(bubble, 'before\n![alt #100px #border #center](photo.png)\nafter');
    previewerDom.innerHTML = '<img data-cherryimg="1" src="photo.png" alt="alt">';
    const image = previewerDom.querySelector('img');

    expect(bubble.beginChangeImgValue(image)).toBe(true);

    const { from, to } = editor.view.state.selection.main;
    expect(editor.view.state.doc.sliceString(from, to)).toBe('#100px #border #center');
  });

  it('records an empty extension range and rejects a mismatched image', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = attachEditor(bubble, '![alt](photo.png)');
    previewerDom.innerHTML = '<img data-cherryimg="1" src="photo.png" alt="alt"><img src="other.png" alt="other">';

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
    const editor = attachEditor(bubble, images.join(' '));
    previewerDom.innerHTML = `<img data-cherryimg="1" src="photo.png" alt="${first.replace(/\n /g, ' ')}#80px"><img data-cherryimg="1" src="photo.png" alt="two#80px">`;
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
    const editor = attachEditor(bubble, markdown);
    previewerDom.innerHTML =
      '<img alt="ref"><img alt="html"><img data-cherryimg="1" alt="one first"><img data-cherryimg="1" alt="two">';
    const images = previewerDom.querySelectorAll('img');
    expect(bubble.beginChangeImgValue(images[1])).toBe(false);
    expect(bubble.beginChangeImgValue(images[2])).toBe(true);
    bubble.changeImgSize(images[2], { width: 120, height: 70 });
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
    const editor = attachEditor(bubble, markdown);
    previewerDom.innerHTML = `<img data-cherryimg="1" src="photo.png" alt="${rendered}">${html}`;
    const [image, raw] = previewerDom.querySelectorAll('img');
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
    Object.assign(engine.$cherry, { editor: editor.editor });
    previewerDom.innerHTML = engine.makeHtml(markdown);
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
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({});
    Object.assign(engine.$cherry, { editor: editor.editor });
    previewerDom.innerHTML = engine.makeHtml(markdown);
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
    ['嵌套描述', '![x ![y] z](dog.png)', 'x ![y] z'],
    ['转义描述', '![a \\![b\\] c](dog.png)', 'a ![b] c'],
    ['公式在后', '![x](dog.png)\n\n$$\n![x](dog.png)\n$$', 'x'],
    ['公式在前', '$$\n![x](dog.png)\n$$\n\n![x](dog.png)', 'x'],
    ['HTML 属性在后', '![x](dog.png)\n\n<div title="![x](dog.png)">abc</div>', 'x'],
    ['HTML 属性在前', '<div title="![x](dog.png)">abc</div>\n\n![x](dog.png)', 'x'],
  ])('按实际渲染的图片定位并撤销：%s', (_, markdown, alt) => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({});
    Object.assign(engine.$cherry, { editor: editor.editor });
    previewerDom.innerHTML = engine.makeHtml(markdown);
    const image = previewerDom.querySelector('img')!;
    expect(image.alt).toBe(alt);
    if (markdown.includes('<div'))
      expect(previewerDom.querySelector('div[title]')?.getAttribute('title')).toBe('![x](dog.png)');
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'border');
    const end = markdown.startsWith('!') ? markdown.indexOf('](dog.png)') : markdown.lastIndexOf('](dog.png)');
    expect(editor.getMarkdown()).toBe(markdown.slice(0, end) + ' #B' + markdown.slice(end));
    expect(undo(editor.view)).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it('多行段落与公式同名时校验完整签名，只编辑第二张图片', () => {
    const { bubble, previewerDom } = createPreviewerBubble();
    const image = '![x](dog.png)';
    const markdown = '$$\n' + image + '\n$$\n\n' + 'text\n'.repeat(10) + image + ' ' + image;
    const editor = attachEditor(bubble, markdown);
    const engine = new CherryEngine({});
    Object.assign(engine.$cherry, { editor: editor.editor });
    previewerDom.innerHTML = engine.makeHtml(markdown);
    const second = previewerDom.querySelectorAll('img')[1];
    const block = second.closest('p')!;
    const sign = block.dataset.sign!;
    block.dataset.sign = sign.slice(0, -1) + 'x';
    expect(bubble.beginChangeImgValue(second)).toBe(false);
    expect(editor.dispatch).not.toHaveBeenCalled();
    block.dataset.sign = sign;
    expect(bubble.beginChangeImgValue(second)).toBe(true);
    bubble.changeImgStyle(second, 'border');
    expect(editor.getMarkdown()).toBe(markdown.slice(0, -image.length) + '![x #B](dog.png)');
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
    const editor = attachEditor(bubble, markdown);
    previewerDom.innerHTML = `<img data-cherryimg="1" src="photo.png#right" alt="${alt}">`;
    const image = previewerDom.querySelector('img')!;
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    return { bubble, image, editor, markdown };
  }

  it.each(['dog#Blue', 'dog#100pxwide', 'dog#left中文', 'dog#right-aligned', '🐶 #Shadow #RIGHT'])(
    '保留描述 %s 以及地址和标题中的标签',
    (alt) => {
      const { bubble, image, editor, markdown } = editImage(alt);
      bubble.changeImgSize(image, { width: 150, height: 75 });
      expect(editor.getMarkdown()).toBe(markdown.replace(alt, alt + ' #150px #75px'));
      const spec = editor.dispatch.mock.calls[1][0];
      expect(spec instanceof Transaction && spec.annotation(Transaction.userEvent)).toBe('api');
    },
  );

  it('空描述的首尾插入和删除只在打开工具栏时定位全文', () => {
    const scan = vi.spyOn(regexp, 'getImageSource');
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
    expect(bubble.beginChangeImgValue(image)).toBe(true);
    bubble.changeImgStyle(image, 'clear-align');
    expect(editor.getMarkdown()).toBe(prefix + markdown.replace('#left', ''));
  });
});
