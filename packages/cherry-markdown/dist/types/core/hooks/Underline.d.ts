export default class Underline extends SyntaxBase {
    makeHtml(str: any): any;
    rule(): {
        reg: RegExp;
        begin: string;
        content: string;
        end: string;
    };
}
import SyntaxBase from '../SyntaxBase.js';
