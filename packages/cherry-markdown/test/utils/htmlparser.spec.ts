import { describe, expect, it } from 'vite-plus/test';
import htmlParser from '../../src/utils/htmlparser';

type HtmlParsedItem = {
  type?: string;
  name?: string;
  voidElement?: boolean;
  attrs?: Record<string, string>;
  children?: HtmlParsedItem[];
  content?: string;
};

describe('utils/htmlparser markdown conversion', () => {
  it('converts block and inline formatting to markdown', () => {
    const html = [
      '<h1>Title</h1>',
      '<h2>Section</h2>',
      '<h3>Three</h3>',
      '<h4>Four</h4>',
      '<h5>Five</h5>',
      '<h6>Six</h6>',
      '<p>Hello <strong>bold</strong> <b>also bold</b> <i>italic</i> <strike>old</strike> <del>gone</del> <u>under</u></p>',
      '<p>H<sub>2</sub>O x<sup>2</sup> <code>a`b</code></p>',
      '<hr>',
    ].join('');

    expect(htmlParser.run(html)).toBe(
      [
        '# Title',
        '',
        '## Section',
        '',
        '### Three',
        '',
        '#### Four',
        '',
        '##### Five',
        '',
        '###### Six',
        '',
        'Hello **bold** **also bold** *italic* ~~old~~ ~~gone~~  /under/ ',
        'H^^2^^O x^2^ `a\\`b`',
        '',
        '',
        '----',
      ].join('\n'),
    );
  });

  it('keeps whitespace outside of emphasis marks', () => {
    expect(
      htmlParser.run('<p>This is <b>bold </b>text,<strong> strong</strong> and <i>italic </i><b>$& </b>end</p>'),
    ).toBe('This is **bold** text, **strong** and *italic* **$&** end');
  });

  it('does not bold the content of Google Docs', () => {
    const html =
      '<b style="font-weight:normal;" id="docs-internal-guid-1"><p><span>One</span></p><ul><li>Two</li></ul></b><p><b style="font-weight: 700">Three</b></p>';
    expect(htmlParser.run(html)).toBe('One\n- Two\n\n**Three**');
  });

  it('converts links, media, tapd graph images, and entities', () => {
    const html = [
      '<p><a href="https://example.com">Example</a> <a href="https://plain.test">https://plain.test</a> <a>missing</a></p>',
      '<p><img alt="Alt" src="/a.png"><img src="/b.png"></p>',
      '<p><video src="/v.mp4" poster="/p.jpg" title="Clip"></video></p>',
      '<p><img data-control="tapd-graph" title="Flow" src="/g.svg" data-origin-xml="xml" data-graph-id="42"></p>',
      '<p>&lt;b&gt;A&amp;B&lt;/b&gt;&nbsp; &gt;</p>',
      '<!-- dropped -->',
    ].join('');

    expect(htmlParser.run(html)).toBe(
      [
        '[Example](https://example.com) https://plain.test  missing',
        '![Alt](/a.png)![image](/b.png)',
        '!video[Clip](/v.mp4){poster=/p.jpg}',
        '![Flow](/g.svg){data-control=tapd-graph data-origin-xml=xml data-graph-id=42}',
        '<b>A&B</b>  >',
      ].join('\n'),
    );
  });

  it('keeps the content of anchors without a link target', () => {
    expect(htmlParser.run('<h1><a name="_Toc1">Intro</a></h1><p>See <a id="b">the <b>next</b> part</a>.</p>')).toBe(
      '# Intro\n\nSee the **next** part.',
    );
    expect(htmlParser.run('<p>Text<a id="c"></a></p>')).toBe('Text');
  });

  it('converts lists, checklist icons, and nested line breaks', () => {
    const html = [
      '<p><span class="ch-icon-check"></span> done <span class="ch-icon-square"></span> todo</p>',
      '<p>A<span class="cherry-code-preview-lang-select">js</span>B</p>',
      '<ul><li>One</li><li>Two<br>Line</li></ul>',
      '<ol><li>First</li><li>Second</li></ol>',
      '<ol start="7"><li>Seventh</li><li>Eighth</li></ol>',
    ].join('');

    expect(htmlParser.run(html)).toBe(
      '[x] done [ ] todo\nAB\n- One\n- Two\n\tLine\n\n1. First\n2. Second\n\n7. Seventh\n8. Eighth',
    );
  });

  it('preserves zero-based numbering when pasting an ordered list', () => {
    expect(htmlParser.run('<ol start="0"><li>First</li><li>Second</li></ol>')).toBe('0. First\n1. Second');
  });

  it('starts nested lists on their own line', () => {
    expect(htmlParser.run('<ul><li>One<ul><li>Two<ol><li>Three</li></ol></li></ul></li><li>Four</li></ul>')).toBe(
      '- One\n\t- Two\n\t\t1. Three\n- Four',
    );
    expect(htmlParser.run('<div>Intro<ul><li>One</li></ul></div>')).toBe('Intro\n- One');
  });

  it('converts tables with generated and explicit header separators', () => {
    expect(
      htmlParser.run(
        '<table><thead><tr><th>Full name</th><th>Age in years</th></tr></thead><tbody><tr><td>Alice</td><td>18</td></tr></tbody></table>',
      ),
    ).toBe('|Full name|Age in years|\n|:-:|:-:|\n|Alice|18|');

    expect(
      htmlParser.run('<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></tbody></table>'),
    ).toBe('| | |\n|:-:|:-:|\n|A|B|\n|1|2|');
  });

  it('keeps every column when table cells are empty or contain pipes', () => {
    expect(
      htmlParser.run(
        '<table><thead><tr><th></th><th>Mon</th><th> </th></tr></thead><tbody><tr><td>9:00</td><td>Maths</td><td>Art</td></tr></tbody></table>',
      ),
    ).toBe('||Mon||\n|:-:|:-:|:-:|\n|9:00|Maths|Art|');

    expect(
      htmlParser.run('<table>\n  <tr>\n    <td></td>\n    <td></td>\n  </tr>\n  <tr><td></td><td>1</td></tr></table>'),
    ).toBe('| | |\n|:-:|:-:|\n|||\n||1|');

    expect(
      htmlParser.run(
        '<table><thead><tr><th>a|b</th><th>B</th></tr></thead><tbody><tr><td>c|d</td><td>e</td></tr></tbody></table>',
      ),
    ).toBe('|a\\|b|B|\n|:-:|:-:|\n|c\\|d|e|');

    expect(htmlParser.run('<table><tr><td>a|b</td><td>c</td></tr></table>')).toBe('| | |\n|:-:|:-:|\n|a\\|b|c|');
  });

  it('converts quote-like blocks and drops non-content tags', () => {
    const html = [
      '<blockquote><p>A</p><p>B</p></blockquote>',
      '<address>Addr</address>',
      '<script>window.bad = true</script>',
      '<style>.bad{color:red}</style>',
      '<meta name="x">',
      '<link href="/x.css">',
    ].join('');

    expect(htmlParser.run(html)).toBe('>A\n>B\n\n>Addr');
  });

  it('keeps lists, headings, and nested quotes inside a quote', () => {
    expect(htmlParser.run('<blockquote><p>One</p><ul><li>A</li><li>B</li></ul></blockquote><p>After</p>')).toBe(
      '>One\n>- A\n>- B\n\nAfter',
    );
    expect(htmlParser.run('<blockquote><p>One</p><h2>Two</h2><blockquote><p>A</p><p>B</p></blockquote></blockquote>')).toBe(
      '>One\n>## Two\n>>A\n>>B',
    );
  });

  it('converts pre and code tags using block code fences when needed', () => {
    expect(htmlParser.run('<pre><code>const a = 1;<br>return a;</code></pre>')).toBe(
      '```\nconst a = 1;\nreturn a;\n```',
    );
    expect(htmlParser.run('<pre><li>one</li><br><span>two</span></pre>')).toBe('```\n\none\ntwo\n```');
    expect(htmlParser.run('<p><code>line 1\nline 2</code></p>')).toBe('```\nline 1\nline 2\n```');
  });

  it('puts code fences on their own lines', () => {
    expect(htmlParser.run('<p>before</p><pre>a</pre><p>after</p>')).toBe('before\n```\na\n```\nafter');
    expect(htmlParser.run('<div>before<pre>a</pre>after</div>')).toBe('before\n```\na\n```\nafter');
    expect(htmlParser.run('<pre>a</pre><h2>Title</h2>')).toBe('```\na\n```\n## Title');
    expect(htmlParser.run('<ul><li>One<pre>a</pre></li><li>Two</li></ul>')).toBe('- One\n\t```\n\ta\n\t```\n- Two');
  });

  it('keeps fences and non-breaking spaces inside code blocks', () => {
    expect(htmlParser.run('<pre>```js\na\n```</pre>')).toBe('````\n```js\na\n```\n````');
    expect(htmlParser.run('<pre>if (a)\n&nbsp;&nbsp;b;</pre>')).toBe('```\nif (a)\n  b;\n```');
    expect(htmlParser.run('<p><code>a&nbsp;b</code></p>')).toBe('`a b`');
  });

  it('normalizes styled span whitespace without emitting disabled style syntax', () => {
    expect(htmlParser.run('<p><span style="color: #f00;">A\n\tB</span></p>')).toBe('A B');
  });

  it('only restores preview formatting for the requested conversion', () => {
    const html =
      '<em>one</em> <span style="text-decoration: underline;">two</span> <a href="/docs" target="_blank">link</a>';
    expect(htmlParser.run(html)).toBe('one two [link](/docs)');
    expect(htmlParser.run(html, 'preview')).toBe('*one* /two/ [link](/docs){target=_blank}');
    expect(htmlParser.run(html)).toBe('one two [link](/docs)');
  });

  it('keeps foreground and background colors even when they span the whole item', () => {
    expect(htmlParser.run('<span style="color: rgb(10, 11, 12);">ink</span>', 'preview')).toBe('!!#0a0b0c ink!!');
    expect(htmlParser.run('<span style="background-color: #ffeeaa">paper</span>', 'preview')).toBe(
      '!!!#ffeeaa paper!!!',
    );
    expect(htmlParser.run('<span style="color: red"><em>red</em></span>', 'preview')).toBe('!!red *red*!!');
  });

  it('ignores styles that cannot be represented by Cherry inline syntax', () => {
    const html = '<span style="color: rgb(300, 0, 1); font-size: 120px; margin: 5px">plain</span>';
    expect(htmlParser.run(html, 'preview')).toBe('plain');
    expect(htmlParser.run('<span style="color:red"></span>', 'preview')).toBe('');
  });

  it('preserves supported link targets even when the label equals the URL', () => {
    const html = '<a href="https://example.com/" target="_blank">https://example.com/</a>';
    expect(htmlParser.run(html, 'preview')).toBe('[https://example.com/](https://example.com/){target=_blank}');
    expect(htmlParser.run('<a href="/docs" target="other">docs</a>', 'preview')).toBe('[docs](/docs)');
  });

  it('preserves attributes after boolean attributes and quoted apostrophes or double quotes', () => {
    expect(htmlParser.run('<p><a download href="https://example.com/report.pdf">Download Report</a></p>')).toBe(
      '[Download Report](https://example.com/report.pdf)',
    );
    expect(htmlParser.run('<p><video controls src="/demo.mp4" poster="/p.jpg" title="Demo"></video></p>')).toBe(
      '!video[Demo](/demo.mp4){poster=/p.jpg}',
    );
    expect(htmlParser.run('<p><img ismap src="/map.png" alt="Map"></p>')).toBe('![Map](/map.png)');
    expect(htmlParser.run('<ol reversed start="5"><li>Five</li><li>Four</li></ol>')).toBe('5. Five\n6. Four');
    expect(htmlParser.run('<p><img alt="Bob\'s photo" src="/bob.png"></p>')).toBe("![Bob's photo](/bob.png)");
    expect(htmlParser.run("<p><img alt='Say \"hi\"' src='/hi.png'></p>")).toBe('![Say "hi"](/hi.png)');
    expect(htmlParser.run('<p><a title="It\'s great" href="https://example.com">Docs</a></p>', 'preview')).toBe(
      '[Docs](https://example.com "It\'s great")',
    );
  });

  it('omits img and video tags without src instead of emitting undefined', () => {
    expect(htmlParser.run('<p>before <img alt="placeholder"> after</p>')).toBe('before  after');
    expect(htmlParser.run('<p><video controls></video></p>')).toBe('');
  });
});

