import { ref, shallowRef, watch } from 'vue';
import type { ClientEditor } from './useEditorAdapter';
import type { useDocumentOperations } from './useDocumentOperations';
import type { useLocalVersioning } from './useLocalVersioning';
import { useFileStore } from '@/store';
import { dismissNotify, notifyAction, notifyError } from '@/utils/notifications';
import { t } from '@/i18n';

export interface Proposal {
  markdown: string;
  before: string;
  after: string;
  selection: boolean;
  instruction: string;
  model: string;
}
export function useReview(
  editor: ClientEditor,
  operations: ReturnType<typeof useDocumentOperations>,
  versions: ReturnType<typeof useLocalVersioning>,
) {
  const files = useFileStore();
  const session = shallowRef<{ baseline: string; revision: number; proposal?: Proposal; filePath: string | null }>();
  const live = ref('');
  watch(editor.content, (markdown) => {
    const current = session.value;
    if (!current) return;
    live.value = markdown;
    current.baseline = markdown;
    current.revision = operations.revision.value;
  });
  const history = ref(false);
  const saving = ref(false);
  let undoNotice = -1;
  const close = () => {
    session.value = undefined;
  };
  watch([editor.documentVersion, () => files.currentFilePath], close, { flush: 'sync' });
  function open(proposal?: Proposal) {
    if (saving.value) return;
    const version = editor.documentVersion.value;
    void editor.run(async () => {
      if (operations.closing.value || version !== editor.documentVersion.value) return;
      if (session.value) {
        if (proposal || saving.value) return;
        if (history.value && !session.value.proposal) close();
        else history.value = !history.value;
        return;
      }
      const baseline = editor.getMarkdown();
      if (proposal && proposal.markdown !== baseline) {
        notifyError(t('ai.stale'));
        return;
      }
      if (!(await versions.flushNow())) return;
      if (editor.getMarkdown() !== baseline) {
        notifyError(t('file.changed'));
        return;
      }
      history.value = !proposal;
      dismissNotify(undoNotice);
      live.value = baseline;
      session.value = { baseline, revision: operations.revision.value, proposal, filePath: files.currentFilePath };
    });
  }
  function offerUndo(original: string, message: string) {
    const revision = operations.revision.value;
    dismissNotify(undoNotice);
    undoNotice = notifyAction(
      message,
      {
        label: t('review.undo'),
        onClick: () => {
          void operations.applyVersion(original, revision, 'history').catch(() => notifyError(t('file.changed')));
        },
      },
      { duration: 10000 },
    );
  }
  async function commit(content: string) {
    const current = session.value;
    if (!current || saving.value || content === current.baseline) return;
    if (editor.getMarkdown() !== current.baseline) {
      notifyError(t('file.changed'));
      return;
    }
    const source = history.value ? 'history' : 'ai';
    const original = current.baseline;
    saving.value = true;
    try {
      if (source === 'ai' && editor.activeViewMode.value === 'previewOnly') {
        editor.applyViewMode('editOnly');
        await editor.run(async () => undefined);
      }
      if (session.value !== current || (source === 'ai' && editor.activeViewMode.value === 'previewOnly')) return;
      if (
        await operations.applyVersion(
          content,
          current.revision,
          source,
          source === 'ai' ? current.proposal?.model : undefined,
        )
      ) {
        close();
        offerUndo(original, t('review.saved'));
      }
    } catch {
      notifyError(t('file.changed'));
    } finally {
      saving.value = false;
    }
  }
  return {
    get draftId() {
      return versions.draftId;
    },
    snapshotState: versions.snapshotState,
    lastSaved: versions.lastAutoSavedAt,
    session,
    live,
    history,
    open,
    close,
    commit,
    offerUndo,
    saving,
    remove: (version: Parameters<typeof operations.removeHistory>[0]) =>
      operations.removeHistory(version, session.value?.revision ?? -1),
  };
}
export type Review = ReturnType<typeof useReview>;
