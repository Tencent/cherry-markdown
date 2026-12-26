import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Tabs, TabPanel } from 'tdesign-vue-next/es/tabs';
import { SettingIcon, EditIcon, ImageIcon } from 'tdesign-icons-vue-next';
import { defineComponent } from 'vue';
import { t } from '../../i18n';
import GeneralSettings from './settings/GeneralSettings';
import EditorSettings from './settings/EditorSettings';
import HostingSettings from './settings/HostingSettings';
import { useSettingsSession } from './settings/draft';
import './settings-dialog.css';

const sections = [
  { key: 'general', icon: SettingIcon, panel: GeneralSettings },
  { key: 'editor', icon: EditIcon, panel: EditorSettings },
  { key: 'hosting', icon: ImageIcon, panel: HostingSettings },
] as const;

export default defineComponent({
  name: 'SettingsDialog',
  props: { visible: { type: Boolean, required: true } },
  emits: { close: () => true },
  setup(props, { emit }) {
    const save = useSettingsSession(() => props.visible);
    const handleSave = () => {
      save();
      emit('close');
    };
    return () => (
      <Dialog
        placement="center"
        visible={props.visible}
        destroyOnClose
        width="min(748px, 94vw)"
        header={t('common.settings')}
        onClose={() => emit('close')}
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