describe('utils/htmlparser parser internals', () => {
  it('parses tags, void elements, text tails, and custom components', () => {
    expect(htmlParser.htmlParser.parseTags('<img src="a" alt="b" />')).toEqual({
      type: 'tag',
      name: 'img',
      voidElement: true,
      attrs: { src: 'a', alt: 'b' },
      children: [],
    });

    expect(
      htmlParser.htmlParser.parseHtml('<x-card><span>ignored</span></x-card><p>after<br>tail</p>', {
        components: { 'x-card': true },
      }),
    ).toEqual([
      {
        type: 'component',
        name: 'x-card',
        voidElement: false,
        attrs: {},
        children: [],
      },
      {
        type: 'tag',
        name: 'p',
        voidElement: false,
        attrs: {},
        children: [
          { type: 'text', content: 'after' },
          { type: 'tag', name: 'br', voidElement: true, attrs: {}, children: [] },
          { type: 'text', content: 'tail' },
        ],
      },
    ]);

    expect(htmlParser.htmlParser.parseHtml('<p>kept\n</p>')[0].children).toEqual([{ type: 'text', content: 'kept\n' }]);
  });

  it('parses boolean, unquoted, spaced, multiline, self-closing, and mixed-quote attributes', () => {
    expect(htmlParser.htmlParser.parseTags('<a download href="https://example.com/a.pdf">')).toEqual({
      type: 'tag',
      name: 'a',
      voidElement: false,
      attrs: { download: '', href: 'https://example.com/a.pdf' },
      children: [],
    });

    expect(htmlParser.htmlParser.parseTags('<video autoplay muted controls src="/v.mp4">')).toEqual({
      type: 'tag',
      name: 'video',
      voidElement: true,
      attrs: { autoplay: '', muted: '', controls: '', src: '/v.mp4' },
      children: [],
    });

    expect(htmlParser.htmlParser.parseTags('<img alt="Bob\'s photo" data-note=\'Say "hi"\' src="/bob.png" />')).toEqual(
      {
        type: 'tag',
        name: 'img',
        voidElement: true,
        attrs: { alt: "Bob's photo", 'data-note': 'Say "hi"', src: '/bob.png' },
        children: [],
      },
    );

    expect(
      htmlParser.htmlParser.parseTags(
        '<a\n  href = https://example.com/search?q=1&p=2\n  data-empty=""\n  download\n>',
      ),
    ).toEqual({
      type: 'tag',
      name: 'a',
      voidElement: false,
      attrs: { href: 'https://example.com/search?q=1&p=2', 'data-empty': '', download: '' },
      children: [],
    });

    expect(htmlParser.htmlParser.parseTags('<img ismap src=/a.png/>')).toEqual({
      type: 'tag',
      name: 'img',
      voidElement: true,
      attrs: { ismap: '', src: '/a.png' },
      children: [],
    });

    expect(htmlParser.htmlParser.parseTags('<svg:use xlink:href="#icon" />')).toEqual({
      type: 'tag',
      name: 'svg:use',
      voidElement: true,
      attrs: { 'xlink:href': '#icon' },
      children: [],
    });

    expect(htmlParser.htmlParser.parseTags('<ol reversed start=5>')).toEqual({
      type: 'tag',
      name: 'ol',
      voidElement: false,
      attrs: { reversed: '', start: '5' },
      children: [],
    });
  });

  it('clears paragraph-level color styles without dropping unrelated styles', () => {
    const parsed: HtmlParsedItem[] = [
      {
        type: 'tag',
        name: 'div',
        attrs: {},
        children: [
          {
            type: 'tag',
            name: 'p',
            attrs: { style: 'color: #f00; background-color: #fff; font-weight: bold;' },
            children: [{ type: 'text', content: 'Only paragraph' }],
          },
          {
            type: 'tag',
            name: 'p',
            attrs: { style: 'color: #0f0;' },
            children: [{ type: 'text', content: 'Color only' }],
          },
        ],
      },
    ];

    htmlParser.paragraphStyleClear(parsed);

    expect(parsed[0].children?.[0].attrs).toEqual({ style: ' font-weight: bold;' });
    expect(parsed[0].children?.[1].attrs).toEqual({});
  });

  it('counts empty and non-empty parsed items recursively', () => {
    expect(htmlParser.notEmptyTagCount(undefined)).toBe(0);
    expect(htmlParser.notEmptyTagCount({ type: 'text', content: ' \n\t ' })).toBe(0);
    expect(htmlParser.notEmptyTagCount({ type: 'tag', voidElement: true, children: [] })).toBe(0);
    expect(
      htmlParser.notEmptyTagCount({
        type: 'tag',
        children: [
          { type: 'text', content: 'A' },
          { type: 'tag', children: [{ type: 'text', content: 'B' }] },
        ],
      }),
    ).toBe(2);
  });

  it('iterates parsed descendants and removes color-only self styles', () => {
    const root: HtmlParsedItem = {
      attrs: {},
      children: [
        { attrs: { style: 'color: #111;' }, children: [] },
        { attrs: { style: 'background-color: #fff; color: #222; font-size: 12px;' }, children: [] },
      ],
    };
    const visited: number[] = [];

    htmlParser.forEachHtmlParsedItems(root, () => visited.push(1));
    htmlParser.clearChildColorAttrs(root);

    expect(visited).toHaveLength(3);
    expect(root.children?.[0].attrs).toEqual({});
    expect(root.children?.[1].attrs).toEqual({ style: ' font-size: 12px;' });
  });
});

