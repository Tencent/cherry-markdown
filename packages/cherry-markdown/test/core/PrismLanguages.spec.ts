import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
// Inspect the core after the real Engine/CodeBlock import registers languages.
import Prism from 'prismjs/components/prism-core.js';
import { highlightCode } from '../../src/utils/prism';
import { codePreviewLangSelectList } from '../../src/utils/code-preview-language-setting';
import languages from '../../build/prism-languages.json';

// These components extend another grammar rather than register a language.
const extensions = ['css-extras', 'js-extras', 'js-templates', 'php-extras', 'xml-doc'];

describe('Prism language registration', () => {
  afterEach(() => vi.useRealTimers());

  it.each(languages.filter((language) => !extensions.includes(language)))(
    'preserves the legacy language or alias %s',
    (language) => {
      expect(Prism.languages[language]).toBeDefined();
    },
  );

  it('offers only registered grammars and keeps the original fence label for aliases', () => {
    const engine = new CherryEngine();
    const aliases = new Map([
      ['golang', 'go'],
      ['c++', 'cpp'],
      ['c#', 'csharp'],
    ]);
    expect(codePreviewLangSelectList).toEqual(
      expect.arrayContaining([...aliases.keys(), 'kotlin', 'elixir', 'haskell', 'ts', 'py', 'yml']),
    );
    expect(codePreviewLangSelectList).not.toContain('extend');
    expect(codePreviewLangSelectList).not.toContain('insertBefore');
    for (const language of codePreviewLangSelectList) {
      const grammar = aliases.get(language) ?? language;
      expect(typeof Prism.languages[grammar], language).toBe('object');
    }
    for (const [label, grammar] of aliases) {
      const html = engine.makeHtml(['```' + label, 'int x = 1;', '```'].join('\n'));
      expect(html).toContain(`data-lang="${label}"`);
      expect(html).toContain(`class="language-${grammar}"`);
    }
  });

  it('uses a registered grammar before a Cherry alias and follows registry replacement', () => {
    const original = Prism.languages;
    try {
      Prism.languages = { ...original, 'c++': { custom: /alpha/ } };
      expect(highlightCode('alpha', 'c++')).toEqual({
        language: 'c++',
        html: '<span class="token custom">alpha</span>',
      });

      Prism.languages = { ...original, example: { custom: /beta/ } };
      expect(highlightCode('beta', 'example').html).toContain('token custom');
      expect(highlightCode('alpha', 'c++').language).toBe('cpp');
    } finally {
      Prism.languages = original;
    }
  });

  it('preserves grammar extensions as well as standalone languages', () => {
    expect(Prism.languages.css.selector.inside['pseudo-class']).toBeDefined();
    expect(Prism.languages.javascript.console).toBeDefined();
    expect(Array.isArray(Prism.languages.javascript['template-string'])).toBe(true);
    expect(Prism.languages.php.this).toBeDefined();
    expect(Prism.languages.csharp['doc-comment']).toBeDefined();
  });

  it.each([
    ['bash', 'tar -czvf filename.tar.gz directory_name', 'function', 'tar'],
    ['shell', 'tar -czvf filename.tar.gz directory_name', 'function', 'tar'],
    ['python', 'def example():\n    return True', 'keyword', 'def'],
    ['tsx', 'const el = <div>Hello</div>;', 'tag', 'div'],
    ['kotlin', 'fun main() {}', 'keyword', 'fun'],
    ['elixir', 'defmodule Foo do', 'keyword', 'defmodule'],
    ['haskell', 'module Foo where', 'keyword', 'module'],
    ['php', '<?php echo "hello";', 'keyword', 'echo'],
  ])('highlights %s using its grammar and dependencies', (language, code, token, value) => {
    const { html, language: resolved } = highlightCode(code, language);
    expect(resolved).toBe(language);
    expect(html).not.toMatch(/<(?:pre|code)\b/);
    expect(html).toContain(`token ${token}`);
    expect(html).toContain(value);
  });

  it.each(['bash', 'shell', 'python', 'typescript'])(
    'renders %s through ordinary and incremental parsing',
    (language) => {
      vi.useFakeTimers();
      const code = language === 'python' ? 'def example():\n    return True' : 'echo "hello"';
      const markdown = `\`\`\`${language}\n${code}\n\`\`\``;
      const engine = new CherryEngine();
      expect(engine.makeHtml(markdown)).toContain(`class="language-${language}"`);

      const streaming = new CherryEngine({
        engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
      });
      for (let length = 1; length <= markdown.length; length++) {
        const html = streaming.makeHtml(markdown.slice(0, length));
        if (length > markdown.indexOf('\n') + 1) {
          expect(html, markdown.slice(0, length)).toContain(`class="language-${language}"`);
        }
      }
      const finalHtml = streaming.makeHtml(markdown, 'string', true);
      expect(finalHtml).toContain(`class="language-${language}"`);
      expect(finalHtml).not.toContain('CHERRYFLOWSESSIONCURSOR');
    },
  );
});
