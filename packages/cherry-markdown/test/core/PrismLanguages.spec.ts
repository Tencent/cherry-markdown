import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import CherryEngine from '../../src/index.engine.core';
// 使用引擎实际加载的 Prism 实例。
import Prism from 'prismjs/components/prism-core.js';
import { highlightCode } from '../../src/utils/prism';
import { codePreviewLangSelectList } from '../../src/utils/code-preview-language-setting';

// 构建测试逐项检查组件注册，这里验证编辑器实际使用的语言和高亮结果。
describe('Prism 代码高亮', () => {
  afterEach(() => vi.useRealTimers());

  it('候选语言都有可用语法，别名保留原始标记', () => {
    const engine = new CherryEngine();
    const aliases = new Map([
      ['golang', 'go'],
      ['c++', 'cpp'],
      ['c#', 'csharp'],
    ]);
    for (const name of codePreviewLangSelectList) {
      expect(highlightCode('', name).language, name).toBe(aliases.get(name) ?? name);
    }
    for (const [label, grammar] of aliases) {
      const html = engine.makeHtml(['```' + label, 'int x = 1;', '```'].join('\n'));
      expect(html).toContain(`data-lang="${label}"`);
      expect(html).toContain(`class="language-${grammar}"`);
    }
  });

  it('优先使用自定义语法，替换注册表后重新识别别名', () => {
    const original = Prism.languages;
    try {
      Prism.languages = { ...original, 'c++': { custom: /alpha/ } };
      expect(highlightCode('alpha', 'c++').html).toContain('token custom');

      Prism.languages = { ...original, example: { custom: /beta/ } };
      expect(highlightCode('beta', 'example').html).toContain('token custom');
      expect(highlightCode('alpha', 'c++').language).toBe('cpp');
    } finally {
      Prism.languages = original;
    }
  });

  it.each([
    ['css', 'a:hover {}', 'pseudo-class'],
    ['javascript', 'console.log(1)', 'console'],
    ['javascript', 'html`<div/>`', 'tag'],
    ['php', '<?php $this->test();', 'this'],
    ['csharp', '/// <summary>Hello</summary>', 'doc-comment'],
    ['kotlin', 'fun main() {}', 'keyword'],
    ['elixir', 'defmodule Foo do', 'keyword'],
    ['haskell', 'module Foo where', 'keyword'],
  ])('%s 应生成 %s 对应的 %s 标记', (language, code, token) => {
    const { html, language: resolved } = highlightCode(code, language);
    expect(resolved).toBe(language);
    expect(html).not.toMatch(/<(?:pre|code)\b/);
    expect(html).toContain(`token ${token}`);
  });

  it.each([
    ['```', 'python', 'def example():'],
    ['~~~', 'shell', 'echo hello'],
  ])('流式输入 %s%s 时保持语言，闭合后清除光标', (fence, language, code) => {
    vi.useFakeTimers();
    const engine = new CherryEngine({
      engine: { global: { flowSessionContext: true, flowSessionCursor: '<i class="cursor"></i>' } },
    });
    const markdown = [fence + language, code, fence].join('\n');
    const expected = `class="language-${language}"`;
    expect(engine.makeHtml(markdown.slice(0, -fence.length))).toContain(expected);
    expect(engine.makeHtml(markdown.slice(0, -1))).toContain(expected);
    const html = engine.makeHtml(markdown, 'string', true);
    expect(html).toContain(expected);
    expect(html).not.toMatch(/CHERRY_?FLOW_?SESSION_?CURSOR/);
  });
});
