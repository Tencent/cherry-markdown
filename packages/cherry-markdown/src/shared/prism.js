import Prism from 'prismjs';
Prism.manual = true;

export function resolveCodeLanguage(language) {
  return language &&
    Object.prototype.hasOwnProperty.call(Prism.languages, language) &&
    typeof Prism.languages[language] === 'object' &&
    Prism.languages[language] !== null
    ? language
    : 'javascript';
}

export function highlightCode(source, language) {
  const name = resolveCodeLanguage(language);
  return Prism.highlight(source, Prism.languages[name], name);
}

/**
 * Run the same token hooks used by Prism.highlight.
 * @param {string} source
 * @param {string} [language]
 * @returns {import('../../types/code-token.js').CodeToken[]}
 */
export function tokenizeCode(source, language) {
  const name = resolveCodeLanguage(language);
  const environment = { code: source, grammar: Prism.languages[name], language: name, tokens: [] };
  Prism.hooks.run('before-tokenize', environment);
  environment.tokens = Prism.tokenize(environment.code, environment.grammar);
  Prism.hooks.run('after-tokenize', environment);
  return environment.tokens;
}
