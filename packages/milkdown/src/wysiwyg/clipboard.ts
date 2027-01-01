import { editorViewOptionsCtx, parserCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { isTextOnlySlice } from '@milkdown/kit/prose';
import { Fragment, Slice } from '@milkdown/kit/prose/model';
import { Selection } from '@milkdown/kit/prose/state';
import { insertPoint } from '@milkdown/kit/prose/transform';

/** Markdown already has a schema-valid model; a DOM roundtrip loses data. */
export function configureMarkdownClipboard(ctx: Ctx) {
  ctx.update(editorViewOptionsCtx, (previous) => ({
    ...previous,
    // Keep rich HTML and structured blocks with Milkdown. Inline text is
    // copied as displayed, without Markdown delimiters or Ruby annotations.
    clipboardTextSerializer(slice) {
      const { content, openStart, openEnd } = slice;
      const inline =
        openStart && openEnd && content.childCount === 1 && content.firstChild?.isTextblock
          ? content.firstChild.content
          : content;
      return inline.content.every((node) => node.isText) ? inline.textBetween(0, inline.size) : '';
    },
    handlePaste(view, event, preprocessed) {
      if (previous.handlePaste?.(view, event, preprocessed)) return true;
      const data = event.clipboardData;
      if (!view.editable || !data) return false;
      const text = data.getData('text/plain');
      const html = data.getData('text/html');
      // HTML normally keeps its existing owner. Our document metadata follows
      // the same placement policy regardless of the clipboard representation.
      if ((!text.trim() && !html) || data.getData('vscode-editor-data')) return false;
      if (html && preprocessed.content.firstChild?.type.name !== 'cherry_frontmatter') return false;
      const { state } = view;
      const { $from } = state.selection;
      if ($from.parent.type.spec.code || (state.storedMarks ?? $from.marks()).some((mark) => mark.type.spec.code))
        return false;
      const parse = ctx.get(parserCtx);
      const document = html ? undefined : parse(text);
      if (!html && !document) return false;
      let slice = html ? preprocessed : Slice.maxOpen(document!.content);
      const metadata = slice.content.firstChild;
      if (metadata?.type.name === 'cherry_frontmatter') {
        const atStart =
          state.selection.from === 0 || ($from.depth === 1 && $from.index(0) === 0 && $from.parentOffset === 0);
        if (!atStart) {
          // A leading blank line gives the configured parser fragment context:
          // YAML here is ordinary Markdown, not document-front metadata.
          const body = parse(`\n${String(metadata.attrs.source)}`);
          if (!body) return false;
          slice = new Slice(body.content.append(slice.content.cut(metadata.nodeSize)), 0, slice.openEnd);
        } else if (
          !html &&
          document!.childCount === 2 &&
          document!.lastChild?.type.name === 'paragraph' &&
          !document!.lastChild.content.size &&
          text.trimEnd() === String(metadata.attrs.source).trimEnd()
        ) {
          // The parser fills the required document body. That typing area is
          // not part of a metadata-only clipboard fragment.
          slice = new Slice(Fragment.from(metadata), 0, 0);
        }
      }
      const plain = isTextOnlySlice(slice);
      let point: number | null = null;
      if (
        !slice.openStart &&
        !slice.openEnd &&
        state.selection.empty &&
        !$from.parentOffset &&
        slice.content.firstChild?.isBlock
      ) {
        point = insertPoint(state.doc, state.selection.from, slice.content.firstChild.type);
      }
      let transaction;
      if (point !== null && point < state.selection.from) {
        transaction = state.tr.insert(point, slice.content);
        transaction.setSelection(Selection.near(transaction.doc.resolve(point + slice.content.size)));
      } else {
        transaction = plain ? state.tr.replaceSelectionWith(plain, true) : state.tr.replaceSelection(slice);
      }
      view.dispatch(transaction.setMeta('paste', true).setMeta('uiEvent', 'paste').scrollIntoView());
      return true;
    },
  }));
}
