import type { CherryEngineLike } from '../types.js';
import type { Ctx } from '@milkdown/kit/ctx';
import { blockquoteSchema } from '@milkdown/kit/preset/commonmark';
import { InputRule, wrappingInputRule } from '@milkdown/kit/prose/inputrules';
import { $inputRule } from '@milkdown/kit/utils';
import { cherryWysiwygConfigCtx } from './config.js';
import { sanitizedEngineFragment } from './html-sanitizer.js';
import type { MarkdownNode } from '@milkdown/kit/transformer';

function renderAlert(engine: CherryEngineLike, marker: string) {
  const fragment = sanitizedEngineFragment(engine.makeHtml(`> [!${marker}]\n> alert`));
  const quote = fragment.querySelector<HTMLElement>('blockquote.cherry-alert');
  return quote?.querySelector('.cherry-alert--title') ? quote : null;
}

/** The Engine remains the authority for supported alert kinds, titles and presentation. */
export function configureCherryBlockquote(ctx: Ctx) {
  const { engine } = ctx.get(cherryWysiwygConfigCtx.key);
  const templates = new Map<string, HTMLElement | null>();
  const presentation = (marker: string) => {
    if (templates.has(marker)) return templates.get(marker);
    const quote = renderAlert(engine, marker);
    if (templates.size === 32) templates.delete(templates.keys().next().value!);
    templates.set(marker, quote);
    return quote;
  };
  ctx.update(blockquoteSchema.key, (getSchema) => (schemaCtx) => {
    const base = getSchema(schemaCtx);
    return {
      ...base,
      attrs: { ...base.attrs, alert: { default: '', validate: 'string' as const } },
      parseDOM: [
        {
          tag: 'blockquote',
          getAttrs: (dom) => ({ alert: dom.getAttribute('data-cherry-alert') ?? '' }),
          contentElement: (dom) => dom.querySelector<HTMLElement>(':scope > [data-cherry-alert-body]') ?? dom,
        },
      ],
      toDOM: (node) => {
        const marker = String(node.attrs.alert);
        const template = marker ? presentation(marker) : null;
        if (!template) return base.toDOM!(node);
        const title = template.querySelector<HTMLElement>('.cherry-alert--title')?.cloneNode(true);
        if (!(title instanceof HTMLElement)) return base.toDOM!(node);
        title.setAttribute('contenteditable', 'false');
        return [
          'blockquote',
          {
            class: template.className,
            'data-alert-type': template.getAttribute('data-alert-type') ?? '',
            'data-cherry-alert': marker,
          },
          title,
          ['div', { 'data-cherry-alert-body': '' }, 0],
        ];
      },
      parseMarkdown: {
        ...base.parseMarkdown,
        runner: (state, node, type) => {
          const children = node.children as MarkdownNode[] | undefined;
          const first = children?.[0];
          const text = first?.type === 'paragraph' && first.children?.[0];
          const match = text && text.type === 'text' && /^\s*\[!([A-Za-z]+)\][ \t]*/.exec(String(text.value ?? ''));
          if (!match || node.alertMarker !== match[1] || !presentation(match[1]!))
            return base.parseMarkdown.runner(state, node, type);
          const rest = first!.children!.slice(1);
          const remainder = String(text.value ?? '').slice(match[0].length);
          if (remainder) rest.unshift({ ...text, value: remainder });
          else if (rest[0]?.type === 'break') rest.shift();
          const body =
            rest.length || children!.length === 1
              ? [{ ...first!, children: rest }, ...children!.slice(1)]
              : children!.slice(1);
          state.openNode(type, { alert: match[1] }).next(body).closeNode();
        },
      },
      toMarkdown: {
        ...base.toMarkdown,
        runner: (state, node) => {
          if (!node.attrs.alert) return base.toMarkdown.runner(state, node);
          state.openNode('blockquote');
          state
            .openNode('paragraph')
            .addNode('cherryAlertMarker', undefined, `[!${String(node.attrs.alert)}]`)
            .closeNode();
          state.next(node.content).closeNode();
        },
      },
    };
  });
}

export const cherryBlockquoteInputRule = $inputRule((ctx) =>
  wrappingInputRule(/^\s*>\s$/, blockquoteSchema.type(ctx), undefined, (_match, previous) => !previous.attrs.alert),
);

export const cherryAlertInputRule = $inputRule((ctx) => {
  const { engine } = ctx.get(cherryWysiwygConfigCtx.key);
  return new InputRule(/^\[!([A-Za-z]+)\]\s$/, (state, match, start, end) => {
    const position = state.doc.resolve(start);
    if (
      position.depth < 2 ||
      position.node(-1).type !== blockquoteSchema.type(ctx) ||
      position.index(-1) !== 0 ||
      position.node(-1).attrs.alert ||
      end !== position.end()
    )
      return null;
    if (!renderAlert(engine, match[1]!)) return null;
    return state.tr
      .setNodeMarkup(position.before(-1), undefined, { ...position.node(-1).attrs, alert: match[1] })
      .delete(start, end);
  });
});
