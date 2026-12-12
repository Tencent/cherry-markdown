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
import { getPanelRule } from '@/utils/regexp';
/**
 * 插入面板
 */
export default class Panel extends MenuBase {
  constructor($cherry) {
    super($cherry);
    this.setName('panel', 'tips');
    this.panelRule = getPanelRule().reg;
    this.subMenuConfig = [
      {
        iconName: 'tips',
        name: 'tips',
        onclick: this.bindSubClick.bind(this, 'primary'),
      },
      {
        iconName: 'info',
        name: 'info',
        onclick: this.bindSubClick.bind(this, 'info'),
      },
      {
        iconName: 'warning',
        name: 'warning',
        onclick: this.bindSubClick.bind(this, 'warning'),
      },
      {
        iconName: 'danger',
        name: 'danger',
        onclick: this.bindSubClick.bind(this, 'danger'),
      },
      {
        iconName: 'success',
        name: 'success',
        onclick: this.bindSubClick.bind(this, 'success'),
      },
    ];
  }

  /**
   * 从字符串中找打面板的name
   * @param {string} str
   * @returns {string | false}
   */
  $getNameFromStr(str) {
    let ret = false;
    this.panelRule.lastIndex = 0;
    str.replace(this.panelRule, (match, preLines, name, content) => {
      const $name = /\s/.test(name.trim()) ? name.trim().replace(/\s.*$/, '') : name;
      ret = $name ? $name.trim().toLowerCase() : '';
      return match;
    });
    return ret;
  }

  $getTitle(str) {
    this.panelRule.lastIndex = 0;
    str.replace(this.panelRule, (match, preLines, name, content) => {
      const $name = name.trim();
      return /\s/.test($name) ? $name.replace(/[^\s]+\s/, '') : '';
    });
    return '';
  }

  /**
   * 响应点击事件
   * @param {string} selection 被用户选中的文本内容
   * @param {string} shortKey 快捷键参数
   * @returns {string} 回填到编辑器光标位置/选中文本区域的内容
   */
  onClick(selection, shortKey = '') {
    const threeCols = '第一列\n::\n第二列\n::\n第三列';
    const twoCols = '第一列\n::\n第二列';
    // 行首 `:: ` 后的内容作为标签标题，后续行作为该 tab 面板的内容
    const twoTabs = ':: 标签一\n第一个 tab 的内容\n:: 标签二\n第二个 tab 的内容';
    let defaultContent = '内容';
    if (shortKey === '3cols') {
      defaultContent = threeCols;
    } else if (shortKey === '2cols' || shortKey === 'cols') {
      // 新语法 cols 默认插入两列内容，用户可通过继续追加 :: 增加列数
      defaultContent = twoCols;
    } else if (shortKey === 'tabs') {
      // tabs 默认插入两个选项卡模板
      defaultContent = twoTabs;
    }
    let $selection = this.getSelection(selection, 'line', true) || defaultContent;
    let currentName = this.$getNameFromStr($selection);
    let title = this.$getTitle($selection);
    if (currentName === false) {
      // 如果没有命中面板语法，则尝试扩大选区
      this.getMoreSelection('::: ', '\n', () => {
        const { from, to } = this.editor.editor.view.state.selection.main;
        const newSelection = this.editor.editor.view.state.doc.sliceString(from, to);
        // console.log(newSelection)
        const isMatch = this.$getNameFromStr(newSelection);
        if (isMatch !== false) {
          $selection = newSelection;
          currentName = isMatch;
          title = this.$getTitle(newSelection);
        }
        return isMatch !== false;
      });
    }
    if (currentName !== false) {
      // 如果命中了面板语法，则尝试去掉语法或者变更语法
      if (currentName === shortKey) {
        // 去掉面板语法
        this.panelRule.lastIndex = 0;
        return $selection.replace(this.panelRule, (match, preLines, name, content) => {
          const $name = name.trim();
          const $title = /\s/.test($name) ? $name.replace(/[^\s]+\s/, '') : '';
          const prefix = match.slice(0, match.indexOf(':::'));
          return `${prefix}${$title}\n${content}`;
        });
      }
      // 修改name
      this.registerAfterClickCb(() => {
        this.setLessSelection('::: ', '\n');
      });
      this.panelRule.lastIndex = 0;
      return $selection.replace(this.panelRule, (match, preLines, name, content) => {
        const $name = name.trim();
        const $title = /\s/.test($name) ? $name.replace(/[^\s]+\s/, '') : '';
        const prefix = match.slice(0, match.indexOf(':::'));
        return `${prefix}::: ${shortKey} ${$title}\n${content.replace(/\n+$/, '')}\n:::`;
      });
    }
    this.registerAfterClickCb(() => {
      this.setLessSelection('::: ', '\n');
    });
    $selection = $selection.replace(/^\n+/, '');
    if (/\n/.test($selection)) {
      if (!title) {
        title = $selection.replace(/\n[\w\W]+$/, '');
        $selection = $selection.replace(/^[^\n]+\n/, '');
      }
    } else {
      title = title ? title : '标题';
    }
    return `::: ${shortKey} ${title}\n${$selection}\n:::`.replace(/\n{2,}:::/g, '\n:::');
  }
}
