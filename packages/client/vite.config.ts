import { defineConfig } from 'vite-plus';
import { prismLanguagePlugin } from '../cherry-markdown/build/prism.plugin.js';
import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// 读取 package.json 获取版本号
const packageJson = JSON.parse(readFileSync(resolve(import.meta.dirname, './package.json'), 'utf-8'));

const cherry = resolve(import.meta.dirname, '../cherry-markdown/src').replaceAll('\\', '/');
const client = resolve(import.meta.dirname, 'src');
const host = process.env.TAURI_DEV_HOST;

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  plugins: [
    prismLanguagePlugin(),
    {
      name: 'client-source-alias',
      enforce: 'pre',
      resolveId(source, importer, options) {
        if (!source.startsWith('@/')) return;
        const root = importer?.replaceAll('\\', '/').startsWith(`${cherry}/`) ? cherry : client;
        return this.resolve(resolve(root, source.slice(2)), importer, { ...options, skipSelf: true });
      },
    },
    vue(),
    vueJsx(),
  ],
  // Decoration facets and effects must share identity with Cherry's EditorView.
  resolve: {
    dedupe: ['@codemirror/state', '@codemirror/view'],
    alias: [
      { find: /^cherry-markdown$/, replacement: `${cherry}/index.js` },
      { find: '@cherry', replacement: cherry },
    ],
  },
  define: {
    BUILD_ENV: JSON.stringify(process.env.NODE_ENV || 'production'),
    'process.env.BUILD_VERSION': JSON.stringify(
      JSON.parse(readFileSync(resolve(cherry, '../package.json'), 'utf8')).version,
    ),
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell vite to ignore watching `src-tauri`
      ignored: ['**/src-tauri/**'],
    },
  },
  // 添加optimizeDeps配置来解决katex依赖优化问题
  optimizeDeps: {
    // html-docx-js-typescript 是 CommonJS + Node 风格代码（内部有 `new Buffer(...)`），
    // Vite dev 首次访问时需要 esbuild 预打包成 ESM，否则 dynamic import 会 404。
    // 显式 include 强制预打包，避免运行时才失败。
    include: ['katex', 'echarts', 'html-docx-js-typescript', 'jszip', 'browser-or-node'],
    exclude: ['cherry-markdown'],
    esbuildOptions: {
      // Buffer 在浏览器不存在，但 html-docx-js-typescript 里有 `new Buffer(...)` 静态引用
      // （分支代码，runtime 走的是 Blob 分支不会真的调用）。为了让 esbuild 预打包通过，
      // 把 Buffer/global 定义成浏览器友好的替身。
      define: {
        global: 'globalThis',
        // 让静态分析阶段 Buffer 可解析；运行时被 isBrowser 分支保护，不会真的调到
        Buffer: 'undefined',
      },
    },
  },
}));
