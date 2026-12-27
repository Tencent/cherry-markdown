import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { t } from '../../i18n';
import type { ExportType } from '../../services/export/shared';

export default defineComponent({
  name: 'ExportMenu',
  props: { formats: { type: Array as PropType<readonly ExportType[]>, required: true } },
  emits: { select: (_format: ExportType) => true },
  setup(props, { emit }) {
    return () => {
      const labels = {
        markdown: 'Markdown',
        html: 'HTML',
        pdf: 'PDF',
        word: t('tools.word'),
        screenShot: t('tools.image'),
      };

      return (
        <div class="editor-menu">
          {props.formats.map((format) => (
            <Button key={format} variant="text" onClick={() => emit('select', format)}>
              {labels[format]}
            </Button>
          ))}
        </div>
      );
    };
  },
});
