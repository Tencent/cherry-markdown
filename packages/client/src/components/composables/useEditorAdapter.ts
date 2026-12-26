import { useViewMode } from './useViewMode';
import { ref, shallowRef } from 'vue';
import { usePreferencesStore, type EditorEngine } from '../../store';
import { createEditorSession, createSerialQueue } from '../../services/editorSession';
import { t } from '../../i18n';
import { notifyError } from '../../utils/notifications';
import { useCherryEditor } from './useCherryEditor';
import { useMilkdownEditor } from './milkdownAdapter';

function useEditorSession({ onContentChanged }: { onContentChanged: (content: string) => void }) {
  const preferences = usePreferencesStore();
  const run = createSerialQueue();
  const activeEngine = ref<EditorEngine>(preferences.engine);
  const content = shallowRef('');
  const switching = ref(false);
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
    cherry: cherry.instance,
    getMilkdownHTML: milkdown.getHTML,
    switchEngine,
    initEditor,
    focus: () => session.current().focus(),
    getMarkdown: session.capture,
    setMarkdown: session.setMarkdown,
    disposeEditor: session.destroy,
    scrollPreviewToTop: () => session.current().scrollPreviewToTop(),
    toggleToolbar: () => session.current().toggleToolbar(),
  };
}

export type EditorSession = ReturnType<typeof useEditorSession>;
export function useEditorAdapter(options: Parameters<typeof useEditorSession>[0]) {
  const editor = useEditorSession(options);
  return { ...editor, ...useViewMode(editor) };
}

export type ClientEditor = ReturnType<typeof useEditorAdapter>;
