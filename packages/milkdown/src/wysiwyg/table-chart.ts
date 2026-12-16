import { sourceMarker } from '../source-marker.js';
import CherryEngine from '../cherry/engine.js';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import {
  TableChartDescriptorEngine,
  decodeTableChartDescriptor,
  type CherryTableChartDescriptor,
  escapeTableChartControl,
  isTableChartControlValue,
} from './table-chart-render-engine.js';

export type ParsedTableChart = CherryTableChartDescriptor;

/** Only a plain first-header value can own chart parameters. */
export function tableChartControlText(cell: ProseNode) {
  const paragraph = cell.childCount === 1 ? cell.firstChild : null;
  if (!paragraph || !isTableChartControlValue(paragraph.textContent)) return undefined;
  let plain = true;
  paragraph.forEach((child) => {
    plain &&= child.isText && !child.marks.length;
  });
  return plain ? paragraph.textContent : undefined;
}

/**
 * One public Engine boundary for Cherry's table grammar, options and cells.
 * Capture the chartRenderEngine contract directly; no presentation DOM is read.
 */
export function createTableChartParser() {
  const cache = new Map<string, string | undefined>();
  return (source: string): ParsedTableChart | undefined => {
    let serialized = cache.get(source);
    if (cache.has(source)) {
      cache.delete(source);
      cache.set(source, serialized);
    } else {
      // A short-lived engine bounds Cherry's own rendering caches as well as
      // this adapter's cache. No editor, Previewer or chart library is created.
      const transport = sourceMarker();
      class CaptureTableChart extends TableChartDescriptorEngine {
        override render(type: string, options: Record<string, unknown>, table: CherryTableChartDescriptor['table']) {
          return super
            .render(type, options, table)
            .replace(
              'data-cherry-milkdown-table-chart=',
              `data-cherry-milkdown-chart-parse="${transport}" data-cherry-milkdown-table-chart=`,
            );
        }
      }
      const engine = new CherryEngine({
        // Parameters are data; inline math must not consume dollar signs in
        // JSON. The actual editor renderer keeps its normal math configuration.
        engine: {
          syntax: { inlineMath: false, table: { enableChart: true, chartRenderEngine: CaptureTableChart } },
        },
      });
      // Read our transport only after makeHtml completes: the Engine owns
      // reserved-character restoration and must finish before parameters escape.
      const html = engine.makeHtml(source);
      const descriptors = [
        ...html.matchAll(
          new RegExp(`data-cherry-milkdown-chart-parse="${transport}" data-cherry-milkdown-table-chart="([^"]*)"`, 'g'),
        ),
      ];
      serialized =
        descriptors.length === 1
          ? JSON.stringify(decodeTableChartDescriptor(decodeURIComponent(descriptors[0]![1]!)))
          : undefined;
      // Bound both entry count and per-entry string sizes, including negative results.
      if (source.length <= 32_768 && (serialized?.length ?? 0) <= 32_768) {
        cache.set(source, serialized);
        if (cache.size > 32) cache.delete(cache.keys().next().value!);
      }
    }
    // Renderers can mutate chart data. Never expose a cached object by reference.
    return serialized ? (JSON.parse(serialized) as ParsedTableChart) : undefined;
  };
}

export const parseTableChart = createTableChartParser();
const parseChartCell = createTableChartParser();

export function tableChartType(source: string) {
  return parseTableChart(source)?.type ?? '';
}

/** Header-only recognition stays independent of body edits and uses Cherry grammar. */
export function tableChartCellType(cell: string) {
  const value = cell.trim();
  if (!value.startsWith(':')) return '';
  const escaped = escapeTableChartControl(value);
  return parseChartCell(`| ${escaped} | Value |\n| --- | --- |\n| Row | 1 |`)?.type ?? '';
}
