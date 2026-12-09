export { inlineRules } from './inline-rules.js';
export { imagePatterns } from './image-patterns.js';
export { isValidScheme, encodeURIOnce } from '../utils/sanitize.js';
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
