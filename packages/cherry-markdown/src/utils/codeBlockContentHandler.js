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
import { getCodeBlockRule } from '@/utils/regexp';
import { EditorView, lineNumbers, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { getCodePreviewLangSelectElement } from '@/utils/code-preview-language-setting';
import { copyToClip } from '@/utils/copy';
import Logger from '@/Logger';

// 匹配代码块首行的围栏与语言行，兼容反引号围栏与波浪线围栏
// 1: 围栏，2: 语言行
const FENCE_HEAD_REG = /^(?:>[\t ]*)*[^\S\n]*(`{3,}|~{3,})[ \t]*([^\n]*)/;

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
    this.$initReg();
  }

  $initReg() {
    this.codeBlockReg = this.codeBlockReg ? this.codeBlockReg : getCodeBlockRule().reg;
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
    this.codeBlockEditor = { info: {}, codeBlockCodes: [], editorDom: {} };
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
    this.$collectCodeBlockDom();
    this.$collectCodeBlockCode();
    if (selectLang) {
      this.$setLangSelection(this.codeBlockEditor.info.codeBlockIndex);
    } else {
      this.$setBlockSelection(this.codeBlockEditor.info.codeBlockIndex);
    }
  }
  /**
   * 找到预览区被点击编辑按钮的代码块，并记录这个代码块在预览区域所有代码块中的顺位
   */
  $collectCodeBlockDom() {
    const list = Array.from(this.previewerDom.querySelectorAll('[data-type="codeBlock"]'));
    this.codeBlockEditor.info = {
      codeBlockNode: this.target,
      codeBlockIndex: list.indexOf(this.target),
    };
  }
  $collectCodeBlockCode() {
    const codeBlockCodes = [];
    this.codeMirror.view.state.doc.toString().replace(this.codeBlockReg, function (whole, ...args) {
      const match = whole.replace(/^\n*/, '');
      const offsetBegin = args[args.length - 2] + whole.match(/^\n*/)[0].length;
      // 兼容反引号围栏与波浪线围栏
      const head = match.match(FENCE_HEAD_REG);
      const lang = head ? head[2] : '';
      if (!/^mermaid/.test(lang)) {
        codeBlockCodes.push({
          code: match,
          offset: offsetBegin,
        });
      }
    });
    this.codeBlockEditor.codeBlockCodes = codeBlockCodes;
  }
  $setBlockSelection(index) {
    const codeBlockCode = this.codeBlockEditor.codeBlockCodes[index];
    const whole = this.codeMirror.view.state.doc.toString();
    const beginLine = whole.slice(0, codeBlockCode.offset).match(/\n/g)?.length ?? 0;
    const endLine = beginLine + codeBlockCode.code.match(/\n/g).length;
    // 结束围栏的长度不固定（可能比开始围栏长，也可能带尾随空格）
    const closingFence = codeBlockCode.code.match(/(?:`{3,}|~{3,})[ \t]*$/);
    const closingLength = closingFence ? closingFence[0].length : 3;
    const endCh = codeBlockCode.code.slice(0, -closingLength).match(/[^\n]+\n*$/)[0].length;
    // 从下往上选中内容，这样当代码块内容很多时，选中整个代码块不会触发滚动条滚动
    this.codeBlockEditor.info.selection = [
      { line: endLine - 1, ch: endCh },
      { line: beginLine + 1, ch: 0 },
    ];
    const { doc } = this.codeMirror.view.state;
    const from =
      doc.line(this.codeBlockEditor.info.selection[0].line + 1).from + this.codeBlockEditor.info.selection[0].ch;
    const to =
      doc.line(this.codeBlockEditor.info.selection[1].line + 1).from + this.codeBlockEditor.info.selection[1].ch;
    this.codeMirror.setSelection(from, to);
  }
  $setLangSelection(index) {
    const codeBlockCode = this.codeBlockEditor.codeBlockCodes[index];
    const whole = this.codeMirror.view.state.doc.toString();
    const beginLine = whole.slice(0, codeBlockCode.offset).match(/\n/g)?.length ?? 0;
    // 兼容反引号围栏与波浪线围栏，围栏长度不固定
    const firstLineMatch = codeBlockCode.code.match(/(?:`{3,}|~{3,})[ \t]*[^\n]+/);
    const fenceMatch = codeBlockCode.code.match(/(?:`{3,}|~{3,})/);
    const firstLine = firstLineMatch ? firstLineMatch[0] : (fenceMatch ? fenceMatch[0] : '```');
    const beginCh = firstLineMatch ? firstLineMatch[0].match(/^(?:`{3,}|~{3,})/)[0].length : 3;
    const endLine = firstLine.length;
    this.codeBlockEditor.info.selection = [
      { line: beginLine, ch: beginCh },
      { line: beginLine, ch: endLine },
    ];
    const { doc } = this.codeMirror.view.state;
    const from =
      doc.line(this.codeBlockEditor.info.selection[0].line + 1).from + this.codeBlockEditor.info.selection[0].ch;
    const to =
      doc.line(this.codeBlockEditor.info.selection[1].line + 1).from + this.codeBlockEditor.info.selection[1].ch;
    this.codeMirror.setSelection(from, to);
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
    this.editing = true;
    this.$findCodeInEditor();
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
    this.$findCodeInEditor(true);
    this.codeMirror.replaceSelection(lang, 'around');
  }
  $drawEditor() {
    const dom = document.createElement('div');
    dom.className = 'cherry-previewer-codeBlock-content-handler__input';

    // 创建 CodeMirror 6 编辑器
    const editor = this.codeMirror;
    // 存储原始选区内容，用于初始化编辑器
    const originalContent = editor.state.doc.sliceString(
      editor.state.selection.main.from,
      editor.state.selection.main.to,
    );
    const { from } = editor.state.selection.main;

    // 跟踪当前的替换范围起始位置和长度
    // 起始位置不变，只需要跟踪长度变化
    const currentFrom = from;
    let currentLength = originalContent.length;

    const extensions = [
      lineNumbers(),
      EditorView.lineWrapping,
      keymap.of([...defaultKeymap, indentWithTab]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          const newContent = update.state.doc.toString();
          const newLength = newContent.length;
          // 使用当前范围进行替换，并更新范围长度
          editor.dispatch({
            changes: { from: currentFrom, to: currentFrom + currentLength, insert: newContent },
          });
          // 更新长度以备下次编辑使用
          currentLength = newLength;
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
