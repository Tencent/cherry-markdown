import { Teleport, h, defineComponent, ref, computed, onBeforeUnmount, watch } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Input } from 'tdesign-vue-next/es/input';
import { Textarea } from 'tdesign-vue-next/es/textarea';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { useAi } from '@/composables/useAi';
import { cloneAi } from '@/services/aiSettings';
import { notifyError } from '@/utils/notifications';
import { Switch } from 'tdesign-vue-next/es/switch';
import {
  Edit1Icon,
  AiEdit1Icon,
  FileSearchIcon,
  AppIcon,
  AddIcon,
  DeleteIcon,
  RollbackIcon,
} from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import { defaults, parseSkills, type Skill, type Mode } from '@/services/ai';
import { leaveSkill, useSettingsDraft } from '../settings/useSettingsSession';

export default defineComponent({
  setup() {
    const settings = useSettingsDraft();
    const prefs = computed(() => settings.ai);
    const draft = ref<Skill>();
    const importing = ref(false);
    const json = ref('');
    const index = ref(-1);
    const builtin = ref(false);
    const error = ref('');
    const ai = useAi();
    function persist() {
      try {
        ai.saveSkills(prefs.value);
        return true;
      } catch {
        const { skills, builtins } = cloneAi(ai.preferences.value);
        Object.assign(prefs.value, { skills, builtins });
        notifyError(t('settings.saveFailed'));
        return false;
      }
    }
    function back() {
      settings.skillEditor = undefined;
      draft.value = undefined;
      importing.value = false;
      error.value = '';
      json.value = '';
    }
    watch(prefs, back);
    onBeforeUnmount(back);
    function edit(isDefault: boolean, i: number) {
      builtin.value = isDefault;
      index.value = i;
      draft.value =
        i === -1
          ? { name: '', mode: 'polish', prompt: '', enabled: true }
          : { ...(isDefault ? prefs.value.builtins : prefs.value.skills)[i] };
      const initial = JSON.stringify(draft.value);
      settings.skillEditor = { dirty: () => JSON.stringify(draft.value) !== initial, reset: back };
    }
    function store() {
      try {
        const items = parseSkills(importing.value ? JSON.parse(json.value) : [draft.value]);
        const group = builtin.value ? prefs.value.builtins : prefs.value.skills;
        const names = new Set(
          [prefs.value.builtins, prefs.value.skills].flatMap((list) =>
            list.filter((_, i) => list !== group || i !== index.value).map((s) => s.name),
          ),
        );
        if (!items.length) throw new Error();
        for (const skill of items) {
          if (names.has(skill.name)) throw new Error();
          names.add(skill.name);
        }
        if (index.value < 0) group.push(...items);
        else [group[index.value]] = items;
        if (persist()) back();
      } catch {
        error.value = t(importing.value ? 'ai.invalidJson' : 'ai.badSkill');
      }
    }
    function remove(skill: Skill) {
      settings.skillConfirmation = {
        title: t('ai.delete'),
        message: t('ai.deleteSkillHint', { name: skill.name }),
        confirm: t('ai.confirm'),
        danger: true,
        run: () => {
          const i = prefs.value.skills.indexOf(skill);
          if (i >= 0) {
            prefs.value.skills.splice(i, 1);
            if (!persist()) return;
          }
          back();
        },
      };
    }
    const formTitle = computed(() => {
      if (importing.value) return t('ai.import');
      return t(index.value < 0 ? 'ai.new' : 'ai.edit');
    });
    const canRestore = computed(() => {
      if (!builtin.value || !draft.value) return false;
      const preset = defaults()[index.value];
      return draft.value.name !== preset.name || draft.value.prompt !== preset.prompt;
    });
    function restore() {
      const preset = defaults()[index.value];
      settings.skillConfirmation = {
        title: t('ai.restore'),
        message: t('ai.restoreSkillHint', { name: preset.name }),
        confirm: t('ai.restore'),
        danger: false,
        run: () => {
          draft.value = { ...draft.value!, name: preset.name, prompt: preset.prompt };
          error.value = '';
        },
      };
    }
    function group(isDefault: boolean) {
      const list = isDefault ? prefs.value.builtins : prefs.value.skills;
      const icons = [Edit1Icon, AiEdit1Icon, FileSearchIcon];
      return (
        <>
          <div class="ai-settings-row">
            <strong>{t(isDefault ? 'ai.builtin' : 'ai.mine')}</strong>
            <small>{list.length}</small>
          </div>
          <div class="skill-list">
            {!list.length && <small>{t('ai.noSkills')}</small>}
            {list.map((s, i) => {
              const icon = isDefault ? icons[i] : AppIcon;
              return (
                <div class="ai-settings-row skill-item" key={i}>
                  <span class="skill-icon">{h(icon)}</span>
                  <div>
                    <b>{s.name}</b>
                    <small>{t(isDefault ? `ai.${s.mode}Help` : `ai.${s.mode}`)}</small>
                  </div>
                  <Switch
                    aria-label={s.name}
                    value={s.enabled !== false}
                    onChange={(v) => {
                      list[i].enabled = !!v;
                      persist();
                    }}
                  />
                  <Button
                    variant="text"
                    shape="square"
                    aria-label={`${t('ai.edit')} ${s.name}`}
                    onClick={() => edit(isDefault, i)}
                  >
                    <Edit1Icon />
                  </Button>
                  {!isDefault && (
                    <Button
                      variant="text"
                      theme="danger"
                      shape="square"
                      {...{ title: t('ai.delete') }}
                      aria-label={`${t('ai.delete')} ${s.name}`}
                      onClick={() => remove(s)}
                    >
                      <DeleteIcon />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      );
    }
    function list() {
      return (
        <>
          <div class="ai-settings-row">
            <small style={{ marginRight: 'auto' }}>{t('ai.instant')}</small>
            <Button
              variant="outline"
              onClick={() => {
                importing.value = true;
                index.value = -1;
                builtin.value = false;
                settings.skillEditor = { dirty: () => !!json.value.trim(), reset: back };
              }}
            >
              {t('ai.import')}
            </Button>
            <Button theme="primary" icon={() => <AddIcon />} onClick={() => edit(false, -1)}>
              {t('ai.new')}
            </Button>
          </div>
          {group(true)}
          {group(false)}
        </>
      );
    }
    function form() {
      const s = draft.value!;
      return (
        <>
          <label class="settings-field">
            {t('ai.name')}
            <Input maxlength={32} value={s.name} onChange={(v) => (s.name = String(v))} />
          </label>
          <label class="settings-field">
            {t('ai.behavior')}
            <RadioGroup
              theme="button"
              value={s.mode}
              disabled={builtin.value}
              options={defaults().map((item) => ({ value: item.mode, label: item.name }))}
              onChange={(v) => (s.mode = v as Mode)}
            />
          </label>
          <label class="settings-field">
            {t('ai.prompt')}
            <Textarea value={s.prompt} autosize={{ minRows: 4, maxRows: 7 }} onChange={(v) => (s.prompt = String(v))} />
            <small>{t(`ai.${s.mode}Help`)}</small>
          </label>
        </>
      );
    }
    function actions() {
      return (
        <div class="ai-settings-row skill-actions">
          {draft.value && !builtin.value && index.value >= 0 && (
            <Button variant="text" theme="danger" onClick={() => remove(prefs.value.skills[index.value])}>
              {t('ai.delete')}
            </Button>
          )}
          <Button variant="outline" style={{ marginLeft: 'auto' }} onClick={() => leaveSkill(settings)}>
            {t('common.cancel')}
          </Button>
          <Button theme="primary" onClick={store}>
            {t(importing.value ? 'ai.import' : 'ai.save')}
          </Button>
        </div>
      );
    }
    return () => (
      <section class="ai-settings settings-form">
        {(draft.value || importing.value) && (
          <div class="ai-settings-row">
            <strong>{formTitle.value}</strong>
            {canRestore.value && (
              <Button size="small" variant="text" icon={() => <RollbackIcon />} onClick={restore}>
                {t('ai.restore')}
              </Button>
            )}
          </div>
        )}
        {draft.value && form()}
        {importing.value && (
          <label class="settings-field">
            {t('ai.importJson')}
            <Textarea
              value={json.value}
              autosize={{ minRows: 8, maxRows: 13 }}
              onChange={(v) => (json.value = String(v))}
            />
          </label>
        )}
        {!importing.value && !draft.value && list()}
        {error.value && <div role="alert">{error.value}</div>}
        {(draft.value || importing.value) && <Teleport to="#settings-skill-actions">{actions()}</Teleport>}
      </section>
    );
  },
});
