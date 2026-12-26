import { computed, defineComponent, shallowRef, watchEffect } from 'vue';
import { t } from '../i18n';
import ExplorerPanel from './ExplorerPanel';
import RecentPanel from './RecentPanel';
import { FileIcon, FolderIcon, LocateIcon, NewFileIcon, OpenFileIcon, OpenFolderIcon, RefreshIcon } from './icons';
import { useSidePanelState } from './composables/useSidePanelState';
import { useFileStore, usePreferencesStore } from '../store';
import ActivityBar from './side-panel/ActivityBar';
import PanelHeader from './side-panel/PanelHeader';
import type { ActivityPanelDefinition, PanelHeaderAction } from './side-panel/types';
import './side-panel/side-panel.css';

type PanelId = 'recent' | 'explorer';

interface PanelDefinition extends ActivityPanelDefinition {
  id: PanelId;
  subtitle: string;
  component: typeof ExplorerPanel | typeof RecentPanel;
}
interface PanelExposeApi {
  openDirectory?: () => void | Promise<void>;
  refreshDirectory?: () => void | Promise<void>;
  revealCurrentFile?: () => void | Promise<void>;
  openRecentFile?: () => void | Promise<void>;
}
const actionMap: Record<string, keyof PanelExposeApi> = {
  'open-directory': 'openDirectory',
  'refresh-directory': 'refreshDirectory',
  'reveal-current': 'revealCurrentFile',
  'open-file': 'openRecentFile',
};
export default defineComponent({
  name: 'SidePanelManager',
  emits: {
    newFile: () => true,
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
        subtitle: '',
        icon: FolderIcon,
        component: ExplorerPanel,
      },
      {
        id: 'recent',
        label: t('sidebar.recent'),
        subtitle: '',
        icon: FileIcon,
        component: RecentPanel,
      },
    ]);
    const panelIds = computed(() => panels.value.map((panel) => panel.id));
    const panelRefs = {
      explorer: shallowRef<PanelExposeApi | null>(null),
      recent: shallowRef<PanelExposeApi | null>(null),
    };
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
      if (activePanelId.value === 'explorer') {
        return [
          {
            id: 'new-file',
            label: t('sidebar.newFile'),
            icon: NewFileIcon,
          },
          {
            id: 'open-directory',
            label: t('sidebar.openFolder'),
            icon: OpenFolderIcon,
          },
          {
            id: 'refresh-directory',
            label: t('sidebar.refresh'),
            icon: RefreshIcon,
          },
          {
            id: 'reveal-current',
            label: t('sidebar.locate'),
            icon: LocateIcon,
            disabled: !fileStore.currentFilePath,
            disabledReason: t('sidebar.noOpenFile'),
          },
        ];
      }
      return [
        {
          id: 'open-file',
          label: t('sidebar.openFile'),
          icon: OpenFileIcon,
        },
        {
          id: 'new-file',
          label: t('sidebar.newFile'),
          icon: NewFileIcon,
        },
      ];
    });
    const handlePanelAction = (actionId: string): void => {
      if (actionId === 'new-file') {
        emit('newFile');
        return;
      }
      const panel = panelRefs[activePanel.value.id].value;
      if (!panel) return;
      const method = actionMap[actionId];
      if (method && panel[method]) {
        void panel[method]?.();
      }
    };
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
              <PanelHeader
                title={panel?.label || ''}
                subtitle={panel?.subtitle}
                actions={activePanelActions.value}
                onAction={handlePanelAction}
              />
              {panels.value.map(({ id, component: Panel }) =>
                visited.has(id) ? (
                  <Panel
                    key={id}
                    ref={panelRefs[id]}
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
