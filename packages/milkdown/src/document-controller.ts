import { editorViewCtx, parserCtx, remarkCtx, serializerCtx, type Editor } from '@milkdown/kit/core';
import type { Node as ProseMirrorNode } from '@milkdown/kit/prose/model';
import { closeHistory } from '@milkdown/kit/prose/history';
import { Plugin } from '@milkdown/kit/prose/state';
import { $prose, getMarkdown } from '@milkdown/kit/utils';
import { OPTION_DEFAULTS } from './option-contract.js';
import type { CherryMilkdownOptions } from './types.js';
import type { MarkdownNode } from './wysiwyg/markdown-tree.js';
import { createCompositionGate } from './composition-gate.js';
import { reconcileSerializedMarkdown } from './markdown-reconcile.js';
import { createMarkdownSourceCache } from './markdown-source-cache.js';
import { createSourceEditReconciler } from './markdown-source-edit.js';
import { createMarkdownValidationScope } from './markdown-validation-scope.js';
import { syncNativeTextSelection } from './wysiwyg/native-selection.js';
import {
  createDocumentUpdate,
  createEditableTail,
  EXTERNAL_MARKDOWN_UPDATE,
  rebaseCompositionUpdate,
  withEditableTail,
} from './document-update.js';

/** @internal One source/history/notification owner for an editor instance. */
export function createDocumentController(
  editor: Editor,
  options: Pick<CherryMilkdownOptions, 'value' | 'debounce' | 'onChange' | 'onError'>,
) {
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
  const validationScope = createMarkdownValidationScope();
  let currentMarkdown = options.value ?? OPTION_DEFAULTS.value;
  let serializedBaseline = '';
  const sourceCache = createMarkdownSourceCache();
  // History restores the model, not authored whitespace (for example table
  // padding). Keep only the latest imported source, never a second undo stack.
  let imported: { document: ProseMirrorNode; markdown: string } | undefined;
  const rememberImport = (document: ProseMirrorNode) => {
    previousDocument = document;
    serializedBaseline = editor.action(getMarkdown());
    imported =
      sourceIsParsed && currentMarkdown !== serializedBaseline ? { document, markdown: currentMarkdown } : undefined;
  };

  let composition:
    ReturnType<typeof createCompositionGate<{ document: ProseMirrorNode; revision: number }>> | undefined;
  const scheduleNotification = (markdown: string) => {
    if (notificationTimer) clearTimeout(notificationTimer);
    notificationTimer = setTimeout(() => {
      notificationTimer = undefined;
      if (!destroyed) options.onChange?.({ markdown });
    }, debounce);
  };

  const flushDocumentChange = () => {
    if (!changeMicrotaskQueued) return;
    changeMicrotaskQueued = false;
    if (destroyed || suppressChanges) return;
    try {
      const serialized = editor.action(getMarkdown());
      const document = editor.action((ctx) => ctx.get(editorViewCtx).state.doc);
      currentMarkdown = reconcileMarkdown(serialized);
      serializedBaseline = serialized;
      previousDocument = document;
      scheduleNotification(currentMarkdown);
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
      // The source owner, local proof and full fallback share one lazy read per edit.
      let original: MarkdownNode | undefined;
      const readMarkdownTree = (value = raw) => {
        if (value === raw && original) return original;
        const cached = sourceCache.get(value);
        if (cached) return cached;
        const remark = ctx.get(remarkCtx);
        const tree = remark.runSync(remark.parse(value), value) as MarkdownNode;
        if (value === raw) original = tree;
        return tree;
      };
      if (!target && previousDocument) {
        const sourceEdit = sourceEdits.reconcile(raw, previousDocument, document, readMarkdownTree, {
          before: previous,
          next: serialized,
        });
        if (sourceEdit !== undefined) {
          if (!previousDocument.eq(document)) {
            sourceIsParsed = false;
            validationScope.reset();
          }
          return sourceEdit;
        }
      }
      if (
        !target &&
        imported &&
        document.content.size === imported.document.content.size &&
        document.eq(imported.document)
      ) {
        sourceIsParsed = true;
        sourceEdits.reset();
        validationScope.reset();
        return imported.markdown;
      }
      if (!target && sourceIsParsed && previousDocument && raw !== previous) {
        const scope = validationScope.prepare(raw, previousDocument, document, readMarkdownTree, parser);
        const localized = scope?.reconcile(previous, serialized, serialize);
        if (localized !== undefined) return localized;
      }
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
          previousDocument.content.content.every((node, index) => node.type === document.child(index).type);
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
        sourceIsParsed = !requested || update.doc.eq(next);
        rememberImport(view.state.doc);
        sourceEdits.reset();
        validationScope.reset();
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

  function readMarkdown() {
    if (changeMicrotaskQueued && !suppressChanges && !destroyed) {
      flushDocumentChange();
    }
    return currentMarkdown;
  }
  function setMarkdown(markdown: string, setOptions: { emit?: boolean } = {}) {
    const gate = composition;
    if (!gate) return;
    if (destroyed) return;
    const { emit } = setOptions;
    const composing = gate.active;
    // Ignore echoes without cancelling a separately queued external edit.
    if (composing && markdown === readMarkdown()) return;
    const requested = composing
      ? editor.action((ctx) => ({
          document: ctx.get(editorViewCtx).state.doc,
          started: gate.snapshot?.document ?? ctx.get(editorViewCtx).state.doc,
          revision: gate.snapshot?.revision ?? documentRevision,
        }))
      : undefined;
    gate.run(() => applyMarkdown(markdown, emit, requested));
  }
  return {
    changePlugin: immediateChangePlugin,
    cachePlugin: sourceCache.plugin,
    get destroyed() {
      return destroyed;
    },
    start() {
      editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const tail = createEditableTail(view.state.doc);
        if (tail) view.dispatch(view.state.tr.insert(view.state.doc.content.size, tail));
      });
      rememberImport(editor.action((ctx) => ctx.get(editorViewCtx).state.doc));
      acceptingChanges = true;
    },
    mount() {
      composition = createCompositionGate(
        editor.action((ctx) => ctx.get(editorViewCtx).dom),
        () => editor.action((ctx) => ({ document: ctx.get(editorViewCtx).state.doc, revision: documentRevision })),
      );
    },
    getMarkdown: readMarkdown,
    setMarkdown,
    destroy() {
      if (destroyed) return false;
      destroyed = true;
      previousDocument = undefined;
      imported = undefined;
      sourceEdits.reset();
      validationScope.reset();
      sourceCache.clear();
      composition?.destroy();
      if (notificationTimer) clearTimeout(notificationTimer);
      notificationTimer = undefined;
      return true;
    },
  };
}
