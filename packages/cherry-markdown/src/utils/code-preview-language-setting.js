import { codeLanguages } from './prism';

// 预览区域代码块可切换语言功能: https://github.com/Tencent/cherry-markdown/issues/433;

export const CODE_PREVIEWER_LANG_SELECT_CLASS_NAME = 'cherry-code-preview-lang-select';

/**
 * 生成preview区域的代码语言设置区域
 */
export const getCodePreviewLangSelectElement = (lang) => {
  // These fences switch renderers. Keep them in completion, but offer tex and plant-uml for code.
  const optionsElement = codePreviewLangSelectList
    .filter((name) => name !== 'latex' && name !== 'plantuml')
    .map((item) => {
      const selected = lang === item ? ' selected="selected"' : '';
      return `<option value="${item}"${selected}>${item}</option>`;
    });
  return `<select id="code-preview-lang-select" class="${CODE_PREVIEWER_LANG_SELECT_CLASS_NAME}">
      <option value="" selected disabled hidden>Choose here</option>
      ${optionsElement.join('')}
    </select>`;
};

// Only the order of frequently used languages is curated here.
const preferred =
  'javascript typescript html css shell python golang java c c++ c# php ruby swift kotlin scala rust dart elixir haskell lua perl r sql xml svg'.split(
    ' ',
  );

const names = codeLanguages.filter((name) => /^[a-z0-9+#-]+$/.test(name)).sort();
export const codePreviewLangSelectList = Array.from(
  new Set(preferred.filter((name) => names.includes(name)).concat(names)),
);
