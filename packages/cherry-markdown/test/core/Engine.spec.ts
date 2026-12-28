import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
import Engine from '../../src/Engine';
import NodeEngine from '../../src/Engine.node';
import ParagraphBase from '../../src/core/ParagraphBase';
import SyntaxBase from '../../src/core/SyntaxBase';
import hooksConfig from '../../src/core/HooksConfig';

type EngineOptions = ConstructorParameters<typeof CherryEngine>[0];

function createEngine(options: EngineOptions = {}): Engine {
  return new CherryEngine(options);
}

describe('core/Engine', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reads list layout from the owning engine without refreshing the paragraph cache', () => {
    const setup = (indent: string) => {
      const engine = createEngine();
      engine.makeHtml('- item');
      const hooks = engine.hooks.paragraph as ParagraphBase[];
      const producer = hooks.find((hook) => hook.getName() === 'svg')!;
      const list = hooks.find((hook) => hook.getName() === 'list')!;
      producer.pushCache('<div>block</div>', 'block', 1, { indent });
      producer.pushCache('inline', '!inline', 1, { sharesFirstLine: true });
      return { list, producer };
    };

    const first = setup('  ');
    const second = setup('    ');
    const owner = first.producer.cacheKey;
    expect(second.producer.cacheKey).toBe(owner);
    const order = first.producer.cache.keys();
    expect(first.list.$cachedLayout(owner, 'block')).toEqual({ indent: '  ' });
    expect(first.producer.cache.keys()).toEqual(order);
    expect(second.list.$cachedLayout(owner, 'block')).toEqual({ indent: '    ' });
    expect(first.list.$cachedLayout(owner, '!inline')).toEqual({ sharesFirstLine: true });
    first.producer.cache.delete('block');
    expect(first.list.$cachedLayout(owner, 'block')).toBeUndefined();
    expect(second.list.$cachedLayout(owner, 'block')).toEqual({ indent: '    ' });
  });

  it('counts shared lines only for source fragments and never subtracts an empty cache', () => {
    const engine = createEngine();
    engine.makeHtml('- item');
    const hooks = engine.hooks.paragraph as ParagraphBase[];
    const producer = hooks.find((hook) => hook.getName() === 'svg')!;
    const list = hooks.find((hook) => hook.getName() === 'list')!;
    const inline = producer.pushCache('x', '!x', 2, { sharesFirstLine: true });
    const block = producer.pushCache('y', 'y', 2, { indent: '  ' });
    const empty = producer.pushCache('z', '!z', 0, { sharesFirstLine: true });
    const legacy = producer.pushCache('old', 'old');
    expect(list.getLineCount(`a${inline}`, '\n')).toBe(4);
    expect(list.getSourceLineCount(`a${inline}${inline}`)).toBe(3);
    expect(list.getSourceLineCount(`${block}\n${block}`)).toBe(4);
    expect(list.getSourceLineCount(`a${empty}${empty}`)).toBe(1);
    expect(list.getSourceLineCount(`${legacy}\nnext`)).toBe(2);
    expect(list.restoreBlockIndent(`a\n\n${legacy}`)).toBe(`a\n\n${legacy}`);
  });

  it('exposes stable hash aliases and memoizes sentence rendering', () => {
    const engine = createEngine();
    const render = vi.fn((markdown: string) => `<p>${markdown}</p>`);
    const first = engine.$checkCache('cached sentence', render);
    const second = engine.$checkCache('cached sentence', render);

    expect(engine.md5('value')).toBe(engine.hash('value'));
    expect(engine.sha256('value')).toBe(engine.hashHex('value'));
    expect(engine.hash('value')).toMatch(/^[0-9a-f]{16}$/);
    expect(first).toEqual(second);
    expect(first.html).toBe('<p>cached sentence</p>');
    expect(render).toHaveBeenCalledOnce();
    expect(Reflect.get(engine, '_cherry')).toBe(engine.$cherry);
  });

  it('decodes URLs, caches asynchronous replacements, and removes rejected replacements', () => {
    const engine = createEngine();
    let complete: ((url: string) => void) | undefined;
    const processor = vi.fn((url: string, _srcType: string, callback: (newUrl: string) => void) => {
      complete = callback;
      return url;
    });
    engine.$cherry.options.callback.urlProcessor = processor;
    const remake = vi.spyOn(engine, 'reMakeHtml').mockImplementation(() => undefined);

    expect(engine.urlProcessor('https://example.com/a~Db&amp;c', 'link')).toBe('https://example.com/a~Db&amp;c');
    expect(processor).toHaveBeenCalledWith('https://example.com/a$b&c', 'link', expect.any(Function));

    complete?.('https://cdn.example.com/replaced');
    expect(remake).toHaveBeenCalledOnce();
    expect(engine.urlProcessor('https://example.com/a~Db&amp;c', 'link')).toBe('https://cdn.example.com/replaced');

    complete?.('https://cdn.example.com/ignored');
    expect(remake).toHaveBeenCalledOnce();
    complete?.('');
    expect(engine.urlProcessorMap['link_https://example.com/a~Db&amp;c']).toBeUndefined();
  });

  it('promotes a global URL processor into the callback pipeline', () => {
    const urlProcessor = vi.fn((url: string, srcType: string) => `${srcType}:${url}`);
    const engine = createEngine({ engine: { global: { urlProcessor } } });
    const callback = vi.fn();

    expect(engine.$cherry.options.callback.urlProcessor('https://example.com', 'link', callback)).toBe(
      'link:https://example.com',
    );
    expect(engine.$cherry.options.engine.global.urlProcessor).toBe(engine.$cherry.options.callback.urlProcessor);
    expect(urlProcessor).toHaveBeenCalledWith('https://example.com', 'link', callback);
  });

  it.each(['', '- ', '> ', '> - '])('refreshes links and images after a burst of URL updates (prefix=%j)', (prefix) => {
    vi.useFakeTimers();
    const image = 'https://example.com/original.png';
    const link = 'https://example.com/original';
    const markdownText = `${prefix}![image](${image}) [link](${link})`;
    const callbacks = new Map<string, (url: string) => void>();
    const engine = createEngine({
      engine: {
        global: {
          urlProcessor(url: string, _type: string, done: (url: string) => void) {
            callbacks.set(url, done);
            return url;
          },
        },
      },
    });
    const refresh = vi.fn();
    const emit = vi.fn();
    Object.assign(engine.$cherry, {
      getMarkdown: () => markdownText,
      previewer: { refresh },
      $event: { emit },
    });
    expect(engine.makeHtml(markdownText)).toContain(`src="${image}"`);
    const makeHtml = vi.spyOn(engine, 'makeHtml');

    callbacks.get(image)?.('https://example.com/updated.png');
    callbacks.get(link)?.('https://example.com/updated');
    vi.advanceTimersByTime(1000);

    expect(makeHtml).toHaveBeenCalledOnce();
    expect(makeHtml).toHaveBeenCalledWith(markdownText);
    const html = String(refresh.mock.calls[0]?.[0]);
    expect(html).toContain('src="https://example.com/updated.png"');
    expect(html).toContain('href="https://example.com/updated"');
    expect(emit).toHaveBeenCalledWith('afterChange', {
      markdownText,
      html,
    });
  });

  it('keeps the inline result across explicit clears but recomputes it on URL refresh', () => {
    const engine = createEngine();
    const render = vi.fn((source: string) => source);
    const read = () => engine.$checkCache('item', render);
    read();
    engine.clearCache();
    read();
    expect(render).toHaveBeenCalledTimes(1);
    engine.$clearRenderCache('url');
    read();
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('keeps all headings until the current render has restored them', () => {
    const engine = createEngine();
    const header = (engine.hooks.paragraph as ParagraphBase[]).find((hook) => hook.getName() === 'header')!;
    header.cache.capacity = 3;
    const md = '### first\n### second\n### third\n### fourth';
    const html = String(engine.makeHtml(md));
    expect([...html.matchAll(/<h3 id="([^"]+)"/g)].map(([, id]) => id)).toEqual(['first', 'second', 'third', 'fourth']);
    expect(header.cache.size).toBeLessThanOrEqual(header.cache.capacity);
  });

  it.each([
    ['list', '- '],
    ['blockquote', '> '],
  ])('keeps reused %s blocks when later blocks evict them', (name, prefix) => {
    const engine = createEngine();
    const hook = (engine.hooks.paragraph as ParagraphBase[]).find((item) => item.getName() === name)!;
    hook.cache.capacity = 2;
    const blocks = ['first', 'second', 'third'].map((text) => prefix + text);
    const separator = '\n\n---\n\n';
    engine.makeHtml(blocks.slice(0, 2).join(separator));
    const html = String(engine.makeHtml(blocks.join(separator)));
    expect(html.match(/first|second|third/g)).toEqual(['first', 'second', 'third']);
    expect(hook.cache.size).toBeLessThanOrEqual(hook.cache.capacity);
  });

  it('releases placeholders when a render fails', () => {
    const engine = createEngine();
    vi.spyOn(engine, '$dealParagraph').mockImplementationOnce(() => {
      throw new Error('render failed');
    });
    expect(() => engine.makeHtml('# first')).toThrow('render failed');
    expect(engine.paragraphPlaceholders).toBeUndefined();
    expect(engine.makeHtml('# next')).toContain('>next</h1>');
    expect(engine.paragraphPlaceholders).toBeUndefined();
  });

  it('retains URL-independent blocks only on URL refresh', () => {
    const engine = createEngine();
    engine.makeHtml('<svg width="12"><rect width="12"/></svg>\n\n- item');
    const hooks = engine.hooks.paragraph as ParagraphBase[];
    const svg = hooks.find((hook) => hook.getName() === 'svg')!;
    const list = hooks.find((hook) => hook.getName() === 'list')!;
    const cache = svg.cache;
    const keys = cache.keys();
    expect(keys.length).toBeGreaterThan(0);
    expect(list.cache.keys().length).toBeGreaterThan(0);
    engine.$clearRenderCache('url');
    expect(list.cache.keys().length).toBeGreaterThan(0);
    expect(cache.keys()).toEqual(keys);
    engine.clearCache();
    expect(list.cache.keys()).toEqual([]);
    expect(svg.cache).toBe(cache);
    expect(cache.keys()).toEqual([]);
  });

  it('preserves string values and empty inline results under their original keys', () => {
    const engine = createEngine();
    const render = vi.fn((text: string) => text);
    for (const text of ['', 'plain', '<b>item</b>']) {
      engine.$checkCache(text, render);
      expect(engine.hashCache.get(engine.hash(text))).toBe(text);
      expect(engine.$checkCache(text, render)).toEqual({ sign: engine.hash(text), html: text });
    }
    expect(render).toHaveBeenCalledTimes(3);
  });

  it('reuses a plain list across URL refreshes and clears it explicitly', () => {
    const engine = createEngine();
    const list = (engine.hooks.paragraph as ParagraphBase[]).find((hook) => hook.getName() === 'list')!;
    const write = vi.spyOn(list, 'pushCache');
    const md = '- one\n- two\n\n[other](https://example.com/out)';
    engine.makeHtml(md);
    expect(write).toHaveBeenCalledTimes(1);
    engine.$clearRenderCache('url');
    engine.makeHtml(md);
    expect(write).toHaveBeenCalledTimes(1);
    engine.clearCache();
    engine.makeHtml(md);
    expect(write).toHaveBeenCalledTimes(2);
  });

  it('invalidates ambiguous inline hits until a URL refresh starts a fresh cache', () => {
    const engine = createEngine();
    const list = (engine.hooks.paragraph as ParagraphBase[]).find((hook) => hook.getName() === 'list')!;
    const write = vi.spyOn(list, 'pushCache');
    engine.makeHtml('- one\n\n[other](https://example.com/out)');
    const edited = '- one\n- two';
    engine.makeHtml(edited);
    write.mockClear();

    // The edited list reused an inline entry from a cache that had processed a URL.
    engine.$clearRenderCache('url');
    engine.makeHtml(edited);
    expect(write).toHaveBeenCalledOnce();

    // A fresh cache containing only plain text can be reused again.
    engine.$clearRenderCache('url');
    engine.makeHtml(edited);
    expect(write).toHaveBeenCalledOnce();
  });

  it('tracks cached inline URLs even after an explicit paragraph clear and a document switch', () => {
    const engine = createEngine();
    let resolve: ((url: string) => void) | undefined;
    engine.$cherry.options.callback.urlProcessor = (url: string, _type: string, cb: (url: string) => void) => {
      resolve = cb;
      return url;
    };
    vi.spyOn(engine, 'reMakeHtml').mockImplementation(() => undefined);
    const md = '- [item](https://example.com/raw)';
    engine.makeHtml(md);
    engine.clearCache();
    engine.makeHtml(md);
    engine.makeHtml('- plain');
    resolve?.('https://example.com/done');
    engine.$clearRenderCache('url');
    expect(engine.makeHtml(md)).toContain('href="https://example.com/done"');
  });

  it('keeps in-flight placeholders when a Node URL callback resolves synchronously', () => {
    const { markdownParams, $cherry } = createEngine({
      engine: {
        global: {
          urlProcessor(url: string, _type: string, done: (url: string) => void) {
            done('https://example.com/resolved');
            return url;
          },
        },
      },
    });
    const engine = new NodeEngine(markdownParams, $cherry);
    const md = '<svg width="12"><rect width="12"/></svg>\n\n- [item](https://example.com/raw)';
    expect(engine.makeHtml(md)).toContain('<svg');
    const html = engine.makeHtml(md);
    expect(html).toContain('<svg');
    expect(html).toContain('href="https://example.com/resolved"');
  });

  it('validates legacy hook instances and rejects invalid inheritance', () => {
    class SentenceHook extends SyntaxBase {}
    class ParagraphHook extends ParagraphBase {}
    Object.defineProperty(SentenceHook, 'HOOK_NAME', { value: 'engineSentenceFixture' });
    Object.defineProperty(ParagraphHook, 'HOOK_NAME', { value: 'engineParagraphFixture' });
    const sentenceHook = new SentenceHook({});
    const paragraphHook = new ParagraphHook();
    const engine = createEngine();
    const initialLength = hooksConfig.length;

    try {
      engine.$configInit({ hooksConfig: { hooksList: [sentenceHook, paragraphHook] } });
      expect(hooksConfig.slice(initialLength)).toEqual([sentenceHook, paragraphHook]);
      expect(() => engine.$configInit({ hooksConfig: { hooksList: [{ getType: () => 'sentence' }] } })).toThrow(
        'the hook does not correctly inherit',
      );
    } finally {
      hooksConfig.splice(initialLength);
    }
  });

  it('normalizes platform newlines, reserved characters, and escaped HTML punctuation', () => {
    const engine = createEngine();

    expect(engine.$encodeReservedKeywords('price $5 ~ approximate')).toBe('price ~D5 ~T approximate');
    expect(engine.$decodeReservedKeywords('price ~D5 ~T approximate')).toBe('price $5 ~ approximate');
    expect(engine.$beforeMakeHtml('first\r\nsecond\rthird')).toContain('first\nsecond\nthird');
    expect(engine.dealAfterMakeHtml('safe_id id="safe_heading" \\* \\&copy; \\&raw')).toBe(
      'safe_id id="heading" * &amp;copy; &amp;raw',
    );
  });

  it('wraps hook failures and skips absent hook collections', () => {
    const engine = createEngine();
    Object.defineProperty(engine, 'hooks', { configurable: true, value: {} });
    expect(engine.$fireHookAction('unchanged', 'paragraph', 'makeHtml')).toBe('unchanged');

    const failingHook = {
      $engine: engine,
      getName: () => 'failing',
      makeHtml: () => {
        throw new Error('hook failure');
      },
    };
    Object.defineProperty(engine, 'hooks', {
      configurable: true,
      value: { paragraph: [failingHook] },
    });
    expect(() => engine.$fireHookAction('markdown', 'paragraph', 'makeHtml')).toThrow('hook failure');
  });

  it('protects and restores long text, fenced code, and embedded data URLs', () => {
    const engine = createEngine();
    const longText = 'x'.repeat(6100);
    const fenced = `\`\`\`text\n${longText}\n\`\`\``;
    const markdown = `${longText}\n![pixel](data:image/png;base64,QUJDRA==)`;
    const protectedMarkdown = engine.$cacheBigData(markdown);

    expect(protectedMarkdown).toContain('bigDataBegin');
    expect(protectedMarkdown).not.toContain('data:image/png;base64,QUJDRA==');
    expect(engine.$deCacheBigData(protectedMarkdown)).toBe(markdown);
    expect(engine.$cacheBigData(fenced)).toBe(fenced);
  });

  it('keeps original text when a big-data placeholder has no cache entry', () => {
    const engine = createEngine();
    // 用户原文中恰好包含占位符形态的文本时，不应被替换成 "undefined"
    const literal = '前文 bigDataBegin123abcbigDataEnd 后文';

    expect(engine.$deCacheBigData(literal)).toBe(literal);
  });

  it('hides partial indented tilde fences only while streaming outside code', () => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const container = document.createElement('div');

    for (const partial of ['~', '~~']) {
      const markdown = `- 项目\n    ${partial}`;
      container.innerHTML = engine.makeHtml(markdown);
      expect(container.textContent).toBe('项目');
      expect(container.querySelector('.cursor')).not.toBeNull();
      container.innerHTML = engine.makeHtml(markdown, 'string', true);
      expect(container.textContent).toContain(partial);
    }

    container.innerHTML = engine.makeHtml('- 项目\n    ```text\n    hello\n    ~~');
    expect(container.querySelector('code')?.textContent).toContain('~~');
  });

  it.each(['~~~', '```'])('keeps a %s list fence closed as the next marker arrives', (fence) => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const container = document.createElement('div');
    const markdown = ['- 项目', `    ${fence}html`, '    hello', `    ${fence}`, ''].join('\n');

    for (const suffix of ['', '-', '- ', '- 下一项']) {
      container.innerHTML = engine.makeHtml(markdown + suffix);
      expect(container.querySelector('pre code')?.textContent).toBe('hello');
    }
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });

  it.each(['```', '~~~', '````', '~~~~'])('keeps quoted %s stable while the cursor is active', (fence) => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const root = document.createElement('div');
    for (const [open, close] of [
      ['>', '>'],
      ['> ', '> '],
      ['> > ', '>>'],
    ]) {
      const start = `${open}${fence}js\n${open}value\n${close}`;
      root.innerHTML = engine.makeHtml(start + fence, 'string', true);
      const expected = root.querySelector('pre code')?.textContent;
      expect(expected).toContain('value');
      for (const end of [fence[0], fence.slice(0, 2), fence, fence + fence[0], `${fence}\n`, `${fence}\n-`]) {
        root.innerHTML = engine.makeHtml(start + end);
        expect(root.querySelector('pre code')?.textContent).toBe(expected);
      }
    }
  });

  it('keeps quoted SVG source and the cursor on the last code line while the fence closes', () => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const root = document.createElement('div');
    const svg = '<svg width="70" height="42"><rect width="70" height="42" fill="orange"/></svg>';
    const start = `> \`\`\`html\n> ${svg}\n> next\n> `;
    for (const end of ['`', '``', '```']) {
      root.innerHTML = engine.makeHtml(start + end);
      const lines = root.querySelectorAll('blockquote pre code .code-line');
      expect(Array.from(lines, (line) => line.textContent)).toEqual([svg, 'next']);
      expect(lines[1].querySelector('.cursor')).not.toBeNull();
      // 末行已有真实输入，补齐围栏时不能再扣掉这一行。
      expect(root.querySelector('blockquote [data-type="codeBlock"]')?.getAttribute('data-lines')).toBe('4');
      expect(root.querySelector('svg')).toBeNull();
    }
  });

  it('keeps a closing fence intact when another block starts, and preserves quoted examples in ordinary code', () => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const root = document.createElement('div');
    for (const tail of ['`', '``', '```', '~~~']) {
      root.innerHTML = engine.makeHtml(`> \`\`\`js\n> x\n> \`\`\`\n> ${tail}`);
      expect(root.querySelector('pre code')?.textContent).toBe('x');
    }
    root.innerHTML = engine.makeHtml('```js\n> ```');
    expect(root.querySelector('pre code')?.textContent).toBe('> ```');
    root.innerHTML = engine.makeHtml('> ```js\r\n> x\r\n> ```\r\n');
    expect(root.querySelector('pre code')?.textContent).toBe('x');
    expect(root.querySelector('.cursor')).not.toBeNull();
    root.innerHTML = engine.makeHtml('> ```js\n> x\n> ```');
    expect(root.querySelector('pre code .cursor')).not.toBeNull();
  });

  it('保留引用内缩进四列的围栏正文，直到真实结束行', () => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const root = document.createElement('div');
    const start = '> ```js\n> x\n>\n>     ';
    for (const [tail, expected] of [
      ['`', '`'],
      ['``', '``'],
      ['```', '```'],
      ['```\n> next\n> ```', '```\nnext'],
    ]) {
      root.innerHTML = engine.makeHtml(start + tail);
      expect(root.querySelector('pre code')?.textContent?.trimEnd()).toBe(`x\n\n    ${expected}`);
    }
  });

  it('restores literal quote content when the cursor moves or clears', () => {
    const engine = createEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const root = document.createElement('div');
    const start = '>```js\n> const a = 1;\n>';
    for (const [suffix, expected] of [
      ['`text', '`text'],
      ['~~', '~~'],
      ['>``', '>``'],
      ['`\n>next\n>```', '`\nnext'],
    ]) {
      root.innerHTML = engine.makeHtml(start + suffix);
      expect(root.querySelector('pre code')?.textContent).toContain(expected);
    }
    root.innerHTML = engine.makeHtml(`${start}\`\``, 'string', true);
    expect(root.querySelector('pre code')?.textContent).toContain('``');
  });

  it('restores and eventually clears configured flow cursor DOM', () => {
    vi.useFakeTimers();
    const engine = createEngine();
    const clearFlowSessionCursor = vi.fn();
    engine.$cherry.options.engine.global.flowSessionCursor = '<i class="cursor"></i>';
    Object.defineProperty(engine.$cherry, 'clearFlowSessionCursor', { value: clearFlowSessionCursor });

    expect(engine.$clearFlowSessionCursorCache('beforeCHERRYFLOWSESSIONCURSORafter')).toBe(
      'before<i class="cursor"></i>after',
    );
    engine.$clearFlowSessionCursorCache('again');
    vi.advanceTimersByTime(2560);
    expect(clearFlowSessionCursor).toHaveBeenCalledOnce();

    engine.$cherry.options.engine.global.flowSessionCursor = '';
    expect(engine.$clearFlowSessionCursorCache('unchanged')).toBe('unchanged');
  });

  it('returns structured HTML and runs synchronous render lifecycle handlers', () => {
    const engine = createEngine();
    const clear = vi.spyOn(engine.asyncRenderHandler, 'clear');
    const started = vi.spyOn(engine.asyncRenderHandler, 'handleSyncRenderStart');
    const completed = vi.spyOn(engine.asyncRenderHandler, 'handleSyncRenderCompleted');
    const result = engine.makeHtml('# Structured', 'object');

    expect(typeof result).toBe('object');
    expect(result).toHaveProperty('type', 'root');
    expect(clear).toHaveBeenCalledOnce();
    expect(started).toHaveBeenCalledWith('# Structured');
    expect(completed).toHaveBeenCalledOnce();
  });

  it('renders nested Markdown helpers and converts final HTML back to Markdown', () => {
    const engine = createEngine();
    const quote = engine.makeHtmlForBlockquote('# Quoted\n\n- one\n- two');
    const footnote = engine.makeHtmlForFootnote('A **strong** note');
    const markdown = engine.makeMarkdown('<h1>Title</h1><p>Text <strong>bold</strong></p>');

    expect(quote).toContain('<h1 id="safe_quoted"');
    expect(quote).toContain('<li');
    expect(footnote).toContain('<strong>strong</strong>');
    expect(markdown).toContain('# Title');
    expect(markdown).toContain('**bold**');
  });

  it('dispatches mounted hooks and clears paragraph hook caches', () => {
    const engine = createEngine();
    const fire = vi.spyOn(engine, '$fireHookAction');
    const clear = vi.fn();

    engine.mounted();
    Object.defineProperty(engine, 'hooks', {
      configurable: true,
      value: { paragraph: [{ clearCache: clear }, {}] },
    });
    engine.clearCache();

    expect(fire).toHaveBeenCalledWith('', 'sentence', 'mounted');
    expect(fire).toHaveBeenCalledWith('', 'paragraph', 'mounted');
    expect(clear).toHaveBeenCalledOnce();
  });

  it('preserves a table that begins with an invalid front matter fence', () => {
    const engine = createEngine();
    const markdown = `---#
| 适用产品 | WorkBuddy AI 助手（Skill 技能体系） |
|:--|--:|
| **适用版本** | **prompt-optimizer v2.1** |
| 技能类型 | Prompt 优化 · 需求澄清 · 结构化输出 |
| 前置条件 | WorkBuddy 已安装并登录；Skill 已放入 skills 目录 |
| 阅读时长 | 约 15 分钟 |

------

## 📥 快速开始 — 下载并安装技能
`;
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml(markdown);
    const table = container.querySelector('table');
    const cells = Array.from(table?.querySelectorAll('th, td') ?? [], (cell) => cell.textContent?.trim());

    expect(container.querySelector('[data-type="frontMatter"]')).toBeNull();
    expect(table).not.toBeNull();
    expect(table?.querySelector('th')?.getAttribute('align')).toBe('left');
    expect(table?.querySelector('th:last-child')?.getAttribute('align')).toBe('right');
    expect(cells).toEqual([
      '适用产品',
      'WorkBuddy AI 助手（Skill 技能体系）',
      '适用版本',
      'prompt-optimizer v2.1',
      '技能类型',
      'Prompt 优化 · 需求澄清 · 结构化输出',
      '前置条件',
      'WorkBuddy 已安装并登录；Skill 已放入 skills 目录',
      '阅读时长',
      '约 15 分钟',
    ]);
    expect(container.querySelector('hr')).not.toBeNull();
    expect(container.querySelector('h2')?.textContent).toContain('快速开始');
    expect(container.querySelector('h2')?.textContent).toContain('下载并安装技能');
  });

  it('recognizes front matter after normalizing CRLF without a final newline', () => {
    const engine = createEngine();
    const html = engine.makeHtml('---\r\ntitle: Cherry\r\n---');

    expect(html).toContain('data-type="frontMatter"');
    expect(html).toContain('&quot;title&quot;:&quot;Cherry&quot;');
    expect(html).not.toContain('title: Cherry');
  });

  it('renders a missing closing front matter fence as ordinary markdown', () => {
    const engine = createEngine();
    const html = engine.makeHtml('---\ntitle: Cherry\n\n# Still visible');

    expect(html).not.toContain('data-type="frontMatter"');
    expect(html).toContain('Cherry');
    expect(html).toContain('Still visible');
  });

  it('still renders ordinary content when front matter is disabled', () => {
    const engine = createEngine({ engine: { syntax: { frontMatter: false } } });
    const html = engine.makeHtml('---\ntitle: Cherry\n---\n\nVisible paragraph');

    expect(html).not.toContain('data-type="frontMatter"');
    expect(html).toContain('Cherry');
    expect(html).toContain('Visible paragraph');
  });
});
