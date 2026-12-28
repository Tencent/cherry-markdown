import { initTheme } from '@/services/theme';
import 'tdesign-vue-next/es/style/index.css';
import { createApp } from 'vue';
import App from './App';
// 生产构建和开发环境都按 Cherry、客户端适配的顺序注入，避免 CodeMirror 的运行时样式打乱顺序。
import cherryMarkdownCss from 'cherry-markdown/dist/cherry-markdown.css?inline';
import globalCss from '@/styles/global.css?inline';
import { createPinia } from 'pinia';

function injectStyle(css: string, id: string) {
  const style = document.createElement('style');
  style.setAttribute('data-inject-id', id);
  style.textContent = css;
  document.head.appendChild(style);
}

injectStyle(cherryMarkdownCss, 'cherry-markdown');
injectStyle(globalCss, 'client-global');

initTheme();

const pinia = createPinia();

const app = createApp(App);
app.use(pinia);
app.mount('#app');
