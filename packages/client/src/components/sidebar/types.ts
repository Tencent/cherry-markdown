import type { FunctionalComponent } from 'vue';
import type { FileIcon } from '@/components/icons';

export interface ActivityPanelDefinition {
  id: string;
  label: string;
  icon: typeof FileIcon;
}

export interface PanelHeaderAction {
  id: string;
  label: string;
  icon: typeof FileIcon | FunctionalComponent<{ size: number }>;
  run: () => void;
  disabled?: boolean;
  disabledReason?: string;
}
