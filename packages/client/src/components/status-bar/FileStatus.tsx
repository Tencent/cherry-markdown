import { defineComponent } from 'vue';
import UnsavedDot from '../common/UnsavedDot';
import { OpenFolderIcon } from '@/components/icons';
import { t } from '@/i18n';
import { revealFile } from '@/services/revealFile';
import { useFileStore } from '@/store';
import { nativeFileName } from '@/utils/normalizePath';

export default defineComponent({
  name: 'FileStatus',
  setup() {
    const files = useFileStore();
    return () => {
      const path = files.currentFilePath;
      const name = path ? nativeFileName(path) : (files.untitledDraft?.name ?? t('file.untitled'));
      const label = (
        <>
          <span class="status-file-name">{name}</span>
          {files.dirty && <UnsavedDot />}
        </>
      );
      if (!path) return <span class="status-file">{label}</span>;
      const hint = t('status.revealHint', { path });
      return (
        <button
          type="button"
          class="status-action status-file"
          title={hint}
          aria-label={files.dirty ? `${hint} · ${t('file.unsaved')}` : hint}
          onClick={() => void revealFile(path)}
        >
          <OpenFolderIcon size={15} />
          {label}
        </button>
      );
    };
  },
});
