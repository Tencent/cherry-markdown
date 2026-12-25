// 仅供工作区构建 Milkdown 私有运行时，Cherry 的发布入口不引用本文件。
import { Prism, resolveCodeLanguage } from '../utils/prism.js';
export { resolveCodeLanguage };
export { default } from '../index.engine.core.js';
export { codePreviewLanguages } from '../utils/code-preview-language-setting.js';
export { inlineRules } from './inline-rules.js';
export { imagePatterns } from './image-patterns.js';
export { isValidScheme } from '../utils/sanitize.js';
export { copyToClip } from '../utils/copy.js';
export { default as chartLocale } from '../locales/zh_CN.js';
import image from '../utils/image.js';

/** Read logical image controls without exposing the internal helper object. */
export function imageLayoutState(source) {
  const { extendClasses } = image.processExtendStyleInAlt(source);
  return {
    alignment: image.$getAlignment(source),
    border: extendClasses.includes('cherry-img-deco-border'),
    shadow: extendClasses.includes('cherry-img-deco-shadow'),
    radius: extendClasses.includes('cherry-img-deco-radius'),
  };
}

// 与 Prism.highlight 使用相同的钩子，保留可编辑文本的原始位置。
export function tokenizeCode(source, language) {
  const name = resolveCodeLanguage(language) || 'javascript';
  const environment = { code: source, grammar: Prism.languages[name], language: name, tokens: [] };
  Prism.hooks.run('before-tokenize', environment);
  environment.tokens = Prism.tokenize(environment.code, environment.grammar);
  Prism.hooks.run('after-tokenize', environment);
  return environment.tokens;
}
