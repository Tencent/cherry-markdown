import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../../src/index.engine.core';
import CodeBlock from '../../../src/core/hooks/CodeBlock';
import { hashHex } from '../../../src/utils/hash';

interface CustomRenderOptions {
  mermaidConfig?: { showSourceToolbar?: boolean };
  showSourceToolbar?: boolean;
  updateCache: (html: string) => void;
  fallback: () => string;
}

type CustomRenderFunction = (
  code: string,
  sign: string,
  engine: TestEngine,
  options: CustomRenderOptions | string,
) => string;

interface CustomRenderer {
  render: CustomRenderFunction | string;
  constructor: { TYPE?: string };
}

interface TestEngine {
  hash: (value: string) => string;
}

interface CodeBlockConfig {
  lineNumber?: boolean;
  copyCode?: boolean;
  expandCode?: boolean;
  editCode?: boolean;
  changeLang?: boolean;
  selfClosing?: boolean;
  indentedCodeBlock?: boolean;
  mermaid?: { svg2img?: boolean; showSourceToolbar?: boolean };
  customRenderer?: Record<string, CustomRenderer>;
  highlighter?: (code: string, language: string) => string;
}

function createCodeBlock(
  config: CodeBlockConfig = {},
  options: {
    flowSessionContext?: boolean;
    flowSessionCursor?: boolean;
    showInlineColor?: boolean;
    omitInlineColor?: boolean;
    inlineSelfClosing?: boolean;
    emptyLocales?: boolean;
    wrapperRender?: (language: string, code: string, html: string) => string;
  } = {},
) {
  const cherry = {
    options: {
      engine: {
        global: {
          flowSessionContext: options.flowSessionContext ?? false,
          flowSessionCursor: options.flowSessionCursor ?? false,
        },
        syntax: {
          inlineCode: {
            showColor: options.omitInlineColor ? undefined : (options.showInlineColor ?? true),
            selfClosing: options.inlineSelfClosing ?? false,
          },
          codeBlock: {
            wrapperRender: options.wrapperRender,
          },
        },
      },
    },
    getLocales: () => (options.emptyLocales ? {} : { mermaidPreview: 'Diagram', mermaidSource: 'Source code' }),
  };
  const hook = new CodeBlock({
    externals: {},
    config: {
      lineNumber: true,
      copyCode: true,
      expandCode: false,
      editCode: true,
      changeLang: true,
      selfClosing: false,
      mermaid: { svg2img: false, showSourceToolbar: false },
      ...config,
    },
    cherry,
  });
  const engine: TestEngine = {
    hash: (value: string) => hashHex(value),
  };
  Object.defineProperty(hook, '$engine', { value: engine });
  return { hook, engine, cherry };
}

function restoreFencedCode(hook: CodeBlock, markdown: string) {
  return hook.afterMakeHtml(hook.beforeMakeHtml(markdown));
}

