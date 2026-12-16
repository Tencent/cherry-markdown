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
import { prependLineFeedForParagraph } from '@/utils/lineFeed';

/**
 * svg语法
 */
export default class Svg extends ParagraphBase {
  static HOOK_NAME = 'svg';

  constructor() {
    super({ needCache: true });
  }

  beforeMakeHtml(str) {
    return str.replace(this.RULE.reg, (match, lineStart, preLines, svg) => {
      // 行数需要把 svg 内部的换行一起算上
      const lineCount = this.getLineCount(svg, preLines ?? '');
      // 计算签名，签名可能会重复，符合预期
      const sign = this.$engine.hash(`svg${match}`);
      // 行内 svg（前面没有换行）：走段落内缓存，占位符会留在段落里由 Paragraph 包进 <p>，svg 可与文字同行
      if (lineStart === undefined) {
        return this.pushCache(`${preLines ?? ''}${svg}`, ParagraphBase.IN_PARAGRAPH_CACHE_KEY_PREFIX + sign, lineCount);
      }
      // 行首 svg（前面有换行或处于全文开头）：按段落处理，独占一块
      // lineCount 必须传给 pushCache，否则缓存块按 0 行统计，其后段落的行号会整体偏移
      const placeHolder = this.pushCache(
        `<div data-sign="${sign}" data-lines="${lineCount}">${svg}</div>`,
        sign,
        lineCount,
      );
      return prependLineFeedForParagraph(match, placeHolder);
    });
  }

  rule() {
    const ret = {
      begin: '',
      end: '',
      content: '',
    };
    /**
     * $1：行首标记（`^` 或 `\n`），行内 svg 匹配时为 undefined，用来区分段落/行内两种处理
     * $2：前置空行；$3：svg 本体
     * - 标签名不区分大小写，且兼容 <svg> / <svg\n / <svg\t 等写法
     * - 属性值里允许出现 >（按引号配对跳过），结束标签兼容 </svg >
     * - 本体惰性匹配到第一个 </svg>，不对嵌套 svg 做深度配对
     */
    ret.reg = /(?:(^|\n)(\n*)[ \t]*)?(<svg(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/svg\s*>)/gi;
    return ret;
  }
}
