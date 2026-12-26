import { HistoryIcon } from 'tdesign-icons-vue-next';
import { defineComponent, ref, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import { t } from '../../i18n';
import { formatFullTime, formatClockTime } from './time';

export default defineComponent({
  name: 'VersionStatus',
  props: { lastAutoSavedAt: { type: Number as PropType<number | null>, default: null }, hasVersion: Boolean },
  emits: { openVersionHistory: () => true },
  setup(props, { emit }) {
    const visibleAutoSavedAt = ref<number | null>(null);
    watch(
      () => props.lastAutoSavedAt,
      (time, _, onCleanup) => {
        visibleAutoSavedAt.value = time;
        if (!time) return;
        const timer = setTimeout(() => {
          visibleAutoSavedAt.value = null;
        }, 3000);
        onCleanup(() => clearTimeout(timer));
      },
      { immediate: true },
    );
    return () => (
      <>
        {visibleAutoSavedAt.value ? (
          <span
            class="auto-saved-hint"
            title={t('status.snapshotHint', {
              time: formatFullTime(visibleAutoSavedAt.value),
            })}
          >
            <span class="auto-saved-dot" />
            {t('status.snapshot', {
              time: formatClockTime(visibleAutoSavedAt.value),
            })}
          </span>
        ) : null}
        {visibleAutoSavedAt.value ? <span class="status-sep" /> : null}
        {props.hasVersion ? (
          <Tooltip placement="top" content={t('status.historyHint')}>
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
        ) : null}
      </>
    );
  },
});
