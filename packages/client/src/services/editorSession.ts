import type { EditorEngine } from '../store';
import type { EditorAdapter } from '../components/editorTypes';

/** 文件操作、引擎切换和关闭请求共用一个顺序，失败的操作不会阻塞后续重试。 */
export function createSerialQueue() {
  let tail = Promise.resolve();
  return <T>(task: () => Promise<T>) => {
    const result = tail.then(task);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}

export function createEditorSession(
  engines: Record<EditorEngine, EditorAdapter>,
  show: (engine: EditorEngine) => void,
  onEdit: (content: string) => void,
  onReady: (engine: EditorEngine, content: string) => void,
) {
  let active: EditorEngine | undefined;
  // 保留原始 Markdown。仅切换视图时不把 Milkdown 的格式规范化写回文件。
  let source = '';
  let rendered = '';
  let writing = false;
  // 两种引擎的位置坐标不同，只在正文未变化时恢复各自的光标。
  const cursors = new Map<EditorEngine, () => void>();

  const current = () => {
    if (!active) throw new Error('No active editor');
    return engines[active];
  };

  const capture = () => {
    if (!active || writing) return source;
    const live = current().getMarkdown();
    if (live !== rendered) {
      cursors.clear();
      source = live;
      rendered = live;
      onEdit(live);
    }
    return source;
  };

  const setMarkdown = (markdown: string, resetHistory = false) => {
    cursors.clear();
    writing = true;
    try {
      current().setMarkdown(markdown, resetHistory);
      rendered = current().getMarkdown();
      source = markdown;
      if (active) onReady(active, source);
    } finally {
      writing = false;
    }
  };

  const switchEngine = async (next: EditorEngine) => {
    if (next === active) return;
    const previous = active;
    const content = capture();
    const cursor = previous && engines[previous].rememberCursor?.();
    if (previous && cursor) cursors.set(previous, cursor);
    show(next);
    try {
      await engines[next].mount(content);
      // 原引擎在新引擎就绪前保留，挂载失败可直接恢复。
      if (capture() !== content) engines[next].setMarkdown(source, true);
      rendered = engines[next].getMarkdown();
    } catch (error) {
      if (previous) show(previous);
      await engines[next].destroy();
      throw error;
    }
    active = next;
    try {
      cursors.get(next)?.();
    } catch (error) {
      console.warn('[editor] Could not restore cursor', error);
    }
    if (previous) {
      try {
        await engines[previous].destroy();
      } catch (error) {
        console.warn('[editor] cleanup failed', error);
      }
    }
    onReady(next, source);
  };

  const destroy = async () => {
    const previous = active;
    active = undefined;
    if (previous) await engines[previous].destroy();
  };

  return { capture, setMarkdown, switchEngine, destroy, current };
}
