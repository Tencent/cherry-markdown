import {
  defaultValueCtx,
  Editor,
  editorViewCtx,
  editorViewOptionsCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
} from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { cursor, dropIndicatorPlugin, dropIndicatorState } from '@milkdown/kit/plugin/cursor';
import { history } from '@milkdown/kit/plugin/history';
import { indent } from '@milkdown/kit/plugin/indent';
import { trailing } from '@milkdown/kit/plugin/trailing';
import {
  commonmark,
  docSchema,
  remarkCjkFriendlyPlugin,
  createCodeBlockInputRule,
  hardbreakAttr,
  hardbreakSchema,
  headingSchema,
  inlineCodeSchema,
  remarkInlineLinkPlugin,
  remarkLineBreak,
  syncHeadingIdPlugin,
  wrapInBlockquoteInputRule,
} from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { $prose } from '@milkdown/kit/utils';
import { createDropIndicatorPlugin } from 'prosemirror-drop-indicator';
import CherryEngine from '#engine';
import { configureReferenceSchemas } from './wysiwyg/references.js';
import { navigateToHeading } from './wysiwyg/nodes/source-nodes.js';
import { CHERRY_THEMES, readOptions, validateTheme } from './options.js';
import { OPTION_DEFAULTS } from './option-contract.js';
import { createShadowHost } from './shadow-host.js';
import type { CherryEngineLike, CherryMilkdownInstance, CherryMilkdownOptions } from './types.js';
import { cherryWysiwyg, cherryWysiwygConfigCtx } from './wysiwyg/index.js';
import { TableChartDescriptorEngine } from './wysiwyg/table-chart-render-engine.js';
import { configureCherryBlockquote } from './wysiwyg/blockquote.js';
import { configureLiteralInput } from './wysiwyg/inline-input.js';
import { configureMarkdownClipboard } from './wysiwyg/clipboard.js';
import { cherryTableFocusPlugin } from './wysiwyg/table-focus.js';
import { CHERRY_THEME_CHANGE } from './wysiwyg/theme.js';
import { cherryNativeSelection, nativeSelectionBetween } from './wysiwyg/native-selection.js';
import { createDocumentController } from './document-controller.js';

const CHERRY_THEME_CLASSES = CHERRY_THEMES.map((theme) => `theme__${theme}`);
const internalEditors = new WeakMap<CherryMilkdownInstance, Editor>();

/** @internal Test support; intentionally excluded from the package entrypoint. */
export function getInternalEditor(instance: CherryMilkdownInstance): Editor {
  const editor = internalEditors.get(instance);
  if (!editor) throw new Error('The Cherry Milkdown instance is not active.');
  return editor;
}

// Kit caches the latest schema. Its DOM serializer must not close over the editor factory.
function configureHardbreak(ctx: Ctx) {
  // Cherry's default paragraph semantics display single newlines as breaks.
  // Keep Milkdown's isInline attribute for lossless newline serialization.
  ctx.update(hardbreakSchema.key, (getSchema) => (schemaCtx) => ({
    ...getSchema(schemaCtx),
    parseDOM: [
      {
        tag: 'br',
        getAttrs: (dom) => ({ isInline: dom.getAttribute('data-is-inline') === 'true' }),
      },
    ],
    toDOM: (node) => ['br', schemaCtx.get(hardbreakAttr.key)(node)],
  }));
}

// Only the drop target plugin captures an EditorView. Keep Kit's other cursor plugins shared.
function createCursorPlugins() {
  const drop = $prose((ctx) => {
    const indicator = ctx.use(dropIndicatorState.key);
    return createDropIndicatorPlugin({ onShow: indicator.set, onHide: () => indicator.set(null) });
  });
  return cursor.map((plugin) => (plugin === dropIndicatorPlugin ? drop : plugin));
}

function requireCherryEngine(engine: object): CherryEngineLike {
  if (!engine || typeof (engine as Partial<CherryEngineLike>).makeHtml !== 'function') {
    throw new TypeError('cherryMilkdown requires an engine with makeHtml(markdown).');
  }
  return engine as CherryEngineLike;
}

