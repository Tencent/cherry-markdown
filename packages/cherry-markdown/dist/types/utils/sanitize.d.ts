export function escapeHTMLEntitiesWithoutSemicolon(content: any): string;
export function isAutoLinkTag(tagMatch: any): boolean;
export function escapeHTMLSpecialChar(content: any, enableQuote: any): string;
/**
 * 属性上下文的最小转义：只转义会闭合属性或形成标签的字符，保留 `&` 及其字符实体语义。
 * 仅用于已确认处于属性值内的场景（如代码块语言名）；文本节点请使用 escapeHTMLSpecialChar。
 * @param {string} content 待转义的字符串
 * @returns {string}
 */
export function escapeHTMLAttribute(content: string): string;
/**
 * 在净化后的 html 上还原缓存内容，并按占位符所处的上下文决定是否转义。
 *
 * 缓存内容是完整 HTML 片段（含引号和尖括号），只有在文本节点中才能原样写回；
 * 落在标签（含属性值）或注释内部时必须按属性上下文转义，
 * 否则会闭合属性 / 结束标签，把后续文本提升为未经 DOMPurify 检查的活跃节点。
 * @param {string} html 已完成净化的 html
 * @param {RegExp} regex 占位符正则，必须带 g 标志
 * @param {(...match: string[]) => string} getContent 根据匹配项返回缓存内容
 * @returns {string}
 */
export function restoreByHtmlContext(html: string, regex: RegExp, getContent: (...match: string[]) => string): string;
export function unescapeHTMLSpecialChar(content: any): string;
export function escapeHTMLSpecialCharOnce(content: any, enableQuote: any): string;
export function convertHTMLNumberToName(html: any): any;
export function unescapeHTMLNumberEntities(html: any): any;
export function unescapeHTMLHexEntities(html: any): any;
export function isValidScheme(url: any): boolean;
/**
 * ref: https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/encodeURIComponent
 * RFC3986 encodeURIComponent
 * @param {string} str
 */
export function encodeURIComponentRFC3986(str: string): string;
/**
 * ref: https://stackoverflow.com/questions/9245333/should-encodeuri-ever-be-used
 * @param {string} str
 */
export function encodeURIOnce(str: string): string;
export const blockNames: string;
export const inlineNames: string;
export const inlineBlock: "br|img|hr";
export const whiteList: RegExp;
/**
 * 用于判断一段 html 片段中是否包含任意块级标签。
 */
export const CONTAIN_BLOCK_TEST_REG: RegExp;
