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
import ParagraphBase from '@/core/ParagraphBase';
import CodeBlock from './CodeBlock';
import { compileRegExp } from '@/utils/regexp';
import { restoreByHtmlContext } from '@/utils/sanitize';

export default class InlineCode extends ParagraphBase {
  static HOOK_NAME = 'inlineCode';

  // constructor() {
  //     super();
  // }

  makeHtml(str) {
    return str;
  }

  afterMakeHtml(str) {
    let $str = str;
    if (Object.keys(CodeBlock.inlineCodeCache).length > 0) {
      // inlineCode 在 HooksConfig 里固定排在 htmlBlock 之前，本方法必然在 DOMPurify 之后执行。
      // 缓存内容是完整 HTML 片段，占位符落在标签或注释内部时必须按属性上下文转义，
      // 否则会闭合属性并生成未经净化的节点。
      $str = restoreByHtmlContext($str, /~~CODE([0-9a-zA-Z]+)\$/g, (match, sign) => CodeBlock.inlineCodeCache[sign]);
    }
    return $str;
  }

  $cleanCache() {
    CodeBlock.inlineCodeCache = {};
  }

  rule() {
    const ret = { begin: '(`+)[ ]*', end: '[ ]*\\1', content: '(.+?(?:\\n.+?)*?)' };
    ret.reg = compileRegExp(ret, 'g');
    return ret;
  }
}
