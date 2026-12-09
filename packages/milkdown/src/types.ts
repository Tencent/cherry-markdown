export type CherryMilkdownErrorPhase = 'create' | 'parse' | 'render';

export interface CherryEngineLike {
  /** Optional cleanup supplied by a custom renderer; not required of CherryEngine. */
  destroyRenderedContent?(container: Element): void;
  makeHtml(markdown: string): string;
}

export interface CherryMilkdownChange {
  markdown: string;
}

export interface CherryMilkdownMathliveOptions {
  macros?: Record<string, string>;
  virtualKeyboardMode?: 'auto' | 'manual' | 'onfocus' | 'off';
}

export interface CherryMilkdownFileUploadContext {
  /** Aborted when an in-flight upload is replaced, cancelled, or its editor is destroyed. */
  readonly signal: AbortSignal;
}

/** Upload ownership stays with the application; resolve the image URL once. */
export type CherryMilkdownFileUpload = (file: File, context: CherryMilkdownFileUploadContext) => Promise<string>;

export type CherryMilkdownTheme = 'default' | 'dark' | 'abyss' | 'green' | 'red' | 'gray' | 'violet' | 'blue';

/**
 * Rendering hooks supported by the built-in Engine adapter.
 * Advanced Cherry configuration belongs on an explicitly supplied engine.
 */
export interface CherryMilkdownEngineOptions {
  /** Milkdown's supported rendering contract, independent of generated Cherry declarations. */
  callback?: {
    urlProcessor?: (
      url: string,
      srcType: 'image' | 'audio' | 'video' | 'autolink' | 'link',
      callback?: (url: string) => void,
    ) => string;
    beforeImageMounted?: (srcProp: string, src: string) => { srcProp: string; src: string };
  };
}

export interface CherryMilkdownOptions {
  /** Container for the editor’s owned Shadow DOM host. */
  root: string | HTMLElement;
  /** Initial Markdown. Defaults to an empty string. */
  value?: string;
  /** Custom Cherry renderer. Defaults to the built-in Engine; excludes engineOptions. */
  engine?: CherryEngineLike;
  /** Default Engine rendering hooks. Defaults to Cherry behavior; excludes engine. */
  engineOptions?: CherryMilkdownEngineOptions;
  /** Selection formatting controls. Defaults to true; hidden in readonly mode. */
  bubble?: boolean;
  /** Disable user editing. Defaults to false; API writes still work. */
  readonly?: boolean;
  /** Theme for content and controls. Defaults to 'default'. */
  theme?: CherryMilkdownTheme;
  /** Non-negative finite milliseconds. Defaults to 30; notifications and preview scheduling. */
  debounce?: number;
  /** Formula options. Defaults to MathLive behavior; requires the optional mathlive peer. */
  mathlive?: CherryMilkdownMathliveOptions;
  /** Image uploader. Defaults to no upload handler; URL editing remains available. */
  fileUpload?: CherryMilkdownFileUpload;
  /**
   * Defaults to no custom renderers; Mermaid has a built-in lazy renderer.
   * Visual renderers keyed by fenced-code language. A configured language is
   * automatically exposed as a live source block; `tableChart` is reserved
   * for Cherry table-chart previews.
   */
  renderers?: Record<string, CherryVisualRenderer>;
  /** Optional debounced Markdown notification. Defaults to no callback. */
  onChange?: (result: CherryMilkdownChange) => void;
  /** Optional create/parse/render error callback. Defaults to no callback. */
  onError?: (error: unknown, phase: CherryMilkdownErrorPhase) => void;
}

export interface CherryMilkdownInstance {
  getMarkdown(): string;
  /**
   * Full replacement outside IME. During IME, rebase the latest non-conflicting
   * write after commit; overlaps preserve local input and report onError('parse').
   */
  setMarkdown(markdown: string, options?: { emit?: boolean }): void;
  setTheme(theme: CherryMilkdownTheme): void;
  focus(): void;
  destroy(): Promise<void>;
}

/** One renderer revision owns its container, cancellation and error reporting. */
export interface CherryVisualRenderContext {
  readonly container: HTMLElement;
  readonly source: string;
  readonly syntax: string;
  readonly signal: AbortSignal;
  readonly onError: (error: unknown) => void;
}

export type CherryVisualRendererResult = void | string | (() => void);
export type CherryVisualRenderer = (
  context: CherryVisualRenderContext,
) => CherryVisualRendererResult | Promise<CherryVisualRendererResult>;
