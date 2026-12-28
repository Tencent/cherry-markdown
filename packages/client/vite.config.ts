import { defineConfig } from 'vite-plus';
import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// 读取 package.json 获取版本号
const packageJson = JSON.parse(readFileSync(resolve(import.meta.dirname, './package.json'), 'utf-8'));

const host = process.env.TAURI_DEV_HOST;

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  plugins: [vue(), vueJsx()],
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  define: {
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
    // Vite dev 首次访问时需要 Rolldown 预打包成 ESM，否则 dynamic import 会 404。
    // 显式 include 强制预打包，避免运行时才失败。
    include: ['katex', 'echarts', 'html-docx-js-typescript', 'jszip', 'browser-or-node'],
    exclude: ['cherry-markdown'],
    rolldownOptions: {
      transform: {
        // html-docx-js-typescript 的 Node 分支引用 Buffer，浏览器分支使用 Blob。
        define: { global: 'globalThis', Buffer: 'undefined' },
      },
    },
  },
}));
