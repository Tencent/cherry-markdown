import { defineComponent, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { t } from '../../i18n';
import type { ClientEditor } from '../../composables/useEditorAdapter';

type CodeSettings = NonNullable<ReturnType<ClientEditor['codeSettings']>>;

const codeThemes = [
  'default',
  'dark',
  'one-light',
  'one-dark',
  'vs-light',
  'vs-dark',
  'solarized-light',
  'tomorrow-night',
  'okaidia',
  'twilight',
  'coy',
];

export default defineComponent({
  name: 'CodeSettingsMenu',
  props: { settings: { type: Object as PropType<CodeSettings>, required: true } },
  emits: { close: () => true },
  setup(props, { emit }) {
    const codeLabel = (name: string) => {
      if (name === 'default') return t('editor.light');
      if (name === 'dark') return t('editor.dark');
      return name.replace(/-/g, ' ');
    };
    return () => {
      const code = props.settings;
      const { wrap } = code;
      return (
        <div class="editor-menu">
          <Button
            variant="text"
            aria-pressed={wrap}
            onClick={() => {
              code.setWrap(!wrap);
              emit('close');
            }}
          >
            {t('tools.wrap')}
          </Button>
          {codeThemes.map((name) => (
            <Button
              key={name}
              variant="text"
              aria-pressed={code.theme === name}
              onClick={() => {
                code.setTheme(name);
                emit('close');
              }}
            >
              {codeLabel(name)}
            </Button>
          ))}
        </div>
      );
    };
  },
});
