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

import { getValueWithoutCode, LIST_CONTENT } from '@/utils/regexp';
import { Transaction } from '@codemirror/state';

export default class ListHandler {
  /** @type{HTMLElement} */
  bubbleContainer = null;

  regList = LIST_CONTENT;

  /** @type{Array.<number>} */
  range = [];

  /** @type{number} */
  position = 0;

  input = false;

  isCheckbox = false;

  /**
   * @param {string} trigger 触发方式
   * @param {HTMLParagraphElement} target 目标dom
   * @param {HTMLDivElement} container bubble容器
   * @param {HTMLDivElement} previewerDom 预览器dom
   * @param {import('../Editor').default} editor 编辑器实例
   */
  constructor(trigger, target, container, previewerDom, editor, options = {}) {
    this.trigger = trigger;
    this.target = target;
    this.container = container;
    this.previewerDom = previewerDom;
    this.editor = editor;

    // 流式渲染场景下没有 editor，跳过列表编辑功能
    if (!this.editor || !this.editor.editor) {
      console.warn('ListHandler: editor is not available, list editing is disabled');
      return;
    }

    this.insertLineBreak = false; // 是否为插入换行符
    this.handleEditablesInputBinded = this.handleEditablesInput.bind(this); // 保证this指向正确以及能够正确移除事件
    this.handleEditablesUnfocusBinded = this.handleEditablesUnfocus.bind(this);
    this.target.addEventListener('input', this.handleEditablesInputBinded, false);
    this.target.addEventListener('focusout', this.handleEditablesUnfocusBinded, false);
    this.setSelection();
  }

  /**
   * 触发事件
   * @param {string} type 事件类型
   * @param {Event} event 事件对象
   */
  emit(type, event) {
    switch (type) {
      case 'remove':
        return this.remove();
    }
  }

  remove() {
    // 无 editor 时跳过
    if (!this.editor || !this.editor.editor) {
      this.target.removeAttribute('contenteditable');
      return;
    }
    if (this.bubbleContainer) {
      this.bubbleContainer.style.display = 'none';
      if (this.bubbleContainer.children[0] instanceof HTMLTextAreaElement) {
        this.bubbleContainer.children[0].value = ''; // 清空内容
      }
    }
    this.target.removeAttribute('contenteditable');
    this.target.removeEventListener('input', this.handleEditablesInputBinded, false);
    this.target.removeEventListener('focusout', this.handleEditablesUnfocusBinded, false);
    const cursor = this.editor.editor.view.state.selection.main.head; // 获取光标位置
    this.editor.editor.view.dispatch({
      selection: { anchor: cursor, head: cursor },
      annotations: Transaction.userEvent.of('list.edit'),
    }); // 取消选中
  }

  setSelection() {
    // 无 editor 时跳过
    if (!this.editor || !this.editor.editor) {
      return;
    }
    const allLi = Array.from(this.previewerDom.querySelectorAll('li.cherry-list-item')); // 预览区域内所有的li
    const targetLiIdx = allLi.findIndex((li) => li === this.target.parentElement);
    if (targetLiIdx === -1) {
      return; // 没有找到li
    }
    const { doc } = this.editor.editor.view.state;
    const contents = getValueWithoutCode(doc.toString())?.split('\n') ?? [];
    let contentsLiCount = 0; // 编辑器中是列表的数量
    let targetLine = -1; // 行
    let targetCh = -1; // 列
    let targetLineCount = 0;
    for (let lineIdx = 0; lineIdx < contents.length; lineIdx++) {
      const lineContent = contents[lineIdx];
      if (!lineContent || lineContent === '/n') {
        if (targetLineCount === 0) {
          continue;
        } else {
          break;
        }
      }
      // 匹配是否符合列表的正则
      const regRes = this.regList.exec(lineContent);
      if (regRes !== null) {
        if (targetLineCount > 0) {
          break;
        }
        const [, indent, , checkbox, content] = regRes;
        if (contentsLiCount === targetLiIdx && indent !== undefined) {
          targetLine = lineIdx;

          // 编号和复选框后的空格属于列表前缀，不参与正文替换。
          targetCh = lineContent.length - content.trimStart().length;
          targetLineCount = 1;
          // checkbox 编辑的元素内以选中的checkbox开头时需要去掉，否则会被解析
          if (checkbox) {
            this.isCheckbox = true;
          }
        }
        contentsLiCount += 1;
      } else if (targetLineCount > 0) {
        targetLineCount += 1;
      }
    }

    // 将行列位置转换为绝对位置，添加边界检查
    // targetLine 为 -1 时表示未找到目标行
    if (targetLine < 0 || targetCh < 0) {
      return; // 没有找到有效的目标位置
    }

    // 确保行号在有效范围内（doc.line 需要 1-indexed，且行号必须 >= 1）
    const lineNumber = targetLine + 1;
    if (lineNumber < 1 || lineNumber > doc.lines) {
      return; // 行号超出范围
    }

    const fromPos = doc.line(lineNumber).from + targetCh;
    const toLineEnd = targetLine + targetLineCount;

    // 确保结束行号也在有效范围内
    if (toLineEnd < 1 || toLineEnd > doc.lines) {
      return; // 结束行号超出范围
    }

    const toPos = doc.line(toLineEnd).to;

    this.editor.editor.view.dispatch({
      selection: { anchor: fromPos, head: toPos },
      annotations: Transaction.userEvent.of('list.edit'),
    });
    this.range = [fromPos, toPos];
    this.position = this.editor.editor.view.state.selection.main.head; // 输入就获取光标位置，防止后面点到编辑器dom的时候光标位置不对
  }

