export default class Table extends ParagraphBase {
    constructor({ externals, config, cherry }: {
        externals: any;
        config: any;
        cherry: any;
    });
    chartRenderEngine: any;
    selfClosing: any;
    $extendColumns(row: any, colCount: any): any;
    $parseChartOptions(cell: any): {
        type: any;
        options: any;
    };
    /**
     * 图表需要纯文本：还原行内公式和行内代码的源码、竖线，以及引擎转义过的 `$` 和 `~`
     * @param {string} text
     * @returns {string}
     */
    $getChartText(text: string): string;
    $parseProps(str: any): any;
    $parseColumnAlignRules(row: any): {
        textAlignRules: any;
        COLUMN_ALIGN_MAP: {
            L: string;
            R: string;
            C: string;
        };
    };
    $parseTable(lines: any, sentenceMakeFunc: any, dataLines: any, originalStr?: string): {
        html: string;
        sign: string;
    };
    /**
     * 如果table.head是空的，就不渲染<thead>了
     * @param {String} str
     * @returns {Boolean}
     */
    $testHeadEmpty(str: string): boolean;
    $renderTable(COLUMN_ALIGN_MAP: any, tableHeader: any, tableRows: any, dataLines: any): {
        html: string;
        sign: string;
    };
    makeHtml(str: any, sentenceMakeFunc: any): any;
    test(str: any, flavor: any): any;
    /**
     * TODO: fix type errors
     * @returns
     */
    rule(): any;
}
import ParagraphBase from '../ParagraphBase.js';
