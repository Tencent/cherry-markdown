import Prism from 'prismjs';

Prism.manual = true;

// Prism 会注册原生别名，这里只补充 Cherry 支持的其他写法。
const languageAliases = new Map([
  ['golang', 'go'],
  ['c++', 'cpp'],
  ['c#', 'csharp'],
]);

function hasGrammar(name) {
  const { languages } = Prism;
  return (
    Object.prototype.hasOwnProperty.call(languages, name) &&
    typeof languages[name] === 'object' &&
    languages[name] !== null
  );
}

function resolveCodeLanguage(language) {
  if (hasGrammar(language)) return language;
  const alias = languageAliases.get(language);
  return alias && hasGrammar(alias) ? alias : undefined;
}

// 菜单列出内置语言，渲染时还会查找用户后续注册的语法。
export const codeLanguages = Object.keys(Prism.languages)
  .concat(Array.from(languageAliases.keys()).filter((name) => !hasGrammar(name)))
  .filter((name) => name !== 'markup-templating' && resolveCodeLanguage(name));

export const highlightLanguage = (requested) => resolveCodeLanguage(requested) || 'javascript';

/**
 * 仅生成行内高亮片段，代码块外层标签、行号和交互由 CodeBlock 处理。
 * @param {string} source
 * @param {string} requested
 * @returns {{ language: string, html: string }}
 */
export function highlightCode(source, requested) {
  const language = highlightLanguage(requested);
  return { language, html: Prism.highlight(source, Prism.languages[language], language) };
}

// 与 Prism.highlight 使用相同的钩子，保留可编辑文本的原始位置。
export function tokenizeCode(source, language) {
  const name = highlightLanguage(language);
  const environment = { code: source, grammar: Prism.languages[name], language: name, tokens: [] };
  Prism.hooks.run('before-tokenize', environment);
  environment.tokens = Prism.tokenize(environment.code, environment.grammar);
  Prism.hooks.run('after-tokenize', environment);
  return environment.tokens;
}
