import { computed, ref, onScopeDispose, type Ref } from 'vue';
import { useFileStore } from '../../store';

const ACTIVE_PANEL_KEY = 'cherry-sidebar-active-panel';
const SIDEBAR_WIDTH_KEY = 'cherry-sidebar-width';
const DEFAULT_ACTIVE_PANEL = 'explorer';
const DEFAULT_PANEL_WIDTH = 340;
const MIN_PANEL_WIDTH = 280;
const MAX_PANEL_WIDTH = 520;
export const ACTIVITY_BAR_WIDTH = 64;

interface UseSidePanelStateOptions {
  panelIds: Ref<string[]>;
}

const clampPanelWidth = (width: number): number => Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, width));

const loadPanelWidth = (): number => {
  const value = localStorage.getItem(SIDEBAR_WIDTH_KEY);
  if (!value?.trim()) return DEFAULT_PANEL_WIDTH;
  const saved = Number(value);
  return Number.isFinite(saved) ? clampPanelWidth(saved) : DEFAULT_PANEL_WIDTH;
};

export function useSidePanelState({ panelIds }: UseSidePanelStateOptions) {
  const fileStore = useFileStore();
  const preferredWidth = ref(loadPanelWidth());
  const viewport = ref(window.innerWidth);
  // 缩小窗口时给正文留出空间，不覆盖用户拖拽保存的宽度。
  const maxWidth = computed(() => clampPanelWidth(viewport.value - ACTIVITY_BAR_WIDTH - 416));
  const panelWidth = computed(() => Math.min(preferredWidth.value, maxWidth.value));
  const onResize = () => {
    viewport.value = window.innerWidth;
  };
  window.addEventListener('resize', onResize);
  onScopeDispose(() => window.removeEventListener('resize', onResize));
  const isResizing = ref(false);

  const loadActivePanel = (): string => {
    const saved = localStorage.getItem(ACTIVE_PANEL_KEY);
    return saved && panelIds.value.includes(saved) ? saved : DEFAULT_ACTIVE_PANEL;
  };

  const activePanelId = ref(loadActivePanel());
  const isCollapsed = computed(() => fileStore.sidebarCollapsed);
  const sidePanelWidth = computed(() =>
    isCollapsed.value ? ACTIVITY_BAR_WIDTH : ACTIVITY_BAR_WIDTH + panelWidth.value,
  );

  const ensureExpanded = (): void => {
    if (fileStore.sidebarCollapsed) {
      fileStore.toggleSidebar();
    }
  };

  const selectPanel = (panelId: string): void => {
    if (panelId === activePanelId.value) {
      fileStore.toggleSidebar();
      return;
    }

    activePanelId.value = panelId;
    localStorage.setItem(ACTIVE_PANEL_KEY, panelId);
    ensureExpanded();
  };

  const toggleCollapse = (): void => {
    fileStore.toggleSidebar();
  };

  const resizeTo = (width: number) => {
    preferredWidth.value = Math.min(clampPanelWidth(width), maxWidth.value);
  };
  const rememberWidth = () => localStorage.setItem(SIDEBAR_WIDTH_KEY, String(preferredWidth.value));
  const resizeWithKeys = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    resizeTo(panelWidth.value + (event.key === 'ArrowLeft' ? -16 : 16));
    rememberWidth();
  };
  let startX = 0;
  let startWidth = 0;
  const handleMove = (event: MouseEvent) => resizeTo(startWidth + event.clientX - startX);
  const stopResize = () => {
    isResizing.value = false;
    window.removeEventListener('mousemove', handleMove);
    window.removeEventListener('mouseup', finishResize);
    window.removeEventListener('blur', finishResize);
  };
  function finishResize() {
    stopResize();
    rememberWidth();
  }
  onScopeDispose(stopResize);
  const startResize = (event: MouseEvent): void => {
    if (isCollapsed.value || event.button !== 0) return;
    event.preventDefault();
    startX = event.clientX;
    startWidth = panelWidth.value;
    isResizing.value = true;
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', finishResize);
    window.addEventListener('blur', finishResize);
  };

  return {
    activePanelId,
    isCollapsed,
    isResizing,
    panelWidth,
    sidePanelWidth,
    selectPanel,
    toggleCollapse,
    startResize,
    resizeWithKeys,
    minWidth: MIN_PANEL_WIDTH,
    maxWidth,
  };
}
