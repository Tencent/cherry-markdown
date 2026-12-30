import type { WriteTarget } from '../editorTypes';
import { insertion, markInsertion, positions, decorate, suggest, review, ghost } from './decorations';
import { tableBlock, tableBlockConfig } from '@milkdown/components/table-block';
import {
  Editor,
  defaultValueCtx,
  editorViewCtx,
  editorViewOptionsCtx,
  parserCtx,
  remarkCtx,
  serializerCtx,
  rootCtx,
} from '@milkdown/kit/core';
import { block } from '@milkdown/kit/plugin/block';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { cursor } from '@milkdown/kit/plugin/cursor';
import { history } from '@milkdown/kit/plugin/history';
import { indent } from '@milkdown/kit/plugin/indent';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { math } from '@milkdown/plugin-math';
import { trailing } from '@milkdown/kit/plugin/trailing';
import { upload, uploadConfig } from '@milkdown/kit/plugin/upload';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { Selection, TextSelection } from '@milkdown/kit/prose/state';
import { Slice, type Node } from '@milkdown/kit/prose/model';
import { nord } from '@milkdown/theme-nord';
import { $prose, getHTML, getMarkdown, replaceAll } from '@milkdown/kit/utils';
import '@milkdown/theme-nord/style.css';
import 'katex/dist/katex.min.css';
import '@/styles/milkdown-plugins.css';

import { attachBlockHandle } from './blockHandle';
import { configureSelectionTooltip, selectionTooltip } from './selectionTooltip';
import { configureSlashMenu, slashMenu } from './slashMenu';
import { uploadImageFile } from '@/services/imageBed/upload';
import { t } from '@/i18n';
import type { EditorAdapter } from '@/adapters/editorTypes';

function readOutline() {
  const headings = document.querySelectorAll<HTMLElement>(
    '#milkdown-editor .milkdown-editor-root :is(h1,h2,h3,h4,h5,h6)',
  );
  return Array.from(headings, (heading) => ({
    level: Number(heading.tagName[1]),
    text: heading.textContent,
    jump: () => heading.scrollIntoView({ block: 'start' }),
  }));
}

