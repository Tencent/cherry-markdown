import type { Mode } from './skills';

export interface Generation {
  id: string;
  mode: Mode;
  skill: string;
  instruction: string;
  model: string;
  time: number;
  duration: number;
  text: string;
  partial: boolean;
  // Distinguish identical instructions applied to different passages without storing the article.
  context: string;
}
export function groupKey(item: Generation) {
  return JSON.stringify([item.mode, item.skill, item.instruction.trim(), item.context]);
}
export async function contextId(source: string) {
  if (!source) return '';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}
const store = 'generations';
async function transact<T>(mode: IDBTransactionMode, operation: (table: IDBObjectStore) => IDBRequest<T>) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('cherry_markdown_ai_history', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(store, { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(store, mode);
      const request = operation(tx.objectStore(store));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}
export const listGenerations = (): Promise<Generation[]> => transact('readonly', (table) => table.getAll());
export const saveGeneration = (item: Generation) => transact('readwrite', (table) => table.put(item));
export const deleteGeneration = (id: string) => transact('readwrite', (table) => table.delete(id));
