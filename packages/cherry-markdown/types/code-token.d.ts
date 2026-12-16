export type CodeToken = string | { type: string; alias?: string | string[]; content: CodeToken | CodeToken[] };