describe('core/hooks/CodeBlock', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  it('renders fenced JavaScript with line numbers and command attributes', () => {
    const { hook } = createCodeBlock();
    const html = restoreFencedCode(hook, '```javascript\nconst value = 1;\n```');

    expect(html).toContain('data-type="codeBlock"');
    expect(html).toContain('data-lang="javascript"');
    expect(html).toContain('data-edit-code="true"');
    expect(html).toContain('data-copy-code="true"');
    expect(html).toContain('<pre class="language-javascript">');
    expect(html).toContain('<span class="code-line">');
    expect(html).toContain('token keyword">const</span>');
  });

  it('falls back to JavaScript highlighting while preserving the requested language', () => {
    const { hook } = createCodeBlock({ lineNumber: false });
    for (const name of ['constructor', '__proto__', 'extend', 'insertBefore']) {
      expect(hook.renderCodeBlock('const n = 1;', name, 'sign', 2)).toContain('<pre class="language-javascript">');
    }
    const html = hook.renderCodeBlock('plain text', 'UnknownLang', 'sign', 2);

    expect(html).toContain('data-lang="unknownlang"');
    expect(html).toContain('<pre class="language-javascript">');
    expect(html).not.toContain('class="code-line"');
  });

  it.each(['CHERRY_FLOW_SESSION_CURSOR', 'CHERRYFLOWSESSIONCURSOR'])(
    'removes %s from the language marker',
    (cursor) => {
      const { hook } = createCodeBlock();
      const html = hook.renderCodeBlock('const value = 1;', `javascript ${cursor}`, 'sign', 1);

      expect(html).toContain('data-lang="javascript"');
      expect(html).toContain('<pre class="language-javascript">');
      expect(html).not.toContain(cursor);
    },
  );

  it('uses a custom highlighter and wrapper renderer', () => {
    const highlighter = vi.fn((code: string, language: string) => `<b>${language}:${code}</b>`);
    const wrapperRender = vi.fn(
      (language: string, _code: string, html: string) => `<section data-language="${language}">${html}</section>`,
    );
    const { hook } = createCodeBlock({ highlighter }, { wrapperRender });
    const html = hook.renderCodeBlock('source', 'TEXT', 'sign', 1);

    expect(highlighter).toHaveBeenCalledWith('source', 'text');
    expect(wrapperRender).toHaveBeenCalledOnce();
    expect(html).toContain('<section data-language="text"><pre class="language-text">');
    expect(html).toContain('<b>text:source</b>');
  });

  it('adds an expansion mask for long non-Mermaid code', () => {
    const { hook } = createCodeBlock({ expandCode: true });
    const longCode = Array.from({ length: 12 }, (_, index) => `line ${index}`).join('\n');
    const html = hook.renderCodeBlock(longCode, 'text', 'sign', 12);
    const mermaid = hook.renderCodeBlock(longCode, 'mermaid', 'diagram', 12);

    expect(html).toContain('class="cherry-code-unExpand"');
    expect(html).toContain('cherry-mask-code-block');
    expect(mermaid).not.toContain('cherry-mask-code-block');
  });

  it('repairs multiline Prism spans before adding line wrappers', () => {
    const { hook } = createCodeBlock();
    const lines = hook.fillTag(['<span class="token string">first', 'second</span>', '', 'plain']);

    expect(lines).toEqual([
      '<span class="token string">first</span>',
      '<span class="token string">second</span>',
      '',
      'plain',
    ]);
    expect(hook.renderLineNumber('one\ntwo\n')).toBe(
      '<span class="code-line">one</span>\n<span class="code-line">two</span>',
    );
  });

  it('parses Mermaid size and alignment markers', () => {
    const { hook } = createCodeBlock();

    expect(hook.parseMermaidSize('mermaid #300px #40% #float-right')).toEqual({
      lang: 'mermaid',
      sizeAttrs: 'width:300px;height:40%;',
      alignClass: 'cherry-mermaid-align-float-right',
    });
    expect(hook.parseMermaidSize('javascript')).toEqual({ lang: 'javascript', sizeAttrs: '', alignClass: '' });
  });

  it('expands Mermaid shorthand without overriding explicitly registered languages', () => {
    const flowRenderer = { render: vi.fn(() => '<svg />'), constructor: {} };
    const { hook: defaultHook } = createCodeBlock();
    const { hook: customHook } = createCodeBlock({ customRenderer: { FLOW: flowRenderer } });

    expect(defaultHook.appendMermaid('A-->B', 'flow LR')).toEqual(['graph LR\nA-->B', 'mermaid']);
    expect(defaultHook.appendMermaid('A-->B', 'flow')).toEqual(['graph TD\nA-->B', 'mermaid']);
    expect(defaultHook.appendMermaid('A->>B', 'seq')).toEqual(['sequenceDiagram\nA->>B', 'mermaid']);
    expect(defaultHook.appendMermaid('stateDiagram-v2\nA --> B', 'mermaid')).toEqual([
      'stateDiagram\nA --> B',
      'mermaid',
    ]);
    expect(customHook.appendMermaid('A-->B', 'flow')).toEqual(['A-->B', 'flow']);
  });

  it('returns false for missing, invalid, and empty custom renderers', () => {
    const invalid = { render: 'not a function', constructor: {} };
    const empty = { render: vi.fn(() => ''), constructor: {} };
    const { hook } = createCodeBlock({
      customRenderer: {
        invalid,
        empty,
      },
    });
    const props = { sign: 'sign', lines: 2, lang: 'empty', mermaidSizeAttrs: '', mermaidAlignClass: '' };

    expect(hook.parseCustomLanguage('missing', 'source', props)).toBe(false);
    expect(hook.parseCustomLanguage('invalid', 'source', props)).toBe(false);
    expect(hook.parseCustomLanguage('empty', 'source', props)).toBe(false);
  });

  it('wraps custom renderer output and provides fallback/update callbacks', () => {
    let receivedOptions: CustomRenderOptions | undefined;
    const renderer = {
      render: vi.fn((_code: string, _sign: string, _engine: TestEngine, options: CustomRenderOptions | string) => {
        if (typeof options !== 'string') {
          receivedOptions = options;
        }
        return '<svg>preview</svg>';
      }),
      constructor: { TYPE: 'figure' },
    };
    const { hook } = createCodeBlock({ customRenderer: { diagram: renderer } });
    const props = {
      sign: 'diagram-sign',
      lines: 4,
      lang: 'diagram',
      mermaidSizeAttrs: 'width:300px;',
      mermaidAlignClass: 'cherry-mermaid-align-center',
    };

    const html = hook.parseCustomLanguage('diagram', 'source', props);
    const fallback = receivedOptions?.fallback();
    receivedOptions?.updateCache('<svg>updated</svg>');

    expect(html).toContain('<figure data-sign="diagram-sign" data-type="diagram" data-lines="4"');
    expect(html).toContain('style="width:300px;"');
    expect(html).toContain('class="cherry-mermaid-align-center"');
    expect(html).toContain('<svg>preview</svg>');
    expect(fallback).toContain('data-type="codeBlock"');
    expect(hook.popCache('diagram-sign')).toContain('<svg>updated</svg>');
  });

  it('passes the original language to an all-language renderer', () => {
    const render = vi.fn(() => '<div>custom</div>');
    const renderer = { render, constructor: {} };
    const { hook, engine } = createCodeBlock({ customRenderer: { all: renderer } });

    const html = hook.parseCustomLanguage('all', 'source', {
      sign: 'sign',
      lines: 2,
      lang: 'typescript',
      mermaidSizeAttrs: '',
      mermaidAlignClass: '',
    });

    expect(render).toHaveBeenCalledWith('source', 'sign', engine, 'typescript');
    expect(html).toContain('data-type="all"');
    expect(hook.formatLang('typescript')).toBe('all');
    expect(hook.formatLang('mermaid')).toBe('mermaid');
  });

  it('builds a localized Mermaid source/preview toolbar and removes flow cursor text', () => {
    let renderedSource = '';
    const renderer = {
      render: vi.fn((code: string) => {
        renderedSource = code;
        return '<svg>diagram</svg>';
      }),
      constructor: {},
    };
    const { hook } = createCodeBlock(
      {
        mermaid: { showSourceToolbar: true },
        customRenderer: { mermaid: renderer },
      },
      { flowSessionContext: true, flowSessionCursor: true },
    );

    const html = hook.parseCustomLanguage('mermaid', 'graph TD\nCHERRYFLOWSESSIONCURSOR', {
      sign: 'diagram',
      lines: 3,
      lang: 'mermaid',
      mermaidSizeAttrs: '',
      mermaidAlignClass: '',
    });

    expect(renderedSource).toBe('graph TD\n');
    expect(html).toContain('cherry-mermaid-source-toolbar');
    expect(html).toContain('data-mode="preview">Diagram</div>');
    expect(html).toContain('data-mode="source">Source code</div>');
    expect(html).toContain('<svg>diagram</svg>');
    expect(html).not.toContain('CHERRYFLOWSESSIONCURSOR');
  });

  it('uses fallback labels for the Mermaid source toolbar', () => {
    const renderer = { render: vi.fn(() => '<svg>diagram</svg>'), constructor: {} };
    const { hook } = createCodeBlock(
      { mermaid: { showSourceToolbar: true }, customRenderer: { mermaid: renderer } },
      { emptyLocales: true },
    );

    const html = hook.parseCustomLanguage('mermaid', 'graph TD', {
      sign: 'diagram',
      lines: 2,
      lang: 'mermaid',
      mermaidSizeAttrs: '',
      mermaidAlignClass: '',
    });

    expect(html).toContain('data-mode="preview">Preview</div>');
    expect(html).toContain('data-mode="source">Source</div>');
  });

  it('renders indented code and preserves disabled syntax verbatim', () => {
    const { hook } = createCodeBlock();
    const { hook: disabled } = createCodeBlock({ indentedCodeBlock: false });
    const markdown = '\n\n    <tag>\n    `inline`';
    const html = hook.restoreCache(hook.$getIndentCodeBlock(markdown));

    expect(html).toContain('<code class="indent-code">&lt;tag&gt;\n`inline`</code>');
    expect(disabled.$getIndentCodeBlock(markdown)).toBe(markdown);
    expect(disabled.$replaceCodeInIndent(markdown)).toBe(markdown);
    expect(disabled.$recoverCodeInIndent(markdown)).toBe(markdown);
    expect(hook.$recoverCodeInIndent(hook.$replaceCodeInIndent(markdown))).toBe(markdown);
  });

  it('auto-closes unfinished fenced blocks but leaves complete and plain text unchanged', () => {
    const { hook } = createCodeBlock();

    expect(hook.$dealUnclosingCode('plain text')).toBe('plain text');
    expect(hook.$dealUnclosingCode('```js\ncode\n```')).toBe('```js\ncode\n```');
    expect(hook.$dealUnclosingCode('```js\ncode')).toBe('```js\ncode\n```\n');
    expect(hook.$dealUnclosingCode('```js\n')).toBe('```js\n```\n');
    expect(hook.$dealUnclosingCode('```\n')).toBe('```\n```\n');
    expect(hook.$dealUnclosingCode('text\n```\n')).toBe('text\n');
  });

  it.each([
    ['>   ```python\n>   if x:\n>       y()\n>   ```', 'if x:\n    y()'],
    ['> ```js\n> aa\u2028> bb\u2029> cc\n> ```', 'aa\u2028> bb\u2029> cc'],
    ['>  > ```js\n>  > value\n>>```', 'value'],
    ['> ```js\n> x\n>    ```', 'x'],
    ['> ```js\n> x\n>     ```\n> next\n> ```', 'x\n    ```\nnext'],
    ['> ```js\n> x\n> \t\t```\n> next\n> ```', 'x\n\t\t```\nnext'],
    ['> ```html\n> <svg/>\n> ```', '<svg/>'],
    ['> ~~~html\n> <svg/>\n> ~~~~', '<svg/>'],
    ['> > ```js\n> > value\n>>```', 'value'],
    ['> ```html\n> >\n> ```', '>'],
    ['```html\n>\n```', '>'],
  ])('只排除结束围栏的引用前缀 %s', (input, expected) => {
    const { hook } = createCodeBlock();
    const root = document.createElement('div');
    root.innerHTML = restoreFencedCode(hook, input);
    expect(root.querySelector('code')?.textContent).toBe(expected);
  });

  it.each([
    ['> \t', '> \t', '```'],
    ['>\t ', '>\t ', '~~~'],
    ['>> \t', '> > \t', '```'],
    ['> ', '> ', '~~~'],
    ['>  ', '> ', '```'],
  ])('keeps code indentation separate from the quote and fence prefix %j / %j / %s', (open, body, fence) => {
    const { hook } = createCodeBlock();
    const markdown = [`${open + fence}python`, `${body}if x:`, `${body}\tpass`, open + fence].join('\n');
    const root = document.createElement('div');
    root.innerHTML = restoreFencedCode(hook, markdown);
    expect(root.querySelector('code')?.textContent).toBe('if x:\n\tpass');
  });

  it('preserves indentation and blockquote markers through fenced rendering', () => {
    const { hook } = createCodeBlock();
    const indented = restoreFencedCode(hook, '  ```javascript\n  const value = 1;\n  ```');
    const quoted = restoreFencedCode(hook, '> ```javascript\n> const value = 1;\n> ```');

    expect(indented).toContain('token keyword">const</span>');
    expect(indented).not.toContain('  const value');
    expect(quoted.trimStart().startsWith('>')).toBe(true);
    expect(quoted).not.toContain('&gt; const');
  });

  it.each(['#ff00aa', 'rgb(1, 2, 3)', 'hsl(120, 50%, 25%)'])('adds an inline swatch for %s', (color) => {
    const { hook } = createCodeBlock();
    hook.makeInlineCode(`\`${color}\``);
    const rendered = Object.values(CodeBlock.inlineCodeCache)[0];

    expect(rendered).toContain(`background:${color};`);
    expect(rendered).toContain('class="ch-inline-color"');
  });

  it('escapes inline code, respects disabled swatches, and auto-closes unfinished syntax', () => {
    const { hook } = createCodeBlock({}, { showInlineColor: false, inlineSelfClosing: true });
    const cacheKey = hook.makeInlineCode('`#ff00aa` and `open\n');
    const rendered = Object.values(CodeBlock.inlineCodeCache);

    expect(cacheKey).toMatch(/~~CODE\w+\$/);
    expect(rendered.some((html) => html.includes('#ff00aa'))).toBe(true);
    expect(rendered.every((html) => !html.includes('ch-inline-color'))).toBe(true);
    expect(rendered.some((html) => html.includes('open'))).toBe(true);
  });

  it('uses the default inline color behavior and skips unnecessary auto-close', () => {
    const { hook } = createCodeBlock({}, { omitInlineColor: true, inlineSelfClosing: true });

    hook.makeInlineCode('`#abcdef`');
    const stable = hook.makeInlineCode('already closed `value`\n');

    expect(Object.values(CodeBlock.inlineCodeCache).some((html) => html.includes('ch-inline-color'))).toBe(true);
    expect(stable).not.toContain('`value``');
  });

  it('converts fenced math and renders a custom fenced plugin through the main pipeline', () => {
    const renderer = { render: vi.fn(() => '<svg>plugin</svg>'), constructor: {} };
    const { hook: mathHook } = createCodeBlock();
    const { hook: pluginHook } = createCodeBlock({ customRenderer: { diagram: renderer } });

    expect(mathHook.beforeMakeHtml('```math\nx^2\n```')).toContain('~D~D\nx^2\n~D~D');
    const pluginHtml = restoreFencedCode(pluginHook, '```diagram\nA-->B\n```');

    expect(pluginHtml).toContain('data-type="diagram"');
    expect(pluginHtml).toContain('<svg>plugin</svg>');
  });

  it('renders ECharts custom blocks without storing the custom parser result cache', () => {
    const renderer = { render: vi.fn(() => '<div class="echarts-result">chart</div>'), constructor: {} };
    const { hook } = createCodeBlock({ customRenderer: { echarts: renderer } });

    const first = restoreFencedCode(hook, '```echarts\noption = {}\n```');
    const second = restoreFencedCode(hook, '```echarts\noption = {}\n```');

    expect(first).toContain('class="echarts-result"');
    expect(second).toContain('class="echarts-result"');
    expect(renderer.render).toHaveBeenCalledTimes(2);
  });
});

