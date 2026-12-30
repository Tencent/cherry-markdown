import { t } from '@/i18n';
import './unsaved-dot.css';

export default function UnsavedDot() {
  return <span class="file-unsaved" role="img" aria-label={t('file.unsaved')} title={t('file.unsaved')} />;
}
