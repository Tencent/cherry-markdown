import { fileURLToPath } from 'node:url';
import { createLibraryBuild } from '../../../build/library.mjs';
import { prismLanguagePlugin } from './prism.plugin.js';
import { getBuildVersion } from './revision.js';

const root = fileURLToPath(new URL('../../milkdown/', import.meta.url));
const src = fileURLToPath(new URL('../src', import.meta.url));

// 单独为 Milkdown 生成私有模块，避免把分词接口加入 Cherry 的公开入口。
export default createLibraryBuild(
  { root, entry: src + '/shared/index.js', file: 'cherry/engine.js', format: 'es' },
  {
    plugins: [prismLanguagePlugin()],
    resolve: { alias: { '@': src, '@cherry': src } },
    define: {
      BUILD_ENV: JSON.stringify('production'),
      'process.env.BUILD_VERSION': JSON.stringify(getBuildVersion()),
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      license: { fileName: 'cherry/THIRD-PARTY-LICENSES.md' },
      rolldownOptions: { external: ['jsdom', 'mermaid'], treeshake: false },
    },
  },
);
