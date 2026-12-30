import { onMounted, computed, defineComponent, ref, watch, type PropType } from 'vue';
import { Button } from 'tdesign-vue-next/es/button';
import { Dialog } from 'tdesign-vue-next/es/dialog';
import { Loading } from 'tdesign-vue-next/es/loading';
import { RadioGroup } from 'tdesign-vue-next/es/radio';
import { Select } from 'tdesign-vue-next/es/select';
import { Switch } from 'tdesign-vue-next/es/switch';
import { Tooltip } from 'tdesign-vue-next/es/tooltip';
import {
  HistoryIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  CloseIcon,
  InfoCircleIcon,
  SettingIcon,
  RollbackIcon,
} from 'tdesign-icons-vue-next';
import { usePreferencesStore, SNAPSHOT_DELAYS } from '@/store/preferences';
import { t } from '@/i18n';
import { formatVersionLabel, type VersionRecord } from '@/services/localVersions';
import { compareDocument } from '@/services/review';
import type { Review } from '@/composables/useReview';
import type { Comparison } from '../review/useComparison';
import HistoryPanes from './HistoryPanes';
import { totals } from './historyRows';
import './history.css';

function checkpoint(item: VersionRecord) {
  if (item.checkpoint === 'manual') return t('review.manual');
  if (item.checkpoint === 'ai') return t('review.beforeAi');
  if (item.checkpoint === 'history') return t('review.beforeRestore');
  return t('review.auto');
}

