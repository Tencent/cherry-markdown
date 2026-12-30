import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import ParagraphBase from '../../src/core/ParagraphBase';
import { isValidScheme } from '../../src/utils/sanitize';
import UrlCache from '../../src/UrlCache';
import { drawioDialog } from '../../src/utils/dialog';

const createEngine = (options: any = {}) => new CherryEngine(options);

const parse = (html: string) => {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
};

const findUnsafeAttributes = (html: string) =>
  [...parse(html).querySelectorAll('*')].filter((el) =>
    [...el.attributes].some((attr) => attr.name.toLowerCase().startsWith('on')),
  );

describe('rendering hardening', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('escapes fenced-code language information before cache restoration', () => {
    const html = createEngine().makeHtml('```"><img src=x onerror=alert(1)>1\nx\n```');
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(0);
    expect(html).toContain('&quot;');
  });

  it('escapes cached drawio data-xml values before cache restoration', () => {
    const html = createEngine().makeHtml(
      '![a](https://example.com/a.png){data-type=drawio data-xml=x" onerror="alert(1)}',
    );
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(1);
  });

  it('does not let restored cache content create new elements', () => {
    const html = createEngine().makeHtml(
      '![a](https://example.com/a.png){data-type=drawio data-xml=x"><img src=x onerror=alert(1)>}',
    );
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(1);
  });

  it('rejects schemes obscured with named, numeric and control-character entities', () => {
    expect(isValidScheme('javascript:alert(1)')).toBe(false);
    expect(isValidScheme('javascript&colon;alert(1)')).toBe(false);
    expect(isValidScheme('javascript&amp;colon;alert(1)')).toBe(false);
    expect(isValidScheme('java&Tab;script:alert(1)')).toBe(false);
    expect(isValidScheme('javascript&#58;alert(1)')).toBe(false);
    expect(isValidScheme('javascript&#x3A;alert(1)')).toBe(false);
    expect(isValidScheme('https://example.com/?a=1&b=2')).toBe(true);
    expect(isValidScheme('#anchor')).toBe(true);
  });

  it('does not emit executable link schemes', () => {
    const html = createEngine().makeHtml('[Open](javascript&colon;alert(1))');
    expect(parse(html).querySelectorAll('a')).toHaveLength(0);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
  });

  it('escapes restored URLs so they cannot close href attributes', () => {
    const inner = UrlCache.set('https://a.com" onerror="alert(1)');
    const html = `<a href="${UrlCache.restoreAll(inner)}">x</a>`;
    expect(findUnsafeAttributes(html)).toHaveLength(0);
  });

  it('keeps legitimate data URI images renderable', () => {
    const html = createEngine().makeHtml('![a](data:image/svg+xml,%3Csvg%2F%3E)');
    expect(parse(html).querySelectorAll('img')).toHaveLength(1);
  });

  it('escapes footnote keys in HTML attributes', () => {
    const key = 'a"><img src=x onerror=alert(1)>';
    const html = createEngine().makeHtml(`text[^${key}]\n\n[^${key}]: note`);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(0);
  });

  it('validates schemes of auto-closed links in streaming mode', () => {
    const html = createEngine({ engine: { global: { flowSessionContext: true } } }).makeHtml(
      '[x](javascript&colon;alert(1)',
    );
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelector('a')).toBeNull();
  });

  it('does not let host attrRender output survive as executable attributes', () => {
    const html = createEngine({
      engine: { syntax: { autoLink: { attrRender: () => 'onerror="alert(1)"' } } },
    }).makeHtml('https://example.com');
    expect(findUnsafeAttributes(html)).toHaveLength(0);
  });

  it('keeps image decoration classes derived from a fixed whitelist', () => {
    const html = createEngine().makeHtml('![a#"><img src=x onerror=alert(1)>](https://example.com/a.png)');
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(1);
    const className = parse(html).querySelector('img')?.getAttribute('class') ?? '';
    expect(className).not.toContain('onerror');
    expect(className).not.toContain('<img');
  });

  it('escapes cached inline base64 image blobs before cache restoration', () => {
    // GHSA-ww5r-cmg5-3mpm PoC: imgBase64Reg 分支在缓存值未转义时会让 blob 内的 " 闭合 src 属性
    const html = createEngine().makeHtml(
      '![a](data:image/png;base64,"><svg/onload=alert(1)><img/src=")',
    );
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('svg')).toHaveLength(0);
    expect(html).not.toMatch(/<svg[^>]*onload/i);
  });

  it('escapes cached raw data URI blobs before cache restoration', () => {
    // base64Reg 分支：HTML 原文中直接出现的 data URI，经缓存还原后也不得能闭合属性
    const html = createEngine().makeHtml(
      '<img src="data:image/png;base64,abc"><svg onload=alert(1)><img src="y">',
    );
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(html).not.toMatch(/<svg[^>]*onload/i);
  });

  it('escapes cached long text runs before cache restoration', () => {
    // longTextReg 分支：>=6000 非空白字符会被缓存，还原时不转义会导致 XSS
    const payload = `${'a'.repeat(6000)}"><svg/onload=alert(1)><img/src="`;
    const html = createEngine().makeHtml(payload);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('svg')).toHaveLength(0);
    expect(html).not.toMatch(/<svg[^>]*onload/i);
  });

  it('keeps legitimate inline base64 images renderable after the cache fix', () => {
    // 正常 base64 图片：转义对合法字符集是幂等空操作，图片仍可正常渲染
    const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const html = createEngine().makeHtml(`![pic](data:image/png;base64,${b64})`);
    const img = parse(html).querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe(`data:image/png;base64,${b64}`);
  });
});

