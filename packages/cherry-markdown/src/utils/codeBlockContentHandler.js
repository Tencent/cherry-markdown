/**
 * Copyright (C) 2021 Tencent.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { normalizeFenceQuote, scanCodeFences, getCodeBlockLanguage, getCodeBlockLanguageOffset } from '@/utils/regexp';
import { isMermaidLangLine } from '@/utils/mermaidEditorHelper';
import { EditorView, lineNumbers, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { getCodePreviewLangSelectElement } from '@/utils/code-preview-language-setting';
import { copyToClip } from '@/utils/copy';
import Logger from '@/Logger';

// 只在编辑时检查被点击的引用块。裸空行后的围栏也可能属于下一段引用。
function isAmbiguousQuote(doc, { bodyFrom, bodyTo, end, depth, unit, count }) {
  if (!depth || end === undefined) return false;
  const fence = unit.repeat(count);
  let blank = false;
  for (let pos = bodyFrom; pos <= bodyTo;) {
    const line = doc.lineAt(pos);
    const prefix = line.text.match(/^[ \t>]*/)[0];
    const level = normalizeFenceQuote(prefix).length;
    const empty = !line.text.trim();
    if (!empty && level < depth) return true;
    if (blank && pos < bodyTo && level === depth && line.text.startsWith(fence, prefix.length)) return true;
    blank = empty;
    pos = line.to + 1;
  }
  return false;
}

export default class CodeBlockHandler {
  /**
   * 用来存放所有的数据
   */
  codeBlockEditor = {
    info: {}, // 当前点击的预览区域code的相关信息
    editorDom: {}, // 编辑器容器
  };

  constructor(trigger, target, container, previewerDom, codeMirror, parent) {
    // 触发方式 click / hover
    this.trigger = trigger;
    this.target = target;
    this.previewerDom = previewerDom;
    this.container = container;
    this.codeMirror = codeMirror;
    this.$cherry = parent.previewer.$cherry;
    this.parent = parent;
  }

