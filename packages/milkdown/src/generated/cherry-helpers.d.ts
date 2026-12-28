/** Build-bundled Cherry helpers; signatures kept at the integration boundary. */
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
export function encodeURIOnce(url: string): string;
export function copyToClip(text?: string, html?: string): Promise<void>;
export function replaceInlineCode(raw: string, render: (code: string, width: number) => string): string;
