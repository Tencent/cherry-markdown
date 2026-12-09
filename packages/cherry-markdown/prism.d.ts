export type CodeToken = string | { type: string; alias?: string | string[]; content: CodeToken | CodeToken[] };
export function resolveCodeLanguage(language?: string): string;
export function highlightCode(source: string, language?: string): string;
export function tokenizeCode(source: string, language?: string): CodeToken[];
