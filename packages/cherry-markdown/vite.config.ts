/**
 * Vite 开发服务器配置
 *
 * 该配置用于开发环境，支持实时预览 examples 中的所有 HTML 页面。
 *
 * 架构特点：
 * - MPA（多页面应用）：以 examples/ 作为根目录
 * - 虚拟模块：dist 请求重定向到源码，支持热更新
 * - 中间件拦截：处理字体文件和资源路由
 * - HTML 转换：自动处理 link 和 script 标签
 *
 * 注意：此配置仅用于开发，生产构建由 Vite/Rolldown（build/run-build.js）完成
 */

import { defineConfig } from 'vite-plus';
import path from 'path';
import { cherryDevPlugin, printLinksPlugin } from './vite.plugins';
import { getBuildVersion } from './build/revision.js';
import { prismLanguagePlugin } from './build/prism.plugin.js';

// Cherry Markdown 源码目录
const cherryMarkdownDir = path.resolve(import.meta.dirname);
const examplesDir = path.resolve(import.meta.dirname, '../../examples');
const srcDir = path.resolve(cherryMarkdownDir, 'src');

// examples 目录下所有可访问的 HTML 页面
// 用于启动时打印可访问链接，以及插件中的文件存在性检查
const htmlPages = [
  '/index.html',
  '/basic.html',
  '/h5.html',
  '/multiple.html',
  '/notoolbar.html',
  '/preview_only.html',
  '/xss.html',
  '/api.html',
  '/img.html',
  '/table.html',
  '/head_num.html',
  '/ai_chat.html',
  '/ai_chat_stream.html',
  '/mermaid.html',
  '/vim.html',
  '/drawio_demo.html',
  '/chart_toolbar_demo.html',
  '/suggester.html',
  '/custom_codeblock_wrapper.html',
  '/toolbar-toggle-demo.html',
];

// The release tasks write disjoint files. Only Sass needs the generated font.
const lockfile = { base: 'workspace', pattern: 'pnpm-lock.yaml' } as const;

export default defineConfig({
  run: {
    tasks: {
      iconfont: {
        command: 'node build/run-iconfont.js',
        cache: {
          env: ['SOURCE_DATE_EPOCH'],
          input: ['src/sass/icons/**', 'build/run-iconfont.js', lockfile],
          output: ['dist/fonts/**', 'src/sass/ch-icon.scss'],
        },
      },
      styles: { command: 'node build/styles.build.js', dependsOn: ['iconfont'] },
      declarations: {
        command: 'tsc --project tsconfig.json',
        // tsc also probes the output tree, which is removed on every release build.
        cache: { input: [{ auto: true }, '!dist/**', lockfile], output: ['dist/types/**'] },
      },
      // Milkdown tests consume this exact subset without rebuilding the editor.
      'engine-runtime': {
        command: 'node build/run-build.js runtime',
        cache: { input: [{ auto: true }, lockfile] },
      },
      bundle: {
        command: 'node build/run-build.js remaining',
        cache: { input: [{ auto: true }, 'src/addons/**/*-plugin.js', lockfile] },
      },
      assemble: {
        dependsOn: ['styles', 'declarations', 'engine-runtime', 'bundle'],
        command: 'node build/replacePaths.js',
        cache: false,
      },
    },
  },
  // 以 examples 目录作为根目录，实现真正的多页面应用
  root: examplesDir,
  base: '/',

  resolve: {
    alias: [
      // 源码别名
      { find: '@', replacement: srcDir },
      { find: '@cherry', replacement: srcDir },
      // examples 别名
      { find: '@examples', replacement: examplesDir },
    ],
  },

  server: {
    host: '0.0.0.0',
    port: 5173,
    open: '/index.html',
    // 允许所有主机
    allowedHosts: true,
    fs: {
      // 文件系统访问控制（安全性重要）
      // 遵循最小权限原则：仅允许必需的目录
      // 不允许访问：node_modules, .git, .env, 其他包等
      allow: [
        examplesDir, // 开发示例
        path.resolve(cherryMarkdownDir, 'src'), // 源码
        path.resolve(cherryMarkdownDir, 'dist/fonts'), // 字体文件
      ],
      // 显式禁止访问敏感目录（Vite 4.3.9+ 支持）
      deny: [
        path.resolve(cherryMarkdownDir, '.env'),
        path.resolve(cherryMarkdownDir, '.env.local'),
        path.resolve(cherryMarkdownDir, '.env.*.local'),
      ],
    },
  },

  // 定义全局常量
  define: {
    'process.env.BUILD_VERSION': JSON.stringify(getBuildVersion('development')),
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
    BUILD_ENV: JSON.stringify(process.env.NODE_ENV || 'development'),
  },

  // CSS 配置
  css: {
    preprocessorOptions: {
      scss: {
        // SCSS 配置
        charset: false,
      },
    },
  },

  // 优化依赖预构建
  optimizeDeps: {
    include: [],
    exclude: [],
  },

  plugins: [
    prismLanguagePlugin(),
    cherryDevPlugin(srcDir, cherryMarkdownDir),
    printLinksPlugin(examplesDir, htmlPages),
  ],
});