describe('utils/htmlparser format engines', () => {
  it('keeps paragraph text unchanged when it already ends with a newline', () => {
    htmlParser.tagParser.formatEngine = htmlParser.mdFormatEngine;

    expect(htmlParser.tagParser.pParser(document.createElement('p'), 'line\n')).toBe('line\n');
    expect(htmlParser.tagParser.divParser(document.createElement('div'), 'line\n')).toBe('line\n');
  });

  it('parses supported inline style attributes', () => {
    const { styleParser } = htmlParser.tagParser;

    expect(styleParser.colorAttrParser('color: #abc123; font-size: small;')).toBe('#abc123');
    expect(styleParser.colorAttrParser('font-size: small;')).toBe('');
    expect(styleParser.sizeAttrParser('font-size: 14px;')).toBe('14');
    expect(styleParser.sizeAttrParser('font-size: x-small;')).toBe(10);
    expect(styleParser.sizeAttrParser('font-size: small;')).toBe(12);
    expect(styleParser.sizeAttrParser('font-size: medium;')).toBe(16);
    expect(styleParser.sizeAttrParser('font-size: large;')).toBe(18);
    expect(styleParser.sizeAttrParser('font-size: x-large;')).toBe(24);
    expect(styleParser.sizeAttrParser('font-size: xx-large;')).toBe(32);
    expect(styleParser.sizeAttrParser('font-size: huge;')).toBe('');
    expect(styleParser.sizeAttrParser('color: #fff;')).toBe('');
    expect(styleParser.bgColorAttrParser('background-color: rgb( 10, 11, 12);')).toBe('#0a0b0c');
    expect(styleParser.bgColorAttrParser('background-color: #ffeeaa;')).toBe('#ffeeaa');
    expect(styleParser.bgColorAttrParser('color: #fff;')).toBe('');
  });

  it('keeps style conversion empty for empty, multiline, or missing attributes', () => {
    const engine = htmlParser.mdFormatEngine;

    expect(engine.convertColor(' value ', '#fff')).toBe('!!#fff value!!');
    expect(engine.convertColor(' \n ', '#fff')).toBe('');
    expect(engine.convertColor('line\nbreak', '#fff')).toBe('line\nbreak');
    expect(engine.convertColor(' value ', '')).toBe('value');
    expect(engine.convertSize(' value ', '14')).toBe('!14 value!');
    expect(engine.convertSize('line\nbreak', '14')).toBe('line\nbreak');
    expect(engine.convertSize(' value ', '')).toBe('value');
    expect(engine.convertBgColor(' value ', '#fff')).toBe('!!!#fff value!!!');
    expect(engine.convertBgColor('line\nbreak', '#fff')).toBe('line\nbreak');
    expect(engine.convertBgColor(' value ', '')).toBe('value');
  });

  it('formats markdown primitives directly', () => {
    const engine = htmlParser.mdFormatEngine;
    const graphWithThrowingAttrs = {
      get attrs() {
        throw new Error('unreadable attrs');
      },
    };

    expect(engine.convertBr('a', '\n')).toBe('a\n');
    expect(engine.convertCode('a`b')).toBe('`a\\`b`');
    expect(engine.convertCode('a\nb')).toBe('```\na\nb\n```');
    expect(engine.convertB('   ')).toBe('');
    expect(engine.convertI('x')).toBe('*x*');
    expect(engine.convertI('   ')).toBe('');
    expect(engine.convertU('x')).toBe(' /x/ ');
    expect(engine.convertU('   ')).toBe('');
    expect(engine.convertGraph('', '/g.svg', 'xml')).toBe(
      '![graph](/g.svg){data-control=tapd-graph data-origin-xml=xml}',
    );
    expect(engine.convertGraph('Flow', '/g.svg', 'xml', graphWithThrowingAttrs)).toBe(
      '![Flow](/g.svg){data-control=tapd-graph data-origin-xml=xml}',
    );
    expect(engine.convertVideo('', '/v.mp4', undefined, '')).toBe('!video[video](/v.mp4){poster=undefined}');
    expect(engine.convertA('', '/x')).toBe('');
    expect(engine.convertA('same', 'same')).toBe('same ');
    expect(engine.convertSup('a^b')).toBe('^a\\^b^');
    expect(engine.convertSub('a^^b')).toBe('^^a\\^\\^b^^');
    expect(engine.convertTd('a b\nc')).toBe('~|a~s~b<br>c ~|');
    expect(engine.convertTh('   ')).toBe('~| ~|');
    expect(engine.convertTr('   ')).toBe('');
    expect(engine.convertThead('plain')).toBe('plain\n');
    expect(engine.convertTable('\n\n')).toBe('\n');
    expect(engine.convertLi('\na\nb\n')).toBe('- a\n\tb\n');
    expect(engine.convertUl('- a\n')).toBe('- a\n\n');
    expect(engine.convertHr('text')).toBe('\n\n----\ntext');
    expect(engine.convertH3('three\n')).toBe('### three\n\n');
    expect(engine.convertH4('four\n')).toBe('#### four\n\n');
    expect(engine.convertH5('five\n')).toBe('##### five\n\n');
    expect(engine.convertH6('small\n')).toBe('###### small\n\n');
    expect(engine.convertStrong('   ')).toBe('');
    expect(engine.convertStrike('   ')).toBe('');
    expect(engine.convertDel('   ')).toBe('');
  });
});
