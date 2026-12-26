import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Tabs, TabPanel } from 'tdesign-vue-next/es/tabs';
import { SettingIcon, EditIcon, ImageIcon } from 'tdesign-icons-vue-next';
import { defineComponent, provide, reactive, watch } from 'vue';
import { setUILocale, t } from '../../i18n';
import { clampContentFontSize } from '../../store/modal/preferences';
import { useImageBedStore, usePreferencesStore } from '../../store';
import GeneralSettings from './settings/GeneralSettings';
import EditorSettings from './settings/EditorSettings';
import HostingSettings from './settings/HostingSettings';
import { draftKey, readSettings } from './settings/draft';
import './settings-dialog.css';

const sections = [
  { key: 'general', icon: SettingIcon, panel: GeneralSettings },
  { key: 'editor', icon: EditIcon, panel: EditorSettings },
  { key: 'hosting', icon: ImageIcon, panel: HostingSettings },
] as const;

export default defineComponent({
  name: 'SettingsDialog',
  props: { visible: { type: Boolean, required: true } },
  emits: { close: () => true, previewFontSize: (_size: number) => true },
  setup(props, { emit }) {
    const preferences = usePreferencesStore();
    const store = useImageBedStore();
    const draft = reactive(readSettings());
    provide(draftKey, draft);
    watch(
      () => props.visible,
      (visible) => {
        if (visible) {
          Object.assign(draft, readSettings());
        }
      },
    );
    watch(
      () => draft.size,
      (size) => {
        if (props.visible) emit('previewFontSize', clampContentFontSize(size));
      },
    );
    const handleSave = () => {
      store.replaceAll(draft.hosting);
      preferences.setFixedWidthValue(draft.width);
      preferences.setWidthMode(draft.widthMode);
      preferences.setContentFontSize(draft.size);
      preferences.setExplorerShowHiddenItems(draft.showHidden);
      preferences.setLocale(draft.locale);
      emit('close');
    };
    const handleCancel = () => {
      emit('previewFontSize', preferences.contentFontSize);
      setUILocale(preferences.locale);
      emit('close');
    };
    return () => (
      <Dialog
        placement="center"
        visible={props.visible}
        destroyOnClose
        width="min(748px, 94vw)"
        header={t('common.settings')}
        onClose={handleCancel}
        confirmBtn={t('settings.save')}
        cancelBtn={t('common.cancel')}
        onConfirm={handleSave}
      >
        <Tabs class="settings-dialog" placement="left" defaultValue="general">
          {sections.map(({ key, icon: Icon, panel: Panel }) => (
            <TabPanel
              key={key}
              value={key}
              label={() => (
                <span class="settings-tab-label">
                  <Icon />
                  {t(`settings.${key}`)}
                </span>
              )}
            >
              <Panel />
            </TabPanel>
          ))}
        </Tabs>
      </Dialog>
    );
  },
});
