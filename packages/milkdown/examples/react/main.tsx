import './styles.css';
import 'mathlive/fonts.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing React root element.');

function showRetry(message: string) {
  const status = document.createElement('p');
  status.setAttribute('role', 'alert');
  status.textContent = message;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '重新加载';
  retry.addEventListener('click', () => window.location.reload());
  root!.replaceChildren(status, retry);
}

const slowLoad = window.setTimeout(() => showRetry('Milkdown 编辑器加载时间较长。'), 30_000);
void Promise.all([import('react'), import('react-dom/client'), import('./App')])
  .then(([{ createElement }, { createRoot }, { default: App }]) => {
    createRoot(root).render(createElement(App));
  })
  .catch((error: unknown) => {
    console.error('Milkdown Demo startup failed:', error);
    showRetry('Milkdown 编辑器加载失败。');
  })
  .finally(() => window.clearTimeout(slowLoad));
