import type { Mode } from '@/services/ai/skills';
import { type PropType, computed, defineComponent, ref } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Input } from 'tdesign-vue-next/es/input';
import { Collapse, CollapsePanel } from 'tdesign-vue-next/es/collapse';
import { DeleteIcon } from 'tdesign-icons-vue-next';
import { useAi } from '@/composables/useAi';
import type { Generation } from '@/services/ai/generationHistory';
import { t } from '@/i18n';
import { notifyError } from '@/utils/notifications';

export default defineComponent({
  props: { running: { type: Object as PropType<Set<Mode>>, required: true } },
  emits: { close: () => true, open: (_record: Generation, _reuse: boolean) => true },
  setup(props, { emit }) {
    const history = useAi().generations;
    const search = ref('');
    const deleting = ref<Generation>();
    const groups = computed(() => {
      const q = search.value.trim().toLowerCase();
      return [...history.groups.value.values()].filter((group) =>
        group.some((item) =>
          [item.instruction, item.skill, item.text, item.model].some((v) => v.toLowerCase().includes(q)),
        ),
      );
    });
    async function remove() {
      const item = deleting.value;
      deleting.value = undefined;
      if (!item) return;
      try {
        await history.remove(item);
      } catch {
        notifyError(t('settings.saveFailed'));
      }
    }
    return () => (
      <section class="ai-library">
        <div class="ai-row">
          <strong>{t('ai.history')}</strong>
          <Button size="small" variant="outline" onClick={() => emit('close')}>
            {t('common.close')}
          </Button>
        </div>
        <Input
          clearable
          placeholder={t('ai.searchHistory')}
          value={search.value}
          onChange={(v) => (search.value = String(v))}
        />
        <small>{t('ai.historyNotice')}</small>
        {history.failed.value && (
          <Button variant="outline" theme="danger" onClick={() => void history.load()}>
            {t('ai.historyError')}
          </Button>
        )}
        {!groups.value.length && <small>{t('ai.historyEmpty')}</small>}
        <div class="ai-scroll">
          <Collapse expandIconPlacement="right">
            {groups.value.map((group) => {
              const first = group[0];
              return (
                <CollapsePanel
                  key={first.id}
                  value={first.id}
                  header={() => (
                    <div class="ai-group-title">
                      <b>{first.instruction || first.text.slice(0, 38)}</b>
                      <small>
                        {first.skill} · {t('ai.versions', { count: group.length })} ·{' '}
                        {new Date(first.time).toLocaleDateString()}
                      </small>
                    </div>
                  )}
                >
                  {group.map((item) => (
                    <article class="ai-record" key={item.id}>
                      <small>
                        {new Date(item.time).toLocaleString()} · {item.model} {item.partial && t('ai.partial')}
                      </small>
                      <p>{item.text.slice(0, 100)}</p>
                      <div class="ai-row">
                        <Button
                          size="small"
                          variant="outline"
                          theme="primary"
                          disabled={props.running.has(item.mode)}
                          onClick={() => emit('open', item, false)}
                        >
                          {t('ai.openResult')}
                        </Button>
                        <Button
                          size="small"
                          variant="outline"
                          disabled={props.running.has(item.mode)}
                          onClick={() => emit('open', item, true)}
                        >
                          {t('ai.useRequest')}
                        </Button>
                        <Button
                          shape="square"
                          variant="text"
                          size="small"
                          theme="danger"
                          aria-label={t('ai.deleteRecord')}
                          disabled={history.status.value[item.id] === 'saving'}
                          onClick={() => (deleting.value = item)}
                        >
                          <DeleteIcon />
                        </Button>
                      </div>
                    </article>
                  ))}
                </CollapsePanel>
              );
            })}
          </Collapse>
        </div>
        <Dialog
          placement="center"
          width="min(400px,94vw)"
          visible={!!deleting.value}
          header={t('ai.recordDelete')}
          cancelBtn={t('common.cancel')}
          confirmBtn={{ theme: 'danger', content: t('ai.confirm') }}
          onClose={() => (deleting.value = undefined)}
          onConfirm={() => void remove()}
        >
          {deleting.value?.text.slice(0, 100)}
        </Dialog>
      </section>
    );
  },
});
