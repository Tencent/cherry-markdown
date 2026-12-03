import type { CherryEngineLike } from '../types.js';

export interface CherryVisualRenderContext {
  container: HTMLElement;
  engine: CherryEngineLike;
  source: string;
  syntax: string;
  /** Aborted when this revision is replaced or its NodeView is destroyed. */
  signal?: AbortSignal;
  /** Report a recoverable render error; forwards to the editor's onError(error, 'render'). */
  onError?: (error: unknown) => void;
}

export type CherryDiagramRenderContext = CherryVisualRenderContext;

/**
 * Renderers should prefer mounting DOM into `container`. String results are
 * sanitized before insertion; return a cleanup callback when resources need
 * to be released.
 */
export type CherryVisualRendererResult = void | string | (() => void);
export type CherryVisualRenderer = (
  context: CherryVisualRenderContext,
) => CherryVisualRendererResult | Promise<CherryVisualRendererResult>;

export interface CherryInlineMatch {
  from: number;
  to: number;
  type: string;
  text?: string;
  attrs?: Record<string, string>;
  source: string;
}