/**
 * 净化后写回点的属性逃逸：DOMPurify 序列化属性值时只转义 `&` 和 `"`，不转义 `<` `>`，
 * 因此缓存占位符可以合法地留在属性值里。还原时若原样写回缓存 HTML，
 * 缓存片段自带的引号会闭合属性、尖括号会结束起始标签，把后续文本提升为未经检查的活跃节点。
 */
describe('post-sanitize cache restoration inside attributes', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // 实体编码的载荷不会打断 HtmlBlock.beforeMakeHtml 的标签正则，可稳定进入属性值
  const entityPayload = '&lt;img src=x onerror=alert(1)&gt;';

  it.each([
    ['inline code', `<span title="\`#ffffff\` ${entityPayload}"></span>`],
    ['inline math', `<span title="$a$ ${entityPayload}"></span>`],
    ['block math', `<span title="$$a$$ ${entityPayload}"></span>`],
    ['svg', `<span title="<svg><rect fill='1'/></svg> ${entityPayload}"></span>`],
    ['code block', `<span title="\n\`\`\`js\nx\n\`\`\`\n ${entityPayload}"></span>`],
    [
      'inline code nested in svg attribute',
      `<span title="<svg><rect fill='\`#ffffff\` ${entityPayload}'/></svg>"></span>`,
    ],
  ])('does not let restored %s cache break out of an HTML attribute', (_name, markdown) => {
    const html = createEngine().makeHtml(markdown);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(0);
  });

  it.each([
    ['inline code', '<svg><rect fill="`#ffffff` <animate onbegin=alert(1) attributeName=x dur=1s>"/></svg>'],
    ['code block', '<svg><rect fill="\n```js\nx\n```\n <animate onbegin=alert(1) attributeName=x dur=1s>"/></svg>'],
  ])('does not let restored %s cache break out of an SVG attribute', (_name, markdown) => {
    const html = createEngine().makeHtml(markdown);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('animate')).toHaveLength(0);
  });

  it('keeps the same payloads safe in streaming mode', () => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: 'CURSOR' } },
    });
    const html = engine.makeHtml(`<span title="\`#ffffff\` ${entityPayload}"></span>`);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(0);
  });

  it('still restores cached HTML as live markup in text nodes', () => {
    // 上下文判断不能误伤文本节点：行内代码、颜色圆点、代码块仍需还原成真实元素
    const html = createEngine().makeHtml('inline `code` and `#ffffff`\n\n```js\nconst a = 1;\n```');
    const container = parse(html);
    expect(container.querySelector('code')?.textContent).toBe('code');
    expect(container.querySelector('.ch-inline-color')).not.toBeNull();
    expect(container.querySelector('pre.language-js')).not.toBeNull();
    expect(container.querySelector('.token.keyword')?.textContent).toBe('const');
  });
});

/**
 * 只有排在 htmlBlock 之前的段落 hook 才会在 DOMPurify 之后还原缓存（$fireHookAction 用 reduceRight）。
 * 排在之后的 hook 还原结果仍会被净化，跳过上下文扫描不应改变安全性。
 */
