import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { RadioButton, RadioGroup } from 'tdesign-vue-next/es/radio';
import './version-history.css';
/**
 * 历史版本对话框
 *
 * 场景：状态栏点击"查看历史版本"按钮时打开。
 * 列出当前文件的所有本地版本（IndexedDB versions store），按时间倒序，
 * 每行按粒度显示不同精度的标签：
 *   - minute → 08/25 12:03:45
 *   - hour   → 08/25 12:00
 *   - day    → 08/25
 * 选中后点击"应用到编辑器"，通过 emit('apply', content) 由外部灌入。
 */
import { computed, defineComponent, PropType, ref, watch } from 'vue';
import { readTextFile } from '@tauri-apps/plugin-fs';
import { ask } from '@tauri-apps/plugin-dialog';
import {
  DRAFT_KEY,
  clearFile,
  deleteVersion,
  formatVersionLabel,
  listVersions,
  type VersionRecord,
} from '../../services/localVersions';
import { diffLines, summarizeDiff, type DiffLine } from '../../utils/diffLines';
import { t } from '../../i18n';
import { notifyError } from '../../utils/notifications';
import '../ui/ui.css';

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
    filePath: {
      type: String as PropType<string | null>,
      default: null,
    },
  },
  emits: {
    close: () => true,
    changed: () => true,
    apply: (_content: string, _versionId: string) => true,
  },
  setup(props, { emit }) {
    const versions = ref<VersionRecord[]>([]);
    const activeId = ref<string | null>(null);

    const loading = ref(false);

    // 磁盘上当前文件的内容，作为差异对比的基准
    // — 注意：不是 IDB latest，而是本次打开弹窗时从磁盘重新读取的内容
    const currentFileContent = ref<string | null>(null);
    const currentFileError = ref<string | null>(null);
    // 预览模式：默认展示 diff，可切换为原文
    const viewMode = ref<'diff' | 'raw'>('diff');
    let session = 0;
    watch(
      [() => props.visible, () => props.filePath],
      async ([visible, path]) => {
        session += 1;
        const request = session;
        if (!visible) return;
        versions.value = [];
        activeId.value = null;
        currentFileContent.value = '';
        currentFileError.value = null;
        loading.value = true;
        viewMode.value = 'diff';
        try {
          const [history, disk] = await Promise.all([
            listVersions(path ?? DRAFT_KEY),
            path
              ? readTextFile(path).catch((error) => {
                  if (request === session)
                    currentFileError.value = error instanceof Error ? error.message : String(error);
                  return '';
                })
              : '',
          ]);
          if (request !== session) return;
          versions.value = history;
          activeId.value = history[0]?.id ?? null;
          currentFileContent.value = disk;
        } catch (error) {
          if (request === session) notifyError(t('history.operationFailed', { error: String(error) }));
        } finally {
          if (request === session) loading.value = false;
        }
      },
      { immediate: true },
    );
    const activeVersion = computed<VersionRecord | null>(
      () => versions.value.find((v) => v.id === activeId.value) ?? null,
    );

    // 当前选中版本 vs 磁盘当前内容的差异（行级）
    const activeDiff = computed<DiffLine[]>(() => {
      if (!activeVersion.value) return [];
      const cur = currentFileContent.value ?? '';
      return diffLines(cur, activeVersion.value.content);
    });
    const diffSummary = computed(() => summarizeDiff(activeDiff.value));
    const handleApply = (): void => {
      const v = activeVersion.value;
      if (!v) return;
      emit('apply', v.content, v.id);
    };
    const handleClose = (): void => emit('close');

    // 删除单条：更新内存列表并同步 IDB；若删除的是当前选中项，则回落到列表第一条。
    //
    // “最新版本”目前已直接取 versions 中 createdAt 最大的一条（不再有独立的 latest store），
    // 因此删除后无需额外同步：checkNewerLocalVersion 下一次读取自然就是剩余版本中最新的一条。
    const handleDeleteOne = async (id: string, event: MouseEvent): Promise<void> => {
      event.stopPropagation();
      const request = session;
      try {
        await deleteVersion(id);
        if (request !== session) return;
        emit('changed');
        versions.value = versions.value.filter((v) => v.id !== id);
        if (activeId.value === id) {
          activeId.value = versions.value[0]?.id ?? null;
        }
      } catch (err) {
        if (request === session) notifyError(t('history.operationFailed', { error: String(err) }));
      }
    };
    // 清空所有：调用 clearFile 同时清 versions 和 latest
    // （避免切换文件后 checkNewerLocalVersion 仍基于残留 latest 弹“发现更新的本地版本”提示）
    //
    // 使用 @tauri-apps/plugin-dialog 的 ask 而非 window.confirm：
    //   1. Tauri（WebView2 / WKWebView）里的原生 window.confirm 行为不稳定，
    //      在部分环境下会被静默放行（同步返回 true 且不弹窗），无法真正阻塞后续 clearFile。
    //   2. ask 是 Promise<boolean>，走 Rust 端的原生对话框，跨平台行为一致。
    const handleClearAll = async (): Promise<void> => {
      const path = props.filePath;
      const request = session;
      if (!path) return;
      if (versions.value.length === 0) return;
      let confirmed = false;
      try {
        confirmed = await ask(
          t('history.confirmClear', {
            count: versions.value.length,
          }),
          {
            title: t('history.clearTitle'),
            kind: 'warning',
            okLabel: t('history.clear'),
            cancelLabel: t('common.cancel'),
          },
        );
      } catch (err) {
        if (request === session) notifyError(t('history.operationFailed', { error: String(err) }));
        return;
      }
      if (!confirmed || request !== session) return;
      try {
        await clearFile(path);
        if (request !== session) return;
        emit('changed');
        versions.value = [];
        activeId.value = null;
      } catch (err) {
        if (request === session) notifyError(t('history.operationFailed', { error: String(err) }));
      }
    };
    const renderPreview = () => {
      const version = activeVersion.value;
      if (!version) return null;
      if (viewMode.value === 'raw')
        return (
          <pre>
            {version.content.slice(0, 20000)}
            {version.content.length > 20000 ? t('history.truncated') : ''}
          </pre>
        );
      const lines = activeDiff.value;
      return (
        <>
          {currentFileError.value && (
            <div class="version-read-error">{t('history.readError', { error: currentFileError.value })}</div>
          )}
          {lines.slice(0, 5000).map((line, index) => {
            const prefix = { insert: '+', delete: '-', equal: ' ' }[line.type];
            return <div key={index} class={['diff-line', line.type]}>{`${prefix} ${line.text}`}</div>;
          })}
          {lines.length > 5000 && <div>{t('history.diffLimit', { total: lines.length })}</div>}
        </>
      );
    };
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
                  onClick={(event) => void handleDeleteOne(version.id, event)}
                >
                  ×
                </Button>
              </li>
            ))}
          </ul>
          <div class="version-preview">
            <div class="version-preview-toolbar">
              <RadioGroup
                variant="default-filled"
                size="small"
                value={viewMode.value}
                onChange={(value) => {
                  if (value === 'diff' || value === 'raw') viewMode.value = value;
                }}
              >
                <RadioButton value="diff">{t('history.diff')}</RadioButton>
                <RadioButton value="raw">{t('history.raw')}</RadioButton>
              </RadioGroup>
              {viewMode.value === 'diff' && activeVersion.value && (
                <span title={t('history.comparison')}>
                  <span class="insert">{`+${diffSummary.value.added}`}</span>{' '}
                  <span class="delete">{`-${diffSummary.value.removed}`}</span>
                </span>
              )}
            </div>
            <div class="version-preview-body">{renderPreview()}</div>
          </div>
        </div>
      );
    };
    const renderFooter = () => (
      <div class="version-actions">
        <Button
          theme="danger"
          variant="text"
          disabled={!versions.value.length || !props.filePath}
          onClick={() => void handleClearAll()}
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
