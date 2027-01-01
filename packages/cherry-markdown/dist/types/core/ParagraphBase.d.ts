export const PARAGRAPH_HOOK: "Cherry$$PARAGRAPH_HOOK";
export default class ParagraphBase extends SyntaxBase {
    static IN_PARAGRAPH_CACHE_KEY_PREFIX: string;
    static IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX: string;
    /**
     * 每个 Engine 实例构造前调用：把共享的段落缓存计数器归零，
     * 使同一套内建 hook 在不同实例中获得一致的 `~~C{n}` 占位符编号，
     * 保证跨实例渲染输出（data-sign 等）一致。
     */
    static resetCacheCounter(): void;
    static allocateCacheKey(): string;
    static Cherry$$PARAGRAPH_HOOK: boolean;
    constructor({ needCache, defaultCache }?: {
        needCache: boolean;
        defaultCache?: {};
    });
    needCache: boolean;
    sign: string;
    cache: LRUCache;
    cacheKey: string;
    cacheData: {};
    cacheDataMap: any[];
    /**
     * 缓存数据，并返回缓存数据，当缓存大于maxKeys时，会删除removeKeys个缓存
     * @param {string} key 缓存的key
     * @param {function} getValueByKey 用于获取缓存数据的回调函数
     * @param {number} maxKeys 最大缓存数
     * @param {number} removeKeys 每次删除的缓存数
     * @param {boolean} focusUpdate 是否更新缓存
     * @returns {any}
     */
    cacheAndGetData(key: string, getValueByKey: Function, maxKeys: number, removeKeys: number, focusUpdate?: boolean): any;
    /**
     * 清空所有缓存
     */
    clearCache(): void;
    initBrReg(classicBr?: boolean): void;
    classicBr: boolean;
    removeBrAfterBlock: RegExp;
    removeBrBeforeBlock: RegExp;
    removeNewlinesBetweenTags: RegExp;
    /**
     * 处理经典换行问题
     * @param {string} str markdown源码
     * @returns markdown源码
     */
    $cleanParagraph(str: string): string;
    /**
     * remove all newlines in html text
     *
     * @param {string} textContainsHtml
     */
    joinRawHtml(textContainsHtml: string): string;
    toHtml(str: any, sentenceMakeFunc: any): any;
    beforeMakeHtml(str: any, sentenceMakeFunc?: (md: any) => {
        sign: string;
        html: any;
    }): any;
    makeHtml(str: any, sentenceMakeFunc?: (md: any) => {
        sign: string;
        html: any;
    }): any;
    afterMakeHtml(str: any, sentenceMakeFunc?: (md: any) => {
        sign: string;
        html: any;
    }): any;
    isContainsCache(str: any, fullMatch: any): boolean;
    /**
     *
     * @param {string} html
     * @return
     */
    $splitHtmlByCache(html: string): {
        caches: RegExpMatchArray;
        contents: string[];
    };
    makeExcludingCached(content: any, processor: any): string;
    /**
     * 获取非捕获匹配丢掉的换行，适用于能被【嵌套】的段落语法
     *
     * @param {string} cache 需要返回的cache
     * @param {string} md 原始的md字符串
     * @param {boolean} alwaysAlone 是否能被【嵌套】，true：不能被嵌套，如标题、注释等；false：能被嵌套，如代码块、有序列表等
     * @return {string} str
     */
    getCacheWithSpace(cache: string, md: string, alwaysAlone?: boolean): string;
    /**
     * 获取行号，只负责向上计算\n
     * 会计算cache的行号
     *
     * @param {string} md md内容
     * @param {string} preSpace 前置换行
     * @return {number} 行数
     */
    getLineCount(md: string, preSpace?: string): number;
    /**
     *
     * @param {string} str 渲染后的内容
     * @param {string} sign 签名
     * @param {number} lineCount md原文的行数
     * @return {string} cacheKey ~~C0I0_L1$
     */
    pushCache(str: string, sign?: string, lineCount?: number): string;
    /** @private */
    private $keepPlaceholder;
    popCache(sign: any): any;
    testHasCache(sign: any): any;
    resetCache(): void;
    /**
     * 本 hook 的缓存还原点是否位于 DOMPurify 之后。
     *
     * `$fireHookAction` 对 `afterMakeHtml` 使用 `reduceRight`（见 Engine.js），
     * 因此排在 `htmlBlock` 之前的 hook 会在 DOMPurify 之后还原缓存，
     * 排在之后的 hook 则在 DOMPurify 之前还原，其结果仍会被净化。
     *
     * 顺序按运行时 `this.$engine.hooks.paragraph` 判定而非写死，
     * 以覆盖自定义 hook 通过 before / after 插入到 htmlBlock 两侧的情况。
     * @returns {boolean}
     */
    $restoresAfterSanitize(): boolean;
    restoreCache(html: any): any;
    /**
     *
     * @param {string} wholeMatch whole match
     */
    checkCache(wholeMatch: string, sentenceMakeFunc: any, lineCount?: number): any;
    signWithCache(html: any): boolean;
}
import SyntaxBase from './SyntaxBase.js';
import LRUCache from '../utils/LRUCache.js';
