/** Types for Cherry's generated runtime entries used by this package. */
declare module '#engine' {
  const CherryEngine: new (options: object) => {
    makeHtml(markdown: string): string;
  };

  export interface InlineRule {
    readonly begin: string;
    readonly content: string;
    readonly end: string;
  }
  export const inlineRules: Readonly<
    Record<'Color' | 'BackgroundColor' | 'Size' | 'Sub' | 'Sup' | 'Ruby' | 'Underline' | 'HighLight', InlineRule>
  >;
  export const imagePatterns: Readonly<{ size: RegExp; decoration: RegExp; alignment: RegExp }>;
  export const image: {
    editableAlt(raw: string, inlineCode?: boolean): string;
    imageChanges(
      alt: string,
      kind: 'size' | 'alignment' | 'decoration',
      value: string,
      longName?: string,
      separator?: string,
    ): { from: number; to: number; insert: string }[];
    processExtendAttributesInAlt(alt: string): string;
    processExtendStyleInAlt(alt: string): { extendStyles: string; extendClasses: string };
    $getAlignment(alt: string): string;
  };
  export function isValidScheme(url: string): boolean;
  export function copyToClip(text?: string, html?: string): Promise<void>;
  export const chartLocale: Readonly<{
    mapChartLoading: string;
    mapChartError: string;
    mapChartRetry: string;
    chartRenderError: string;
    [key: string]: unknown;
  }>;
  export function highlightLanguage(language: string): string;
  export const codePreviewLanguages: readonly string[];
  export type CodeToken = string | { type: string; alias?: string | string[]; content: CodeToken | CodeToken[] };
  export function tokenizeCode(source: string, language?: string): CodeToken[];
  export default CherryEngine;
}

declare module 'cherry-markdown/dist/addons/advance/cherry-table-echarts-plugin.esm.js' {
  interface TableChartData {
    header: string[];
    rows: string[][];
    colLength: number;
    rowLength: number;
  }

  const EChartsTableEngine: new (options: Record<string, unknown>) => {
    $buildEchartsThemeFromCss(container: HTMLElement): void;
    $generateChartOptions(
      type: string,
      table: TableChartData,
      options: Record<string, unknown>,
    ): Record<string, unknown>;
    createChart(container: HTMLElement, options: Record<string, unknown>, type: string): { resize(): void } | null;
    destroyChart(container: HTMLElement): void;
    $applyThemeOnly(instance: { resize(): void } | null): void;
    onDestroy(): void;
  };

  export default EChartsTableEngine;
}

declare module 'cherry-markdown/dist/addons/advance/cherry-codeblock-echarts-plugin.esm.js' {
  const EChartsCodeBlockEngine: new (options: Record<string, unknown>) => {
    parseOption(source: string): Record<string, unknown>;
  };

  export default EChartsCodeBlockEngine;
}
