import { defineComponent, ref, shallowRef, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Popup } from 'tdesign-vue-next/es/popup';
import { CodeIcon, DownloadIcon, CatalogIcon, MobileIcon, PaletteIcon } from 'tdesign-icons-vue-next';
import { t } from '../i18n';
import { buildThemeList, currentTheme } from '../services/theme';
import { usePreferencesStore } from '../store';
import { notifyError } from '../utils/notifications';
import type { ExportType } from '../services/export/shared';
import { useEditorPanels } from '../composables/useEditorPanels';
import type { ClientEditor } from '../composables/useEditorAdapter';
import './editor-tools.css';

const toolLabel = (title: string) => ({ title, 'aria-label': title });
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
const formats: ExportType[] = ['markdown', 'html', 'pdf', 'screenShot', 'word'];

export default defineComponent({
  name: 'EditorTools',
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  setup(props) {
    const { panel, popup } = useEditorPanels();
    const prefs = usePreferencesStore();
    const mobile = ref(false);
    const headings = shallowRef<ReturnType<ClientEditor['getOutline']>>([]);
    watch(props.editor.activeEngine, () => {
      mobile.value = false;
      panel.value = null;
    });
    watch(panel, (active) => {
      headings.value = active === 'outline' ? props.editor.getOutline() : [];
      props.editor.collapseOutline();
    });
    const runExport = (type: ExportType) => {
      panel.value = null;
      void props.editor
        .exportDocument(type)
        .catch((error) => notifyError(t('export.failed', { error: String(error) })));
    };
    const toggleMobile = () => {
      panel.value = null;
      mobile.value = props.editor.toggleMobile();
    };
    const renderOutline = () => (
      <div class="editor-menu editor-outline">
        {headings.value.length
          ? headings.value.map((el, i) => (
              <Button
                key={i}
                variant="text"
                style={{ paddingLeft: `${(el.level - 1) * 12 + 8}px` }}
                onClick={() => {
                  el.jump();
                  panel.value = null;
                }}
              >
                {el.text}
              </Button>
            ))
          : t('tools.noHeadings')}
      </div>
    );
    const renderThemes = () => (
      <div class="editor-menu">
        {buildThemeList().map(({ className, label }) => (
          <Button
            key={className}
            variant="text"
            aria-pressed={className === currentTheme.value}
            onClick={() => {
              props.editor.setTheme(className);
              panel.value = null;
            }}
          >
            {label}
          </Button>
        ))}
      </div>
    );
    const codeLabel = (name: string) => {
      if (name === 'default') return t('editor.light');
      if (name === 'dark') return t('editor.dark');
      return name.replace(/-/g, ' ');
    };
    const renderCode = () => {
      const code = props.editor.codeSettings();
      if (!code) return null;
      const { wrap } = code;
      return (
        <div class="editor-menu">
          <Button
            variant="text"
            aria-pressed={wrap}
            onClick={() => {
              code.setWrap(!wrap);
              panel.value = null;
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
                panel.value = null;
              }}
            >
              {codeLabel(name)}
            </Button>
          ))}
        </div>
      );
    };
    return () => {
      const wysiwyg = props.editor.activeEngine.value === 'milkdown';
      const labels = {
        markdown: 'Markdown',
        html: 'HTML',
        pdf: 'PDF',
        word: t('tools.word'),
        screenShot: t('tools.image'),
      };
      return (
        <div
          class={['editor-tools', { expanded: panel.value && !['view', 'width', 'stats'].includes(panel.value) }]}
          inert={props.editor.switching.value}
        >
          <Popup
            {...popup('export')}
            placement="left-top"
            content={() => (
              <div class="editor-menu">
                {formats
                  .filter((type) => !wysiwyg || type === 'markdown' || type === 'html')
                  .map((type) => (
                    <Button key={type} variant="text" onClick={() => runExport(type)}>
                      {labels[type]}
                    </Button>
                  ))}
              </div>
            )}
          >
            <Button variant="text" shape="square" {...toolLabel(t('tools.export'))}>
              <DownloadIcon />
            </Button>
          </Popup>
          {!wysiwyg && prefs.editorMode !== 'editOnly' && (
            <Button
              variant="text"
              shape="square"
              {...toolLabel(t('tools.mobile'))}
              aria-pressed={mobile.value}
              onClick={toggleMobile}
            >
              <MobileIcon />
            </Button>
          )}
          <Popup {...popup('theme')} placement="left-top" content={renderThemes}>
            <Button variant="text" shape="square" {...toolLabel(t('tools.theme'))}>
              <PaletteIcon />
            </Button>
          </Popup>
          {wysiwyg ? (
            <Popup key="outline" {...popup('outline')} placement="left-top" content={renderOutline}>
              <Button variant="text" shape="square" {...toolLabel(t('tools.outline'))}>
                <CatalogIcon />
              </Button>
            </Popup>
          ) : (
            <Popup key="code" {...popup('code')} placement="left-top" content={renderCode}>
              <Button variant="text" shape="square" {...toolLabel(t('tools.code'))}>
                <CodeIcon />
              </Button>
            </Popup>
          )}
        </div>
      );
    };
  },
});
