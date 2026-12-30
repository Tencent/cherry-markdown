import { isBodyInput } from '@/adapters/editorInput';
import { computed, ref, shallowRef } from 'vue';
import { selectTheme, type Theme } from '@/services/theme';
import { useViewMode } from './useViewMode';
import { usePreferencesStore, type EditorEngine, type EditorMode } from '@/store';
import { createEditorSession, createSerialQueue } from '@/services/editorSession';
import { t } from '@/i18n';
import { notifyError } from '@/utils/notifications';
import { useCherryEditor } from '@/adapters/cherry/useCherryEditor';
import { useMilkdownEditor } from '@/adapters/milkdown/useMilkdownEditor';
import type { ExportType } from '@/services/export/shared';

const exportFormatsByEngine: Record<EditorEngine, readonly ExportType[]> = {
  cherry: ['markdown', 'html', 'pdf', 'screenShot', 'word'],
  milkdown: ['markdown', 'html'],
};

function useEditorSession({ onContentChanged }: { onContentChanged: (content: string) => void }) {
  const preferences = usePreferencesStore();
  const run = createSerialQueue();
  const activeEngine = ref<EditorEngine>(preferences.engine);
  const exportFormats = computed(() => exportFormatsByEngine[activeEngine.value]);
  const content = shallowRef('');
  const switching = ref(false);
  const documentVersion = ref(0);
  const changed = () => {
    session.capture();
  };
  const cherry = useCherryEditor({ onContentChanged: changed });
  const milkdown = useMilkdownEditor({ onContentChanged: changed });
  const session = createEditorSession(
    { cherry, milkdown },
    (engine) => {
      document.body.classList.toggle('engine-cherry', engine === 'cherry');
      document.body.classList.toggle('engine-milkdown', engine === 'milkdown');
    },
    (markdown) => {
      content.value = markdown;
      onContentChanged(markdown);
    },
    (engine, markdown) => {
      content.value = markdown;
      activeEngine.value = engine;
      if (preferences.engine !== engine) preferences.setEngine(engine);
    },
  );

  const switchEngine = async (engine: EditorEngine) => {
    switching.value = true;
    try {
      await session.switchEngine(engine);
      return true;
    } catch (error) {
      console.error('[editor] mount failed', error);
      notifyError(t('editor.loadFailed'));
      return false;
    } finally {
      switching.value = false;
    }
  };

  const initEditor = async () => {
    if (await switchEngine(preferences.engine)) return true;
    return preferences.engine === 'milkdown' && switchEngine('cherry');
  };

  return {
    run,
    activeEngine,
    content,
    switching,
    collapseOutline: cherry.collapseOutline,
    getOutline: milkdown.getOutline,
    codeSettings: cherry.codeSettings,
    toggleMobile: cherry.toggleMobile,
    setTheme: (theme: Theme) => selectTheme(theme, cherry.instance.value),
    scrollArea: (mode: EditorMode | 'wysiwyg') =>
      mode === 'wysiwyg' ? document.getElementById('milkdown-editor') : cherry.scrollArea(mode),
    switchModel: (mode: EditorMode) => cherry.instance.value?.switchModel(mode, preferences.toolbarVisible),
    refresh: () => cherry.instance.value?.editor?.refresh?.(),
    exportFormats,
    exportDocument: (type: ExportType) =>
      run(async () => {
        const { runCherryExport, exportMilkdown } = await import('@/services/export');
        if (cherry.instance.value) return runCherryExport(cherry.instance.value, type);
        if (exportFormatsByEngine.milkdown.includes(type)) {
          return exportMilkdown(session.capture(), type === 'html' ? milkdown.getHTML() : undefined);
        }
        throw new Error(t('export.unknownType', { type }));
      }),
    getStatistics() {
      const text = content.value;
      const counts = cherry.instance.value?.editor?.wordCount?.(1);
      if (counts) return counts;
      return {
        characters: text.replace(/\s/g, '').length,
        words:
          text.match(
            /[a-zA-Z][a-zA-Z-]*|[\u4e00-\u9fa5\u3001\u3002\uff01\uff0c\uff1b\uff1a\u201c\u201d\u2018\u2019\u300a\u300b\u3008\u3009\u3010\u3011\u300e\u300f\u300c\u300d\uff08\uff09\u2014\u2026\u2013\uff0e]/g,
          )?.length ?? 0,
        lines: text.split(/\r\n?|\n/).length,
      };
    },
    switchEngine,
    initEditor,
    focus: () => session.current().focus(),
    getMarkdown: session.capture,
    documentVersion,
    selectExcerpt: (markdown: string, from: number, to: number) =>
      session.current().selectExcerpt?.(markdown, from, to),
    markInsertion: (visible: boolean) => session.current().markInsertion?.(visible),
    captureRange: () => session.current().captureRange?.(),
    decorate: (marks?: import('@/adapters/decorations').ReviewMarks) => session.current().decorate?.(marks),
    isBodyInput,
    completionPoint: (context: number, code: boolean) => session.current().completionPoint?.(context, code),
    setMarkdown(markdown: string, resetHistory = false) {
      documentVersion.value += 1;
      session.setMarkdown(markdown, resetHistory);
    },
    disposeEditor: session.destroy,
    scrollPreviewToTop: () => session.current().scrollPreviewToTop(),
  };
}

export type EditorSession = ReturnType<typeof useEditorSession>;
export function useEditorAdapter(options: Parameters<typeof useEditorSession>[0]) {
  const editor = useEditorSession(options);
  return { ...editor, ...useViewMode(editor) };
}

export type ClientEditor = ReturnType<typeof useEditorAdapter>;
