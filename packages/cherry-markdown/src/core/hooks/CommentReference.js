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
import { compileRegExp, imageDestinationAfterAlt } from '@/utils/regexp';
import { isValidScheme, encodeURIOnce } from '@/utils/sanitize';
import UrlCache from '@/UrlCache';
/**
 * 脚注和引用语法
 * 示例：
 *    这里需要一个脚注[^脚注别名1]，另外这里也需要一个脚注[^another]。
 *    [^脚注别名1]: 无论脚注内容写在哪里，脚注的内容总会显示在页面最底部
 *    以两次回车结束
 *
 *    [^another]: 另外，脚注里也可以使用一些简单的markdown语法
 *    >比如 !!#ff0000 这里!!有一段**引用**
 */
export default class CommentReference extends ParagraphBase {
  static HOOK_NAME = 'commentReference';

  constructor({ externals, config }) {
    super();
    this.commentCache = {};
  }

  $cleanCache() {
    this.commentCache = {};
  }

  /**
   * 去除包裹 url 的尖括号
   * @param {string} wrappedUrl
   */
  unwrapUrl(wrappedUrl) {
    const url = wrappedUrl.trim();
    // 原始的尖括号
    if (url.startsWith('<') && url.endsWith('>')) {
      return url.slice(1, -1);
    }
    // 被转义保护的尖括号
    if (url.startsWith('&#60;') && url.endsWith('&#62;')) {
      return url.slice(5, -5);
    }
    return url;
  }

  pushCommentReferenceCache(key, cache) {
    const [url, ...args] = cache.split(/[ ]+/g);
    const unwrappedUrl = this.unwrapUrl(url);
    // 引用式链接的 url 会被放入 UrlCache，从而绕过 Link 的协议校验和 DOMPurify，
    // 所以必须在写入缓存前校验协议，拒绝 javascript: 等危险协议
    if (!isValidScheme(unwrappedUrl)) {
      return;
    }
    const innerUrl = UrlCache.set(encodeURIOnce(unwrappedUrl));
    this.commentCache[`${key}`.toLowerCase()] = [innerUrl, ...args].join(' ');
  }

  getCommentReferenceCache(key) {
    return this.commentCache[`${key}`.toLowerCase()] || null;
  }

  /**
   *
   * @param {string} str
   * @returns
   */
  beforeMakeHtml(str) {
    let $str = str;
    if (this.test($str)) {
      const images = this.$engine?.imageSource;
      const definitions = [];
      $str = $str.replace(this.RULE.reg, (match, leading, key, content, index) => {
        if (images && match.includes('![')) definitions.push({ index, 0: match });
        this.pushCommentReferenceCache(key, content);
        const lineFeeds = match.match(/\n/g) ?? [];
        return lineFeeds.join('');
      });
      if (definitions.length) images.excludeReferences(str, definitions, this.RULE.reg);
      // 替换实际引用
      const refRegex = /(\[[^\]]*?\])?(?:\[([^\]\n]*?)\])/g; // 匹配[xxx][ref]形式的内容，不严格大小写
      $str = $str.replace(refRegex, (match, leadingContent, key, offset, source) => {
        let $key = key;
        // 如果没有ref，使用leadingContent作为key，从而支持 [ref][] 形式
        if (!key && leadingContent) {
          $key = leadingContent.replace(/\[|\]/g, '');
        }
        const cache = this.getCommentReferenceCache($key);
        if (cache) {
          // ![描述](地址) 的描述恰好与引用名相同时，直接地址优先。
          if (
            !leadingContent &&
            source[offset - 1] === '!' &&
            imageDestinationAfterAlt.test(source.slice(offset + match.length))
          ) {
            return match;
          }
          if (leadingContent) {
            return `${leadingContent}(${cache})`; // 替换为[xx](cache)形式，交给Link或多媒体标签处理
          }
          return `[${key}](${cache})`; // 替换为[ref](cache)形式，交给Link或多媒体标签处理
        }
        return match;
      });
      this.$cleanCache();
    }
    return $str;
  }

  makeHtml(str, sentenceMakeFunc) {
    return str;
  }

  afterMakeHtml(str) {
    return UrlCache.restoreAll(str);
  }

  rule() {
    const ret = {
      begin: '(^|\\n)[ \t]*',
      content: [
        '\\[([^^][^\\]]*?)\\]:\\h*', // comment key
        '([^\\n]+?)', // comment content
      ].join(''),
      end: '(?=$|\\n)',
    };
    ret.reg = compileRegExp(ret, 'g', true);
    return ret;
  }
}