it.each(['```', '~~~'])('keeps literal %s in quoted code', (fence) => {
  const { hook } = createCodeBlock();
  const root = document.createElement('div');
  const md = [`> ${fence}js`, `> // ${fence}`, `> > ${fence}`, '> next', `> ${fence}`].join('\n');
  root.innerHTML = restoreFencedCode(hook, md);
  expect(root.querySelector('code')?.textContent).toBe(`// ${fence}\n> ${fence}\nnext`);
});

it.each([
  ['````', '```'],
  ['```', '~~~'],
  ['~~~~', '~~~'],
  ['~~~', '```'],
])('keeps %s open across a blank line followed by %s', (outer, inner) => {
  const { hook } = createCodeBlock();
  const root = document.createElement('div');
  const md = [`> ${outer}md`, '> first', '', `> ${inner}`, '> second', `> ${outer}`].join('\n');
  root.innerHTML = restoreFencedCode(hook, md);
  expect(Array.from(root.querySelectorAll('code'), (el) => el.textContent)).toEqual([`first\n\n${inner}\nsecond`]);
});

it.each(['```', '~~~'])('keeps the original outer %s across an ambiguous opener', (fence) => {
  const { hook } = createCodeBlock();
  const root = document.createElement('div');
  root.innerHTML = restoreFencedCode(
    hook,
    [`> ${fence}md`, '> first', '', `> ${fence}js`, '> second', `> ${fence}`].join('\n'),
  );
  expect(Array.from(root.querySelectorAll('pre code'), (el) => el.textContent)).toEqual([
    `first\n\n${fence}js\nsecond`,
  ]);
});

