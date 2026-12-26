import { computed, defineComponent, type PropType } from 'vue';
import { Popup } from 'tdesign-vue-next/es/popup';
import { Button } from 'tdesign-vue-next/es/button';
import { useEditorPanels } from '../composables/useEditorPanels';
import { t } from '../../i18n';
import type { ClientEditor } from '../composables/useEditorAdapter';

export default defineComponent({
  name: 'DocumentStats',
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  setup(props) {
    const { popup } = useEditorPanels();
    const stats = computed(() => {
      const text = props.editor.content.value;
      const counts = props.editor.cherry.value?.editor?.wordCount?.(1);
      if (counts) return counts;
      return {
        characters: text.replace(/\s/g, '').length,
        words:
          text.match(
            /[a-zA-Z][a-zA-Z-]*|[\u4e00-\u9fa5\u3001\u3002\uff01\uff0c\uff1b\uff1a\u201c\u201d\u2018\u2019\u300a\u300b\u3008\u3009\u3010\u3011\u300e\u300f\u300c\u300d\uff08\uff09\u2014\u2026\u2013\uff0e]/g,
          )?.length ?? 0,
        lines: text.split(/\r\n?|\n/).length,
      };
    });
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
