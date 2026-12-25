/** @typedef {{ type: 'begin' | 'end' | 'partial' | 'recover', index: number, end: number }} SvgTag */
/**
 * 扫描字符串中的 svg 起始/结束标签，支持嵌套
 * @param {string} str
 * @param {boolean} [recover] 是否恢复未闭合图形之后的正文
 * @param {{ unclosed?: boolean, raw?: number[] }} [frame] 本帧的光标状态和原始文本中要屏蔽的左尖括号位置
 * @returns {SvgTag[]}
 *   index：标签的起始位置；end：标签自身的结束位置（不含），-1 表示标签还没闭合
 */
export function scanSvgTags(str: string, recover?: boolean, frame?: {
    unclosed?: boolean;
    raw?: number[];
}): SvgTag[];
export type SvgTag = {
    type: "begin" | "end" | "partial" | "recover";
    index: number;
    end: number;
};