describe('列表围栏与缩进代码边界', () => {
  it.each([
    [true, ''],
    [true, '    next\n'],
    [false, ''],
    [false, '    next\n'],
  ] as const)('流式模式 %s 下空行后保留结束围栏和下一列表项 %j', (flowSessionContext, extra) => {
    const engine = new CherryEngine({
      engine: { global: { flowSessionContext }, syntax: { codeBlock: { selfClosing: false } } },
    });
    const container = document.createElement('div');
    const source = `- 项目\n    \`\`\`html\n    <svg/>\n\n${extra}    \`\`\`\n- 下一项`;
    container.innerHTML = engine.makeHtml(source);
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('li + li')?.textContent?.trim()).toBe('下一项');
    expect(container.querySelector('pre code')?.textContent?.trim()).toBe(extra ? '<svg/>\n\nnext' : '<svg/>');
    expect(container.querySelector('svg')).toBeNull();
  });

  it.each(['- A', '- A\n  - child\n'])('缩进不同的候选结束行保护后续列表和标题 %j', (prefix) => {
    const engine = new CherryEngine({});
    const root = document.createElement('div');
    root.innerHTML = engine.makeHtml([prefix, '  ```js', '  x', '', '    ```', '- next', '', '# tail'].join('\n'));
    expect(root.querySelector('pre code')?.textContent?.trim()).toBe('x');
    expect(Array.from(root.querySelectorAll('li'), (li) => li.textContent?.trim())).toContain('next');
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('tail');
  });

  it.each(['', '\n', '  ~~~\n'])('优先使用明确的结束行，保留深缩进反引号正文 %j', (extra) => {
    const root = document.createElement('div');
    root.innerHTML = new CherryEngine({}).makeHtml(
      ['- A', '  ```js', '  x', '', '      ```', '  keep', `${extra}  \`\`\``, '- next', '', 'post'].join('\n'),
    );
    expect(root.querySelector('pre code')?.textContent).toContain('```\nkeep');
    expect(root.querySelectorAll('li')).toHaveLength(2);
    expect(root.querySelectorAll('pre code')).toHaveLength(1);
  });

  it('退出列表后保留缩进围栏内的反引号和后续正文', () => {
    const root = document.createElement('div');
    root.innerHTML = new CherryEngine({}).makeHtml('- A\n\n intro\n  ```js\n  x\n\n    ```\n  keep\n  ```\n\npost');
    expect(root.querySelector('pre code')?.textContent?.trim()).toBe('x\n\n  ```\nkeep');
    expect(root.lastElementChild?.textContent?.trim()).toBe('post');
  });

  it.each(['', 'intro\n', '1.2\n', 'a.foo\n', '- A\n\n intro\n', '10. A\n\n', '  - A\n\n'])(
    '普通围栏首尾缩进不同，四空格反引号仍是正文 %j',
    (prefix) => {
      const root = document.createElement('div');
      const source = [
        '  ```html',
        '  x',
        '',
        '    ```',
        '<svg id="probe"></svg>',
        '```',
        '',
        '# tail',
        '',
        '```js',
        'other',
        '```',
      ].join('\n');
      root.innerHTML = new CherryEngine({}).makeHtml(prefix + source);
      expect(root.querySelector('svg#probe')).toBeNull();
      expect(Array.from(root.querySelectorAll('pre code'), (code) => code.textContent?.trim())).toEqual([
        'x\n\n  ```\n<svg id="probe"></svg>',
        'other',
      ]);
      expect(root.querySelector('h1')?.textContent?.trim()).toBe('tail');
    },
  );

  it('流式输入普通围栏，真实结束行到达之前也不能把正文渲染成 SVG', () => {
    const engine = new CherryEngine({ engine: { global: { flowSessionContext: true } } });
    const root = document.createElement('div');
    const source = '  ```html\n  x\n\n    ```\n  <svg id="probe"></svg>\n';
    for (const suffix of ['', '`', '``', '```']) {
      root.innerHTML = engine.makeHtml(source + suffix);
      expect(root.querySelector('svg#probe')).toBeNull();
      expect(root.querySelector('pre code')?.textContent).toContain('<svg id="probe"></svg>');
    }
  });

  it.each(['post', '# tail', '> quote', '- next'])('列表围栏后的 %j 不能与下一代码块一起被吞掉', (after) => {
    const root = document.createElement('div');
    root.innerHTML = new CherryEngine({}).makeHtml(
      ['- A', '  ```js', '  x', '', '    ```', '', after, '', '```', 'other', '```'].join('\n'),
    );
    expect(Array.from(root.querySelectorAll('pre code'), (code) => code.textContent?.trim())).toEqual(['x', 'other']);
    expect(root.textContent).toContain(after.split(' ').pop());
  });

  it('跳过深缩进反引号后仍能识别列表自己的结束行', () => {
    const root = document.createElement('div');
    root.innerHTML = new CherryEngine({}).makeHtml(
      '- A\n  ```html\n  x\n\n      ```\n  <svg/>\n    ```\n- next\n\n# tail',
    );
    expect(root.querySelector('svg')).toBeNull();
    expect(root.querySelector('pre code')?.textContent).toContain('<svg/>');
    expect(root.querySelectorAll('li')).toHaveLength(2);
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('tail');
  });

  it('独立缩进代码中的反引号保持原文', () => {
    const engine = new CherryEngine({});
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml('intro\n\n    ```js\n    `x`\n    ```\n\nafter');
    expect(container.querySelector('code.indent-code')?.textContent?.trim()).toBe('```js\n`x`\n```');
  });
});