describe('context-aware restoration is limited to post-sanitize hooks', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const entityPayload = '&lt;img src=x onerror=alert(1)&gt;';

  const hookNames = (engine: any) => engine.hooks.paragraph.map((hook: any) => hook.getName());

  it('skips context scanning for hooks positioned after htmlBlock', () => {
    const engine: any = createEngine();
    // $engine 由 $fireHookAction 首次调用时注入，判定必须在渲染之后进行
    engine.makeHtml('warm up');
    const names = hookNames(engine);
    const sanitizeIndex = names.indexOf('htmlBlock');
    expect(sanitizeIndex).toBeGreaterThan(-1);

    const before = engine.hooks.paragraph.slice(0, sanitizeIndex);
    const after = engine.hooks.paragraph.slice(sanitizeIndex + 1);
    expect(before.length).toBeGreaterThan(0);
    expect(after.length).toBeGreaterThan(0);

    for (const hook of before) {
      expect(hook.$restoresAfterSanitize()).toBe(true);
    }
    for (const hook of after) {
      expect(hook.$restoresAfterSanitize()).toBe(false);
    }
  });

  it('keeps post-htmlBlock syntax safe without context scanning', () => {
    // 表格 / 引用 / 列表 / 详情等排在 htmlBlock 之后，其还原结果仍会被 DOMPurify 净化
    const markdown = [
      `| \`#ffffff\` ${entityPayload} | b |`,
      '| - | - |',
      '| 1 | 2 |',
      '',
      `> \`#ffffff\` ${entityPayload}`,
      '',
      `- \`#ffffff\` ${entityPayload}`,
      '',
      `+++ t`,
      `\`#ffffff\` ${entityPayload}`,
      `+++`,
    ].join('\n');
    const html = createEngine().makeHtml(markdown);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(0);
  });

  it('falls back to escaping when htmlBlock is disabled', () => {
    // htmlBlock 不在 hook 列表里时 DOMPurify 从未执行，必须保守转义
    const engine: any = createEngine({ engine: { syntax: { htmlBlock: false } } });
    engine.makeHtml('warm up');
    expect(hookNames(engine)).not.toContain('htmlBlock');
    for (const hook of engine.hooks.paragraph) {
      if (typeof hook.$restoresAfterSanitize === 'function') {
        expect(hook.$restoresAfterSanitize()).toBe(true);
      }
    }
    const html = engine.makeHtml(`<span title="\`#ffffff\` ${entityPayload}"></span>`);
    expect(findUnsafeAttributes(html)).toHaveLength(0);
  });

  it('recognises custom hooks inserted on either side of htmlBlock', () => {
    class CustomBefore extends ParagraphBase {
      static HOOK_NAME = 'customBefore';

      constructor() {
        super({ needCache: true });
      }

      beforeMakeHtml(str: string) {
        return str.replace(/@@BEFORE@@/g, this.pushCache('<b>before</b>', 'before', 0));
      }

      makeHtml(str: string) {
        return str;
      }

      rule() {
        return { begin: '', end: '', content: '', reg: /(?!)/g };
      }
    }

    class CustomAfter extends CustomBefore {
      static HOOK_NAME = 'customAfter';

      beforeMakeHtml(str: string) {
        return str.replace(/@@AFTER@@/g, this.pushCache('<b>after</b>', 'after', 0));
      }
    }

    const engine: any = createEngine({
      engine: {
        customSyntax: {
          customBefore: { syntaxClass: CustomBefore, before: 'htmlBlock' },
          customAfter: { syntaxClass: CustomAfter, after: 'htmlBlock' },
        },
      },
    });
    engine.makeHtml('warm up');
    const names = hookNames(engine);
    const sanitizeIndex = names.indexOf('htmlBlock');
    expect(names.indexOf('customBefore')).toBeLessThan(sanitizeIndex);
    expect(names.indexOf('customAfter')).toBeGreaterThan(sanitizeIndex);

    const beforeHook = engine.hooks.paragraph[names.indexOf('customBefore')];
    const afterHook = engine.hooks.paragraph[names.indexOf('customAfter')];
    expect(beforeHook.$restoresAfterSanitize()).toBe(true);
    expect(afterHook.$restoresAfterSanitize()).toBe(false);

    const html = engine.makeHtml(
      `<span title="@@BEFORE@@ ${entityPayload}"></span>\n\n<span title="@@AFTER@@ ${entityPayload}"></span>`,
    );
    expect(findUnsafeAttributes(html)).toHaveLength(0);
    expect(parse(html).querySelectorAll('img')).toHaveLength(0);
  });

  it('renders post-htmlBlock syntax unchanged after skipping the scan', () => {
    // 跳过上下文扫描不能影响正常渲染：表格 / 引用 / 列表 / 详情仍需还原成真实元素
    const markdown = [
      '# Head',
      '',
      '| a | b |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '> quote `code`',
      '',
      '- item `#ffffff`',
      '',
      '+++ title',
      'body',
      '+++',
    ].join('\n');
    const container = parse(createEngine().makeHtml(markdown));
    expect(container.querySelector('h1')?.textContent).toBe('Head');
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.querySelector('blockquote code')?.textContent).toBe('code');
    expect(container.querySelector('li .ch-inline-color')).not.toBeNull();
    expect(container.querySelector('details summary')?.textContent).toBe('title');
  });
});

describe('drawio dialog message handling', () => {
  it('ignores messages from an unexpected origin', () => {
    const onSubmit = vi.fn();
    drawioDialog('https://draw.example.com/editor', '', '<xml/>', onSubmit);
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { eventName: 'getData:success', value: { xmlData: '<xml/>', base64: 'abc' } },
        origin: 'https://evil.example',
      }),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
