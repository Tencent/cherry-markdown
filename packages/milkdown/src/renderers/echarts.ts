import { configurationObject, supportedKeys } from '../options.js';
import type { EChartsOption } from 'echarts';
import type { CherryVisualRenderContext, CherryVisualRenderer } from '../types.js';
import { parseTableChart } from '../wysiwyg/table-chart.js';
import { mountCherryChart, parseCodeBlockOption } from '../cherry/echarts.js';

export interface EChartsTransformContext {
  kind: 'codeblock' | 'table';
  /** Cherry chart type, or `codeblock` for ECharts fences. */
  type: string;
  /** Markdown table or the contents of the ECharts fence. */
  source: string;
}

export interface EChartsRendererOptions {
  /** Mutate the supplied copy or return a complete option. Called on full rebuilds. */
  transformOption?: (option: EChartsOption, context: EChartsTransformContext) => EChartsOption | void;
}

/** Create optional renderers sharing a preview-only ECharts option transform. */
export function createEChartsRenderers(options: EChartsRendererOptions = {}): {
  echarts: CherryVisualRenderer;
  tableChart: CherryVisualRenderer;
} {
  const config = configurationObject(options, 'echarts');
  supportedKeys(config, ['transformOption'], 'echarts');
  const { transformOption } = options;
  if (transformOption !== undefined && typeof transformOption !== 'function') {
    throw new TypeError('Invalid Milkdown configuration "echarts.transformOption": expected a synchronous function.');
  }

  async function render(
    kind: EChartsTransformContext['kind'],
    { container, source, signal, onError }: CherryVisualRenderContext,
  ) {
    const parsed = kind === 'table' ? parseTableChart(source) : undefined;
    if (kind === 'table' && !parsed) throw new TypeError('Invalid Cherry table-chart Markdown.');
    const library = await import('echarts');
    if (signal?.aborted) return;
    const type = parsed?.type ?? 'codeblock';
    return mountCherryChart(container, {
      echarts: library,
      type,
      options: parsed?.options ?? parseCodeBlockOption(library, source),
      table: parsed?.table,
      signal,
      onError,
      transformOption: transformOption && ((value) => transformOption(value, { kind, type, source })),
    });
  }

  return {
    echarts: (context) => render('codeblock', context),
    tableChart: (context) => render('table', context),
  };
}
