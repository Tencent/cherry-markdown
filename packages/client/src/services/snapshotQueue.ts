const SNAPSHOT_DELAY_MS = 500;
export type SnapshotState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';
interface PendingWrite {
  pending: { content: string; model?: string }[];
  timer?: ReturnType<typeof setTimeout>;
  running?: Promise<void>;
}

/** 文件之间独立防抖，同一文件按顺序写入。失败时保留最新内容供重试。 */
export function createSnapshotQueue(
  write: (key: string, content: string, model?: string) => Promise<void>,
  onError: (error: unknown) => void,
  onState?: (key: string, state: SnapshotState) => void,
) {
  const entries = new Map<string, PendingWrite>();

  const flush = async (key: string): Promise<void> => {
    const entry = entries.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    if (entry.running) return entry.running;
    const drain = async () => {
      while (entry.pending.length) {
        const next = entry.pending.shift()!;
        try {
          onState?.(key, 'saving');
          if (next.model) await write(key, next.content, next.model);
          else await write(key, next.content);
          if (!entry.pending.length) onState?.(key, 'saved');
        } catch (error) {
          if (next.model || !entry.pending.length) entry.pending.unshift(next);
          onState?.(key, 'error');
          throw error;
        }
      }
    };
    entry.running = drain().finally(() => {
      entry.running = undefined;
      if (!entry.pending.length) {
        clearTimeout(entry.timer);
        entries.delete(key);
      }
    });
    return entry.running;
  };

  const schedule = (key: string, content: string, model?: string) => {
    const entry: PendingWrite = entries.get(key) ?? { pending: [] };
    entries.set(key, entry);
    // 合并编辑器对同一次修改的通知，已接受的 AI 结果必须逐条写入。
    if (entry.pending.length && !entry.pending.at(-1)?.model) entry.pending.pop();
    entry.pending.push({ content, model });
    onState?.(key, 'pending');
    clearTimeout(entry.timer);
    if (model) void flush(key).catch(onError);
    else entry.timer = setTimeout(() => void flush(key).catch(onError), SNAPSHOT_DELAY_MS);
  };

  const flushAll = async () => {
    await Promise.all(Array.from(entries.keys(), flush));
  };
  // 手动保存成功时，磁盘已包含该版本。失败的快照不能阻止用户退出。
  const savedToDisk = async (key: string, content: string) => {
    try {
      await flush(key);
    } catch (error) {
      const entry = entries.get(key);
      if (entry?.pending.at(-1)?.content === content && !entry.running) {
        clearTimeout(entry.timer);
        entries.delete(key);
      }
      onError(error);
    }
  };
  return { schedule, flush, flushAll, savedToDisk };
}
