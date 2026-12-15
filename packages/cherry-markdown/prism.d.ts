export type CodeToken = string | { type: string; alias?: string | string[]; content: CodeToken | CodeToken[] };
export function tokenizeCode(source: string, language?: string): CodeToken[];
