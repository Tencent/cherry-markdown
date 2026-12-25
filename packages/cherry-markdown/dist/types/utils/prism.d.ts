/**
 * 仅生成行内高亮片段，代码块外层标签、行号和交互由 CodeBlock 处理。
 * @param {string} source
 * @param {string} requested
 * @returns {{ language: string, html: string }}
 */
export function highlightCode(source: string, requested: string): {
    language: string;
    html: string;
};
export const codeLanguages: string[];
