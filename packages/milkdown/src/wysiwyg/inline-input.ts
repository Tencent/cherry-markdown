import { editorStateOptionsCtx, parserCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import { customInputRulesKey } from '@milkdown/kit/prose';
import { Fragment, type Node as ProseNode } from '@milkdown/kit/prose/model';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import { Plugin } from '@milkdown/kit/prose/state';
import { CellSelection } from '@milkdown/kit/prose/tables';
import { $inputRule, $prose } from '@milkdown/kit/utils';
import { isLiteralInput, isTableChartControlInput } from './input-rule-utils.js';

/** Gate the public input-rule plugin at every entry point, including IME commit. */
export function configureLiteralInput(ctx: Ctx) {
  ctx.update(editorStateOptionsCtx, (previous) => (options) => {
    const configured = previous(options);
    return {
      ...configured,
      plugins: configured.plugins?.map((plugin) => {
        if (plugin.spec.key !== customInputRulesKey) return plugin;
        return new Plugin({
          ...plugin.spec,
          props: {
            ...plugin.props,
            handleTextInput(view, from, to, text, defaultTransaction) {
              if (isTableChartControlInput(view.state, from, text) || isLiteralInput(view.state, from, to))
                return false;
              return plugin.props.handleTextInput?.call(plugin, view, from, to, text, defaultTransaction) ?? false;
            },
            handleKeyDown(view, event) {
              if (isLiteralInput(view.state, view.state.selection.from, view.state.selection.to)) return false;
              return plugin.props.handleKeyDown?.call(plugin, view, event) ?? false;
            },
            handleDOMEvents: {
              ...plugin.props.handleDOMEvents,
              compositionend(view, event) {
                if (isLiteralInput(view.state, view.state.selection.from, view.state.selection.to)) return false;
                return plugin.props.handleDOMEvents?.compositionend?.call(plugin, view, event) ?? false;
              },
            },
          },
        });
      }),
    };
  });
}

/** The chart descriptor stays literal for preset rules as well as our own. */
export const cherryTableChartLiteralInput = $prose(
  () =>
    new Plugin({
      props: {
        handleTextInput(view, from, to, text) {
          if (!view.editable || !isTableChartControlInput(view.state, from, text)) return false;
          const transaction = view.state.tr.setStoredMarks([]);
          if (view.state.selection instanceof CellSelection) transaction.insertText(text);
          else transaction.insertText(text, from, to);
          view.dispatch(transaction.scrollIntoView());
          return true;
        },
      },
    }),
);

/** Recognize input boundaries; the document parser owns the actual syntax. */
function parsedInlineRule(pattern: RegExp, accept: (paragraph: ProseNode) => boolean) {
  return $inputRule(
    (ctx) =>
      new InputRule(pattern, (state, match, start, end) => {
        if (isLiteralInput(state, start, end)) return null;
        const parsed = ctx.get(parserCtx)(match[1]);
        const paragraph = parsed?.firstChild;
        if (parsed?.childCount !== 1 || paragraph?.type.name !== 'paragraph' || !accept(paragraph)) return null;
        const content = match[2]
          ? paragraph.content.append(Fragment.from(state.schema.text(match[2])))
          : paragraph.content;
        return state.tr.replaceWith(start, end, content);
      }),
  );
}

export const cherryImageInputRule = parsedInlineRule(
  /(!\[[^\n]*\]\([^\n]*\))$/,
  (paragraph) => paragraph.childCount === 1 && paragraph.firstChild?.type.name === 'image',
);

export const cherryEmojiInputRule = parsedInlineRule(
  /(:[+\w-]+:)$/,
  (paragraph) => paragraph.childCount === 1 && paragraph.firstChild?.type.name === 'cherry_emoji',
);

// Chrome can report a trailing space as NBSP during DOM reconciliation.
export const cherryAutolinkInputRule = parsedInlineRule(/(\S*[.:@]\S*)([ \t\u00a0])$/, (paragraph) => {
  let linked = false;
  let textOnly = true;
  paragraph.forEach((node) => {
    textOnly &&= node.isText && node.marks.every((mark) => mark.type.name === 'link');
    linked ||= node.marks.some((mark) => mark.type.name === 'link');
  });
  return textOnly && linked;
});
