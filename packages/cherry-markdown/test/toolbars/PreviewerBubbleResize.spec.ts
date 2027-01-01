import { history, redo, undo } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import { describe, expect, it, onTestFinished, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import { createRect } from '../helpers/previewer';
import { createPreviewerBubble } from '../helpers/previewerBubble';

type Size = readonly [number, number];

function openImage(markdown: string, content: Size = [120, 90], initial: Size = content) {
  const { bubble, previewer, cherry, previewerDom, wrapperDom } = createPreviewerBubble();
  const view = new EditorView({ doc: markdown, extensions: [history()] });
  onTestFinished(() => {
    bubble.destroy();
    view.destroy();
    wrapperDom.remove();
    vi.restoreAllMocks();
  });
  const editor = { editor: { view } };
  const engine = new CherryEngine({});
  Object.assign(cherry, { engine, lastMarkdownText: markdown, getLocales: () => ({}) });
  Object.assign(engine.$cherry, { editor: editor.editor });
  Reflect.set(bubble, 'editor', editor);
  Reflect.set(previewer, 'editor', editor);
  document.body.append(wrapperDom);
  previewer.refresh(engine.makeHtml(markdown));

  const image = previewerDom.querySelector('img')!;
  [image.width, image.height] = content;
  const [width, height] = initial;
  const rect = vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(createRect(0, 0, width, height));
  bubble.$showImgPreviewerBubbles(image, new MouseEvent('click'));

  function start(handle = 'rightBottom') {
    const point = wrapperDom.querySelector(`.cherry-previewer-img-size-handler__points-${handle}`)!;
    point.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  }
  const frame = wrapperDom.querySelector<HTMLElement>('.cherry-previewer-img-size-handler')!;
  return { view, image, rect, start, frame, previewerDom, markdown: () => view.state.doc.toString() };
}

function move(clientX: number, buttons = 1) {
  document.dispatchEvent(new MouseEvent('mousemove', { clientX, buttons }));
}

function release() {
  document.dispatchEvent(new MouseEvent('mouseup'));
}

describe('图片预览缩放', () => {
  it.each([
    ['#120px #90px #B', [114, 84], [120, 90], [120, 90], '#140px #90px #B'],
    ['#30% #auto', [158, 118], [158, 118], [121.5, 91.125], '#142px #91px'],
  ] as const)('横向拖动 %s 以按下时的渲染尺寸为准', (attrs, content, initial, [width, height], expected) => {
    const markdown = `![dog ${attrs}](photo.png)`;
    const editor = openImage(markdown, content, initial);
    editor.rect.mockReturnValue(createRect(0, 0, width, height));
    editor.start('rightMiddle');
    move(20);
    move(0);
    release();
    expect(editor.markdown()).toBe(markdown);
    editor.start('rightMiddle');
    move(20);
    release();
    expect(editor.markdown()).toBe(`![dog ${expected}](photo.png)`);
  });

  it('带边框图片滚动后取消拖动，选框仍贴合图片外沿', () => {
    const editor = openImage('![dog #120px #90px #B](photo.png)');
    const { frame, previewerDom } = editor;
    expect(frame.style.left).toBe('-1px');
    editor.start();
    move(40);
    previewerDom.scrollTop = 20;
    editor.rect.mockReturnValue(createRect(0, -20, 160, 120));
    previewerDom.dispatchEvent(new Event('scroll'));
    move(60);
    expect(frame.style.marginTop).toBe('-20px');
    editor.rect.mockReturnValue(createRect(0, -20, 120, 90));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(frame.style.top).toBe('-21px');
    expect(frame.style.marginTop).toBe('0px');
    expect(frame.style.width).toBe('120px');
  });

  it.each([0, 2, 'mousedown'] as const)('丢失松手事件后收到 %s，取消缩放且不影响下次拖动', (next) => {
    const markdown = '![dog](photo.png)';
    const editor = openImage(markdown);
    editor.start();
    move(40, 3);
    expect(editor.image.style.width).toBe('160px');
    if (next === 'mousedown') document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, buttons: 1 }));
    else move(80, next);
    expect(editor.image.style.width).toBe('');
    release();
    expect(editor.markdown()).toBe(markdown);
    expect(undo(editor.view)).toBe(false);
    editor.start();
    move(20);
    release();
    expect(editor.markdown()).toBe('![dog #140px #105px](photo.png)');
  });

  it('只在松手时写回，支持一步撤销和重做', () => {
    const markdown = '![dog](photo.png)';
    const editor = openImage(markdown);
    editor.start();
    for (const dx of [20, 40]) {
      move(dx);
      expect(editor.markdown()).toBe(markdown);
    }
    release();
    const resized = '![dog #160px #120px](photo.png)';
    expect(editor.markdown()).toBe(resized);
    expect(undo(editor.view)).toBe(true);
    expect(editor.markdown()).toBe(markdown);
    expect(redo(editor.view)).toBe(true);
    expect(editor.markdown()).toBe(resized);
  });

  it.each(['按下前', '拖动期间'])('%s外部修改文档，松手恢复预览并保留外部修改', (when) => {
    const markdown = '![dog](photo.png)';
    const editor = openImage(markdown);
    const edit = () => editor.view.dispatch({ changes: { from: 0, insert: 'prefix ' } });
    if (when === '按下前') edit();
    editor.start();
    move(40);
    expect(editor.image.style.width).toBe('160px');
    if (when === '拖动期间') edit();
    release();
    expect(editor.markdown()).toBe(`prefix ${markdown}`);
    expect(editor.image.style.width).toBe('');
  });
});
