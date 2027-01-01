export default class BackgroundColor extends SyntaxBase {
    toHtml(whole: any, leadingChar: any, m1: any, m2: any): string;
    makeHtml(str: any): any;
    rule(): {
        reg: RegExp;
        begin: string;
        content: string;
        end: string;
    };
}
import SyntaxBase from '../SyntaxBase.js';
