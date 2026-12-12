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
import MenuBase from '@/toolbars/MenuBase';

const COUNT_STATE_KEY = 'cherry-wordCountState';

/**
 * 字数统计
 */
export default class wordCount extends MenuBase {
  constructor($cherry) {
    super($cherry);
    this.setName('wordCount', 'wordCount');
    this.noIcon = true;
    this.countEvent = new Event('count');
    this.countState = 0;
    try {
      const stored = Number(localStorage.getItem(COUNT_STATE_KEY));
      if (Number.isInteger(stored) && stored >= 0 && stored <= 3) {
        this.countState = stored;
      }
    } catch {
      // Storage is optional for an embedded editor.
    }
  }

  $dealEditorChange() {
    const { locale } = this.$cherry;
    switch (this.countState) {
      case 0:
        this.btnDom.innerHTML = locale.wordCount;
        break;
      case 1: {
        const { characters, words, lines } = this.$cherry.editor.wordCount(1);
        this.btnDom.innerHTML = `${locale.wordCountC} ${characters} &nbsp; ${locale.wordCountW} ${words} &nbsp; ${locale.wordCountL} ${lines}`;
        break;
      }
      case 2: {
        const { paragraphs, images, codeblocks } = this.$cherry.editor.wordCount(2);
        this.btnDom.innerHTML = `${locale.wordCountP} ${paragraphs} &nbsp; ${locale.wordCountImg} ${images} &nbsp; ${locale.wordCountCode} ${codeblocks}`;
        break;
      }
      case 3: {
        const { chineseWords, englishWords, numbers, symbols } = this.$cherry.editor.wordCount(3);
        this.btnDom.innerHTML = `${locale.wordCountChinese} ${chineseWords} &nbsp; ${locale.wordCountEnglish} ${englishWords} &nbsp; ${locale.wordCountNumber} ${numbers} &nbsp; ${locale.wordCountSymbol} ${symbols}`;
        break;
      }
    }
  }

  afterInit(btnDom) {
    this.btnDom = btnDom;
    this.btnDom.addEventListener('count', () => {
      this.$dealEditorChange();
    });
    setTimeout(() => {
      this.$dealEditorChange();
    }, 10);

    // 编辑区修改时延时触发字数统计，防止过于频繁
    let timeout = null;
    // CodeMirror 6 中通过事件系统监听变化
    this.$cherry.$event.on('afterChange', () => {
      if (timeout) {
        clearTimeout(timeout);
      }
      timeout = setTimeout(() => {
        btnDom.dispatchEvent(this.countEvent);
        timeout = null;
      }, 500);
    });
  }

  /**
   * 响应点击事件
   * @param {string} selection 被用户选中的文本内容
   * @param {string} [shortKey] 快捷键参数，本 hook 不处理这个参数
   * @returns {string} 回填到编辑器光标位置/选中文本区域的内容
   */
  onClick(selection, shortKey = '') {
    // 循环切换4种状态
    this.countState += 1;
    if (this.countState > 3) {
      this.countState = 0;
    }
    try {
      localStorage.setItem(COUNT_STATE_KEY, String(this.countState));
    } catch {
      // Keep the selected mode in memory when storage is unavailable.
    }
    this.btnDom.dispatchEvent(this.countEvent);
    return selection;
  }
}
