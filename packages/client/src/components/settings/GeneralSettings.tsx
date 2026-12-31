import { Button } from 'tdesign-vue-next/es/button';
import { useUpdater } from '@/composables/useUpdater';
import { defineComponent } from 'vue';
import { Switch } from 'tdesign-vue-next/es/switch';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { useDirectoryStore } from '@/store';
import { useSettingsDraft } from './useSettingsSession';
import { LOCALE_OPTIONS, t } from '@/i18n';

export default defineComponent({
  name: 'GeneralSettings',
  setup() {
    const draft = useSettingsDraft();
    const updater = useUpdater();
    const directory = useDirectoryStore();
    return () => (
      <>
        <section class="settings-section">
          <h4>{t('settings.language')}</h4>
          <p>{t('settings.languageHint')}</p>
          <RadioGroup
            value={draft.display.locale}
            theme="button"
            variant="default-filled"
            name="ui-locale"
            options={LOCALE_OPTIONS}
            onChange={(next) => {
              const locale = LOCALE_OPTIONS.find((opt) => opt.value === next)?.value;
              if (locale) draft.display.locale = locale;
            }}
          />
        </section>
        <section class="settings-section">
          <h4>{t('sidebar.explorer')}</h4>
          <div class="settings-toggle">
            {t('settings.showHidden')}
            <Switch
              aria-label={t('settings.showHidden')}
              value={draft.display.explorerShowHiddenItems}
              onChange={(value) => {
                draft.display.explorerShowHiddenItems = value === true;
              }}
            />
          </div>
          {!directory.currentPath && (
            <p role="status">
              {draft.display.explorerShowHiddenItems
                ? t('settings.hiddenShownOnOpen')
                : t('settings.hiddenOmittedOnOpen')}
            </p>
          )}
        </section>
        {updater && updater.mode !== 'disabled' && (
          <section class="settings-section">
            <h4>{t('update.title')}</h4>
            <div class="settings-toggle">
              {t('update.current')} {updater.current}
              <Button
                variant="outline"
                disabled={!updater.checking && updater.settingsPending}
                onClick={() => (updater.checking ? updater.cancel() : void updater.check(true))}
              >
                {updater.checking ? t('common.cancel') : t('update.check')}
              </Button>
            </div>
            <div class="settings-toggle">
              {t('update.auto')}
              <Switch
                aria-label={t('update.auto')}
                value={draft.display.autoCheckUpdates}
                onChange={(value) => {
                  draft.display.autoCheckUpdates = value === true;
                }}
              />
            </div>
            {updater.settingsPending && <p>{t('update.settings')}</p>}
            {updater.lastCheck > 0 && (
              <p>
                {t('update.last')} {new Date(updater.lastCheck).toLocaleString()}
              </p>
            )}
          </section>
        )}
      </>
    );
  },
});
