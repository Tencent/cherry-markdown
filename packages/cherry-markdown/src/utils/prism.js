import Prism from 'prismjs';

Prism.manual = true;
const { languages } = Prism;

// Prism registers its own aliases. Keep only extra spellings accepted by Cherry here.
const languageAliases = new Map([
  ['golang', 'go'],
  ['c++', 'cpp'],
  ['c#', 'csharp'],
]);

function resolveCodeLanguage(language) {
  const name = languageAliases.get(language) || language;
  const grammar = languages[name];
  return Object.prototype.hasOwnProperty.call(languages, name) && grammar && typeof grammar === 'object'
    ? name
    : undefined;
}

// Keep Prism's registry and helper methods out of the menu and renderer.
export const codeLanguages = Object.keys(languages)
  .concat(Array.from(languageAliases.keys()))
  .filter((name) => name !== 'markup-templating' && resolveCodeLanguage(name));

/**
 * Return only inline markup. Cherry owns the fence, line numbers and controls.
 * @param {string} source
 * @param {string} requested
 * @returns {{ language: string, html: string }}
 */
export function highlightCode(source, requested) {
  const language = resolveCodeLanguage(requested) || 'javascript';
  return { language, html: Prism.highlight(source, languages[language], language) };
}
