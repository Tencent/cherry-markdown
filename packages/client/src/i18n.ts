import { ref } from 'vue';

/**
 * 轻量级客户端国际化（zh_CN / en_US）。
 *
 * 中文文案直接作为 key（即源码中的中文原文），英文通过字典映射。
 * `t()` 会读取响应式的 currentLocale，因此在 Vue 渲染函数中调用会随语言切换自动刷新。
 */

export type UILocale = 'zh_CN' | 'en_US';

export const UI_PREFERENCES_STORAGE_KEY = 'cherry_markdown_ui_preferences';

export const LOCALE_OPTIONS: Array<{ value: UILocale; label: string }> = [
  { value: 'zh_CN', label: '中文' },
  { value: 'en_US', label: 'English' },
];

export const isUILocale = (value: unknown): value is UILocale => value === 'zh_CN' || value === 'en_US';

const detectDefaultLocale = (): UILocale => {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('zh') ? 'zh_CN' : 'en_US';
  }
  return 'zh_CN';
};

const readStoredLocale = (): UILocale => {
  try {
    if (typeof localStorage === 'undefined') return detectDefaultLocale();
    const raw = localStorage.getItem(UI_PREFERENCES_STORAGE_KEY);
    if (!raw) return detectDefaultLocale();
    const parsed = JSON.parse(raw) as { locale?: unknown };
    if (isUILocale(parsed.locale)) return parsed.locale;
  } catch {
    // 隐私模式 / 非法 JSON：回退系统语言
  }
  return detectDefaultLocale();
};

export const currentLocale = ref<UILocale>(readStoredLocale());

export const getUILocale = (): UILocale => currentLocale.value;

const syncHtmlLang = (locale: UILocale): void => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'zh_CN' ? 'zh-CN' : 'en-US';
  }
};

syncHtmlLang(currentLocale.value);

export const setUILocale = (locale: UILocale): void => {
  if (!isUILocale(locale)) return;
  currentLocale.value = locale;
  syncHtmlLang(locale);
};

