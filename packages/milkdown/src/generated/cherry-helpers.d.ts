/** Build-bundled Cherry helpers; signatures kept at the integration boundary. */
export const image: {
  patterns: Readonly<{ size: RegExp; alignment: RegExp }>;
  parseAlt(raw: string): { text: string; directives: string[] };
  editableAlt(raw: string, inlineCode?: boolean): string;
  layoutState(raw: string): { alignment: string; border: boolean; shadow: boolean; radius: boolean };
  imageChanges(
    raw: string,
    change: { size: string } | { type: string },
    options?: { separator?: string; inlineCode?: boolean },
  ): { from: number; to: number; insert: string }[];
};
export function isValidScheme(url: string): boolean;
export function encodeURIOnce(url: string): string;
export function copyToClip(text?: string, html?: string): Promise<void>;
export function replaceInlineCode(raw: string, render: (code: string, width: number) => string): string;