  emit(type, event = {}, callback = () => {}) {
    switch (type) {
      case 'remove':
        return this.$remove();
      case 'scroll':
        return this.$updateContainerPosition();
      case 'previewUpdate':
        this.$updateContainerPosition();
        this.editing && this.$setInputOffset();
        return;
      case 'mouseup':
        return this.$tryRemoveMe(event, callback);
      case 'resize':
        return this.$updateContainerPosition();
    }
  }
  $remove() {
    // 销毁 CodeMirror 6 EditorView 以防止内存泄漏
    if (this.codeBlockEditor.editorDom.inputDom) {
      try {
        this.codeBlockEditor.editorDom.inputDom.destroy();
      } catch (e) {
        Logger.warn('Failed to destroy EditorView:', e);
      }
    }
    this.codeBlockEditor = { info: {}, editorDom: {} };
  }
  $tryRemoveMe(event, callback) {
    const dom = this.codeBlockEditor.editorDom.inputDiv;
    if (this.editing && dom && !dom.contains(event.target)) {
      this.editing = false;
      this.$remove();
      callback();
    }
  }
  /**
   * 定位代码块源代码在左侧Editor的位置
   */
  $findCodeInEditor(selectLang = false) {
    // Mermaid 渲染失败时，源码块嵌在图表容器内。按容器计数，才能包含前面渲染成功的图表。
    const diagram = this.target.closest('[data-type="mermaid"]');
    const list = diagram
      ? Array.from(this.previewerDom.querySelectorAll('[data-type="mermaid"]'))
      : Array.from(this.previewerDom.querySelectorAll('[data-type="codeBlock"]')).filter(
          (block) => block.dataset.lang === this.target.dataset.lang,
        );
    const index = list.indexOf(diagram || this.target);
    if (index < 0) return false;

    const blocks = this.$collectCodeBlockCode();
    // 预览尚未同步时，同语言代码块的顺序不可靠。
    if (list.length !== blocks.length) return false;
    // 候选边界只用于保护预览后文，不能用于写回源码。
    if (blocks[index].ambiguous || isAmbiguousQuote(this.codeMirror.view.state.doc, blocks[index])) return false;
    const { infoFrom, info, language, bodyFrom, bodyTo } = blocks[index];
    if (selectLang) {
      const offset = getCodeBlockLanguageOffset(info, language);
      if (offset < 0) return false;
      const from = infoFrom + offset;
      this.codeMirror.setSelection(from, from + language.length);
    } else {
      // 正文从下往上选中，避免长代码块滚动到底部。
      this.codeMirror.setSelection(bodyTo, bodyFrom);
    }
    return true;
  }
  $collectCodeBlockCode() {
    const blocks = [];
    const source = this.codeMirror.view.state.doc.toString();
    const target = this.target.dataset.lang;
    const { syntax, global } = this.$cherry.options.engine;
    let previousAmbiguous = false;
    const collect = ({ infoFrom, lang: info, bodyFrom, depth, unit, count }, bodyTo, end, ambiguous = false) => {
      // 歧义边界后的未闭合块可能由上一块的结束行误开，不能把后文当成可编辑正文。
      const unsafe = ambiguous || (previousAmbiguous && end === undefined);
      previousAmbiguous = ambiguous;
      if (bodyFrom > bodyTo || (end === undefined && !syntax.codeBlock.selfClosing && !global?.flowSessionContext))
        return;
      const language = getCodeBlockLanguage(info);
      if (target === 'mermaid' ? !isMermaidLangLine(info) : language.toLowerCase() !== target) return;
      blocks.push({ infoFrom, info, language, bodyFrom, bodyTo, depth, unit, count, end, ambiguous: unsafe });
    };
    scanCodeFences(source, collect, syntax.codeBlock.indentedCodeBlock);
    return blocks;
  }
  showBubble(isEnableBubbleAndEditorShow = true) {
    this.$updateContainerPosition();
    if (this.trigger === 'hover') {
      this.$showBtn(isEnableBubbleAndEditorShow);
    }
    if (this.trigger === 'click') {
      this.$showContentEditor();
    }
    /**
     * 把代码块操作相关元素上的鼠标滚动事件同步到预览区
     */
    this.container.addEventListener('wheel', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.previewerDom.scrollTop += e.deltaY / 3; // 降低滚动的速度，懒得加动画了
    });
  }
  /**
   * 展示代码块编辑区的编辑器
   */
  $showContentEditor() {
    if (!this.$findCodeInEditor()) return;
    this.editing = true;
    this.$drawEditor();
  }
  /**
   * 展示代码块区域的按钮
   */
  $showBtn(isEnableBubbleAndEditorShow) {
    let { changeLang, editCode, copyCode, lang, expandCode } = this.target.dataset;
    if (this.target.closest('.cherry-mermaid-source-toolbar-panel')) {
      changeLang = 'false';
      editCode = 'false';
      expandCode = 'false';
      copyCode = copyCode;
      lang = lang;
    }
    this.container.innerHTML = '';
    if (changeLang === 'true' && isEnableBubbleAndEditorShow) {
      // 添加删除btn
      this.container.innerHTML = getCodePreviewLangSelectElement(lang);
      const changeLangDom = this.container.querySelector('#code-preview-lang-select');
      this.changeLangDom = changeLangDom;
      this.changeLangDom.addEventListener('change', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.parent.$removeAllPreviewerBubbles('click');
        this.$changeLang(e.target.value || '');
      });
    }
    // 第一行的按钮的right值
    let oneLineBtnsRight = 0.5;
    if (editCode === 'true' && isEnableBubbleAndEditorShow) {
      // 添加编辑btn
      const editDom = document.createElement('div');
      editDom.className = 'cherry-edit-code-block';
      editDom.innerHTML = '<i class="ch-icon ch-icon-edit"></i>';
      editDom.style.right = `${oneLineBtnsRight}em`;
      this.container.appendChild(editDom);
      editDom.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.$expandCodeBlock(true, e);
        this.$hideAllBtn();
        this.parent.$removeAllPreviewerBubbles('click');
        this.parent.showCodeBlockPreviewerBubbles('click', this.target);
      });
      this.editDom = editDom;
      oneLineBtnsRight += 0.5;
    }
    if (copyCode === 'true') {
      // 添加复制btn
      const copyDom = document.createElement('div');
      copyDom.className = 'cherry-copy-code-block';
      copyDom.innerHTML = '<i class="ch-icon ch-icon-copy"></i>';
      copyDom.style.right = `${oneLineBtnsRight}em`;
      this.container.appendChild(copyDom);
      copyDom.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.parent.$removeAllPreviewerBubbles('click');
        this.$copyCodeBlock();
      });
      this.copyDom = copyDom;
      oneLineBtnsRight += 0.5;
    }
    const { customBtns } = this.$cherry.options.engine.syntax.codeBlock;
    if (customBtns) {
      this.codeBlockCustomBtns = [];
      customBtns.forEach((btn) => {
        const dom = document.createElement('div');
        dom.className = 'cherry-code-block-custom-btn';
        dom.innerHTML = btn.html;
        dom.style.right = `${oneLineBtnsRight}em`;
        this.container.appendChild(dom);
        dom.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const codeContent = this.target.querySelector('pre').innerText;
          const language = this.target.dataset.lang ?? '';
          btn.onClick(e, codeContent, language, this.target);
        });
        this.codeBlockCustomBtns.push(dom);
        oneLineBtnsRight += 0.5;
      });
    }
    if (expandCode === 'true') {
      const isExpand = this.target.classList.contains('cherry-code-expand');
      const maskDom = this.target.querySelector('.cherry-mask-code-block');
      // 添加缩起btn
      const unExpandDom = document.createElement('div');
      unExpandDom.className = 'cherry-unExpand-code-block';
      unExpandDom.innerHTML = '<i class="ch-icon ch-icon-unExpand"></i>';
      unExpandDom.style.right = `${oneLineBtnsRight}em`;
      if (!isExpand || !maskDom) {
        unExpandDom.classList.add('hidden');
      }
      this.container.appendChild(unExpandDom);
      unExpandDom.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.parent.$removeAllPreviewerBubbles('click');
        this.$expandCodeBlock(false, e);
      });
      this.unExpandDom = unExpandDom;
      oneLineBtnsRight += 0.5;
    }
  }
  // 隐藏所有按钮（切换语言、编辑、复制）
  $hideAllBtn() {
    if (this.changeLangDom?.style?.display) {
      this.changeLangDom.style.display = 'none';
    }
    if (this.editDom?.style?.display) {
      this.editDom.style.display = 'none';
    }
    if (this.copyDom?.style?.display) {
      this.copyDom.style.display = 'none';
    }
    if (this.unExpandDom?.style?.display) {
      this.unExpandDom.style.display = 'none';
    }
  }
  /**
   * 切换代码块的语言
   */
  $changeLang(lang) {
    if (!this.$findCodeInEditor(true)) return;
    this.codeMirror.replaceSelection(lang, 'around');
  }
  $drawEditor() {
    const dom = document.createElement('div');
    dom.className = 'cherry-previewer-codeBlock-content-handler__input';

    // 创建 CodeMirror 6 编辑器
    const editor = this.codeMirror;
    const { from, to } = editor.state.selection.main;
    const originalContent = editor.state.doc.sliceString(from, to);
    const hasFollowingLine = to < editor.state.doc.length;
    let end = to;

    const extensions = [
      lineNumbers(),
      EditorView.lineWrapping,
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          // 全选替换时也要让结束围栏独占一行。
          const text = update.state.doc.toString();
          const insert = hasFollowingLine && text && !text.endsWith('\n') ? `${text}\n` : text;
          editor.dispatch({ changes: { from, to: end, insert } });
          end = from + insert.length;
        }
      }),
    ];

    const state = EditorState.create({
      doc: originalContent,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: dom,
    });

    this.codeBlockEditor.editorDom.inputDiv = dom;
    this.codeBlockEditor.editorDom.inputDom = view;
    this.$updateEditorPosition();
    this.container.appendChild(this.codeBlockEditor.editorDom.inputDiv);
    view.focus();
  }

  /**
   * 处理扩展、缩起代码块的操作
   */
  $expandCodeBlock(isExpand = true, event) {
    if (!this.unExpandDom) {
      return;
    }
    this.target.classList.remove('cherry-code-unExpand');
    this.target.classList.remove('cherry-code-expand');
    this.unExpandDom.classList.remove('hidden');
    const codeContent = this.target.querySelector('pre').innerText;
    if (isExpand) {
      if (this.$cherry.options.callback.onExpandCode) {
        this.$cherry.options.callback.onUnExpandCode(event, codeContent);
      }
      this.target.classList.add('cherry-code-expand');
    } else {
      if (this.$cherry.options.callback.onExpandCode) {
        this.$cherry.options.callback.onExpandCode(event, codeContent);
      }
      this.unExpandDom.classList.add('hidden');
      this.target.classList.add('cherry-code-unExpand');
    }
  }
  /**
   * 处理复制代码块的操作
   */
  $copyCodeBlock() {
    const codeContent = this.target.querySelector('pre').innerText;
    const final = this.$cherry.options.callback.onCopyCode({ target: this.target }, codeContent);
    if (final === false) {
      return false;
    }
    const iconNode = this.copyDom.querySelector('i.ch-icon-copy');
    if (iconNode) {
      iconNode.className = iconNode.className.replace('copy', 'ok');
      setTimeout(() => {
        iconNode.className = iconNode.className.replace('ok', 'copy');
      }, 1000);
    }
    copyToClip(final);
  }

  /**
   * 更新代码块复制、编辑等按钮的位置
   */
  $updateContainerPosition() {
    this.codeBlockEditor.info.codeBlockNode = this.target;
    const codeBlockInfo = this.$getPosition();
    this.setStyle(this.container, 'width', `${codeBlockInfo.width}px`);
    this.setStyle(this.container, 'top', `${codeBlockInfo.top}px`);
    this.setStyle(this.container, 'left', `${codeBlockInfo.left}px`);
  }

  /**
   * 更新编辑器的位置(尺寸和位置)
   */
  $updateEditorPosition() {
    this.$setInputOffset();
    const spanStyle = getComputedStyle(this.codeBlockEditor.info.codeBlockNode);
    const editorWrapper = this.codeBlockEditor.editorDom.inputDom.dom;
    this.setStyle(editorWrapper, 'fontSize', spanStyle.fontSize || '16px');
    this.setStyle(editorWrapper, 'fontFamily', spanStyle.fontFamily);
    this.setStyle(editorWrapper, 'lineHeight', '1.8em');
    this.setStyle(editorWrapper, 'zIndex', '1');
  }

  /**
   * 设置codemirror偏移
   */
  $setInputOffset() {
    const codeBlockInfo = this.$getPosition();
    const { inputDiv } = this.codeBlockEditor.editorDom;
    // 设置文本框的大小
    this.setStyle(inputDiv, 'width', `${codeBlockInfo.width}px`);
    this.setStyle(inputDiv, 'height', `${codeBlockInfo.height + 10}px`);
  }

  setStyle(element, property, value) {
    const info = element.getBoundingClientRect();
    if (info[property] !== value) {
      element.style[property] = value;
    }
  }

  $getPosition() {
    const node = this.codeBlockEditor.info.codeBlockNode;
    const position = node.getBoundingClientRect();
    const editorPosition = this.previewerDom.parentNode.getBoundingClientRect();
    return {
      top: position.top - editorPosition.top,
      height: position.height,
      width: position.width,
      left: position.left - editorPosition.left,
      maxHeight: editorPosition.height,
    };
  }
}
