/**
 * svg语法
 */
export default class Svg extends ParagraphBase {
    constructor();
    urlIndependent: boolean;
    /**
     * 把一个完整的最外层 svg 放进缓存
     * @param {string} str markdown 源码
     * @param {number} beginIndex svg 起始标签的位置
     * @param {number} endIndex svg 结束标签之后的位置
     * @param {number} cursor 上一个 svg 消费到的位置
     * @returns {{ start: number, text: string }} start：本次替换片段的起始位置；text：替换后的内容
     */
    $cacheSvg(str: string, beginIndex: number, endIndex: number, cursor: number): {
        start: number;
        text: string;
    };
    beforeMakeHtml(str: any): any;
    rule(): {
        begin: string;
        end: string;
        content: string;
    };
}
import ParagraphBase from '../ParagraphBase.js';