  /**
   * 处理contenteditable元素的输入事件
   * @param {InputEvent} event
   */
  handleEditablesInput(event) {
    this.input = true;
    event.stopPropagation();
    event.preventDefault();
    /** @typedef {'insertText'|'insertFromPaste'|'insertParagraph'|'insertLineBreak'|'deleteContentBackward'|'deleteContentForward'|'deleteByCut'|'deleteContentForward'|'deleteWordBackward'} InputType*/
    if (event.target instanceof HTMLParagraphElement) {
      if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
        this.insertLineBreak = true;
        this.handleInsertLineBreak(event);
      }
    }
  }

  /**
   * 处理contenteditable元素的失去焦点事件
   * @param {FocusEvent} event
   */
  handleEditablesUnfocus(event) {
    event.stopPropagation();
    event.preventDefault();
    if (event.target instanceof HTMLParagraphElement) {
      if (this.input) {
        if (!this.insertLineBreak && this.range.length) {
          const md = this.toMarkdown(event.target.innerHTML);
          const [from, to] = this.range;
          this.editor.editor.view.dispatch({
            changes: { from, to, insert: md },
            annotations: Transaction.userEvent.of('list.edit'),
          });
        }
        this.isCheckbox = false;
        this.input = false;
        this.insertLineBreak = false;
      }
      this.remove();
    }
  }

  /** @param {string} html */
  toMarkdown(html) {
    const content = this.isCheckbox ? html.replace(/<span class="ch-icon ch-icon-(square|check)"><\/span>/, '') : html;
    return this.editor.$cherry.engine.makeMarkdown(content, 'preview');
  }

  /** @param {HTMLParagraphElement} target */
  splitItem(target) {
    const selection = target.ownerDocument.getSelection();
    if (!selection?.rangeCount || !target.contains(selection.anchorNode)) {
      const [before, ...after] = target.innerText.split('\n');
      return [before, after.join('')];
    }
    // 回车后光标在新行开头。分别克隆两侧内容，跨光标的格式在两边都能保留。
    const cursor = selection.getRangeAt(0);
    const left = cursor.cloneRange();
    const right = cursor.cloneRange();
    left.setStart(target, 0);
    right.setEnd(target, target.childNodes.length);
    const container = target.ownerDocument.createElement('div');
    return [left, right].map((range) => {
      container.replaceChildren(range.cloneContents());
      return this.toMarkdown(container.innerHTML);
    });
  }

  /**
   * @param {InputEvent} event
   */
  handleInsertLineBreak(event) {
    const target = event.target;
    if (!(target instanceof HTMLParagraphElement) || !this.range.length) return;

    const [before, after] = this.splitItem(target);
    const [replaceFrom, replaceTo] = this.range;
    const { doc } = this.editor.editor.view.state;
    const prefix = doc.sliceString(doc.lineAt(replaceFrom).from, replaceFrom);
    // 保留缩进、编号和分隔空格，新任务从未勾选状态开始。
    const fullInsert = `${before}\n${prefix.replace('[x]', '[ ]')}${after}`;
    const newCursorPos = replaceFrom + fullInsert.length;

    this.editor.editor.view.dispatch({
      changes: { from: replaceFrom, to: replaceTo, insert: fullInsert },
      selection: {
        anchor: newCursorPos,
        head: newCursorPos,
      },
      annotations: Transaction.userEvent.of('list.edit'),
    });

    // 将光标聚焦到编辑器上
    this.editor.editor.view.focus();
    this.remove();
  }
}
