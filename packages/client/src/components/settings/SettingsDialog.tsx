import { useUpdater } from '@/composables/useUpdater';
import { defineComponent, ref, watch, watchEffect } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Tabs, TabPanel } from 'tdesign-vue-next/es/tabs';
import { SettingIcon, KeyboardIcon, EditIcon, ImageIcon, AiEdit1Icon, AppIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { notifyError, notifySuccess } from '@/utils/notifications';
import GeneralSettings from './GeneralSettings';
import EditorSettings from './EditorSettings';
import HostingSettings from './HostingSettings';
import { leaveSkill, useSettingsSession } from './useSettingsSession';
import ModelSettings from './ModelSettings';
import CompletionSettings from './CompletionSettings';
import SkillSettings from './SkillSettings';
import './settings.css';
import './ai-settings.css';

const sections = [
  { key: 'general', icon: SettingIcon, panel: GeneralSettings },
  { key: 'editor', icon: EditIcon, panel: EditorSettings },
  { key: 'hosting', icon: ImageIcon, panel: HostingSettings },
  { key: 'ai', icon: AiEdit1Icon, panel: ModelSettings },
  { key: 'completion', icon: KeyboardIcon, panel: CompletionSettings },
  { key: 'skills', icon: AppIcon, panel: SkillSettings },
] as const;

export default defineComponent({
  name: 'SettingsDialog',
  props: { initialSection: { type: String, default: 'general' }, visible: { type: Boolean, required: true } },
  emits: { tryCompletion: () => true, close: () => true },
  setup(props, { emit }) {
    const { save, draft, close, dirty } = useSettingsSession(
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
    const updater = useUpdater();
    watchEffect(() => {
      if (updater) updater.settingsPending = props.visible && (saving.value || draft.credential.checking || dirty());
    });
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
      if (activeSection.value === 'completion' && draft.ai.completion.enabled) emit('tryCompletion');
    };
    function saveLabel() {
      if (activeSection.value === 'skills') return t('ai.done');
      if (activeSection.value === 'completion' && draft.ai.completion.enabled) return t('ai.try');
      return t('settings.save');
    }
    return () => (
      <>
        <Dialog
          closeOnEscKeydown={!draft.skillConfirmation}
          placement="center"
          visible={props.visible}
          destroyOnClose
          width="min(880px, 96vw)"
          header={t('common.settings')}
          onClose={() => {
            if (!saving.value) close(() => emit('close'));
          }}
          footer={false}
        >
          <div class="settings-shell" inert={saving.value}>
            <footer class="settings-actions">
              <div id="settings-skill-actions" hidden={!draft.skillEditor} />
              {!draft.skillEditor && (
                <>
                  {activeSection.value !== 'skills' && (
                    <Button variant="outline" onClick={() => close(() => emit('close'))}>
                      {t('common.cancel')}
                    </Button>
                  )}
                  <Button
                    theme="primary"
                    loading={saving.value}
                    disabled={draft.credential.checking}
                    onClick={() => (activeSection.value === 'skills' ? close(() => emit('close')) : void handleSave())}
                  >
                    {saveLabel()}
                  </Button>
                </>
              )}
            </footer>
            <Tabs
              class="settings-dialog"
              placement="left"
              value={activeSection.value}
              onChange={(value) => {
                if (value !== activeSection.value) leaveSkill(draft, () => (activeSection.value = String(value)));
              }}
            >
              {sections.map(({ key, icon: Icon, panel: Panel }) => (
                <TabPanel
                  lazy
                  destroyOnHide={false}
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
