import { computed, defineComponent, ref, type PropType } from 'vue';
import { RadioButton, RadioGroup } from 'tdesign-vue-next/es/radio';
import { t } from '../../i18n';
import { diffLines, summarizeDiff } from '../../utils/diffLines';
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
    const activeDiff = computed(() => (props.version ? diffLines(props.diskContent, props.version.content) : []));
    const diffSummary = computed(() => summarizeDiff(activeDiff.value));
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
      const lines = activeDiff.value;
      return (
        <>
          {props.readError && (
            <div class="version-read-error">{t('history.readError', { error: props.readError })}</div>
          )}
          {lines.slice(0, 5000).map((line, index) => {
            const prefix = { insert: '+', delete: '-', equal: ' ' }[line.type];
            return <div key={index} class={['diff-line', line.type]}>{`${prefix} ${line.text}`}</div>;
          })}
          {lines.length > 5000 && <div>{t('history.diffLimit', { total: lines.length })}</div>}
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
          {viewMode.value === 'diff' && props.version && (
            <span title={t('history.comparison')}>
              <span class="insert">{`+${diffSummary.value.added}`}</span>{' '}
              <span class="delete">{`-${diffSummary.value.removed}`}</span>
            </span>
          )}
        </div>
        <div class="version-preview-body">{renderPreview()}</div>
      </div>
    );
  },
});
