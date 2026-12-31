import { inject, onUnmounted, provide, reactive, type InjectionKey, type Ref } from 'vue';
import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import { notifyAction, notifyError, notifyInfo } from '@/utils/notifications';
import { t } from '@/i18n';
import type { useDocumentOperations } from './useDocumentOperations';

type Mode = 'automatic' | 'manual' | 'disabled';
interface Offer {
  version: string;
  notes: string | null;
}
interface Options {
  enabled: () => boolean;
  canPrompt: () => boolean;
  blocked: () => boolean;
  documents: Pick<ReturnType<typeof useDocumentOperations>, 'closing' | 'dirty' | 'saveMarkdown' | 'prepareClose'>;
}

const lastKey = 'cherry.update.last';
const skipKey = 'cherry.update.skip';
const pendingKey = 'cherry.update.pending';
const day = 86400000;
const key: InjectionKey<ReturnType<typeof createUpdater>> = Symbol('updater');
export const useUpdater = () => inject(key);

export function createUpdater(visible: Ref<boolean>, { enabled, canPrompt, blocked, documents }: Options) {
  const { closing } = documents;
  let cancelled = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const state = reactive({
    mode: 'disabled' as Mode,
    current: __APP_VERSION__,
    lastCheck: 0,
    checking: false,
    settingsPending: false,
    downloading: false,
    cancel,
    busy: false,
    visible,
    offer: null as Offer | null,
    progress: '',
    error: '',
    dirty: documents.dirty,
    start,
    stop,
    check,
    dismiss,
    install,
  });

  async function start() {
    if (!isTauri()) return;
    try {
      state.mode = await invoke<Mode>('update_mode');
      if (state.mode === 'disabled') return;
      state.lastCheck = Number(localStorage.getItem(lastKey)) || 0;
      const pending = localStorage.getItem(pendingKey);
      localStorage.removeItem(pendingKey);
      if (pending?.startsWith(`${state.current}:`)) {
        notifyAction(
          t('update.incomplete'),
          { label: t('update.retry'), onClick: () => void check(true) },
          { duration: 0 },
        );
        return;
      }
      schedule();
    } catch (error) {
      console.warn('[updater]', error);
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(() => void check(false), 10000);
  }

  function cancel() {
    if (!state.checking && !state.downloading) return;
    cancelled = true;
    void invoke('cancel_update').catch(console.warn);
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
    cancel();
  }

  function canInstall() {
    if (state.settingsPending) state.error = t('update.settings');
    else if (blocked() || closing.value) state.error = t('update.blocked');
    else return true;
    return false;
  }

  async function check(manual: boolean) {
    if (state.mode === 'disabled' || state.checking || state.visible) return;
    if (!manual && (!enabled() || Date.now() - state.lastCheck < day)) return;
    if (!manual && !canPrompt()) return schedule();
    if (state.settingsPending) return notifyInfo(t('update.settings'));
    cancelled = false;
    state.checking = true;
    try {
      const offer = await invoke<Offer | null>('check_update');
      if (cancelled || stopped || (!manual && !enabled())) return;
      if (!manual && !canPrompt()) return schedule();
      if (state.settingsPending) return notifyInfo(t('update.settings'));
      state.lastCheck = Date.now();
      localStorage.setItem(lastKey, String(state.lastCheck));
      if (!offer) {
        if (manual) notifyInfo(t('update.latest'));
        return;
      }
      if (!manual && localStorage.getItem(skipKey) === offer.version) return;
      state.offer = offer;
      state.error = '';
      state.visible = true;
    } catch (error) {
      if (manual && !cancelled) {
        if (error === 'rate' || error === 'manifest' || error === 'timeout') notifyError(t(`update.${error}`));
        else notifyError(t('update.failed'));
      }
    } finally {
      state.checking = false;
    }
  }

  function dismiss(skip = false) {
    if (state.busy) return;
    if (skip && state.offer) localStorage.setItem(skipKey, state.offer.version);
    state.visible = false;
    state.offer = null;
    void invoke('discard_update').catch(console.warn);
  }

  async function install() {
    if (!state.offer || state.busy) return;
    state.error = '';
    cancelled = false;
    state.busy = true;
    let prepared = false;
    try {
      if (state.mode === 'manual') {
        await openUrl(
          `https://github.com/Tencent/cherry-markdown/releases/tag/%40cherry-markdown%2Fclient%40${encodeURIComponent(
            state.offer.version,
          )}`,
        );
        return;
      }
      if (!canInstall()) return;
      state.downloading = true;
      state.progress = t('update.downloading');
      const progress = new Channel<[number, number | null]>();
      progress.onmessage = ([bytes, total]) => {
        state.progress = total ? `${Math.floor((bytes * 100) / total)}%` : `${(bytes / 1048576).toFixed(1)} MiB`;
      };
      await invoke('download_update', { progress });
      state.downloading = false;
      if (cancelled || !canInstall()) return;
      state.progress = t('update.preparing');
      if (documents.dirty.value && !(await documents.saveMarkdown()).success) {
        state.error = t('update.unsaved');
        return;
      }
      if (documents.dirty.value || !(await documents.prepareClose())) {
        state.error = t('update.unsaved');
        return;
      }
      prepared = true;
      if (state.settingsPending) {
        state.error = t('update.settings');
        return;
      }
      if (documents.dirty.value || blocked()) {
        state.error = t('update.blocked');
        return;
      }
      state.progress = t('update.installing');
      localStorage.setItem(pendingKey, `${state.current}:${state.offer.version}`);
      await invoke('install_update');
    } catch {
      if (prepared) localStorage.removeItem(pendingKey);
      if (!cancelled) dismissAfterFailure();
    } finally {
      if (prepared) closing.value = false;
      state.downloading = false;
      state.busy = false;
      if (cancelled) dismiss();
      state.progress = '';
    }
  }

  function dismissAfterFailure() {
    state.visible = false;
    state.offer = null;
    notifyError(t('update.installFailed'));
  }

  return state;
}

export function provideUpdater(visible: Ref<boolean>, options: Options) {
  const updater = createUpdater(visible, options);
  provide(key, updater);
  onUnmounted(updater.stop);
  return updater;
}
