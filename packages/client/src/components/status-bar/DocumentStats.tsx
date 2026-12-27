import { computed, defineComponent, type PropType } from 'vue';
import { Popup } from 'tdesign-vue-next/es/popup';
import { Button } from 'tdesign-vue-next/es/button';
import { useEditorPanels } from '../../composables/useEditorPanels';
import { t } from '../../i18n';
import type { ClientEditor } from '../../composables/useEditorAdapter';

export default defineComponent({
  name: 'DocumentStats',
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  setup(props) {
    const { popup } = useEditorPanels();
    const stats = computed(() => props.editor.getStatistics());
    return () => {
      const labels = [
        t('status.chars', { count: stats.value.characters ?? 0 }),
        t('status.words', { count: stats.value.words ?? 0 }),
        t('status.lines', { count: stats.value.lines ?? 0 }),
      ];
      return (
        <Popup
          {...popup('stats')}
          placement="top-right"
          content={() => (
            <div class="stats-detail">
              {labels.map((label) => (
                <div key={label}>{label}</div>
              ))}
            </div>
          )}
        >
          <Button size="small" variant="text" class="status-action document-stats">
            {labels[0]}
          </Button>
        </Popup>
      );
    };
  },
});
