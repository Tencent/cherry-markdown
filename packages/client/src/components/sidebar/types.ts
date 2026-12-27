import type { FileIcon } from '../icons';

export interface ActivityPanelDefinition {
  id: string;
  label: string;
  icon: typeof FileIcon;
}

export interface PanelHeaderAction {
  id: string;
  label: string;
  icon: typeof FileIcon;
  run: () => void;
  disabled?: boolean;
  disabledReason?: string;
}
