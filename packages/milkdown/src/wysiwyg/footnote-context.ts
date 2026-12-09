import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import CherryEngine from '../cherry-engine.js';

export interface FootnoteContext {
  readonly labels: readonly string[];
  readonly numbers: ReadonlyMap<string, number>;
  readonly signature: string;
}

export const FOOTNOTE_CONTEXT_CHANGE = 'cherry-milkdown:footnote-context-change';

/** Unused definitions also need deterministic order after a reference is removed. */
export function compareFootnoteLabels(left: string, right: string, numbers: ReadonlyMap<string, number>) {
  const order = (numbers.get(left) ?? Number.MAX_SAFE_INTEGER) - (numbers.get(right) ?? Number.MAX_SAFE_INTEGER);
  return order || (left < right ? -1 : left > right ? 1 : 0);
}

const contexts = new WeakMap<ProseNode, FootnoteContext>();
const nativeReferences = new Map<string, readonly string[]>();

export function withFootnoteDefinitions(source: string, labels: readonly string[]) {
  return labels.length && source.includes('[^')
    ? `${labels.map((label) => `[^${label}]: _`).join('\n\n')}\n\n${source}`
    : source;
}

function nativeFootnoteLabels(source: string, labels: readonly string[]) {
  if (!source.includes('[^')) return [];
  const key = JSON.stringify([source, labels]);
  const cached = nativeReferences.get(key);
  if (cached) return cached;
  // Ask the public Engine to identify references inside opaque native blocks.
  // Code and escaped syntax remain its responsibility. Short-lived engines
  // and a bounded result cache do not retain entire editor lifecycles.
  const result: string[] = [];
  const engine = new CherryEngine({
    engine: {
      syntax: {
        codeBlock: { highlighter: () => '' },
        footnote: {
          refNumber: {
            render: (_number: number, label: string) => {
              if (!result.includes(label)) result.push(label);
              return '';
            },
          },
        },
      },
    },
  });
  engine.makeHtml(withFootnoteDefinitions(source, labels));
  if (key.length <= 32_768) {
    nativeReferences.set(key, result);
    if (nativeReferences.size > 32) nativeReferences.delete(nativeReferences.keys().next().value!);
  }
  return result;
}

/** One immutable document context, shared by typed references and native views. */
export function readFootnoteContext(doc: ProseNode): FootnoteContext {
  const cached = contexts.get(doc);
  if (cached) return cached;
  const labels: string[] = [];
  doc.forEach((node) => {
    if (node.type.name === 'footnote_definition') labels.push(String(node.attrs.label ?? ''));
  });
  const definitions = new Set(labels);
  const numbers = new Map<string, number>();
  const reference = (label: string) => {
    if (!numbers.has(label)) numbers.set(label, numbers.size + 1);
  };
  doc.descendants((node) => {
    if (node.type.name === 'cherry_footnote_reference' && definitions.has(String(node.attrs.label))) {
      reference(String(node.attrs.label));
    } else if (node.type.name === 'cherry_native_block') {
      nativeFootnoteLabels(String(node.attrs.source), labels).forEach(reference);
    }
  });
  const context = { labels, numbers, signature: JSON.stringify([labels, [...numbers]]) };
  contexts.set(doc, context);
  return context;
}

export function applyFootnoteContext(fragment: DocumentFragment, context: FootnoteContext) {
  // Definitions owned by the document must not be duplicated in fragments.
  // Definitions authored inside an opaque block retain their own editable source.
  const footer = fragment.lastElementChild;
  if (footer?.matches('div.footnote[data-lines="0"]')) {
    footer.querySelectorAll<HTMLElement>('.one-footnote').forEach((item) => {
      const backlink = item.querySelector<HTMLAnchorElement>('a.footnote-ref');
      const label = backlink?.title ?? '';
      if (context.labels.includes(label)) item.remove();
      else if (backlink && context.numbers.has(label)) {
        const number = context.numbers.get(label)!;
        backlink.href = `#fnref:${number}`;
        backlink.id = `fn:${number}`;
        backlink.textContent = `[${number}]`;
      }
    });
    if (!footer.querySelector('.one-footnote')) footer.remove();
  }
  fragment.querySelectorAll<HTMLAnchorElement>('a.footnote[data-key]').forEach((reference) => {
    const number = context.numbers.get(reference.dataset.key!);
    if (!number) return;
    reference.href = `#fn:${number}`;
    reference.id = `fnref:${number}`;
    reference.dataset.index = String(number);
    reference.textContent = `[${number}]`;
  });
}
