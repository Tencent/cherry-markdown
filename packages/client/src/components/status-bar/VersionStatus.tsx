import type { SnapshotState } from '@/services/snapshotQueue';
import { HistoryIcon } from 'tdesign-icons-vue-next';
import { defineComponent, type PropType } from 'vue';
import { Loading } from 'tdesign-vue-next/es/loading';
import { Button } from 'tdesign-vue-next/es/button';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { t } from '@/i18n';
import { formatFullTime } from './time';

export default defineComponent({
  name: 'VersionStatus',
  props: {
    snapshotState: { type: String as PropType<SnapshotState>, default: 'idle' },
    lastAutoSavedAt: { type: Number as PropType<number | null>, default: null },
    historyOpen: Boolean,
  },
  emits: { toggleVersionHistory: () => true },
  setup(props, { emit }) {
    const busy = () => props.snapshotState === 'pending' || props.snapshotState === 'saving';
    function hint() {
      if (props.snapshotState === 'error') return t('history.saveFailed');
      if (props.snapshotState === 'saving') return t('history.saving');
      if (props.snapshotState === 'pending') return t('history.waiting');
      return props.lastAutoSavedAt
        ? t('status.snapshotHint', { time: formatFullTime(props.lastAutoSavedAt) })
        : t('status.historyHint');
    }
    return () => (
      <Tooltip placement="top" content={hint()}>
        <Button
          variant="text"
          size="small"
          type="button"
          class="status-action status-action-history"
          aria-pressed={props.historyOpen}
          aria-busy={busy()}
          aria-label={t('status.history')}
          onClick={() => emit('toggleVersionHistory')}
        >
          <span class="snapshot-icon" data-state={props.snapshotState} role="status" aria-label={hint()}>
            {busy() ? <Loading size="18px" /> : <HistoryIcon size="16px" />}
          </span>
          <span class="status-action-label">{t('status.history')}</span>
        </Button>
      </Tooltip>
    );
  },
});
