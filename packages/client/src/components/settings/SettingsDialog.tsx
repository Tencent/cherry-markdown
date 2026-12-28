import { defineComponent, ref, watch } from 'vue';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Tabs, TabPanel } from 'tdesign-vue-next/es/tabs';
import { SettingIcon, EditIcon, ImageIcon, AiEdit1Icon, AppIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { notifyError, notifySuccess } from '@/utils/notifications';
import GeneralSettings from './GeneralSettings';
import EditorSettings from './EditorSettings';
import HostingSettings from './HostingSettings';
import { leaveSkill, useSettingsSession } from './useSettingsSession';
import ModelSettings from '../ai/ModelSettings';
import Skills from '../ai/Skills';
import './settings.css';
import './ai-settings.css';

const sections = [
  { key: 'general', icon: SettingIcon, panel: GeneralSettings },
  { key: 'editor', icon: EditIcon, panel: EditorSettings },
  { key: 'hosting', icon: ImageIcon, panel: HostingSettings },
  { key: 'ai', icon: AiEdit1Icon, panel: ModelSettings },
  { key: 'skills', icon: AppIcon, panel: Skills },
] as const;

export default defineComponent({
  name: 'SettingsDialog',
  props: { initialSection: { type: String, default: 'general' }, visible: { type: Boolean, required: true } },
  emits: { close: () => true },
  setup(props, { emit }) {
    const { save, draft } = useSettingsSession(
      () => props.visible,
      () => props.initialSection === 'editor',
    );
    const activeSection = ref(props.initialSection);
    watch(
      () => props.visible,
      (visible) => {
        if (visible) activeSection.value = props.initialSection;
      },
    );
    const saving = ref(false);
    const handleSave = async () => {
      if (saving.value || draft.skillEditor) return;
      saving.value = true;
      try {
        await save();
      } catch (error) {
        notifyError(
          error instanceof Error && !(error instanceof DOMException) ? error.message : t('settings.saveFailed'),
        );
        return;
      } finally {
        saving.value = false;
      }
      notifySuccess(t('settings.saved'));
      emit('close');
    };
    return () => (
      <>
        <Dialog
          closeOnEscKeydown={!draft.skillConfirmation}
          placement="center"
          visible={props.visible}
          destroyOnClose
          width="min(748px, 94vw)"
          header={t('common.settings')}
          onClose={() => {
            if (!saving.value) leaveSkill(draft, () => emit('close'));
          }}
          footer={!draft.skillEditor}
          confirmBtn={{ content: t('settings.save'), loading: saving.value, disabled: draft.credential.checking }}
          cancelBtn={t('common.cancel')}
          onConfirm={() => void handleSave()}
        >
          <div inert={saving.value}>
            <Tabs
              class={[
                'settings-dialog',
                { 'has-ai': activeSection.value === 'ai' || activeSection.value === 'skills' },
              ]}
              placement="left"
              value={activeSection.value}
              onChange={(value) => {
                if (value !== activeSection.value) leaveSkill(draft, () => (activeSection.value = String(value)));
              }}
            >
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
          </div>
        </Dialog>
        <Dialog
          placement="center"
          visible={!!draft.skillConfirmation}
          width="min(400px, 90vw)"
          header={draft.skillConfirmation?.title}
          confirmBtn={{
            content: draft.skillConfirmation?.confirm,
            theme: draft.skillConfirmation?.danger ? 'danger' : 'primary',
          }}
          cancelBtn={draft.skillConfirmation?.cancel ?? t('common.cancel')}
          onClose={() => (draft.skillConfirmation = undefined)}
          onConfirm={() => {
            const action = draft.skillConfirmation;
            draft.skillConfirmation = undefined;
            action?.run();
          }}
        >
          {draft.skillConfirmation?.message}
        </Dialog>
      </>
    );
  },
});
