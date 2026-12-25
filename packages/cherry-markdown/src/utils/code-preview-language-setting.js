import { codeLanguages } from './prism';

// 预览区域代码块可切换语言功能: https://github.com/Tencent/cherry-markdown/issues/433;

export const CODE_PREVIEWER_LANG_SELECT_CLASS_NAME = 'cherry-code-preview-lang-select';

/**
 * 生成preview区域的代码语言设置区域
 */
export const getCodePreviewLangSelectElement = (lang) => {
  const optionsElement = codePreviewLanguages.map((item) => {
    const selected = lang === item ? ' selected="selected"' : '';
    return `<option value="${item}"${selected}>${item}</option>`;
  });
  return `<select id="code-preview-lang-select" class="${CODE_PREVIEWER_LANG_SELECT_CLASS_NAME}">
      <option value="" selected disabled hidden>Choose here</option>
      ${optionsElement.join('')}
    </select>`;
};

export const codePreviewLangSelectList = codeLanguages.filter((name) => /^[a-z0-9+#-]+$/.test(name)).sort();
// latex 和 plantuml 会触发专用渲染，输入提示保留，代码菜单使用 tex 和 plant-uml。
export const codePreviewLanguages = codePreviewLangSelectList.filter((name) => name !== 'latex' && name !== 'plantuml');
