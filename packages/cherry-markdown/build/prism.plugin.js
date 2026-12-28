import { fileURLToPath } from 'node:url';
import { transformPrismCore, transformPrismLanguages } from './prism.js';

const prismEntry = fileURLToPath(new URL('../src/utils/prism.js', import.meta.url)).replace(/\\/g, '/');

function prismGlobalPlugin(isolated) {
  return { name: 'cherry-prism-global', transform: (code, id) => transformPrismCore(code, id, isolated) };
}

// 开发、测试和发布构建共用同一套语言注入逻辑。
// 这里只转换 Prism 入口和核心模块，UMD 语法兼容由 legacyUmdPlugin 处理。
/** @returns {import('vite').Plugin} */
export function prismLanguagePlugin({ isolated = false } = {}) {
  return {
    name: 'cherry-prism-languages',
    enforce: 'pre',
    config() {
      // Dependency prebundling has its own plugin pipeline. Use the same scoped
      // transform there rather than defining global for every dependency.
      return { optimizeDeps: { rolldownOptions: { plugins: [prismGlobalPlugin(isolated)] } } };
    },
    async transform(code, id) {
      const filename = id.split('?')[0].replace(/\\/g, '/');
      if (filename !== prismEntry) return transformPrismCore(code, id, isolated);
      return transformPrismLanguages(code, filename);
    },
  };
}
