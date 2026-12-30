export const DEFAULT_SNAPSHOT_DELAY = 1000;
export type SnapshotState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';
interface PendingWrite {
  content?: string;
  timer?: ReturnType<typeof setTimeout>;
  running?: Promise<void>;
}

/** 文件之间独立防抖，同一文件按顺序写入。失败时保留最新内容供重试。 */
export function createSnapshotQueue(
  write: (key: string, content: string) => Promise<void>,
  onError: (error: unknown) => void,
  initialDelay = DEFAULT_SNAPSHOT_DELAY,
  onState?: (key: string, state: SnapshotState) => void,
) {
  let delay = initialDelay;
  const entries = new Map<string, PendingWrite>();

  const flush = async (key: string): Promise<void> => {
    const entry = entries.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    if (entry.running) return entry.running;
    const drain = async () => {
      while (entry.content !== undefined) {
        const { content } = entry;
        entry.content = undefined;
        try {
          onState?.(key, 'saving');
          await write(key, content);
          if (entry.content === undefined) onState?.(key, 'saved');
        } catch (error) {
          entry.content ??= content;
          onState?.(key, 'error');
          throw error;
        }
      }
    };
    entry.running = drain().finally(() => {
      entry.running = undefined;
      if (entry.content === undefined) {
        clearTimeout(entry.timer);
        entries.delete(key);
      }
    });
    return entry.running;
  };

  const schedule = (key: string, content: string) => {
    const entry: PendingWrite = entries.get(key) ?? {};
    entries.set(key, entry);
    entry.content = content;
    onState?.(key, 'pending');
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => void flush(key).catch(onError), delay);
  };

  function setDelay(ms: number) {
    delay = ms;
    for (const [key, entry] of entries) {
      if (entry.content !== undefined && !entry.running) schedule(key, entry.content);
    }
  }
  const flushAll = async () => {
    await Promise.all(Array.from(entries.keys(), flush));
  };
  // 手动保存成功时，磁盘已包含该版本。失败的快照不能阻止用户退出。
  const savedToDisk = async (key: string, content: string) => {
    try {
      await flush(key);
    } catch (error) {
      const entry = entries.get(key);
      if (entry?.content === content && !entry.running) {
        clearTimeout(entry.timer);
        entries.delete(key);
      }
      onError(error);
    }
  };
  return { schedule, setDelay, flush, flushAll, savedToDisk };
}
