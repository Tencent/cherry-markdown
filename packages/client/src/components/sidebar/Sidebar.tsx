import { computed, defineComponent, shallowRef, watchEffect } from 'vue';
import { SaveIcon } from 'tdesign-icons-vue-next';
import { t } from '@/i18n';
import ExplorerPanel from './ExplorerPanel';
import RecentPanel from './RecentPanel';
import { FileIcon, FolderIcon, LocateIcon, NewFileIcon, OpenFolderIcon, RefreshIcon } from '@/components/icons';
import { useSidePanelState } from '@/composables/useSidePanelState';
import { useFileStore, usePreferencesStore } from '@/store';
import ActivityBar from './ActivityBar';
import PanelHeader from './PanelHeader';
import type { ActivityPanelDefinition, PanelHeaderAction } from './types';
import './sidebar.css';

type PanelId = 'recent' | 'explorer';

interface PanelDefinition extends ActivityPanelDefinition {
  id: PanelId;
  component: typeof ExplorerPanel | typeof RecentPanel;
}
export default defineComponent({
  name: 'Sidebar',
  emits: {
    newFile: () => true,
    saveAs: () => true,
    openSettings: () => true,
  },
  setup(_, { emit }) {
    const version = __APP_VERSION__;
    const fileStore = useFileStore();
    const preferences = usePreferencesStore();
    const panels = computed<PanelDefinition[]>(() => [
      {
        id: 'explorer',
        label: t('sidebar.explorer'),
        icon: FolderIcon,
        component: ExplorerPanel,
      },
      {
        id: 'recent',
        label: t('sidebar.recent'),
        icon: FileIcon,
        component: RecentPanel,
      },
    ]);
    const panelIds = computed(() => panels.value.map((panel) => panel.id));
    const explorer = shallowRef<{
      newFile(): boolean;
      openDirectory(): void;
      refreshDirectory(): void;
      revealCurrentFile(): void;
    } | null>(null);

    const {
      activePanelId,
      isCollapsed,
      isResizing,
      panelWidth,
      sidePanelWidth,
      selectPanel,
      toggleCollapse,
      startResize,
      resizeWithKeys,
      minWidth,
      maxWidth,
    } = useSidePanelState({
      panelIds,
    });
    const activePanel = computed(
      () => panels.value.find((panel) => panel.id === activePanelId.value) || panels.value[0],
    );
    const activePanelActions = computed<PanelHeaderAction[]>(() => {
      if (activePanelId.value !== 'explorer') return [];
      return [
        {
          id: 'new-file',
          label: t('sidebar.newFile'),
          icon: NewFileIcon,
          run: () => {
            if (!explorer.value?.newFile()) emit('newFile');
          },
        },
        {
          id: 'save-as',
          label: t('menu.saveAs'),
          icon: ({ size }: { size: number }) => <SaveIcon size={`${size}px`} />,
          run: () => emit('saveAs'),
        },
        {
          id: 'open-directory',
          run: () => void explorer.value?.openDirectory(),
          label: t('sidebar.openFolder'),
          icon: OpenFolderIcon,
        },
        {
          id: 'refresh-directory',
          run: () => void explorer.value?.refreshDirectory(),
          label: t('sidebar.refresh'),
          icon: RefreshIcon,
        },
        {
          id: 'reveal-current',
          run: () => void explorer.value?.revealCurrentFile(),
          label: t('sidebar.locate'),
          icon: LocateIcon,
          disabled: !fileStore.currentFilePath,
          disabledReason: t('sidebar.noOpenFile'),
        },
      ];
    });
    // 首次打开时才挂载，之后保留各面板的滚动容器与目录缓存。
    const visited = new Set<PanelId>();
    watchEffect(() => {
      if (!isCollapsed.value) visited.add(activePanel.value.id);
    });
    return () => {
      const panel = activePanel.value;
      return (
        <div
          inert={preferences.focusMode}
          class={[
            'side-panel',
            {
              collapsed: isCollapsed.value,
              resizing: isResizing.value,
            },
          ]}
          style={{
            width: `${sidePanelWidth.value}px`,
          }}
        >
          <ActivityBar
            panels={panels.value}
            activePanelId={activePanelId.value}
            isCollapsed={isCollapsed.value}
            version={version}
            onSelectPanel={selectPanel}
            onToggleCollapse={toggleCollapse}
            onOpenSettings={() => emit('openSettings')}
          />
          <div class="panel-clip" inert={isCollapsed.value}>
            <section
              class="panel-surface"
              style={{
                width: `${panelWidth.value}px`,
              }}
            >
              <PanelHeader title={panel?.label || ''} actions={activePanelActions.value} />
              {panels.value.map(({ id, component: Panel }) =>
                visited.has(id) ? (
                  <Panel
                    key={id}
                    ref={id === 'explorer' ? explorer : undefined}
                    class="panel-content"
                    style={{ display: id === panel.id ? undefined : 'none' }}
                  />
                ) : null,
              )}
            </section>
          </div>
          {!isCollapsed.value ? (
            <div
              class="resize-handle"
              role="separator"
              aria-orientation="vertical"
              tabindex={0}
              aria-label={t('sidebar.resize')}
              aria-valuenow={panelWidth.value}
              aria-valuemin={minWidth}
              aria-valuemax={maxWidth.value}
              onKeydown={resizeWithKeys}
              onMousedown={startResize}
            />
          ) : null}
        </div>
      );
    };
  },
});
