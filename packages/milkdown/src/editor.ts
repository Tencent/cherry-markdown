import {
  defaultValueCtx,
  Editor,
  editorViewCtx,
  editorViewOptionsCtx,
  parserCtx,
  remarkCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
  serializerCtx,
} from '@milkdown/kit/core';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { cursor } from '@milkdown/kit/plugin/cursor';
import { history } from '@milkdown/kit/plugin/history';
import { indent } from '@milkdown/kit/plugin/indent';
import { trailing } from '@milkdown/kit/plugin/trailing';
import {
  commonmark,
  createCodeBlockInputRule,
  hardbreakAttr,
  hardbreakSchema,
  headingSchema,
  inlineCodeSchema,
  remarkLineBreak,
  syncHeadingIdPlugin,
  wrapInBlockquoteInputRule,
} from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import type { Node as ProseMirrorNode } from '@milkdown/kit/prose/model';
import { closeHistory } from '@milkdown/kit/prose/history';
import { Plugin } from '@milkdown/kit/prose/state';
import { $prose, getMarkdown } from '@milkdown/kit/utils';
import CherryEngine from './cherry-engine.js';
import { reconcileSerializedMarkdown } from './markdown-reconcile.js';
import { createMarkdownSourceCache } from './markdown-source-cache.js';
import { createSourceEditReconciler } from './markdown-source-edit.js';
import { navigateToHeading } from './wysiwyg/nodes/source-nodes.js';
import { createMarkdownValidationScope } from './markdown-validation-scope.js';
import { CHERRY_THEMES, validateOptions, validateTheme } from './options.js';
import { OPTION_DEFAULTS } from './option-contract.js';
import { createShadowHost } from './shadow-host.js';
import type { CherryEngineInput, CherryEngineLike, CherryMilkdownInstance, CherryMilkdownOptions } from './types.js';
import { cherryWysiwyg, cherryWysiwygConfigCtx } from './wysiwyg/index.js';
import { TableChartDescriptorEngine } from './wysiwyg/table-chart-render-engine.js';
import { configureCherryBlockquote } from './wysiwyg/blockquote.js';
import { configureLiteralInput } from './wysiwyg/inline-input.js';
import { configureMarkdownClipboard } from './wysiwyg/clipboard.js';
import { cherryTableFocusPlugin } from './wysiwyg/table-focus.js';
import { CHERRY_THEME_CHANGE } from './wysiwyg/theme.js';
import type { MarkdownNode } from './wysiwyg/transform.js';
import { createCompositionGate } from './composition-gate.js';
import { cherryNativeSelection, syncNativeTextSelection } from './wysiwyg/native-selection.js';
import {
  createDocumentUpdate,
  createEditableTail,
  EXTERNAL_MARKDOWN_UPDATE,
  rebaseCompositionUpdate,
  withEditableTail,
} from './document-update.js';

const CHERRY_THEME_CLASSES = CHERRY_THEMES.map((theme) => `theme__${theme}`);
const internalEditors = new WeakMap<CherryMilkdownInstance, Editor>();

/** @internal Test support; intentionally excluded from the package entrypoint. */
export function getInternalEditor(instance: CherryMilkdownInstance): Editor {
  const editor = internalEditors.get(instance);
  if (!editor) throw new Error('The Cherry Milkdown instance is not active.');
  return editor;
}

