import type { CherryMilkdownOptions } from './types.js';

export const CHERRY_THEMES = ['default', 'dark', 'abyss', 'green', 'red', 'gray', 'violet', 'blue'] as const;

/** Shared by the public factory, plugin context and generated configuration guide. */
export const OPTION_DEFAULTS = Object.freeze({
  value: '',
  readonly: false,
  bubble: true,
  theme: 'default',
  debounce: 30,
} satisfies Required<Pick<CherryMilkdownOptions, 'value' | 'readonly' | 'bubble' | 'theme' | 'debounce'>>);

interface OptionDescription {
  default: string;
  scope: string;
  dependencies: string;
}

/** Adding a public option requires declaring its user-visible capability here. */
export const OPTION_CONTRACT = {
  root: {
    default: '必填',
    scope: '创建拥有独立 Shadow Root 的子宿主',
    dependencies: '可匹配的选择器或 HTMLElement',
  },
  value: {
    default: `\`${JSON.stringify(OPTION_DEFAULTS.value)}\``,
    scope: '初始 Markdown',
    dependencies: '字符串',
  },
  readonly: {
    default: `\`${OPTION_DEFAULTS.readonly}\``,
    scope: '禁用用户编辑和编辑控件',
    dependencies: 'API 的 setMarkdown 仍可写入',
  },
  bubble: {
    default: `\`${OPTION_DEFAULTS.bubble}\``,
    scope: '文本选区格式工具条',
    dependencies:
      '布尔值，只读时隐藏；默认提供加粗、斜体、下划线、删除线、链接、行内代码；更多提供高亮和清除格式（保留链接）',
  },
  theme: {
    default: `\`${OPTION_DEFAULTS.theme}\``,
    scope: '正文、控件及内置图表主题',
    dependencies: CHERRY_THEMES.join('、'),
  },
  debounce: {
    default: `\`${OPTION_DEFAULTS.debounce}\` 毫秒`,
    scope: 'Markdown 变更通知及节点预览更新调度',
    dependencies: '大于等于零的有限数；不延迟 getMarkdown',
  },
  onChange: {
    default: '无',
    scope: '接收防抖后的 `{ markdown }`',
    dependencies: '函数；不因初始 value 通知；setMarkdown 默认通知，emit:false 静默外部写入',
  },
  onError: {
    default: '无',
    scope: '创建、解析、渲染错误，包括图表变换回调失败',
    dependencies: '函数，第二个参数为 create、parse 或 render；创建失败仍拒绝 Promise',
  },
  fileUpload: {
    default: '无',
    scope: '图片表单上传和地址回填',
    dependencies: '函数；业务负责网络和存储，使用 AbortSignal 取消；用户保存后写入 Markdown',
  },
  mathlive: {
    default: 'MathLive 默认行为',
    scope: '公式节点',
    dependencies: '安装可选 mathlive peer；可按需引入 mathlive/fonts.css',
  },
  renderers: {
    default: '空注册表',
    scope: '围栏语言及表格图表预览',
    dependencies: '值必须为函数；内置 Mermaid 懒加载对应 peer',
  },
  plugins: {
    default: '空数组',
    scope: '追加 Milkdown 插件',
    dependencies: '插件函数数组，按传入顺序注册；替换 schema、NodeView、快捷键需由接入方评估组合行为',
  },
  engine: {
    default: '默认 Cherry Engine',
    scope: 'Cherry 扩展块、HTML 和图片等渲染',
    dependencies: '对象必须提供 makeHtml；可提供 destroyRenderedContent；与 engineOptions 互斥',
  },
  engineOptions: {
    default: '空对象，使用 Cherry 默认行为',
    scope: '创建默认 Engine 时的渲染钩子',
    dependencies: '只开放下表列出的 callback；高级配置通过业务创建的 engine 注入',
  },
} satisfies Record<keyof CherryMilkdownOptions, OptionDescription>;

export const OPTION_KEYS = Object.keys(OPTION_CONTRACT);
