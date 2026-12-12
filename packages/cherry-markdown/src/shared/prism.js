import Prism from 'prismjs';
Prism.manual = true;

export function resolveCodeLanguage(language) {
  return language && Prism.languages[language] ? language : 'javascript';
}

export function highlightCode(source, language) {
  const name = resolveCodeLanguage(language);
  return Prism.highlight(source, Prism.languages[name], name);
}

/** Run the same public token hooks used by Prism.highlight, without owning DOM. */
export function tokenizeCode(source, language) {
  const name = resolveCodeLanguage(language);
  const environment = { code: source, grammar: Prism.languages[name], language: name, tokens: [] };
  Prism.hooks.run('before-tokenize', environment);
  environment.tokens = Prism.tokenize(environment.code, environment.grammar);
  Prism.hooks.run('after-tokenize', environment);
  return environment.tokens;
}
