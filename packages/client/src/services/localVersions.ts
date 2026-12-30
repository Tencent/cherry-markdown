const LOCAL_VERSIONS_DB = 'cherry-markdown-versions';
const LOCAL_VERSIONS_DB_VERSION = 1;
const VERSIONS_STORE = 'versions';
export const DRAFT_KEY = '__draft__untitled';

export type VersionKind = 'minute' | 'hour' | 'day';

/**
 * “最新内容”的对外视图。
 * 内部实际存储在 versions store 中最新的一条 VersionRecord 里，
 * 这里只是为了调用方使用方便再包装一层：updatedAt 即那条记录的 createdAt。
 */
export interface LatestRecord {
  draftId?: string;
  filePath: string;
  content: string;
  size: number;
  updatedAt: number;
}

export interface VersionRecord {
  aiModel?: string;
  checkpoint?: 'ai' | 'history' | 'manual';
  id: string;
  filePath: string;
  kind: VersionKind;
  draftId?: string;
  // 普通自动快照按五分钟区间滚动更新。
  bucket: number;
  content: string;
  size: number;
  createdAt: number;
}

const MINUTE = 60 * 1000;
const AUTO_INTERVAL = 5 * MINUTE;
const HOUR = 60 * MINUTE;
let dbPromise: Promise<IDBDatabase> | null = null;

const openDB = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_VERSIONS_DB, LOCAL_VERSIONS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VERSIONS_STORE)) {
        const store = db.createObjectStore(VERSIONS_STORE, { keyPath: 'id' });
        store.createIndex('by_file', ['filePath', 'createdAt']);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  void dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
};

const promisifyTransaction = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.addEventListener('complete', () => resolve(), { once: true });
    tx.addEventListener('error', () => reject(tx.error), { once: true });
    tx.addEventListener('abort', () => reject(tx.error), { once: true });
  });

const startOfDay = (ts: number): number => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

// 自动保存按内容去重。手动版本和操作前备份不参与去重、压缩或自动恢复。
const maintenance = new Map<string, { at: number; bytes: number }>();
export async function saveLatest(
  filePath: string,
  content: string,
  draftId?: string,
  checkpoint?: VersionRecord['checkpoint'],
  aiModel?: string,
): Promise<number> {
  const db = await openDB();
  const tx = db.transaction(VERSIONS_STORE, 'readwrite');
  const store = tx.objectStore(VERSIONS_STORE);
  let now = Date.now();
  function write() {
    const bucket = Math.floor(now / AUTO_INTERVAL) * AUTO_INTERVAL;
    const id =
      checkpoint || aiModel
        ? [filePath, 'review', now, crypto.getRandomValues(new Uint32Array(3)).join('-')].join('::')
        : [filePath, 'minute', bucket, ...(draftId ? [draftId] : [])].join('::');
    const record: VersionRecord = {
      id,
      aiModel,
      checkpoint,
      draftId,
      filePath,
      kind: 'minute',
      bucket,
      content,
      size: content.length,
      createdAt: now,
    };
    store.put(record);
  }
  if (checkpoint) write();
  else {
    const req = store.index('by_file').openCursor(fileRange(filePath), 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        write();
        return;
      }
      const previous: VersionRecord = cursor.value;
      if (previous.checkpoint) {
        cursor.continue();
        return;
      }
      if (!aiModel && previous.content === content && previous.draftId === draftId) {
        now = previous.createdAt;
        return;
      }
      now = Math.max(now, previous.createdAt + 1);
      write();
    };
  }
  await promisifyTransaction(tx);
  // 避免每次停笔都扫描整个历史。大文件按累计写入量提前整理。
  const state = maintenance.get(filePath) ?? { at: 0, bytes: 0 };
  state.bytes += checkpoint || aiModel ? 0 : content.length * 2;
  if (now - state.at >= MINUTE || state.bytes >= 2 * 1024 * 1024) {
    maintenance.set(filePath, { at: now, bytes: 0 });
    void scanVersions(filePath, false).catch((error) => {
      maintenance.delete(filePath);
      console.warn('[localVersions] compact failed:', error);
    });
  }
  return now;
}
const fileRange = (path: string) => IDBKeyRange.bound([path, -Infinity], [path, Infinity]);

