import type { CherryLikePreviewer } from '@/services/export/shared';

import type { EditorMode } from '@/store';

interface CherryEditorStats {
  characters?: number;
  words?: number;
  lines?: number;
}

export interface CherryEditorInstance {
  wrapperDom?: HTMLElement;
  editor?: {
    wordCount?: (mode: number) => CherryEditorStats | undefined;
    refresh?: () => void;
    focus(): void;
    getCursor(): { line: number; ch: number };
    setCursor(line: number, ch: number): void;
  };
  previewer: CherryLikePreviewer & {
    isMobilePreview: boolean;
    removeScroll(): void;
    changePreviewToMobile(mobile: boolean): void;
    bindScroll(): void;
    scrollToTop(offset: number, behavior?: ScrollBehavior | 'instant'): void;
  };
  toolbar: {
    toolbarHandlers: {
      [key: string]: unknown;
    };
  };
  status?: {
    toolbar?: string;
    previewer?: string;
    editor?: string;
  };
  options?: {
    locale?: string;
    editor?: { codemirror?: { placeholder?: string } };
    themeSettings?: { themeList?: Array<{ className: string; label: string }> };
  };
  toc?: false | { destroy(): void };
  getCodeMirror(): import('@codemirror/view').EditorView;
  toggleToc(mode: 'full' | 'pure'): void;
  getCodeWrap(): string;
  setCodeWrap(mode: 'wrap' | 'nowrap'): void;
  setCodeBlockTheme(theme: string): void;
  getMarkdown(): string;
  setMarkdown(markdown: string): void;
  switchModel(mode: EditorMode, needSyncToolbar?: boolean): void;
  setTheme(theme: string): void;
  setLocale?(locale: string): boolean;
  /**
   * 清空底层 CodeMirror 的 undo/redo 历史栈。
   * 在客户端切换文件后调用，避免撤销回到上一个文件的内容。
   */
  clearUndoRedo?(): void;
  destroy(): void;
  on(event: 'changeMainTheme', handler: (theme: string) => void): void;
  on(
    event:
      'afterChange' | 'toolbarShow' | 'toolbarHide' | 'editorOpen' | 'editorClose' | 'previewerOpen' | 'previewerClose',
    handler: () => void,
  ): void;
  off(event: 'afterChange', handler: () => void): void;
}

export type WriteTarget = 'insert' | 'selection' | 'document' | 'start' | 'end';
export interface EditorAdapter {
  markInsertion?(visible: boolean): void;
  decorate?(marks?: import('./decorations').ReviewMarks): void;
  completionPoint?(
    context: number,
    code: boolean,
  ):
    | {
        prefix: string;
        position: number;
        doc: object;
        suggest: (text: string) => () => void;
        insert: (text: string) => void;
      }
    | undefined;
  selectExcerpt?(markdown: string, from: number, to: number): boolean;
  captureRange?(): {
    selection: string;
    propose: (text: string) => { before: string; after: string };
    apply: (target: WriteTarget, text: string) => void;
  };
  focus(): void;
  rememberCursor?(): (() => void) | undefined;
  mount(content: string): void | Promise<void>;
  destroy(): void | Promise<void>;
  getMarkdown(): string;
  setMarkdown(content: string, resetHistory?: boolean): void;
  scrollPreviewToTop(): void;
}
