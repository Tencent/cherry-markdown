import { copyToClip } from 'cherry-markdown/shared.js';
import { codeBlockSchema } from '@milkdown/kit/preset/commonmark';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { AttrStep } from '@milkdown/kit/prose/transform';
import { NodeSelection, Plugin, TextSelection } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import type { EditorView, NodeView, ViewMutationRecord } from '@milkdown/kit/prose/view';
import { $inputRule, $prose, $view } from '@milkdown/kit/utils';
import { tokenizeCode, type CodeToken } from 'cherry-markdown/prism.js';
import { editorSelectionBackward, editorSelectionRange } from './editor-dom.js';

const CODE_LANGUAGES = [
  '',
  'javascript',
  'typescript',
  'html',
  'css',
  'markdown',
  'json',
  'shell',
  'bash',
  'python',
  'java',
  'c',
  'cpp',
  'csharp',
  'go',
  'rust',
  'sql',
  'yaml',
] as const;

function languageName(value: unknown) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

function tokenDecorations(token: CodeToken, position: number, decorations: Decoration[]): number {
  if (typeof token === 'string') return position + token.length;
  const from = position;
  const children = Array.isArray(token.content) ? token.content : [token.content];
  for (const child of children) position = tokenDecorations(child, position, decorations);
  if (position > from) {
    let aliases: string[] = [];
    if (Array.isArray(token.alias)) aliases = token.alias;
    else if (token.alias) aliases = [token.alias];
    decorations.push(Decoration.inline(from, position, { class: ['token', token.type, ...aliases].join(' ') }));
  }
  return position;
}

function buildHighlights(doc: ProseNode, previous = DecorationSet.empty, from = 0, to = doc.content.size) {
  const stale: Decoration[] = [];
  const decorations: Decoration[] = [];
  doc.nodesBetween(from, to, (node, position) => {
    if (!node.isTextblock) return;
    for (const item of previous.find(position + 1, position + node.nodeSize - 1)) stale.push(item);
    if (node.type.name !== 'code_block' || !node.textContent) return false;
    let cursor = position + 1;
    try {
      for (const token of tokenizeCode(node.textContent, languageName(node.attrs.language)))
        cursor = tokenDecorations(token, cursor, decorations);
    } catch {
      // Highlighting is progressive enhancement; editing and source fidelity
      // must keep working even when a custom Prism grammar fails.
    }
    return false;
  });
  return previous.remove(stale).add(doc, decorations);
}

