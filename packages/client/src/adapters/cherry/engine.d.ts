declare module '@cherry/index.engine.core' {
  export default class CherryEngine {
    constructor(options: import('cherry-markdown/types/cherry').CherryOptions);
    makeHtml(markdown: string): string;
  }
}
