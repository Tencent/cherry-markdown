/**
 * 国际化消息常量
 * 集中管理所有用户可见的文案，通过 getter 读取当前语言，支持运行时切换。
 */
import { t } from '../i18n';

export const MESSAGES = {
  // 文件操作
  FILE: {
    get OPEN_FAILED() {
      return t('打开文件失败');
    },
    get SAVE_SUCCESS() {
      return t('文件已保存');
    },
    get SAVE_FAILED() {
      return t('保存文件失败');
    },
    get SAVE_AS_SUCCESS() {
      return t('文件已另存为');
    },
    get SAVE_AS_FAILED() {
      return t('另存为失败');
    },
    get READ_FAILED() {
      return t('读取文件失败');
    },
    get CREATE_FAILED() {
      return t('创建新文件失败');
    },
    get USER_CANCELLED() {
      return t('用户取消操作');
    },
    get USER_CANCELLED_SAVE() {
      return t('用户取消保存');
    },
    get USER_CANCELLED_SELECT() {
      return t('用户取消选择文件');
    },
    get RESTORE_SUCCESS() {
      return t('成功恢复上次打开的文件');
    },
    get RESTORE_FAILED() {
      return t('恢复上次打开的文件失败');
    },
  },

  // 目录操作
  DIRECTORY: {
    get OPEN_FAILED() {
      return t('打开目录失败');
    },
    get LOAD_FAILED() {
      return t('加载目录结构失败');
    },
    get GET_LIST_FAILED() {
      return t('获取目录列表失败');
    },
  },

  // 剪贴板
  CLIPBOARD: {
    get COPY_PATH_SUCCESS() {
      return t('文件路径已复制到剪贴板');
    },
    get COPY_PATH_FAILED() {
      return t('复制文件路径失败');
    },
    get COPY_PATH_FALLBACK() {
      return t('无法打开，已复制文件路径到剪贴板');
    },
  },

  // 文件管理
  FILE_MANAGEMENT: {
    get REMOVE_SUCCESS() {
      return t('文件已从最近列表中移除');
    },
    get REMOVE_FAILED() {
      return t('移除文件失败');
    },
  },

  // 资源管理器
  EXPLORER: {
    get OPEN_FAILED() {
      return t('打开资源管理器失败');
    },
  },

  // 快捷键
  SHORTCUT: {
    get REGISTER_SAVE_FAILED() {
      return t('注册保存快捷键失败');
    },
    get UNREGISTER_SAVE_FAILED() {
      return t('注销保存快捷键失败');
    },
  },

  // 状态持久化
  STORAGE: {
    get LOAD_EXPAND_STATE_FAILED() {
      return t('加载目录管理展开状态失败');
    },
    get SAVE_EXPAND_STATE_FAILED() {
      return t('保存目录管理展开状态失败');
    },
    get LOAD_FILE_STATE_FAILED() {
      return t('加载文件状态失败');
    },
    get SAVE_FILE_STATE_FAILED() {
      return t('保存文件状态失败');
    },
  },

  // 未知错误
  get UNKNOWN_ERROR() {
    return t('未知错误');
  },
} as const;

export const DIALOGS = {
  UNSAVED_CHANGES: {
    get TITLE() {
      return t('未保存的更改');
    },
    get MESSAGE() {
      return t('检测到未保存的更改，您要如何处理？');
    },
    get SAVE_AND_CONTINUE() {
      return t('保存并继续');
    },
    get DISCARD() {
      return t('放弃更改');
    },
    get CANCEL() {
      return t('取消');
    },
    // 简单模式（confirm）的提示
    get SIMPLE_CONFIRM() {
      return t('检测到未保存的更改，继续操作将丢失未保存内容，是否继续？');
    },
  },
  get CANCELLED_UNSAVED() {
    return t('已取消：存在未保存的更改');
  },
} as const;

export type MessageKey = keyof typeof MESSAGES;
export type DialogKey = keyof typeof DIALOGS;
