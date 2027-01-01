export default class Size extends SyntaxBase {
    toHtml(whole: any, m1: any, m2: any, m3: any): string;
    makeHtml(str: any): any;
    rule(): {
        reg: RegExp;
        begin: string;
        content: string;
        end: string;
    };
}
import SyntaxBase from '../SyntaxBase.js';
