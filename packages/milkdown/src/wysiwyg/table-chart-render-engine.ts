export interface CherryTableChartDescriptor {
  type: string;
  options: Record<string, unknown>;
  table: {
    header: string[];
    rows: string[][];
    colLength: number;
    rowLength: number;
  };
}

/** A first-header draft is control data before its chart syntax is complete. */
export function isTableChartControlValue(value: string) {
  return value.trimStart().startsWith(':');
}

/**
 * Cherry table hook adapter used only while producing integration HTML.
 * The marker is owned by this package, so mounting never depends on Cherry's
 * private wrapper classes or DOM nesting.
 */
export class TableChartDescriptorEngine {
  isValid() {
    return true;
  }

  render(type: string, options: Record<string, unknown>, table: CherryTableChartDescriptor['table']) {
    const descriptor = encodeURIComponent(JSON.stringify({ type, options, table }));
    return `<div class="cherry-echarts-wrapper" data-cherry-milkdown-table-chart="${descriptor}"></div>`;
  }
}

/** Decode one HTML entity layer without mounting authored HTML. */
export function decodeTableText(value: string, ownerDocument = document) {
  if (!value.includes('&')) return value;
  const decoder = ownerDocument.createElement('textarea');
  decoder.innerHTML = value;
  return decoder.value;
}

/** Decode the Engine's HTML transport layer once, including data object keys. */
export function decodeTableChartDescriptor(value: string, ownerDocument = document): CherryTableChartDescriptor {
  return JSON.parse(value, (_key, item: unknown) => {
    if (typeof item === 'string') return decodeTableText(item, ownerDocument);
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(
        Object.entries(item)
          .map(([key, field]) => [decodeTableText(key, ownerDocument), field])
          .filter(([key]) => key !== '__proto__' && key !== 'constructor' && key !== 'prototype'),
      );
    }
    return item;
  }) as CherryTableChartDescriptor;
}

export function readTableChartDescriptor(element: HTMLElement): CherryTableChartDescriptor | undefined {
  const value = element.dataset.cherryMilkdownTableChart;
  if (!value) return undefined;
  try {
    return decodeTableChartDescriptor(decodeURIComponent(value), element.ownerDocument);
  } catch {
    return undefined;
  }
}

export function escapeTableCell(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/** JSON owns its backslashes; Markdown must preserve data separators and whitespace. */
export function escapeTableChartControl(value: string) {
  // A standard Markdown entity passes through the public Engine's complete
  // table pipeline. Backslash pipes are temporary table delimiters there and
  // are not restored inside chart parameters before the renderer callback.
  return value
    .replace(/&/g, '&amp;')
    .replace(/\|/g, '&#124;')
    .replace(/\u00a0/g, '&#160;')
    .replace(/ +$/g, (spaces) => '&#32;'.repeat(spaces.length))
    .replace(/\r?\n/g, ' ');
}

export function tableChartDescriptorSource(descriptor: CherryTableChartDescriptor) {
  const options = Object.keys(descriptor.options).length ? JSON.stringify(descriptor.options) : '';
  const header = [`:${descriptor.type}:${options}`, ...descriptor.table.header.slice(1)];
  const delimiter = header.map(() => '---');
  const row = (cells: string[]) => `| ${cells.map(escapeTableCell).join(' | ')} |`;
  const control = `| ${header.map((cell, index) => (index === 0 ? escapeTableChartControl(cell) : escapeTableCell(cell))).join(' | ')} |`;
  return [control, row(delimiter), ...descriptor.table.rows.map(row)].join('\n');
}
