import { t } from '@/i18n';

const POSITION_KEY = 'cherry-client-outline-position';

// Cherry 负责目录内容、跳转与折叠。客户端只调整位置和交互提示。
export function attachOutline(wrapper?: HTMLElement) {
  const outline = wrapper?.querySelector<HTMLElement>('.cherry-flex-toc');
  const head = outline?.querySelector<HTMLElement>('.cherry-toc-head');
  if (!wrapper) return;
  // 工具栏在小窗口下会换行，编辑区和右侧浮层都要让出实际高度。
  const toolbar = wrapper.querySelector<HTMLElement>('.cherry-toolbar');
  const observer = new ResizeObserver(() => {
    const height = `${toolbar?.offsetHeight ?? 0}px`;
    wrapper.style.setProperty('--client-toolbar-height', height);
    wrapper.closest<HTMLElement>('.editor-container')?.style.setProperty('--client-tools-top', height);
  });
  if (toolbar) observer.observe(toolbar);
  if (!outline || !head) return () => observer.disconnect();
  const scope = new AbortController();
  const options = { signal: scope.signal };
  const move = (ratio: number) => {
    outline.style.setProperty('--client-outline-y', `${Math.min(1, Math.max(0, ratio)) * 100}%`);
  };
  try {
    const stored = localStorage.getItem(POSITION_KEY);
    if (stored && Number.isFinite(Number(stored))) move(Number(stored));
  } catch {
    // 没有存储权限时使用默认位置。
  }
  const expand = head.querySelector<HTMLElement>('.ch-icon-chevronsLeft');
  const collapse = head.querySelector<HTMLElement>('.ch-icon-chevronsRight');
  head.title = t('toc.drag');
  if (expand) expand.title = t('toc.expand');
  if (collapse) collapse.title = t('toc.collapse');
  for (const button of [expand, collapse]) {
    if (!button) continue;
    button.tabIndex = 0;
    button.setAttribute('role', 'button');
    button.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        button.click();
        (button === expand ? collapse : expand)?.focus();
      },
      options,
    );
  }

  let offset = 0;
  head.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || !event.isPrimary || event.target === expand || event.target === collapse) return;
      offset = event.clientY - outline.getBoundingClientRect().top;
      head.setPointerCapture(event.pointerId);
    },
    options,
  );
  head.addEventListener(
    'pointermove',
    (event) => {
      if (!head.hasPointerCapture(event.pointerId)) return;
      const rect = wrapper.getBoundingClientRect();
      if (rect.height) move((event.clientY - rect.top - offset) / rect.height);
    },
    options,
  );
  head.addEventListener(
    'lostpointercapture',
    () => {
      try {
        if (wrapper.clientHeight) localStorage.setItem(POSITION_KEY, String(outline.offsetTop / wrapper.clientHeight));
      } catch {
        // 仍保留当前窗口中的位置。
      }
    },
    options,
  );
  head.addEventListener(
    'dblclick',
    (event) => {
      if (event.target === expand || event.target === collapse) return;
      outline.style.removeProperty('--client-outline-y');
      try {
        localStorage.removeItem(POSITION_KEY);
      } catch {
        /* 存储不可用 */
      }
    },
    options,
  );
  return () => {
    observer.disconnect();
    scope.abort();
  };
}