function createCodeBlockView(node: ProseNode, view: EditorView, getPos: () => number | undefined): NodeView {
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  let currentNode = node;
  const dom = document.createElement('div');
  const lifetime = new dom.ownerDocument.defaultView!.AbortController();
  dom.className = 'cherry-milkdown-code-block';
  dom.dataset.type = 'codeBlock';

  const tools = document.createElement('div');
  tools.className = 'cherry-milkdown-code-block__tools';
  tools.contentEditable = 'false';

  const languageSelect = document.createElement('select');
  languageSelect.className = 'cherry-milkdown-code-block__language';
  languageSelect.setAttribute('aria-label', '代码语言');
  for (const value of CODE_LANGUAGES) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value || '纯文本';
    languageSelect.append(option);
  }
  languageSelect.addEventListener('change', updateLanguage, { signal: lifetime.signal });

  const copyButton = document.createElement('button');
  copyButton.type = 'button';
  copyButton.className = 'cherry-milkdown-code-block__copy';
  copyButton.title = '复制代码';
  copyButton.setAttribute('aria-label', '复制代码');
  copyButton.textContent = '复制';
  copyButton.addEventListener('click', copyCode, { signal: lifetime.signal });
  tools.append(languageSelect, copyButton);

  const pre = document.createElement('pre');
  const gutter = document.createElement('span');
  gutter.className = 'cherry-milkdown-code-block__gutter';
  gutter.contentEditable = 'false';
  const contentDOM = document.createElement('code');
  contentDOM.className = 'cherry-milkdown-code-block__content';
  contentDOM.spellcheck = false;
  contentDOM.addEventListener('click', activateContent, { signal: lifetime.signal });
  pre.append(gutter, contentDOM);
  dom.append(tools, pre);
  dom.addEventListener('mousedown', selectBlockFromChrome, {
    capture: true,
    signal: lifetime.signal,
  });
  sync();

  function sync() {
    languageSelect.disabled = !view.editable;
    const language = languageName(currentNode.attrs.language);
    if (language && !Array.from(languageSelect.options).some((option) => option.value === language)) {
      const option = document.createElement('option');
      option.value = language;
      option.textContent = language;
      languageSelect.append(option);
    }
    languageSelect.value = language;
    dom.dataset.lang = language;
    const languageClass = `language-${language || 'text'}`;
    pre.className = languageClass;
    contentDOM.className = `cherry-milkdown-code-block__content ${languageClass}`;
    const lines = Math.max(1, currentNode.textContent.split('\n').length);
    if (gutter.childElementCount === lines) return;
    dom.dataset.lines = String(lines);
    gutter.replaceChildren(
      ...Array.from({ length: lines }, (_, index) =>
        Object.assign(document.createElement('span'), { textContent: String(index + 1) }),
      ),
    );
  }

  function updateLanguage() {
    if (!view.editable) return;
    const position = getPos();
    if (typeof position !== 'number') return;
    view.dispatch(view.state.tr.setNodeAttribute(position, 'language', languageSelect.value));
    view.focus();
  }

  function activateContent(event: MouseEvent) {
    if (event.button !== 0) return;
    // This NodeView has already translated the browser's DOM selection below.
    // Do not let ProseMirror's root click handler replace it with a selection
    // around the whole custom node after the event bubbles.
    event.stopPropagation();
    const position = getPos();
    if (typeof position !== 'number') return;
    const start = position + 1;
    const end = start + currentNode.content.size;
    const range = editorSelectionRange(contentDOM);
    let anchor: number | undefined;
    let head: number | undefined;
    if (range) {
      try {
        const from = view.posAtDOM(range.startContainer, range.startOffset);
        const to = view.posAtDOM(range.endContainer, range.endOffset);
        const backward = editorSelectionBackward(contentDOM);
        anchor = backward ? to : from;
        head = backward ? from : to;
      } catch {
        // Fall through to coordinate mapping when a syntax decoration was
        // replaced between pointerdown and click.
      }
    }
    if (anchor === undefined || head === undefined) {
      const mapped = view.posAtCoords({ left: event.clientX, top: event.clientY });
      anchor = mapped?.pos ?? end;
      head = anchor;
    }
    const clamp = (value: number) => Math.max(start, Math.min(end, value));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, clamp(anchor), clamp(head))));
    view.focus();
  }

  function selectBlockFromChrome(event: MouseEvent) {
    if (event.button !== 0) return;
    const target = event.target as Node;
    if (
      contentDOM.contains(target) ||
      (target instanceof Element && target.closest('.cherry-milkdown-code-block__tools'))
    )
      return;
    const position = getPos();
    if (typeof position !== 'number') return;
    event.preventDefault();
    event.stopPropagation();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, position)));
    view.focus();
  }

  function copyCode() {
    void copySource();
  }

  async function copySource() {
    try {
      await copyToClip(currentNode.textContent);
      if (lifetime.signal.aborted) return;
      copyButton.textContent = '已复制';
    } catch {
      if (lifetime.signal.aborted) return;
      copyButton.textContent = '复制失败';
    }
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyButton.textContent = '复制';
      copyTimer = undefined;
    }, 800);
  }

  return {
    dom,
    contentDOM,
    update(node: ProseNode) {
      if (node.type !== currentNode.type) return false;
      currentNode = node;
      sync();
      return true;
    },
    selectNode() {
      dom.classList.add('is-selected');
    },
    deselectNode() {
      dom.classList.remove('is-selected');
    },
    stopEvent(event: Event) {
      return Boolean((event.target as Element | null)?.closest('.cherry-milkdown-code-block__tools'));
    },
    ignoreMutation(mutation: ViewMutationRecord) {
      if (mutation.type === 'selection') return false;
      if (mutation.type === 'attributes') return true;
      return mutation.target !== contentDOM && !contentDOM.contains(mutation.target);
    },
    destroy() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      if (copyTimer) clearTimeout(copyTimer);
    },
  };
}

