export type { CherryVisualRenderer, CherryVisualRenderContext, CherryVisualRendererResult } from '../types.js';

export interface CherryInlineMatch {
  from: number;
  to: number;
  type: string;
  text?: string;
  attrs?: Record<string, string>;
  source: string;
}
