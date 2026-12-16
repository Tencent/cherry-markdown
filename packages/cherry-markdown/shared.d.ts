export interface InlineRule {
  readonly begin: string;
  readonly content: string;
  readonly end: string;
  readonly nestedContent?: string;
  readonly groups: Readonly<{ leading: number; text: number; attribute?: number; trailing?: number }>;
}
export const inlineRules: Readonly<
  Record<'Color' | 'BackgroundColor' | 'Size' | 'Sub' | 'Sup' | 'Ruby' | 'Underline' | 'HighLight', InlineRule>
>;
export const imagePatterns: Readonly<{ size: string; decoration: string; alignment: string }>;
export function imageLayoutState(source: string): {
  alignment: string;
  border: boolean;
  shadow: boolean;
  radius: boolean;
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
