import { defineComponent, ref, shallowRef, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Popup } from 'tdesign-vue-next/es/popup';
import { CodeIcon, DownloadIcon, CatalogIcon, MobileIcon, PaletteIcon } from 'tdesign-icons-vue-next';
import { t } from '../i18n';
import { buildThemeList, currentTheme, selectTheme } from '../services/theme';
import { usePreferencesStore } from '../store';
import { notifyError } from '../utils/notifications';
import { exportMilkdown, runCherryExport, type ExportType } from './composables/useCherryExport';
import { useEditorPanels } from './composables/useEditorPanels';
import type { ClientEditor } from './composables/useEditorAdapter';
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
    const headings = shallowRef<HTMLElement[]>([]);
    watch(
      () => props.editor.cherry.value,
      () => {
        mobile.value = false;
      },
    );
    watch(panel, (active) => {
      headings.value =
        active === 'outline'
          ? Array.from(
              document.querySelectorAll<HTMLElement>('#milkdown-editor .milkdown-editor-root :is(h1,h2,h3,h4,h5,h6)'),
            )
          : [];
      const cherry = props.editor.cherry.value;
      if (cherry?.wrapperDom?.querySelector('.cherry-flex-toc__full')) cherry.toggleToc('pure');
    });
    const runExport = (type: ExportType) => {
      panel.value = null;
      const { editor } = props;
      void editor
        .run(async () => {
          if (editor.cherry.value) await runCherryExport(editor.cherry.value, type);
          else await exportMilkdown(editor.getMarkdown(), type === 'html' ? editor.getMilkdownHTML() : undefined);
        })
        .catch((error) => notifyError(t('export.failed', { error: String(error) })));
    };
    const toggleMobile = () => {
      const preview = props.editor.cherry.value?.previewer;
      if (!preview) return;
      panel.value = null;
      preview.removeScroll();
      try {
        preview.changePreviewToMobile(!preview.isMobilePreview);
        mobile.value = preview.isMobilePreview;
      } finally {
        preview.bindScroll();
      }
    };
    const renderOutline = () => (
      <div class="editor-menu editor-outline">
        {headings.value.length
          ? headings.value.map((el, i) => (
              <Button
                key={i}
                variant="text"
                style={{ paddingLeft: `${(Number(el.tagName[1]) - 1) * 12 + 8}px` }}
                onClick={() => {
                  el.scrollIntoView({ block: 'start' });
                  panel.value = null;
                }}
              >
                {el.textContent}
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
              selectTheme(className, props.editor.cherry.value);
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
      const cherry = props.editor.cherry.value;
      if (!cherry) return null;
      const wrap = cherry.getCodeWrap() === 'wrap';
      return (
        <div class="editor-menu">
          <Button
            variant="text"
            aria-pressed={wrap}
            onClick={() => {
              cherry.setCodeWrap(wrap ? 'nowrap' : 'wrap');
              panel.value = null;
            }}
          >
            {t('tools.wrap')}
          </Button>
          {codeThemes.map((name) => (
            <Button
              key={name}
              variant="text"
              aria-pressed={cherry.wrapperDom?.dataset.codeBlockTheme === name}
              onClick={() => {
                cherry.setCodeBlockTheme(name);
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