// 按时间倒序调用。保留原 id，避免整理历史时让已打开的版本失效。
export function retention(now: number, limit = 32 * 1024 * 1024) {
  const today = startOfDay(now);
  const boundary = new Date(today);
  boundary.setDate(boundary.getDate() - 3);
  const groups = new Set<string>();
  let bytes = 0;
  let hasLatest = false;
  return (v: VersionRecord) => {
    // AI 结果可以作为重启恢复的最新正文，但与操作前备份一样独立保留。
    if (v.checkpoint || v.aiModel) return true;
    const ts = v.createdAt;
    const interval = ts >= today ? AUTO_INTERVAL : ts >= boundary.getTime() ? HOUR : 0;
    const key = [v.draftId, interval, interval ? Math.floor(ts / interval) : startOfDay(ts)].join(':');
    if (groups.has(key)) return false;
    groups.add(key);
    bytes += v.size * 2 + 256;
    if (hasLatest && bytes > limit) return false;
    hasLatest = true;
    return true;
  };
}
async function scanVersions(path: string, collect: boolean) {
  const db = await openDB();
  const tx = db.transaction(VERSIONS_STORE, 'readwrite');
  const keep = retention(Date.now());
  const rows: VersionRecord[] = [];
  const request = tx.objectStore(VERSIONS_STORE).index('by_file').openCursor(fileRange(path), 'prev');
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    const row: VersionRecord = cursor.value;
    if (!keep(row)) cursor.delete();
    else if (collect) rows.push(row);
    cursor.continue();
  };
  await promisifyTransaction(tx);
  return rows;
}

/**
 * 读取指定文件的最新记录：直接取 versions 中 createdAt 最大的一条并包装为 LatestRecord。
 * compact 时保留组内 createdAt 最大者的原始时间戳，因此这里的 updatedAt 仍是用户
 * “最后一次编辑的精确时刻”。
 */
export async function getLatest(filePath: string): Promise<LatestRecord | null> {
  const db = await openDB();
  const tx = db.transaction(VERSIONS_STORE, 'readonly');
  const idx = tx.objectStore(VERSIONS_STORE).index('by_file');
  const range = IDBKeyRange.bound([filePath, -Infinity], [filePath, Infinity]);
  return new Promise((resolve, reject) => {
    const req = idx.openCursor(range, 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        resolve(null);
        return;
      }
      const v = cursor.value as VersionRecord;
      // 操作前备份只用于手动回溯，不能被当成待恢复的最新草稿。
      if (v.checkpoint) {
        cursor.continue();
        return;
      }
      resolve({
        filePath: v.filePath,
        draftId: v.draftId,
        content: v.content,
        size: v.size,
        updatedAt: v.createdAt,
      });
    };
    req.onerror = () => reject(req.error);
  });
}

/** 列出指定文件的所有版本（按 createdAt desc） */
export async function listVersions(filePath: string, since?: number) {
  if (since === undefined) return scanVersions(filePath, true);
  const db = await openDB();
  const index = db.transaction(VERSIONS_STORE, 'readonly').objectStore(VERSIONS_STORE).index('by_file');
  const req = index.getAll(IDBKeyRange.bound([filePath, since], [filePath, Infinity]));
  return new Promise<VersionRecord[]>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result.reverse());
    req.onerror = () => reject(req.error);
  });
}

/** 判断某文件是否有任何版本记录（用于状态栏“查看历史版本”按钮的显隐） */
export async function hasAnyVersion(filePath: string): Promise<boolean> {
  const db = await openDB();
  const tx = db.transaction(VERSIONS_STORE, 'readonly');
  const idx = tx.objectStore(VERSIONS_STORE).index('by_file');
  const range = IDBKeyRange.bound([filePath, -Infinity], [filePath, Infinity]);
  return new Promise((resolve, reject) => {
    const req = idx.openCursor(range);
    req.onsuccess = () => resolve(!!req.result);
    req.onerror = () => reject(req.error);
  });
}

/** 删除单条版本记录（历史版本对话框内的行内删除按钮使用） */
export async function deleteVersion(id: string, content: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(VERSIONS_STORE, 'readwrite');
  // 审阅期间同一时间段的快照可能已更新，不删除用户没有看到的新正文。
  const store = tx.objectStore(VERSIONS_STORE);
  const request = store.get(id);
  request.onsuccess = () => {
    if (request.result && request.result.content !== content) tx.abort();
    else store.delete(id);
  };
  await promisifyTransaction(tx);
}

/**
 * 删除某文件的所有本地版本（彻底清理）。
 * 历史版本对话框左下角的“清空所有版本”按钮使用。
 */
export async function clearFile(filePath: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(VERSIONS_STORE, 'readwrite');
  const idx = tx.objectStore(VERSIONS_STORE).index('by_file');
  const range = IDBKeyRange.bound([filePath, -Infinity], [filePath, Infinity]);
  const req = idx.openCursor(range);
  req.onsuccess = () => {
    const cursor = req.result;
    if (cursor) {
      cursor.delete();
      cursor.continue();
    }
  };
  await promisifyTransaction(tx);
}

export function formatVersionLabel(v: VersionRecord): string {
  const d = new Date(v.createdAt);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const mi = pad(d.getMinutes());
  const ss = pad(new Date(v.createdAt).getSeconds());
  return `${mm}/${dd} ${hh}:${mi}:${ss}`;
}
