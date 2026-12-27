import { defineComponent, ref, shallowRef, watch, type PropType } from 'vue';
import { RadioButton, RadioGroup } from 'tdesign-vue-next/es/radio';
import { t } from '../../i18n';
import { diffLines } from '../../utils/diffLines';
import type { VersionRecord } from '../../services/localVersions';

export default defineComponent({
  name: 'VersionPreview',
  props: {
    version: { type: Object as PropType<VersionRecord | null>, default: null },
    diskContent: { type: String, required: true },
    readError: { type: String as PropType<string | null>, default: null },
  },
  setup(props) {
    const viewMode = ref<'diff' | 'raw'>('diff');
    type Preview = ReturnType<typeof diffLines>;
    const preview = shallowRef<Preview>();
    const failure = ref('');
    watch(
      [() => props.diskContent, () => (viewMode.value === 'diff' ? props.version?.content : undefined)],
      ([disk, content], _, onCleanup) => {
        preview.value = undefined;
        failure.value = '';
        if (content === undefined) return;
        if (disk.length + content.length < 4096 || typeof Worker === 'undefined') {
          preview.value = diffLines(disk, content);
          return;
        }

        // 大版本在后台对比，切换版本或关闭弹窗时停止旧任务。
        try {
          const worker = new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' });
          onCleanup(() => worker.terminate());
          worker.onmessage = ({ data }: MessageEvent<Preview>) => {
            preview.value = data;
            worker.terminate();
          };
          worker.onerror = (event) => {
            failure.value = event.message || t('history.diff');
            worker.terminate();
          };
          worker.postMessage([disk, content]);
        } catch (error) {
          failure.value = String(error);
        }
      },
      { immediate: true },
    );
    const renderPreview = () => {
      const { version } = props;
      if (!version) return null;
      if (viewMode.value === 'raw')
        return (
          <pre>
            {version.content.slice(0, 20000)}
            {version.content.length > 20000 ? t('history.truncated') : ''}
          </pre>
        );
      if (failure.value) return t('history.operationFailed', { error: failure.value });
      if (!preview.value) return t('history.loading');
      const { lines, total } = preview.value;
      return (
        <>
          {props.readError && (
            <div class="version-read-error">{t('history.readError', { error: props.readError })}</div>
          )}
          {lines.map((line, index) => {
            const prefix = { insert: '+', delete: '-', equal: ' ' }[line.type];
            return <div key={index} class={['diff-line', line.type]}>{`${prefix} ${line.text}`}</div>;
          })}
          {total > lines.length && <div>{t('history.diffLimit', { total })}</div>}
        </>
      );
    };
    return () => (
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
          {viewMode.value === 'diff' && preview.value && (
            <span title={t('history.comparison')}>
              <span class="insert">{`+${preview.value.added}`}</span>{' '}
              <span class="delete">{`-${preview.value.removed}`}</span>
            </span>
          )}
        </div>
        <div class="version-preview-body">{renderPreview()}</div>
      </div>
    );
  },
});
