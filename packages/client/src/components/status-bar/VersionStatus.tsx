import { HistoryIcon } from 'tdesign-icons-vue-next';
import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { t } from '../../i18n';
import { formatFullTime } from './time';

export default defineComponent({
  name: 'VersionStatus',
  props: { lastAutoSavedAt: { type: Number as PropType<number | null>, default: null }, hasVersion: Boolean },
  emits: { openVersionHistory: () => true },
  setup(props, { emit }) {
    return () =>
      props.hasVersion ? (
        <Tooltip
          placement="top"
          content={
            props.lastAutoSavedAt
              ? t('status.snapshotHint', { time: formatFullTime(props.lastAutoSavedAt) })
              : t('status.historyHint')
          }
        >
          <Button
            variant="text"
            size="small"
            type="button"
            class="status-action status-action-history"
            aria-label={t('status.history')}
            onClick={() => emit('openVersionHistory')}
          >
            <HistoryIcon size="15px" />
            <span class="status-action-label">{t('status.history')}</span>
          </Button>
        </Tooltip>
      ) : null;
  },
});