function requireCherryEngine(engine: CherryEngineInput): CherryEngineLike {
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
    validateOptions(options);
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
  const debounce = options.debounce ?? OPTION_DEFAULTS.debounce;
  let notificationTimer: ReturnType<typeof setTimeout> | undefined;
  let changeMicrotaskQueued = false;
  let destroyed = false;
  let suppressChanges = false;
  let acceptingChanges = false;
  let documentRevision = 0;
  let previousDocument: ProseMirrorNode | undefined;
  let sourceIsParsed = true;
  const sourceEdits = createSourceEditReconciler();
  // Application remark plugins may depend on arbitrary document context.
  const validationScope = createMarkdownValidationScope();
  let engine: CherryEngineLike;
  let nativeEngine: CherryEngineLike | undefined;
  let currentMarkdown = options.value ?? OPTION_DEFAULTS.value;
  let serializedBaseline = '';
  const sourceCache = createMarkdownSourceCache();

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

  const scheduleNotification = (markdown: string) => {
    if (notificationTimer) clearTimeout(notificationTimer);
    notificationTimer = setTimeout(() => {
      notificationTimer = undefined;
      if (!destroyed) options.onChange?.({ markdown });
    }, debounce);
  };

  const readMarkdownTree = (value: string) =>
    editor.action((ctx) => {
      const cached = sourceCache.get(value);
      if (cached) return cached;
      const remark = ctx.get(remarkCtx);
      return remark.runSync(remark.parse(value), value) as MarkdownNode;
    });

  const flushDocumentChange = () => {
    if (!changeMicrotaskQueued) return;
    changeMicrotaskQueued = false;
    if (destroyed || suppressChanges) return;
    try {
      const serialized = editor.action(getMarkdown());
      const document = editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
      const sourceEdit =
        previousDocument &&
        sourceEdits.reconcile(currentMarkdown, previousDocument, document, () => readMarkdownTree(currentMarkdown));
      if (sourceEdit !== undefined && previousDocument && !previousDocument.eq(document)) {
        sourceIsParsed = false;
        validationScope.reset();
      }
      currentMarkdown = sourceEdit ?? reconcileMarkdown(serialized);
      serializedBaseline = serialized;
      previousDocument = document;
      const markdown = currentMarkdown;
      scheduleNotification(markdown);
    } catch (error) {
      options.onError?.(error, 'parse');
    }
  };

  const reconcileMarkdown = (
    serialized: string,
    raw = currentMarkdown,
    previous = serializedBaseline,
    target?: ProseMirrorNode,
  ) =>
    editor.action((ctx) => {
      const parser = ctx.get(parserCtx);
      const serialize = ctx.get(serializerCtx);
      const document = target ?? ctx.get(editorViewCtx).state.doc;
      const scoped =
        !target && sourceIsParsed && previousDocument && raw !== previous
          ? validationScope.prepare(raw, previousDocument, document, () => readMarkdownTree(raw), parser)
          : undefined;
      let exactMatch: string | undefined;
      const matchesDocument = (candidate: string) => {
        try {
          const parsed = parser(candidate);
          if (!parsed) return false;
          const normalized = withEditableTail(parsed);
          // Exact document equality already proves the splice. Serialization
          // remains the fallback for source-only schema bookkeeping.
          if (normalized.eq(document)) {
            exactMatch = candidate;
            return true;
          }
          return serialize(normalized).trimEnd() === serialized.trimEnd();
        } catch {
          return false;
        }
      };
      const localized = scoped?.reconcile(previous, serialized, serialize);
      if (localized !== undefined) {
        if (!options.plugins?.length) return localized;
        // Extensions may depend on document-wide context. Reuse the same
        // source owner, but require the complete configured parser to agree.
        matchesDocument(localized);
        if (exactMatch === localized) return localized;
        validationScope.reset();
      }
      const reconciled = reconcileSerializedMarkdown(
        raw,
        previous,
        serialized,
        matchesDocument,
        readMarkdownTree,
        (value) => {
          try {
            const parsed = parser(value);
            return parsed ? serialize(parsed).trimEnd() : undefined;
          } catch {
            return undefined;
          }
        },
      );
      if (!target) {
        const sameRoots =
          reconciled === raw &&
          previousDocument?.childCount === document.childCount &&
          Array.from(
            { length: document.childCount },
            (_, index) => previousDocument!.child(index).type === document.child(index).type,
          ).every(Boolean);
        sourceIsParsed = exactMatch === reconciled || (sourceIsParsed && sameRoots);
      }
      return reconciled;
    });

  const immediateChangePlugin = $prose(
    () =>
      new Plugin({
        state: {
          init: () => null,
          apply: (transaction) => {
            if (transaction.docChanged && acceptingChanges && !suppressChanges && !destroyed) {
              documentRevision += 1;
              if (!changeMicrotaskQueued) {
                changeMicrotaskQueued = true;
                queueMicrotask(flushDocumentChange);
              }
            }
            return null;
          },
        },
      }),
  );

  const editor = Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, mountRoot);
      ctx.set(defaultValueCtx, currentMarkdown);
      // Runtime anchors belong to the TOC decorations. Keeping generated ids
      // out of the document avoids a second owner and redundant transactions.
      ctx.update(headingSchema.key, (getSchema) => (schemaCtx) => {
        const spec = getSchema(schemaCtx);
        return { ...spec, attrs: { level: spec.attrs!.level } };
      });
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
        debounce,
        mathlive: options.mathlive,
        fileUpload: options.fileUpload,
        renderers: options.renderers,
        onError: options.onError,
      });
      configureCherryBlockquote(ctx);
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
          plugin !== syncHeadingIdPlugin &&
          plugin !== createCodeBlockInputRule &&
          plugin !== wrapInBlockquoteInputRule,
      ),
    )
    .use(gfm)
    .use(history)
    .use(clipboard)
    .use(cherryNativeSelection)
    .use(cursor)
    .use(indent)
    .use(trailing)
    .use(immediateChangePlugin)
    .use(cherryTableFocusPlugin)
    .use(cherryWysiwyg);

  editor.use(tableBlockComponent.tableBlock);

  for (const plugin of options.plugins ?? []) editor.use(plugin);
  editor.use(sourceCache.plugin);

  try {
    await editor.create();
  } catch (error) {
    await editor.destroy().catch(() => {});
    options.onError?.(error, 'create');
    throw error;
  }
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    const tail = createEditableTail(view.state.doc);
    if (tail) view.dispatch(view.state.tr.insert(view.state.doc.content.size, tail));
  });
  serializedBaseline = editor.action(getMarkdown());
  previousDocument = editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
  acceptingChanges = true;

  root.append(shadow.host);
  editor.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    view.updateRoot();
    // The mounted view owns initial hash navigation; plugin construction runs
    // before this DOM is connected and must not guess when mounting will finish.
    const id = root.ownerDocument.defaultView!.location.hash.slice(1);
    if (id) navigateToHeading(view, id);
  });

  const composition = createCompositionGate(
    editor.action((ctx) => ctx.get(editorViewCtx).dom),
    () => editor.action((ctx) => ({ document: ctx.get(editorViewCtx).state.doc, revision: documentRevision })),
  );
  const applyMarkdown = (
    markdown: string,
    emit?: boolean,
    requested?: { document: ProseMirrorNode; started: ProseMirrorNode; revision: number },
  ) => {
    let notify = false;
    try {
      editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        syncNativeTextSelection(view);
        const parsed = ctx.get(parserCtx)(markdown);
        if (!parsed) throw new Error('Unable to parse external Markdown.');
        const next = withEditableTail(parsed);
        const localChanged = Boolean(requested && !requested.document.eq(view.state.doc));
        const nativeNotificationPending = Boolean(
          requested &&
          (requested.revision !== documentRevision || changeMicrotaskQueued || notificationTimer !== undefined),
        );
        const update = requested
          ? rebaseCompositionUpdate(requested.document, view.state.doc, next, requested.started)
          : createDocumentUpdate(view.state.doc, next);
        if (!update) {
          throw new Error('External Markdown overlaps the active composition. Local input was preserved.');
        }
        // Keep ordinary full writes byte-for-byte, including Cherry source
        // formatting. Reconciliation is only needed to retain native IME edits.
        const reconciled =
          requested && !update.doc.eq(next)
            ? reconcileMarkdown(ctx.get(serializerCtx)(update.doc), markdown, ctx.get(serializerCtx)(next), update.doc)
            : markdown;
        // Do not cancel native change notifications until the external update
        // is validated. A rejected conflict must still publish committed input.
        suppressChanges = true;
        changeMicrotaskQueued = false;
        if (notificationTimer) clearTimeout(notificationTimer);
        notificationTimer = undefined;
        if (update.steps.length) {
          const transaction = view.state.tr;
          update.steps.forEach((step) => transaction.step(step));
          // Edits after an external revision must not join an earlier typing
          // group whose steps were mapped through that replacement.
          view.dispatch(
            closeHistory(transaction).setMeta('addToHistory', false).setMeta(EXTERNAL_MARKDOWN_UPDATE, true),
          );
        }
        currentMarkdown = reconciled;
        serializedBaseline = editor.action(getMarkdown());
        previousDocument = view.state.doc;
        sourceEdits.reset();
        validationScope.reset();
        sourceIsParsed = !requested || update.doc.eq(next);
        // emit:false silences external edits, not a concurrently committed IME edit.
        notify = emit !== false || localChanged || nativeNotificationPending;
      });
    } catch (error) {
      if (!requested) options.onError?.(error, 'parse');
      else {
        try {
          options.onError?.(error, 'parse');
        } catch {
          // An error reporter must not interrupt an asynchronous IME completion.
        }
      }
    } finally {
      suppressChanges = false;
    }
    if (notify) scheduleNotification(currentMarkdown);
  };

  const instance: CherryMilkdownInstance = {
    engine,
    getMarkdown() {
      if (changeMicrotaskQueued && !suppressChanges && !destroyed) {
        flushDocumentChange();
      }
      return currentMarkdown;
    },
    setMarkdown(markdown, setOptions = {}) {
      if (destroyed) return;
      const { emit } = setOptions;
      const composing = composition.active;
      // Ignore echoes without cancelling a separately queued external edit.
      if (composing && markdown === instance.getMarkdown()) return;
      const requested = composing
        ? editor.action((ctx) => ({
            document: ctx.get(editorViewCtx).state.doc,
            started: composition.snapshot?.document ?? ctx.get(editorViewCtx).state.doc,
            revision: composition.snapshot?.revision ?? documentRevision,
          }))
        : undefined;
      composition.run(() => applyMarkdown(markdown, emit, requested));
    },
    setTheme(theme) {
      validateTheme(theme);
      const nextTheme = theme;
      if (destroyed || nextTheme === currentTheme) return;
      currentTheme = nextTheme;
      const view = editor.action((ctx) => ctx.get(editorViewCtx));
      [mountRoot, view.dom].forEach((element) => {
        element.classList.remove(...CHERRY_THEME_CLASSES);
        element.classList.add(`theme__${currentTheme}`);
      });
      view.dom.dispatchEvent(new Event(CHERRY_THEME_CHANGE));
    },
    focus() {
      if (!destroyed) editor.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    async destroy() {
      if (destroyed) return;
      destroyed = true;
      previousDocument = undefined;
      sourceEdits.reset();
      validationScope.reset();
      sourceCache.clear();
      composition.destroy();
      if (notificationTimer) clearTimeout(notificationTimer);
      notificationTimer = undefined;
      try {
        await editor.destroy();
      } finally {
        internalEditors.delete(instance);
        shadow.host.remove();
      }
    },
  };
  internalEditors.set(instance, editor);
  return instance;
}
