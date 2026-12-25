export default class CodeBlock extends ParagraphBase {
    static inlineCodeCache: {};
    constructor({ externals, config, cherry }: {
        externals: any;
        config: any;
        cherry: any;
    });
    customLang: any[];
    customParser: {};
    lineNumber: any;
    copyCode: any;
    expandCode: any;
    editCode: any;
    changeLang: any;
    selfClosing: any;
    mermaid: any;
    indentedCodeBlock: any;
    INLINE_CODE_REGEX: RegExp;
    customHighlighter: any;
    $cherry: any;
    needCleanFlowCursor: any;
    showInlineColor: any;
    afterMakeHtml(html: any): any;
    $codeReplace($codeSrc: any, $lang: any, sign: any, lines: any): any;
    parseCustomLanguage(lang: any, codeSrc: any, props: any): string | false;
    /**
     * 构建带有源码/预览切换工具栏的 mermaid 容器
     * @param {object} attrs 容器属性 { tag, escapedLang, props, sizeStyle, alignClass }
     * @param {string} previewHtml 预览区的 HTML 内容
     * @param {string} sourceCodeHtml 源码区的 HTML 内容（已预先生成）
     * @returns {string} 带工具栏的完整 HTML
     */
    $buildMermaidSourceToolbarContainer(attrs: object, previewHtml: string, sourceCodeHtml: string): string;
    fillTag(lines: any): any;
    renderLineNumber(code: any): any;
    /**
     * 判断内置转换语法是否被覆盖
     * @param {string} lang
     */
    isInternalCustomLangCovered(lang: string): boolean;
    /**
     * 用实际源码计算行数，用渲染内容和行数生成签名。
     * 补全的结束围栏没有源码行，不能让后续块的同步滚动和高亮多偏移一行。
     */
    computeLines(match: any, leadingContent: any, source?: any): {
        sign: string;
        lines: number;
    };
    /**
     * 从代码块语言行中解析尺寸和对齐信息
     * 支持语法: ```mermaid #300px #200px #center
     * @param {string} lang 语言行文本
     * @returns {{ lang: string, sizeAttrs: string, alignClass: string }} 解析后的语言名、尺寸样式和对齐class
     */
    parseMermaidSize(lang: string): {
        lang: string;
        sizeAttrs: string;
        alignClass: string;
    };
    /**
     * 补齐用codeBlock承载的mermaid
     * @param {string} $code
     * @param {string} $lang
     */
    appendMermaid($code: string, $lang: string): string[];
    /**
     * 包裹代码块，解决单行代码超出长度
     * @param {string} $code
     * @param {string} lang
     */
    wrapCode($code: string, lang: string): string;
    /**
     * 使用渲染引擎处理代码块
     * @param {string} $code
     * @param {string} $lang
     * @param {string} sign
     * @param {number} lines
     */
    renderCodeBlock($code: string, $lang: string, sign: string, lines: number): string;
    customWrapperRender(lang: any, code: any, html: any): any;
    /**
     * 生成缩进代码块（没有行号、没有代码高亮）
     */
    $getIndentCodeBlock(str: any): any;
    /**
     * 预处理缩进代码块，将缩进代码块里的高亮代码块和行内代码进行占位处理
     * 占位符不能出现连续 3 个 `~`，否则会被识别成波浪线围栏
     */
    $replaceCodeInIndent(str: any): any;
    /**
     * 恢复预处理的内容
     */
    $recoverCodeInIndent(str: any): any;
    $dealUnclosingCode(str: any, openFence?: {
        start: number;
        unit: string;
        count: number;
        blockQuote: string;
        indent: string;
        infoFrom: number;
        lang: string;
        depth: any;
        bodyFrom: number;
    }): any;
    $renderFence(match: any, leadingContent: any, leadingContentBlockQuote: any, lang: any, code: any, source: any): string;
    beforeMakeHtml(source: any, sentenceMakeFunc: any, markdownParams: any): string;
    /**
     * 格式化语言，如果配置了自定义语言“all”，则无脑替换成“all”
     * @param {string} lang 语言
     * @returns {string} 格式化后的语言
     */
    formatLang(lang: string): string;
    makeInlineCode(str: any, needAutoClose?: boolean): any;
    makeHtml(str: any): any;
    rule(): {
        reg: RegExp;
        begin: string;
        content: string;
        end: string;
    };
}
import ParagraphBase from '../ParagraphBase.js';