export function useMilkdownEditor({
  onContentChanged,
}: {
  onContentChanged: () => void;
}): EditorAdapter & { getHTML(): string; getOutline(): ReturnType<typeof readOutline> } {
  let instance: Editor | null = null;
  let cleanupBlockHandle: (() => void) | null = null;
  let generation = 0;
  return {
    async mount(initialMarkdown) {
      generation += 1;
      const id = generation;
      const root = document.getElementById('milkdown-editor');
      if (!root) throw new Error('Milkdown container missing');
      root.replaceChildren();
      instance = await Editor.make()
        .config((ctx) => {
          ctx.set(rootCtx, root);
          ctx.set(defaultValueCtx, initialMarkdown);

          // 编辑区外观：铺满容器 & 允许滚动 + 添加根类名（供样式定位）
          ctx.update(editorViewOptionsCtx, (prev) => ({
            ...prev,
            attributes: (state) => {
              const prevAttrs = typeof prev.attributes === 'function' ? prev.attributes(state) : prev.attributes;
              return {
                ...prevAttrs,
                class: [
                  prevAttrs?.class,
                  'milkdown-editor-root',
                  state.doc.childCount === 1 &&
                    state.doc.firstChild?.type.name === 'paragraph' &&
                    state.doc.firstChild.content.size === 0 &&
                    'is-empty',
                ]
                  .filter(Boolean)
                  .join(' '),
              };
            },
          }));

          ctx.get(listenerCtx).markdownUpdated(() => {
            // 延迟发出的插件事件只能读取当前实例的实时内容。
            if (id === generation && instance) onContentChanged();
          });

          // 图床对接：把 ProseMirror 的 FileList → uploadImageFile → image 节点
          ctx.update(uploadConfig.key, (prev) => ({
            ...prev,
            uploader: async (files, schema) => {
              const imgFiles: File[] = [];
              for (let i = 0; i < files.length; i++) {
                const file = files.item(i);
                if (!file) continue;
                if (!/^image\//i.test(file.type)) continue;
                imgFiles.push(file);
              }
              if (imgFiles.length === 0) return [];

              const uploaded = await Promise.all(
                imgFiles.map(async (file) => {
                  const url = await uploadImageFile(file);
                  const alt = file.name.replace(/\.[^.]+$/, '') || 'image';
                  return { alt, src: url };
                }),
              );

              const imageType = schema.nodes.image;
              if (!imageType) {
                console.warn('[MilkdownAdapter] schema 缺少 image 节点，忽略上传结果');
                return [];
              }

              return uploaded
                .filter((it) => !!it.src)
                .map(({ alt, src }) => imageType.createAndFill({ src, alt }) as Node);
            },
          }));

          // 选区工具栏：ctx.set(spec.key, PluginSpec)，plugin 内部会实例化 ProseMirror Plugin
          ctx.set(selectionTooltip.key, configureSelectionTooltip(ctx));
          // 斜杠菜单
          ctx.set(slashMenu.key, configureSlashMenu(ctx));

          // 表格 NodeView 按钮图标：返回 HTML 字符串，会被插入到 handle 里。
          // 使用 currentColor 以自动适配明/暗色主题。
          ctx.set(tableBlockConfig.key, {
            renderButton: (renderType) => {
              const icons: Record<typeof renderType, string> = {
                add_row:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
                add_col:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
                delete_row:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
                delete_col:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
                align_col_left:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h13M3 12h10M3 18h13"/></svg>',
                align_col_center:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6h14M8 12h8M5 18h14"/></svg>',
                align_col_right:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M11 12h10M8 18h13"/></svg>',
                row_drag_handle:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
                col_drag_handle:
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
              };
              return icons[renderType] ?? '';
            },
          });
        })
        .config(nord)
        .use($prose(() => insertion.plugin))
        .use($prose(() => ghost.plugin))
        .use($prose(() => review.plugin))
        .use(commonmark)
        .use(gfm)
        // tableBlock 必须在 gfm 之后：它会用 $View 覆盖 gfm 内置的 table NodeView，提供 Notion 风拖拽/按钮
        .use(tableBlock)
        .use(history)
        .use(clipboard)
        .use(cursor)
        .use(listener)
        .use(upload)
        .use(indent)
        .use(trailing)
        .use(math)
        .use(block)
        .use(selectionTooltip)
        .use(slashMenu)
        .create();

      // 段落把手需要拿 ctx，只能在 editor 创建成功后再挂
      try {
        instance.action((ctx) => {
          cleanupBlockHandle = attachBlockHandle(ctx);
        });
      } catch (e) {
        console.warn('[MilkdownAdapter] blockHandle 初始化失败:', e);
        cleanupBlockHandle = null;
      }
    },
    async destroy() {
      generation += 1;
      const previous = instance;
      instance = null;
      try {
        cleanupBlockHandle?.();
      } finally {
        cleanupBlockHandle = null;
        await previous?.destroy();
        document.getElementById('milkdown-editor')?.replaceChildren();
      }
    },
    focus() {
      instance?.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    rememberCursor() {
      const pos = instance?.action((ctx) => ctx.get(editorViewCtx).state.selection.head);
      if (pos === undefined) return;
      return () =>
        instance?.action((ctx) => {
          const view = ctx.get(editorViewCtx);
          const point = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
          view.dispatch(view.state.tr.setSelection(Selection.near(point)));
        });
    },
    getOutline: readOutline,
    getHTML() {
      if (!instance) throw new Error('Milkdown is not mounted');
      return instance.action(getHTML());
    },
    getMarkdown() {
      if (!instance) throw new Error('Milkdown is not mounted');
      return instance.action(getMarkdown());
    },
    decorate(marks) {
      instance?.action((ctx) => decorate(ctx.get(editorViewCtx), ctx.get(remarkCtx), marks));
    },
    completionPoint(context, code) {
      return instance?.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const { doc, selection } = view.state;
        const { head, empty, $head } = selection;
        if (
          !empty ||
          !view.hasFocus() ||
          !$head.parent.isTextblock ||
          (!code && ($head.parent.type.spec.code || $head.parent.type.name === 'code_block')) ||
          $head.parentOffset !== $head.parent.content.size
        )
          return;
        return {
          doc,
          position: head,
          suggest: (text: string) => suggest(view, head, text),
          prefix: doc.textBetween(Math.max(0, head - 2 * context), head, '\n'),
          insert: (text: string) => view.dispatch(view.state.tr.insertText(text).scrollIntoView()),
        };
      });
    },
    selectExcerpt(markdown, from, to) {
      if (!instance) return false;
      return instance.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const locate = positions(view.state.doc, markdown, ctx.get(remarkCtx));
        const a = locate(from);
        const b = locate(to, true);
        if (a >= b || view.state.doc.textBetween(a, b) !== markdown.slice(from, to)) return false;
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, a, b)).scrollIntoView());
        return true;
      });
    },
    markInsertion(visible: boolean) {
      instance?.action((ctx) => markInsertion(ctx.get(editorViewCtx), visible));
    },
    captureRange() {
      if (!instance) throw new Error('Milkdown is not mounted');
      return instance.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const { state } = view;
        const { from, to, empty } = state.selection;
        function replacement(text: string, start: number) {
          const parsed = ctx.get(parserCtx)(text);
          if (!parsed) throw new Error(t('ai.incomplete'));
          const paragraph = parsed.childCount === 1 && parsed.firstChild?.type.name === 'paragraph';
          const slice = paragraph ? Slice.maxOpen(parsed.content) : new Slice(parsed.content, 0, 0);
          const tr = state.tr.replaceRange(start, to, slice);
          return tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(to)), -1));
        }
        return {
          selection: empty ? '' : getMarkdown({ from, to })(ctx),
          propose(text: string) {
            const serialize = ctx.get(serializerCtx);
            return { before: serialize(state.doc), after: serialize(replacement(text, from).doc) };
          },
          apply(target: WriteTarget, text: string) {
            if (target === 'selection' || target === 'insert') {
              view.dispatch(replacement(text, target === 'insert' ? to : from).scrollIntoView());
              return;
            }
            const parsed = ctx.get(parserCtx)(text);
            if (!parsed) throw new Error(t('ai.incomplete'));
            const { tr, doc } = view.state;
            const start = target === 'end' ? doc.content.size : 0;
            tr.replaceWith(start, target === 'start' ? 0 : doc.content.size, parsed.content);
            tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(start, 1)), -1));
            view.dispatch(tr.scrollIntoView());
          },
        };
      });
    },
    setMarkdown(md, resetHistory = false) {
      if (!instance) throw new Error('Milkdown is not mounted');
      instance.action(replaceAll(md, resetHistory));
    },
    scrollPreviewToTop() {
      document.getElementById('milkdown-editor')?.scrollTo({ top: 0 });
    },
  };
}
