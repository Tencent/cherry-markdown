export default class Engine {
    /**
     *
     * @param {Partial<import('./Cherry').CherryOptions>} markdownParams 初始化Cherry时传入的选项
     * @param {import('./Cherry').default} cherry Cherry实例
     */
    constructor(markdownParams: Partial<import("./Cherry.js").CherryOptions>, cherry: import("./Cherry.js").default);
    $cherry: import("./Cherry.js").default;
    hookCenter: HookCenter;
    hooks: Record<import("../../types/syntax.js").HookType, SyntaxBase[]>;
    asyncRenderHandler: AsyncRenderHandler;
    hashCache: LRUCache;
    hashStrMap: LRUCache;
    /** @type {Map<string, string> | undefined} */
    paragraphPlaceholders: Map<string, string> | undefined;
    cachedBigData: {};
    urlProcessorMap: {};
    urlDependencyVersion: number;
    markdownParams: Partial<Partial<import("../../types/cherry.js").CherryOptionsBase<import("../../types/cherry.js").CherryCustomOptions>>>;
    currentStrMd5: any[];
    globalConfig: {
        classicBr?: boolean;
        urlProcessor?: (url: string, srcType: "image" | "audio" | "video" | "autolink" | "link", callback?: any) => string;
        htmlWhiteList?: string;
        htmlBlackList?: string;
        htmlAttrWhiteList?: string;
        flowSessionContext?: boolean;
        flowSessionCursor?: string;
    };
    htmlWhiteListAppend: string;
    htmlBlackList: string;
    /**
     * 重新生成html
     * 这是为urlProcessor支持异步回调函数而实现的重新生成html的方法
     * 合并连续回调，等待 1s 后刷新行内缓存及可能依赖 URL 的段落缓存。
     */
    reMakeHtml(): void;
    timer: number;
    urlProcessor(url: any, srcType: any): any;
    initMath(opts: any): void;
    $configInit(params: any): void;
    $prepareMakeHtml(md: any): void;
    $completeMakeHtml(md: any): void;
    $beforeMakeHtml(str: any): any;
    svgFrame: {
        tags: import("./utils/svgTag.js").SvgTag[];
        source: string;
        unclosed: boolean;
    };
    dealAfterMakeHtml(str: any): any;
    $encodeReservedKeywords(str: any): any;
    $decodeReservedKeywords(str: any): any;
    $afterMakeHtml(str: any): any;
    $dealSentenceByCache(md: any): {
        sign: string;
        html: any;
    };
    $dealSentence(md: any): any;
    $fireHookAction(md: any, type: any, action: any, actionArgs: any): any;
    /**
     * @deprecated 已废弃，推荐使用 .hash()
     */
    md5(str: any): string;
    /**
     * @deprecated 历史 API：原本基于 CryptoJS.SHA256 输出 64 位 hex。现已替换为
     * 轻量非加密 hash（xxHash32 双通道，输出 16 位 hex），仅用于缓存键、
     * 内部链接占位等场景。如有真实加密签名需求，请勿使用此方法。
     */
    sha256(str: any): string;
    hashHex(str: any): string;
    /**
     * 计算哈希值（非加密，用于缓存键）
     * @param {String} str 被计算的字符串
     * @returns {String} 哈希值（16 位小写 hex）
     */
    hash(str: string): string;
    $checkCache(str: any, func: any): {
        sign: string;
        html: any;
    };
    $dealParagraph(md: any): any;
    $cacheBigData(md: any): any;
    /**
     * 还原缓存的大文本。
     * 注意：本方法在 DOMPurify（HtmlBlock.afterMakeHtml）之后执行，与 CodeBlock.restoreCache、
     * UrlCache.restoreAll、LinkFormatter.afterMakeHtml 同属「净化后写回点」。
     * 写入这里的内容必须先按上下文转义，否则会绕过净化直接进入最终 HTML。
     * @param {string} md
     */
    $deCacheBigData(md: string): string;
    /**
     * 是否正在流式输入 <svg> 标签的内容（存在尚未闭合的 <svg 起始标签），支持嵌套 svg
     * @param {string} md 内容
     * @returns {boolean}
     */
    $isUnclosedSvgTag(md: string): boolean;
    /**
     * 流式输出场景时，在最后增加一个光标占位
     * @param {string} md 内容
     * @returns {string}
     */
    $setFlowSessionCursorCache(md: string, forceNoCursor?: boolean): string;
    /**
     * 流式输出场景时，把最后的光标占位替换为配置的dom元素，并在一段时间后删除该元素
     * @param {string} md 内容
     * @param {boolean} forceNoCursor 是否强制不添加光标占位
     * @returns {string}
     */
    $clearFlowSessionCursorCache(md: string, forceNoCursor?: boolean): string;
    clearCursorTimer: number;
    /**
     * @param {string} md md字符串
     * @param {'string'|'object'} returnType 返回格式，string：返回html字符串，object：返回结构化数据
     * @param {boolean} forceNoCursor 是否强制不添加光标占位
     * @returns {string|object} 获取html
     */
    makeHtml(md: string, returnType?: "string" | "object", forceNoCursor?: boolean): string | object;
    /** @private */
    private $renderDocument;
    makeHtmlForMe(md: any, name: any): any;
    makeHtmlForBlockquote(md: any): any;
    makeHtmlForFootnote(md: any): any;
    mounted(): void;
    /**
     * @param {string} html html字符串
     * @param {'simple' | 'preview'} [mode] 预览编辑时还原 Cherry 渲染的行内格式
     * @returns {string} 获取markdown
     */
    makeMarkdown(html: string, mode?: "simple" | "preview"): string;
    /**
     * 清理engine的缓存
     */
    clearCache(): void;
    $clearRenderCache(reason: any): void;
}
import HookCenter from './core/HookCenter.js';
import SyntaxBase from './core/SyntaxBase.js';
import AsyncRenderHandler from './utils/async-render-handler.js';
import LRUCache from './utils/LRUCache.js';