const chars = (count: number) => t('status.chars', { count });
const label = (title: string) => ({ title, 'aria-label': title });
export default defineComponent({
  props: {
    review: { type: Object as PropType<Review>, required: true },
    comparison: { type: Object as PropType<Comparison>, required: true },
  },
  setup(props) {
    const { review, comparison } = props;
    const { history, filePath, compareLive, parts, changes, current, jump, pending, failed, proposal } = comparison;
    const draft = review.live;
    const preferences = usePreferencesStore();
    const source = ref(false);
    const sync = ref(true);
    const modal = ref<'settings' | 'rules' | 'restore' | 'stale' | 'failed'>();
    const target = ref<VersionRecord>();
    const active = history.activeVersion;
    const stats = computed(() => totals(changes.value));
    const targetStats = computed(() =>
      compareLive.value && target.value === active.value && !pending.value && !failed.value
        ? stats.value
        : totals(compareDocument(draft.value, target.value?.content ?? '', true)),
    );
    const limit = ref(40);
    const records = history.versions;
    const groups = computed(() => {
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(today.getDate() - 1);
      const days = new Map<string, number[]>();
      for (const [index, v] of records.value.slice(0, limit.value).entries()) {
        const date = new Date(v.createdAt);
        let key = date.toLocaleDateString();
        if (date.toDateString() === today.toDateString()) key = t('history.today');
        else if (date.toDateString() === yesterday.toDateString()) key = t('history.yesterday');
        if (!days.has(key)) days.set(key, []);
        days.get(key)!.push(index);
      }
      return Array.from(days);
    });
    const name = filePath?.split(/[\\/]/).pop() || t('file.untitled');
    function stamp(item: VersionRecord) {
      const i = records.value.indexOf(item);
      const duplicate = [records.value[i + 1], records.value[i - 1]].some(
        (v) => v && Math.floor(v.createdAt / 1000) === Math.floor(item.createdAt / 1000),
      );
      return formatVersionLabel(item) + (duplicate ? `.${String(item.createdAt % 1000).padStart(3, '0')}` : '');
    }
    let baseline = '';
    function ask(item: VersionRecord) {
      target.value = item;
      baseline = draft.value;
      modal.value = 'restore';
    }
    watch(draft, () => {
      if (target.value && modal.value && !review.saving.value) modal.value = 'stale';
    });
    function dismiss() {
      if (review.saving.value) return;
      target.value = undefined;
      modal.value = undefined;
    }
    async function confirm() {
      if (review.saving.value) return;
      if (!target.value || modal.value === 'stale') {
        dismiss();
        return;
      }
      if (draft.value !== baseline) {
        modal.value = 'stale';
        return;
      }
      await review.commit(target.value.content);
      if (review.session.value) modal.value = draft.value === baseline ? 'failed' : 'stale';
    }
    function dialog() {
      const kind = modal.value;
      if (!kind) return null;
      const item = target.value;
      const restore = kind === 'restore' || kind === 'failed';
      return (
        <Dialog
          visible
          placement="center"
          width="min(460px,94vw)"
          header={t(`history.${kind}`)}
          confirmBtn={{
            content: t(
              (
                {
                  restore: 'history.confirm',
                  failed: 'history.retry',
                  stale: 'history.reload',
                  settings: 'history.done',
                  rules: 'history.done',
                } as const
              )[kind],
            ),
            loading: review.saving.value,
          }}
          cancelBtn={restore ? t('common.cancel') : null}
          onClose={dismiss}
          onConfirm={() => void confirm()}
        >
          {kind === 'settings' && (
            <div class="history-delay">
              <span>{t('history.delay')}</span>
              <Select
                size="small"
                aria-label={t('history.delay')}
                value={preferences.snapshotDelayMs}
                options={SNAPSHOT_DELAYS.map((ms) => ({
                  value: ms,
                  label: ms <= 1000 ? `${ms} ms` : `${ms / 1000} s`,
                }))}
                onChange={(value) => preferences.setSnapshotDelay(Number(value))}
              />
              <small>{t('history.delayHint')}</small>
            </div>
          )}
          {kind === 'rules' && (
            <div class="vh-info">
              <p>{t('history.origin')}</p>
              <b>{t('history.retention')}</b>
              <p>{t('history.policy')}</p>
              <b>{t('history.algorithm')}</b>
              <p>{t('history.method')}</p>
            </div>
          )}
          {kind === 'stale' && t('history.changed')}
          {kind === 'failed' && t('history.failure')}
          {restore && item && (
            <div class="vh-info">
              <p>{t('history.replace', { name, time: stamp(item) })}</p>
              <div class="vh-row">
                {checkpoint(item)} · {chars(item.size)} {summary(targetStats.value)}
              </div>
              <p>{t('history.backup')}</p>
            </div>
          )}
        </Dialog>
      );
    }
    function summary(data: ReturnType<typeof totals>) {
      return (
        <>
          <b class="vh-plus">+{data.plus}</b>
          <b class="vh-minus">−{data.minus}</b>
          {t('history.lines')}
        </>
      );
    }
    function entry(item: VersionRecord) {
      const same = item.content === draft.value;
      const time = stamp(item).split(' ')[1];
      const action = t('history.restore');
      const selected = active.value === item;
      return (
        <div key={item.id} class={['vh-item', { selected }]}>
          <Button
            variant="text"
            class="vh-entry"
            aria-pressed={selected}
            onClick={() => (history.activeId.value = item.id)}
          >
            <span>
              <b>{time}</b> {checkpoint(item)}
              <small>
                {chars(item.size)} ·{' '}
                {same
                  ? t('review.same')
                  : item.content
                      .slice(0, 120)
                      .replace(/^#+\s*/, '')
                      .trim() || t('review.empty')}
              </small>
            </span>
          </Button>
          <Tooltip content={same ? t('review.same') : action} placement="left">
            <span>
              <Button
                size="small"
                variant="text"
                theme="primary"
                shape="square"
                aria-label={`${action} ${stamp(item)}`}
                disabled={same || review.saving.value}
                onClick={() => ask(item)}
              >
                <RollbackIcon />
              </Button>
            </span>
          </Tooltip>
        </div>
      );
    }
    function rail() {
      const list = records.value;
      const state = review.snapshotState.value;
      const busy = state === 'pending' || state === 'saving';
      const local = busy ? t('history.saving') : t('history.local', { ms: preferences.snapshotDelayMs });
      return (
        <aside class="vh-rail">
          <div class="vh-row">
            <HistoryIcon />
            <strong>{t('history.timeline')}</strong>
            <Button
              variant="text"
              shape="square"
              {...label(t('history.delay'))}
              onClick={() => (modal.value = 'settings')}
            >
              <SettingIcon />
            </Button>
          </div>
          <small class={['vh-row', { 'vh-minus': state === 'error' }]}>
            {busy ? <Loading size="14px" /> : <i />}
            {state === 'error' ? t('history.saveFailed') : local}
          </small>
          <small>
            {t('review.before')} · {chars(draft.value.length)}
          </small>
          <div class="vh-list">
            {groups.value.map(([day, indices]) => (
              <section key={day}>
                <strong>{day}</strong>
                {indices.map((i) => entry(list[i]))}
              </section>
            ))}
            {limit.value < list.length && (
              <Button block variant="outline" onClick={() => (limit.value += 40)}>
                {t('history.more')}
              </Button>
            )}
          </div>
          <small>{t('history.count', { count: list.length })}</small>
        </aside>
      );
    }
    function exit() {
      if (review.saving.value || modal.value) return;
      if (proposal) review.history.value = false;
      else review.close();
    }
    const workspace = ref<HTMLElement>();
    onMounted(() => workspace.value?.focus());
    const single = computed(() => compareDocument(draft.value, draft.value));
    return () => {
      const busy = pending.value || history.loading.value;
      const error = failed.value || history.loadError.value;
      const n = changes.value.length;
      return (
        <div
          class="vh-workspace"
          tabindex={-1}
          ref={workspace}
          onKeydown={(e) => {
            if (e.key === 'Escape' && !e.isComposing) exit();
          }}
        >
          <header>
            <div class="vh-row">
              <HistoryIcon size="22px" style={{ color: 'var(--client-color-accent)' }} aria-hidden="true" />
              <strong>{t('review.history')}</strong>
              <span title={filePath ?? name}>{name}</span>
            </div>
            <div class="vh-modes">
              <RadioGroup
                theme="button"
                variant="default-filled"
                value={Number(compareLive.value)}
                options={[
                  { value: 0, label: t('history.comparePrevious') },
                  { value: 1, label: t('history.compareLive') },
                ]}
                onChange={(v) => (compareLive.value = v === 1)}
              />
              <RadioGroup
                theme="button"
                variant="default-filled"
                value={Number(source.value)}
                options={[
                  { value: 0, label: t('history.rendered') },
                  { value: 1, label: t('history.source') },
                ]}
                onChange={(v) => (source.value = v === 1)}
              />
            </div>
            <Button
              variant="text"
              icon={() => <CloseIcon />}
              disabled={review.saving.value}
              onClick={() => {
                exit();
              }}
            >
              {t('history.exit')}
            </Button>
          </header>
          <div class="vh-canvas">
            <div class="vh-tools vh-row">
              {!busy && !error && !!n && (
                <div class="vh-row">
                  <b>{t('history.changes', { count: n })}</b>
                  {summary(stats.value)}
                  <Button
                    variant="text"
                    shape="square"
                    size="small"
                    {...label(t('review.prev'))}
                    onClick={() => jump(current.value - 1)}
                  >
                    <ChevronUpIcon />
                  </Button>
                  <span>
                    {current.value + 1} / {n}
                  </span>
                  <Button
                    variant="text"
                    shape="square"
                    size="small"
                    {...label(t('review.next'))}
                    onClick={() => jump(current.value + 1)}
                  >
                    <ChevronDownIcon />
                  </Button>
                </div>
              )}
              {!busy && !error && !n && <span>{t(active.value ? 'history.identical' : 'history.empty')}</span>}
              <div class="vh-row">
                {!!n && (
                  <label class="vh-row">
                    {t('history.sync')}
                    <Switch size="small" value={sync.value} onChange={(v) => (sync.value = !!v)} />
                  </label>
                )}
                <Button
                  size="small"
                  variant="text"
                  icon={() => <InfoCircleIcon />}
                  onClick={() => (modal.value = 'rules')}
                >
                  {t('history.rules')}
                </Button>
              </div>
            </div>
            {busy || error ? (
              <div class="vh-message">
                {busy ? (
                  <Loading text={t('history.loading')} />
                ) : (
                  <>
                    {t('review.failure')}
                    <Button variant="outline" onClick={history.reload}>
                      {t('history.retry')}
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <HistoryPanes
                parts={active.value ? parts.value : single.value}
                source={source.value}
                sync={sync.value}
                current={current.value}
                dual={!!active.value}
                previous={!!active.value && !compareLive.value}
                previousStamp={history.previousVersion.value ? stamp(history.previousVersion.value) : ''}
                stamp={active.value ? stamp(active.value) : ''}
                onJump={jump}
              />
            )}
          </div>
          {rail()}
          {dialog()}
        </div>
      );
    };
  },
});