function resolveRoot(root: string | HTMLElement): HTMLElement {
  const resolved = typeof root === 'string' ? document.querySelector(root) : root;
  if (!(resolved instanceof HTMLElement)) throw new TypeError('cherryMilkdown requires a valid root HTMLElement.');
  return resolved;
}

export async function cherryMilkdown(options: CherryMilkdownOptions): Promise<CherryMilkdownInstance> {
  let root: HTMLElement;
  try {
    options = readOptions(options);
    root = resolveRoot(options.root);
  } catch (error) {
    if (typeof options?.onError === 'function') options.onError(error, 'create');
    throw error;
  }
  let currentTheme = options.theme ?? OPTION_DEFAULTS.theme;
  const readonly = options.readonly ?? OPTION_DEFAULTS.readonly;
  const bubble = options.bubble ?? OPTION_DEFAULTS.bubble;
  // Build away from the live host, then swap the editor DOM in atomically.
  const mountRoot = root.ownerDocument.createElement('div');
  // Cherry's published Bubble and Markdown tokens are scoped by a theme
  // class. Keep the same scope on the standalone host so contextual
  // Milkdown controls inherit the exact Cherry theme without demo CSS.
  // Mirror Cherry's toolbar-free preview layout state. In particular,
  // `.cherry-previewer` defaults to the 50% split-view width, while the
  // native `--full` modifier below makes this standalone editor occupy the
  // complete host without introducing a Milkdown-only width override.
  mountRoot.classList.add('cherry', 'cherry--no-toolbar', `theme__${currentTheme}`, 'cherry-milkdown');
  let engine: CherryEngineLike;
  let nativeEngine: CherryEngineLike | undefined;
  let tableBlockComponent: typeof import('./wysiwyg/table-view.js');
  let shadow: Awaited<ReturnType<typeof createShadowHost>>;

  try {
    shadow = await createShadowHost(root.ownerDocument);
    shadow.root.append(mountRoot);
    tableBlockComponent = await import('./wysiwyg/table-view.js');
    // CherryEngine is the only Cherry runtime used by this standalone editor.
    // It contributes Markdown semantics and HTML presentation, not an editor,
    // Previewer, Bubble or mode lifecycle.
    engine = requireCherryEngine(options.engine ?? new CherryEngine(options.engineOptions ?? {}));
    if (!options.engine && options.renderers?.tableChart) {
      nativeEngine = requireCherryEngine(
        new CherryEngine({
          ...options.engineOptions,
          engine: {
            syntax: {
              table: {
                enableChart: true,
                chartRenderEngine: TableChartDescriptorEngine,
              },
            },
          },
        }),
      );
    }
  } catch (error) {
    options.onError?.(error, 'create');
    throw error;
  }

  const editor = Editor.make();
  const content = createDocumentController(editor, options);
  editor
    .config((ctx) => {
      ctx.set(rootCtx, mountRoot);
      ctx.set(defaultValueCtx, options.value ?? OPTION_DEFAULTS.value);
      // Runtime anchors belong to the TOC decorations. Keeping generated ids
      // out of the document avoids a second owner and redundant transactions.
      ctx.update(headingSchema.key, (getSchema) => (schemaCtx) => {
        const spec = getSchema(schemaCtx);
        return { ...spec, attrs: { level: spec.attrs!.level } };
      });
      // Front matter is an optional document prefix, never a nested block.
      ctx.update(docSchema.key, (getSchema) => (schemaCtx) => ({
        ...getSchema(schemaCtx),
        content: 'cherry_frontmatter? block+',
      }));
      configureHardbreak(ctx);
      // Keep typing at the end of an inline code span inside the span.
      ctx.update(inlineCodeSchema.key, (getSchema) => (schemaCtx) => ({
        ...getSchema(schemaCtx),
        inclusive: true,
      }));
      ctx.update(remarkStringifyOptionsCtx, (previous) => {
        // Use standard Markdown escaping and attention delimiters. The preset
        // shortcuts can emit fences or invalid formatting around Unicode spaces.
        const handlers = { ...previous.handlers };
        delete handlers.text;
        delete handlers.strong;
        delete handlers.emphasis;
        return {
          ...previous,
          handlers,
          bullet: '-' as const,
          bulletOther: '*' as const,
          rule: '-' as const,
          fences: true,
        };
      });
      ctx.set(cherryWysiwygConfigCtx.key, {
        engine,
        nativeEngine,
        readonly,
        bubble,
        debounce: options.debounce ?? OPTION_DEFAULTS.debounce,
        mathlive: options.mathlive,
        fileUpload: options.fileUpload,
        renderers: options.renderers,
        onError: options.onError,
      });
      configureCherryBlockquote(ctx);
      configureReferenceSchemas(ctx);
      configureLiteralInput(ctx);
      configureMarkdownClipboard(ctx);
      tableBlockComponent.configureTableCells(ctx);
      ctx.set(tableBlockComponent.tableBlockConfig.key, {
        renderButton: (type) => {
          const icons = {
            add_row: '+',
            add_col: '+',
            delete_row: '×',
            delete_col: '×',
            align_col_left: '⇤',
            align_col_center: '↔',
            align_col_right: '⇥',
            col_drag_handle: '⠿',
            row_drag_handle: '⠿',
          } as const;
          return icons[type];
        },
      });
      ctx.update(editorViewOptionsCtx, (previous) => ({
        ...previous,
        editable: () => !readonly,
        createSelectionBetween: (view, anchor, head) =>
          nativeSelectionBetween(view, anchor) ?? previous.createSelectionBetween?.(view, anchor, head) ?? null,
        attributes: {
          class: `cherry-previewer cherry-previewer--full cherry-markdown theme__${currentTheme} cherry-milkdown__editor`,
          part: 'content',
        },
      }));
    })
    .use(
      commonmark.filter(
        (plugin) =>
          plugin !== remarkLineBreak.plugin &&
          plugin !== remarkLineBreak.options &&
          plugin !== remarkInlineLinkPlugin.plugin &&
          plugin !== remarkInlineLinkPlugin.options &&
          plugin !== syncHeadingIdPlugin &&
          plugin !== createCodeBlockInputRule &&
          plugin !== wrapInBlockquoteInputRule,
      ),
    )
    .use(gfm)
    .use(remarkCjkFriendlyPlugin)
    .use(history)
    .use(clipboard)
    .use(cherryNativeSelection)
    .use(createCursorPlugins())
    .use(indent)
    .use(trailing)
    .use(content.changePlugin)
    .use(cherryTableFocusPlugin)
    .use(cherryWysiwyg);

  editor.use(tableBlockComponent.tableBlock);

  editor.use(content.cachePlugin);

  try {
    await editor.create();
    content.start();

    root.append(shadow.host);
    editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      view.updateRoot();
      // The mounted view owns initial hash navigation; plugin construction runs
      // before this DOM is connected and must not guess when mounting will finish.
      const id = root.ownerDocument.defaultView!.location.hash.slice(1);
      if (id) navigateToHeading(view, id);
    });

    content.mount();
  } catch (error) {
    content.destroy();
    await editor.destroy().catch(() => {});
    shadow.host.remove();
    options.onError?.(error, 'create');
    throw error;
  }

  let destroyPromise: Promise<void> | undefined;
  const instance: CherryMilkdownInstance = {
    getMarkdown: content.getMarkdown,
    setMarkdown: content.setMarkdown,
    setTheme(theme) {
      validateTheme(theme);
      const nextTheme = theme;
      if (content.destroyed || nextTheme === currentTheme) return;
      currentTheme = nextTheme;
      const view = editor.action((ctx) => ctx.get(editorViewCtx));
      [mountRoot, view.dom].forEach((element) => {
        element.classList.remove(...CHERRY_THEME_CLASSES);
        element.classList.add(`theme__${currentTheme}`);
      });
      view.dom.dispatchEvent(new Event(CHERRY_THEME_CHANGE));
    },
    focus() {
      if (!content.destroyed) editor.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    destroy() {
      if (!destroyPromise) {
        content.destroy();
        destroyPromise = Promise.resolve()
          .then(async () => {
            await editor.destroy();
          })
          .finally(() => {
            internalEditors.delete(instance);
            shadow.host.remove();
          });
      }
      return destroyPromise;
    },
  };
  internalEditors.set(instance, editor);
  return instance;
}
