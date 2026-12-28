import { image as cherryImage } from '#engine';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { parserCtx } from '@milkdown/kit/core';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import { imageSchema } from '@milkdown/kit/preset/commonmark';
import type { NodeView } from '@milkdown/kit/prose/view';
import { $inputRule, $view } from '@milkdown/kit/utils';
import { isLiteralInput } from './input-rule-utils.js';
import { cherryWysiwygConfigCtx } from './config.js';
import type { CherryWysiwygConfig } from './config.js';

export const cherryImageInputRule = $inputRule(
  (ctx) =>
    new InputRule(/!\[[^\n]*\]\([^\n]*\)$/, (state, match, start, end) => {
      if (isLiteralInput(state, start, end)) return null;
      // Reuse the document parser for escapes, balanced destinations and titles;
      // the input rule only recognizes the closing boundary, not another grammar.
      const parsed = ctx.get(parserCtx)(match[0]);
      const paragraph = parsed?.firstChild;
      const image = paragraph?.firstChild;
      if (parsed?.childCount !== 1 || paragraph?.childCount !== 1 || image?.type !== imageSchema.type(ctx)) return null;
      return state.tr.replaceWith(start, end, image);
    }),
);

function imageMarkdown(node: ProseNode) {
  const alt = cherryImage
    .editableAlt(String(node.attrs.alt ?? ''))
    .replace(/[\r\n[\]\\`]/g, (character) => `&#${character.charCodeAt(0)};`);
  // These are decoded ProseMirror attributes, not Markdown source. Encode
  // destination delimiters for Cherry's parser without changing the document
  // or skipping its URL processor / beforeImageMounted callback.
  const src = String(node.attrs.src ?? '').replace(/[\s()"<>\\]/g, (character) =>
    encodeURIComponent(character).replace(
      /[()]/g,
      (delimiter) => `%${delimiter.charCodeAt(0).toString(16).toUpperCase()}`,
    ),
  );
  return `![${alt}](${src})`;
}

export function cherryImagePresentation(node: ProseNode, config: CherryWysiwygConfig) {
  const template = document.createElement('template');
  template.innerHTML = config.engine.makeHtml(imageMarkdown(node));
  const rendered = template.content.querySelector('img');
  if (!rendered) return undefined;
  // Titles are already parsed text. Sending quoted text through a second
  // Markdown parse can discard the entire Cherry presentation.
  rendered.setAttribute('alt', String(node.attrs.alt ?? ''));
  if (node.attrs.title) rendered.setAttribute('title', String(node.attrs.title));
  return Array.from(rendered.attributes).map(({ name, value }) => [name, value] as const);
}

function createImageView(initialNode: ProseNode, config: CherryWysiwygConfig): NodeView {
  let node = initialNode;
  const dom = document.createElement('img');

  function render() {
    const selected = dom.classList.contains('ProseMirror-selectednode');
    for (const attribute of Array.from(dom.attributes)) dom.removeAttribute(attribute.name);
    const presentation = cherryImagePresentation(node, config);
    if (presentation) {
      for (const [name, value] of presentation) dom.setAttribute(name, value);
    } else {
      dom.src = String(node.attrs.src ?? '');
      dom.alt = String(node.attrs.alt ?? '');
      if (node.attrs.title) dom.title = String(node.attrs.title);
    }
    dom.contentEditable = 'false';
    dom.draggable = true;
    if (selected) dom.classList.add('ProseMirror-selectednode');
  }

  render();
  return {
    dom,
    update(next) {
      if (next.type !== node.type) return false;
      node = next;
      render();
      return true;
    },
    selectNode() {
      dom.classList.add('ProseMirror-selectednode');
    },
    deselectNode() {
      dom.classList.remove('ProseMirror-selectednode');
    },
    ignoreMutation() {
      return true;
    },
  };
}

export const cherryImageView = $view(
  imageSchema.node,
  (ctx) => (node) => createImageView(node, ctx.get(cherryWysiwygConfigCtx.key)),
);