export const cherryCodeBlockView = $view(
  codeBlockSchema.node,
  () => (node, view, getPos) => createCodeBlockView(node, view, getPos),
);

const cherryCodeBlockInputRule = $inputRule((ctx) => {
  const type = codeBlockSchema.type(ctx);
  return new InputRule(/^```(?<language>[a-z]*)?[\s\n]$/, (state, match, start, end) => {
    const $start = state.doc.resolve(start);
    // A fence shortcut replaces the complete paragraph. Text after the caret,
    // including text on a soft-wrapped line, belongs to the existing document.
    if (end !== $start.end()) return null;
    if (!$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null;
    return state.tr.delete(start, end).setBlockType(start, start, type, {
      language: match.groups?.language ?? '',
    });
  });
});

export const cherryCodeBlockHighlightPlugin = $prose(
  () =>
    new Plugin<DecorationSet>({
      state: {
        init: (_config, state) => buildHighlights(state.doc),
        apply(transaction, previous) {
          if (!transaction.docChanged) return previous;
          const { doc, mapping } = transaction;
          const mapped = previous.map(mapping, doc);
          let range = transaction.changedRange();
          // Attribute steps change the grammar without moving any document positions.
          transaction.steps.forEach((step, index) => {
            if (!(step instanceof AttrStep) || step.attr !== 'language') return;
            const pos = mapping.slice(index + 1).map(step.pos);
            if (doc.nodeAt(pos)?.type.name !== 'code_block') return;
            range = range
              ? { from: Math.min(range.from, pos), to: Math.max(range.to, pos + 1) }
              : { from: pos, to: pos + 1 };
          });
          return range ? buildHighlights(doc, mapped, range.from, range.to) : mapped;
        },
      },
      props: {
        handleTextInput(view, from, to, text) {
          if (!view.editable) return false;
          const $from = view.state.doc.resolve(from);
          const $to = view.state.doc.resolve(to);
          if (!$from.parent.type.spec.code || $from.parent !== $to.parent) return false;
          // The highlighted NodeView contains inline decoration spans. Some
          // touch browsers report the correct logical selection but lose the
          // first character while reconciling the browser's DOM mutation.
          // Keep code input in ProseMirror's transaction model instead.
          view.dispatch(view.state.tr.insertText(text, from, to).scrollIntoView());
          return true;
        },
        handleKeyDown(view, event) {
          const { selection } = view.state;
          if (
            !view.editable ||
            !(selection instanceof TextSelection) ||
            !selection.$head.parent.type.spec.code ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            !['Home', 'End'].includes(event.key)
          )
            return false;
          // Native Home/End can include the non-editable gutter or a layout
          // newline. Resolve logical line boundaries in the document instead,
          // so the next input never races a deferred DOM selection update.
          const text = selection.$head.parent.textContent;
          const offset = selection.$head.parentOffset;
          const lineEnd = text.indexOf('\n', offset);
          let lineOffset = text.length;
          if (event.key === 'Home') lineOffset = offset === 0 ? 0 : text.lastIndexOf('\n', offset - 1) + 1;
          else if (lineEnd >= 0) lineOffset = lineEnd;
          const target = selection.$head.start() + lineOffset;
          view.dispatch(
            view.state.tr
              .setSelection(TextSelection.create(view.state.doc, event.shiftKey ? selection.anchor : target, target))
              .scrollIntoView(),
          );
          return true;
        },
        decorations(state) {
          return this.getState(state);
        },
      },
    }),
);

export const cherryCodeBlock = [cherryCodeBlockView, cherryCodeBlockHighlightPlugin, cherryCodeBlockInputRule];
