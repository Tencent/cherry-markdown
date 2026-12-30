import { DRAFT_KEY, getLatest } from './localVersions';
import { contentDigest } from '@/utils/contentDigest';

// Only a pointer to a committed autosave belongs in localStorage. The Markdown
// stays in IndexedDB, including an intentionally empty edit to an existing file.
const key = 'cherry_markdown_unsaved_document';

interface UnsavedDocument {
  path: string | null;
  draftId?: string;
  updatedAt: number;
  diskDigest?: string;
}

export function rememberUnsaved(document: UnsavedDocument) {
  localStorage.setItem(key, JSON.stringify(document));
}

export function forgetUnsaved() {
  localStorage.removeItem(key);
}

export type PendingSnapshot = UnsavedDocument & { content: string };
export type Recovery = Pick<UnsavedDocument, 'draftId' | 'updatedAt'> & { conflict: boolean };

export async function readUnsaved(previous: string | null): Promise<PendingSnapshot | undefined> {
  const raw = localStorage.getItem(key);
  if (!raw) return;
  const saved: UnsavedDocument = JSON.parse(raw);
  // A stored marker must never authorize reading a different disk file.
  if (saved.path !== null && (!previous || saved.path !== previous)) return;
  if (saved.path === null && (!saved.draftId || typeof saved.draftId !== 'string')) return;
  const latest = await getLatest(saved.path ?? DRAFT_KEY);
  if (!latest || latest.updatedAt !== saved.updatedAt || latest.draftId !== saved.draftId) return;
  return { ...saved, content: latest.content };
}

export function diskDigest(content: string) {
  // WebViews without Web Crypto can still offer manual recovery.
  return contentDigest(content).catch(() => undefined);
}

// Compare against the file as it was when editing started. A newer snapshot
// timestamp alone cannot rule out an external edit during the previous session.
export async function resolveRecovery(disk: string | null, pending?: PendingSnapshot): Promise<Recovery | undefined> {
  if (!pending || pending.content === disk) return;
  const { draftId, updatedAt, diskDigest: original } = pending;
  const conflict = disk !== null && (original === undefined || original !== (await diskDigest(disk)));
  return { draftId, updatedAt, conflict };
}
