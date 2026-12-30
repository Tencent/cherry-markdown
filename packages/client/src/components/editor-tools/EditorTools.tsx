import { defineComponent, ref, shallowRef, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Popup } from 'tdesign-vue-next/es/popup';
import {
  CodeIcon,
  DownloadIcon,
  CatalogIcon,
  MobileIcon,
  PaletteIcon,
  AiIcon,
  BrowseIcon,
  Edit1Icon,
} from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { buildThemeList, currentTheme } from '@/services/theme';
import { notifyError } from '@/utils/notifications';
import { useEditorPanels } from '@/composables/useEditorPanels';
import { useAi } from '@/composables/useAi';
import CodeSettingsMenu from './CodeSettingsMenu';
import ExportMenu from './ExportMenu';
import type { ExportType } from '@/services/export/shared';
import type { ClientEditor } from '@/composables/useEditorAdapter';
import './editor-tools.css';

const toolLabel = (title: string) => ({ title, 'aria-label': title });

export default defineComponent({
  name: 'EditorTools',
  props: { editor: { type: Object as PropType<ClientEditor>, required: true } },
  setup(props) {
    const { panel, popup } = useEditorPanels();
    const ai = useAi();
    const { activeViewMode, applyViewMode } = props.editor;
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
    const renderCode = () => {
      const settings = props.editor.codeSettings();
      return settings ? (
        <CodeSettingsMenu
          settings={settings}
          onClose={() => {
            panel.value = null;
          }}
        />
      ) : null;
    };
    return () => {
      const wysiwyg = activeViewMode.value === 'wysiwyg';
      const previewOnly = activeViewMode.value === 'previewOnly';
      return (
        <div
          class={['editor-tools', { expanded: panel.value && !['view', 'width', 'stats'].includes(panel.value) }]}
          inert={props.editor.switching.value}
        >
          {!wysiwyg && (
            <Button
              variant="text"
              shape="square"
              {...toolLabel(t(previewOnly ? 'tools.showSource' : 'tools.showPreview'))}
              onClick={() => {
                panel.value = null;
                applyViewMode(previewOnly ? 'editOnly' : 'previewOnly');
              }}
            >
              {previewOnly ? <Edit1Icon /> : <BrowseIcon />}
            </Button>
          )}
          <Button
            variant="text"
            shape="square"
            {...toolLabel(t('ai.title'))}
            aria-pressed={ai.visible.value}
            {...{ onMousedown: (event: MouseEvent) => event.preventDefault() }}
            onClick={() => {
              panel.value = null;
              ai.visible.value = !ai.visible.value;
            }}
          >
            <AiIcon />
          </Button>
          <Popup
            {...popup('export')}
            placement="left-top"
            content={() => <ExportMenu formats={props.editor.exportFormats.value} onSelect={runExport} />}
          >
            <Button variant="text" shape="square" {...toolLabel(t('tools.export'))}>
              <DownloadIcon />
            </Button>
          </Popup>
          {!wysiwyg && activeViewMode.value !== 'editOnly' && (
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
