import ParagraphBase from '@/core/ParagraphBase';
import { renderSvgImage } from '@/utils/renderSvgImage';
import { replaceGraphics } from '@/utils/svgSource';
import { escapeHTMLSpecialChar } from '@/utils/sanitize';

const loading = '<span class="cherry-svg-loading" aria-busy="true">…</span>';
const unavailable = '<span class="cherry-svg-error">⚠ SVG</span>';
// Limit aggregate work and retain only graphics in the current snapshot.
const maxGraphics = 128;
const maxChars = 1024 * 1024;
const maxCacheBytes = 4 * 1024 * 1024;

export default class SvgBlock extends ParagraphBase {
  static HOOK_NAME = 'svg';

  constructor({ config }) {
    // Disabled hooks must not consume a ParagraphBase cache ID.
    super({ needCache: config === true });
    this.images = new Map();
  }

  clearCache() {
    super.clearCache();
    this.images.clear();
    this.cache?.clear();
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
    const cursor = 'CHERRYFLOWSESSIONCURSOR';
    const input =
      streaming && globalConfig.flowSessionCursor && str.endsWith(cursor) ? str.slice(0, -cursor.length) : str;
    let count = 0;
    let chars = 0;
    let bytes = 0;
    const result = replaceGraphics(input, streaming, (source, complete, oversized) => {
      count += 1;
      chars += source.length;
      let html = unavailable;
      if (!oversized && count <= maxGraphics && chars <= maxChars) {
        if (blocked || !complete) {
          // Literal text must never run through Markdown's link/image syntax.
          html = !blocked && streaming ? loading : escapeHTMLSpecialChar(source);
        } else {
          const original = this.$engine.$decodeReservedKeywords(source);
          html = this.images.get(original) ?? previous.get(original) ?? renderSvgImage(original);
          if (!this.images.has(original)) {
            bytes += 2 * (original.length + html.length);
            if (bytes <= maxCacheBytes) this.images.set(original, html);
          }
        }
      }
      const lines = source.split(/\r\n?|\n/).length - 1;
      const signature = html === loading || html === unavailable ? html : source;
      const key = ParagraphBase.IN_PARAGRAPH_CACHE_KEY_PREFIX + this.$engine.hashHex(signature);
      return this.pushCache(html, key, lines);
    });
    return result + str.slice(input.length);
  }

  // ParagraphBase restores the cache just before HtmlBlock sanitizes the output.
  $cleanCache() {
    this.cache?.clear();
  }
}
