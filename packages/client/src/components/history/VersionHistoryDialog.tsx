import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { t } from '../../i18n';
import { formatVersionLabel, type VersionRecord } from '../../services/localVersions';
import { useVersionHistory } from './useVersionHistory';
import VersionPreview from './VersionPreview';
import './version-history.css';

const humanSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
};
export default defineComponent({
  name: 'VersionHistoryDialog',
  props: {
    visible: {
      type: Boolean,
      required: true,
    },
    removeHistory: {
      type: Function as PropType<(version: VersionRecord | null) => Promise<boolean>>,
      required: true,
    },
    filePath: {
      type: String as PropType<string | null>,
      default: null,
    },
  },
  emits: {
    close: () => true,
    apply: (_content: string) => true,
  },
  setup(props, { emit }) {
    const {
      versions,
      loading,
      activeId,
      activeVersion,
      currentFileContent,
      currentFileError,
      deleteVersion,
      clearAll,
    } = useVersionHistory(props);
    const handleApply = (): void => {
      const v = activeVersion.value;
      if (!v) return;
      emit('apply', v.content);
    };
    const handleClose = (): void => emit('close');

    const renderVersions = () => {
      if (loading.value) return t('history.loading');
      if (!versions.value.length) return t('history.empty');
      return (
        <div class="version-history-body">
          <ul class="version-list">
            {versions.value.map((version) => (
              <li
                key={version.id}
                class={['version-item', { active: version.id === activeId.value }]}
                onClick={() => {
                  activeId.value = version.id;
                }}
              >
                <strong>{formatVersionLabel(version)}</strong>
                <small>{humanSize(version.size)}</small>
                <Button
                  class="version-delete"
                  variant="text"
                  theme="danger"
                  size="small"
                  aria-label={t('history.delete')}
                  onClick={(event) => {
                    event.stopPropagation();
                    void deleteVersion(version);
                  }}
                >
                  ×
                </Button>
              </li>
            ))}
          </ul>
          <VersionPreview
            version={activeVersion.value}
            diskContent={currentFileContent.value}
            readError={currentFileError.value}
          />
        </div>
      );
    };
    const renderFooter = () => (
      <div class="version-actions">
        <Button
          theme="danger"
          variant="text"
          disabled={!versions.value.length || !props.filePath}
          onClick={() => void clearAll()}
        >
          {t('history.clearAll')}
        </Button>
        <Button theme="primary" disabled={!activeVersion.value} onClick={handleApply}>
          {t('history.apply')}
        </Button>
        <Button variant="outline" onClick={handleClose}>
          {t('common.close')}
        </Button>
      </div>
    );
    return () => (
      <Dialog
        placement="center"
        visible={props.visible}
        destroyOnClose
        header={t('history.title')}
        width="min(820px, 94vw)"
        closeBtn={false}
        onClose={handleClose}
        footer={renderFooter}
      >
        <p class="version-path">{props.filePath ? t('history.path', { path: props.filePath }) : t('history.draft')}</p>
        {renderVersions()}
      </Dialog>
    );
  },
});
