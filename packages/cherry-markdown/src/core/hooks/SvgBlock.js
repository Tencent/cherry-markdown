import ParagraphBase from '@/core/ParagraphBase';
import { renderSvgImage, unavailable } from '@/utils/renderSvgImage';
import { replaceGraphics } from '@/utils/svgSource';
import { escapeHTMLSpecialChar } from '@/utils/sanitize';

const loading = '<span class="cherry-svg-loading" aria-busy="true">…</span>';
const maxGraphics = 128;
const maxChars = 1024 * 1024;
const maxCacheBytes = 4 * 1024 * 1024;

export default class SvgBlock extends ParagraphBase {
  static HOOK_NAME = 'svg';

  constructor({ config, cherry }) {
    // HookCenter constructs disabled hooks with an empty config before skipping them.
    super({ needCache: !!cherry?.options?.engine?.syntax?.svg });
    this.config = config;
    this.images = new Map();
  }

  clearCache() {
    super.clearCache();
    this.images.clear();
    this.cache?.clear();
  }

  placeholder(source) {
    const { selfClosingRender } = this.config;
    if (typeof selfClosingRender !== 'function') return loading;
    const start = /^<svg(?:[^>"']|"[^"]*"|'[^']*')*>/i.exec(source);
    const body = start ? source.slice(start[0].length).replace(/<\/s(?:v(?:g\s*)?)?$/i, '') : '';
    const output = selfClosingRender(this.$engine.$decodeReservedKeywords(body));
    // The callback produces HTML. Restore it before HtmlBlock's normal sanitization.
    return typeof output === 'string' && output ? this.$engine.$encodeReservedKeywords(output) : loading;
  }

  protectSource(str) {
    if (!this.needCache) return str;
    const previous = this.images;
    this.images = new Map();
    this.cache.clear();
    if (!/<svg/i.test(str)) return str;
    const { globalConfig, htmlBlackList, flowSessionFinished } = this.$engine;
    const blocked =
      htmlBlackList &&
      (htmlBlackList.includes('*') || htmlBlackList.split('|').some((tag) => /^(svg|img)$/i.test(tag.trim())));
    const streaming = globalConfig.flowSessionContext && !flowSessionFinished;
    const pending = streaming || (!flowSessionFinished && this.config.selfClosing);
    const cursor = 'CHERRYFLOWSESSIONCURSOR';
    const input =
      streaming && globalConfig.flowSessionCursor && str.endsWith(cursor) ? str.slice(0, -cursor.length) : str;
    let count = 0;
    let chars = 0;
    let bytes = 0;
    const render = (source, complete, oversized) => {
      count += 1;
      chars += source.length;
      if (oversized || count > maxGraphics || chars > maxChars) return unavailable;
      if (blocked) return escapeHTMLSpecialChar(source);
      if (!complete) return pending ? this.placeholder(source) : escapeHTMLSpecialChar(source);

      // Reuse the encoded input as the key. Decode only on a miss, and retain
      // only images present in this snapshot within the per-instance budget.
      const cached = this.images.get(source);
      if (cached) return cached;
      const html = previous.get(source) ?? renderSvgImage(this.$engine.$decodeReservedKeywords(source));
      const size = 2 * (source.length + html.length);
      if (bytes + size <= maxCacheBytes) {
        this.images.set(source, html);
        bytes += size;
      }
      return html;
    };

    const result = replaceGraphics(input, streaming, (source, complete, oversized) => {
      const html = render(source, complete, oversized);
      const lines = source.split(/\r\n?|\n/).length - 1;
      const signature = !complete || html === unavailable ? html : source;
      const key = ParagraphBase.IN_PARAGRAPH_CACHE_KEY_PREFIX + this.$engine.hashHex(signature);
      return this.pushCache(html, key, lines);
    });
    return result + str.slice(input.length);
  }

  $cleanCache() {
    this.cache?.clear();
  }
}