/** 英文文案字典：key 为源码中的中文原文（可包含 {param} 占位符） */
const EN_MESSAGES: Record<string, string> = {
  // ===== 通用 / 侧边栏 =====
  侧边栏功能: 'Sidebar',
  展开侧边栏: 'Expand sidebar',
  折叠侧边栏: 'Collapse sidebar',
  设置: 'Settings',
  当前版本: 'Current version',
  资源管理器: 'Explorer',
  最近文件: 'Recent Files',
  新建文件: 'New File',
  打开目录: 'Open Folder',
  刷新目录: 'Refresh Folder',
  定位当前文件: 'Locate Current File',
  当前没有打开的文件: 'No file is currently open',
  打开文件: 'Open File',
  临时文件: 'Temporary File',
  未保存: 'Unsaved',
  已保存: 'Saved',
  '未保存的新建文件，保存后会写入磁盘': 'Unsaved new file; it will be written to disk after saving',
  '临时文档 - 保存后写入磁盘': 'Temporary document - saved to disk after saving',
  '加载中...': 'Loading...',
  当前目录没有可编辑文件: 'No editable files in the current folder',
  请选择一个工作目录: 'Please select a workspace folder',
  未选择目录: 'No folder selected',
  当前文件不在已打开目录中: 'The current file is not in an open folder',
  暂无最近访问文件: 'No recent files',
  今天: 'Today',
  昨天: 'Yesterday',
  周日: 'Sun',
  周一: 'Mon',
  周二: 'Tue',
  周三: 'Wed',
  周四: 'Thu',
  周五: 'Fri',
  周六: 'Sat',
  '{year}年{month}月{day}日 {weekday}': '{month}/{day}/{year} {weekday}',
  '{count} 个文件': '{count} file(s)',
  从列表中移除: 'Remove from List',
  复制文件路径: 'Copy File Path',
  在资源管理器中打开: 'Open in Explorer',

  // ===== 状态栏 =====
  源码: 'Source',
  双栏: 'Split',
  预览: 'Preview',
  '仅显示源码编辑区（Cherry · editOnly）': 'Show source editor only (Cherry · editOnly)',
  '源码与预览双栏（Cherry · edit&preview）': 'Source and preview side by side (Cherry · edit&preview)',
  '仅显示预览（Cherry · previewOnly）': 'Show preview only (Cherry · previewOnly)',
  '所见即所得编辑（Milkdown）': 'WYSIWYG editing (Milkdown)',
  未命名: 'Untitled',
  '在资源管理器中打开所在文件夹\n{path}': 'Show in folder\n{path}',
  '上次变更：{time}': 'Last modified: {time}',
  专注中: 'Focus On',
  专注: 'Focus',
  '当前：固定宽度，点击切换为 100% 宽度': 'Current: fixed width. Click to switch to 100% width',
  '当前：100% 宽度，点击切换为固定宽度': 'Current: 100% width. Click to switch to fixed width',
  固定宽度: 'Fixed Width',
  '100% 宽度': '100% Width',
  视图模式: 'View Mode',
  '已自动快照，可点击「查看历史版本」进行查看\n{time}':
    'Snapshot saved automatically. Click "View History" to browse.\n{time}',
  '自动快照 {time}': 'Snapshot {time}',
  查看当前文件的本地历史版本: 'View local version history of the current file',
  查看历史版本: 'View History',
  '{count} 字': '{count} chars',
  '{count} 词': '{count} words',
  '{count} 行': '{count} lines',

  // ===== 文件 / 目录消息 =====
  打开文件失败: 'Failed to open file',
  文件已保存: 'File saved',
  保存文件失败: 'Failed to save file',
  文件已另存为: 'File saved as',
  另存为失败: 'Save As failed',
  读取文件失败: 'Failed to read file',
  创建新文件失败: 'Failed to create new file',
  用户取消操作: 'Operation cancelled by user',
  用户取消保存: 'Save cancelled by user',
  用户取消选择文件: 'File selection cancelled by user',
  成功恢复上次打开的文件: 'Restored the last opened file',
  恢复上次打开的文件失败: 'Failed to restore the last opened file',
  打开目录失败: 'Failed to open folder',
  加载目录结构失败: 'Failed to load folder tree',
  获取目录列表失败: 'Failed to get folder list',
  文件路径已复制到剪贴板: 'File path copied to clipboard',
  复制文件路径失败: 'Failed to copy file path',
  '无法打开，已复制文件路径到剪贴板': 'Could not open; file path copied to clipboard instead',
  文件已从最近列表中移除: 'File removed from recent list',
  移除文件失败: 'Failed to remove file',
  打开资源管理器失败: 'Failed to open Explorer',
  注册保存快捷键失败: 'Failed to register save shortcut',
  注销保存快捷键失败: 'Failed to unregister save shortcut',
  加载目录管理展开状态失败: 'Failed to load folder panel expanded state',
  保存目录管理展开状态失败: 'Failed to save folder panel expanded state',
  加载文件状态失败: 'Failed to load file state',
  保存文件状态失败: 'Failed to save file state',
  未知错误: 'Unknown error',
  '加载目录结构失败: {error}': 'Failed to load folder tree: {error}',
  '创建新文件失败: {error}': 'Failed to create new file: {error}',
  '打开文件失败: {error}': 'Failed to open file: {error}',
  '打开目录失败: {error}': 'Failed to open folder: {error}',
  '读取文件失败: {error}': 'Failed to read file: {error}',
  刚刚: 'Just now',
  '{count}分钟前': '{count} min ago',
  '{count}小时前': '{count} h ago',
  '{count}天前': '{count} d ago',
  '未命名.md': 'Untitled.md',
  新文档: 'New Document',
  '开始编写你的内容...': 'Start writing your content...',
  '# 新文档\n\n开始编写你的内容...': '# New Document\n\nStart writing your content...',

  // ===== 对话框 =====
  未保存的更改: 'Unsaved Changes',
  '检测到未保存的更改，您要如何处理？': 'You have unsaved changes. What would you like to do?',
  保存并继续: 'Save and Continue',
  放弃更改: 'Discard Changes',
  取消: 'Cancel',
  '检测到未保存的更改，继续操作将丢失未保存内容，是否继续？':
    'You have unsaved changes. Continuing will lose them. Continue?',
  '已取消：存在未保存的更改': 'Cancelled: unsaved changes exist',

  // ===== App.tsx =====
  '发现更新的本地版本\n · 本地 {local}\n · 磁盘 {disk}':
    'A newer local version was found\n · Local {local}\n · Disk {disk}',
  应用本地版本: 'Apply Local Version',
  '当前文件已切换，忽略本次恢复': 'The active file has changed; restore ignored',
  已应用本地版本: 'Local version applied',
  已应用选中的历史版本: 'Selected history version applied',

  // ===== 文件操作 / 大文件保护 =====
  '文件大小 {size}KB 超过 Milkdown 推荐阈值（{threshold}KB），已自动切换到 Cherry 引擎。':
    'File size {size}KB exceeds the Milkdown recommended limit ({threshold}KB); switched to the Cherry engine automatically.',

  // ===== 图床 =====
  'PicGo Server 返回 {status}': 'PicGo Server returned {status}',
  'PicGo Server 返回格式异常': 'Unexpected response format from PicGo Server',
  '未配置上传 URL': 'Upload URL is not configured',
  '上传失败，HTTP {status}': 'Upload failed: HTTP {status}',
  '响应中未找到 "{path}" 字段': 'Field "{path}" not found in the response',
  '<<正在上传 {count} 张图片…>>': '<<Uploading {count} images…>>',
  '<<正在上传图片…>>': '<<Uploading image…>>',
  '<!-- 图片上传失败 -->': '<!-- Image upload failed -->',
  '<!-- 图片上传失败: {message} -->': '<!-- Image upload failed: {message} -->',
  '连接失败：HTTP {status}': 'Connection failed: HTTP {status}',
  '连通成功：{url}': 'Connected successfully: {url}',
  返回格式异常: 'Unexpected response format',
  '请填写上传 URL': 'Please enter an upload URL',
  'URL 无法访问（可能是网络或 CORS 限制）': 'URL is unreachable (possibly network or CORS restrictions)',
  'URL 可达（HTTP {status}），实际上传将在插入图片时进行':
    'URL is reachable (HTTP {status}); the actual upload will happen when inserting an image',
  '连接失败：{message}': 'Connection failed: {message}',
  // Settings dialog
  语言: 'Language',
  '界面显示语言。切换后立即生效。': 'Interface language. Changes take effect immediately.',
  专注模式: 'Focus Mode',
  '专注模式下，正文采用居中固定宽度布局，便于阅读。可在下方自定义宽度，修改后立即生效。':
    'Focus mode centers the content in a fixed-width layout for reading. You can customize the width below; changes take effect immediately.',
  '固定宽度（px）': 'Fixed Width (px)',
  '建议范围 {min} – {max}，默认 {default}。仅在“固定宽度”模式下生效，100% 宽度不受影响。':
    'Recommended range {min} – {max}, default {default}. Applies only in "Fixed Width" mode; 100% width is unaffected.',
  字体: 'Font',
  '调整编辑区、预览区和所见即所得编辑区的正文字号，保存后立即生效。':
    'Adjust the body text size for the editor, preview, and WYSIWYG editor. Changes take effect after saving.',
  '正文字号（px）': 'Content Font Size (px)',
  '建议范围 {min} – {max}，默认 {default}。仅影响正文内容，不改变工具栏与侧边栏字号。':
    'Recommended range {min} – {max}, default {default}. Affects content only; toolbar and sidebar text sizes are unchanged.',
  '控制左侧资源管理器中文件和目录的展示方式。': 'Control how files and folders appear in the Explorer panel.',
  '是否展示隐藏文件/目录': 'Show hidden files/folders',
  是: 'Yes',
  否: 'No',
  图床: 'Image Hosting',
  '选择上传图片时使用的图床。修改后立即生效，无需重启。':
    'Choose the image host used when uploading images. Changes take effect immediately; no restart needed.',
  '禁用（Base64 内联）': 'Disabled (Base64 inline)',
  '不使用图床，图片以 base64 内联到 markdown': 'Do not use an image host; embed images as base64 in Markdown',
  '本地运行 PicGo，通过 HTTP 接口上传': 'Use a locally running PicGo via its HTTP API',
  '自定义 HTTP 上传': 'Custom HTTP Upload',
  '任意支持 multipart/form-data 的上传接口': 'Any upload endpoint supporting multipart/form-data',
  'PicGo Server 上传地址': 'PicGo Server Upload URL',
  '本地需先启动 PicGo 桌面客户端并在 "PicGo Server" 设置中打开监听。':
    'Start the PicGo desktop app locally and enable the server in its "PicGo Server" settings.',
  '上传 URL': 'Upload URL',
  表单字段名: 'Form Field Name',
  'multipart/form-data 中承载文件的字段名，多数服务为 file / image。':
    'Field name that carries the file in multipart/form-data; most services use file or image.',
  '响应 URL 字段路径': 'Response URL Field Path',
  '响应为 JSON 时，用点号路径提取最终图片 URL，例如 data.url、result.0.url。':
    'For JSON responses, use a dot path to extract the final image URL, e.g. data.url or result.0.url.',
  自定义请求头: 'Custom Headers',
  '+ 添加': '+ Add',
  'Header 名，如 Authorization': 'Header name, e.g. Authorization',
  'Header 值': 'Header value',
  删除: 'Delete',
  '测试中…': 'Testing…',
  测试连接: 'Test Connection',
  保存: 'Save',

  // ===== 版本历史 =====
  '确定要清空当前文件的全部 {count} 个本地历史版本吗？\n此操作不可撤销。':
    'Clear all {count} local history versions for this file?\nThis cannot be undone.',
  清空本地历史版本: 'Clear Local History',
  清空: 'Clear',
  本地历史版本: 'Local Version History',
  '文件：{path}': 'File: {path}',
  当前为未命名草稿的历史版本: 'History for the current untitled draft',
  '正在加载…': 'Loading…',
  '暂无历史版本记录。': 'No version history yet.',
  删除此版本: 'Delete this version',
  差异: 'Diff',
  原文: 'Raw',
  相对于磁盘上的当前文件内容: 'Compared with the current file on disk',
  '\n\n… (仅显示前 20KB)': '\n\n… (only the first 20KB shown)',
  '无法读取当前磁盘文件（按空内容对比）：{error}':
    'Could not read the current file from disk (comparing as empty): {error}',
  '… 仅显示前 5000 行差异（共 {total} 行）': '… showing only the first 5000 diff lines ({total} total)',
  清空所有版本: 'Clear All Versions',
  应用到编辑器: 'Apply to Editor',
  关闭: 'Close',

  // ===== Milkdown / 编辑区 =====
  '输入文本或「/」开始编辑': 'Type text or "/" to start editing',
  明亮: 'Light',
  暗黑: 'Dark',
  清新: 'Green',
  热情: 'Red',
  淡雅: 'Violet',
  清幽: 'Blue',
  'Milkdown 引擎尚未接入': 'Milkdown engine is not connected yet',
  '这里将在完成 <code>npm i @milkdown/kit @milkdown/theme-nord</code> 并实现 <code>milkdownAdapter.ts</code> 后启用所见即所得编辑。<br/><br/>':
    'WYSIWYG editing will be enabled after installing <code>npm i @milkdown/kit @milkdown/theme-nord</code> and implementing <code>milkdownAdapter.ts</code>.<br/><br/>',
  '切回 Cherry 引擎可继续正常编辑。': 'Switch back to the Cherry engine to continue editing normally.',
  一级标题: 'Heading 1',
  二级标题: 'Heading 2',
  三级标题: 'Heading 3',
  无序列表: 'Bulleted List',
  有序列表: 'Numbered List',
  引用: 'Quote',
  代码块: 'Code Block',
  分割线: 'Divider',
  表格: 'Table',
  未匹配到命令: 'No matching commands',
  '加粗 (Ctrl+B)': 'Bold (Ctrl+B)',
  '斜体 (Ctrl+I)': 'Italic (Ctrl+I)',
  删除线: 'Strikethrough',
  行内代码: 'Inline Code',
  链接: 'Link',
  输入链接地址: 'Enter link URL',
  转为段落: 'Turn into Paragraph',
  转为引用: 'Turn into Quote',
  复制段落: 'Copy Paragraph',
  删除段落: 'Delete Paragraph',
  '拖动此处移动段落，或点击展开操作': 'Drag to move this block, or click to open actions',

  // ===== 导出 =====
  '已导出 Markdown：{path}': 'Exported Markdown: {path}',
  '正在生成 HTML…': 'Generating HTML…',
  '已导出 HTML：{path}': 'Exported HTML: {path}',
  '未找到预览区域，无法打印': 'Preview area not found; cannot print',
  'canvas.toBlob 返回空': 'canvas.toBlob returned empty',
  'FileReader 读取失败': 'FileReader read failed',
  '2d ctx 创建失败': 'Failed to create 2d context',
  '<img> 加载失败: {src}': '<img> failed to load: {src}',
  '未找到预览区域，无法截图': 'Preview area not found; cannot take screenshot',
  '正在生成长图，请稍候…': 'Generating long image, please wait…',
  '无法创建 2d 上下文': 'Failed to create 2d context',
  '已导出长图：{path}': 'Exported long image: {path}',
  'asBlob 返回了无法识别的类型': 'asBlob returned an unrecognized type',
  '正在生成 Word 文档…': 'Generating Word document…',
  '已导出 Word：{path}': 'Exported Word: {path}',
  '生成 .docx 失败（{message}），已改为复制富文本到剪贴板，请在 Word 中按 Ctrl+V 粘贴':
    'Failed to generate .docx ({message}); copied rich text to the clipboard instead. Press Ctrl+V in Word to paste.',
  '生成 .docx 失败：{message}': 'Failed to generate .docx: {message}',
  'Cherry 实例未就绪，无法导出': 'Cherry instance is not ready; cannot export',
  '未知导出类型：{type}': 'Unknown export type: {type}',
  '导出失败：{error}': 'Export failed: {error}',
};

export function t(zh: string, params?: Record<string, string | number>): string {
  const template = currentLocale.value === 'en_US' ? (EN_MESSAGES[zh] ?? zh) : zh;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : `{${key}}`,
  );
}
