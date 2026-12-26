import { computed, defineComponent, ref, watch } from 'vue';
import { revealFile } from '../../services/revealFile';
import { stat } from '@tauri-apps/plugin-fs';
import { useFileStore } from '../../store';
import { t } from '../../i18n';
import { formatChangeTime, formatFullTime } from './time';

export default defineComponent({
  name: 'FileStatus',
  props: { unsaved: Boolean },
  setup(props) {
    const fileStore = useFileStore();
    const lastChangeTime = ref<number | null>(null);
    const fileName = computed(() => {
      const path = fileStore.currentFilePath;
      if (!path) return t('status.untitled');
      const parts = path.split(/[\\/]/);
      return parts[parts.length - 1] || path;
    });
    const filePath = computed(() => fileStore.currentFilePath ?? '');
    const currentFileLastSaved = computed(() => {
      const path = fileStore.currentFilePath;
      if (!path) return null;
      const record = fileStore.recentFiles.find((f) => f.path === path);
      return record?.lastSaved ?? null;
    });

    watch(
      [filePath, currentFileLastSaved],
      async ([path], _, onCleanup) => {
        let stale = false;
        onCleanup(() => {
          stale = true;
        });
        lastChangeTime.value = null;
        if (!path) return;
        const info = await stat(path).catch(() => null);
        if (!stale && info?.mtime) lastChangeTime.value = new Date(info.mtime).getTime();
      },
      { immediate: true },
    );
    return () => (
      <div class="status-left">
        <span
          class={[
            'save-dot',
            {
              dirty: props.unsaved,
            },
          ]}
          title={props.unsaved ? t('sidebar.unsaved') : t('sidebar.saved')}
        />
        <span
          class={[
            'file-name',
            {
              clickable: Boolean(filePath.value),
            },
          ]}
          title={
            filePath.value
              ? t('status.revealHint', {
                  path: filePath.value,
                })
              : fileName.value
          }
          onClick={() => void revealFile(filePath.value)}
        >
          {fileName.value}
        </span>
        {lastChangeTime.value ? (
          <span
            class="file-change-time"
            title={t('status.modified', {
              time: formatFullTime(lastChangeTime.value),
            })}
          >
            {formatChangeTime(lastChangeTime.value)}
          </span>
        ) : null}
      </div>
    );
  },
});
