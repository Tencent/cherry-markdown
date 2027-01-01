import { $ctx } from '@milkdown/kit/utils';
import { OPTION_DEFAULTS } from '../option-contract.js';
import type {
  CherryEngineLike,
  CherryMilkdownErrorPhase,
  CherryMilkdownFileUpload,
  CherryMilkdownMathliveOptions,
} from '../types.js';
import type { CherryVisualRenderer } from './types.js';

export interface CherryWysiwygConfig {
  engine: CherryEngineLike;
  /** Engine configured to emit package-owned mount markers inside native layouts. */
  nativeEngine?: CherryEngineLike;
  readonly: boolean;
  bubble: boolean;
  debounce: number;
  mathlive?: CherryMilkdownMathliveOptions;
  fileUpload?: CherryMilkdownFileUpload;
  renderers?: Record<string, CherryVisualRenderer>;
  onError?: (error: unknown, phase: CherryMilkdownErrorPhase) => void;
}

const fallbackConfig: CherryWysiwygConfig = {
  engine: { makeHtml: (markdown) => markdown },
  readonly: OPTION_DEFAULTS.readonly,
  bubble: OPTION_DEFAULTS.bubble,
  debounce: OPTION_DEFAULTS.debounce,
};

export const cherryWysiwygConfigCtx = $ctx<CherryWysiwygConfig, 'cherryWysiwygConfig'>(
  fallbackConfig,
  'cherryWysiwygConfig',
);
