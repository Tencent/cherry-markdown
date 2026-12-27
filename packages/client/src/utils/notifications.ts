import { ref, readonly, type Ref } from 'vue';

type ToastType = 'info' | 'success' | 'warning' | 'error';

/**
 * 可选的操作按钮配置：Toast 上显示一个按钮，用于承担类似“应用本地版本”这种
 * 需要用户主动确认但又不应该阻塞主界面的场景。
 */
interface ToastAction {
  /** 按钮文案 */
  label: string;
  /** 点击回调；返回 true / undefined 表示需要在点击后关闭 toast，返回 false 则保留 */
  onClick: () => boolean | void;
}

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
  duration: number;
  action?: ToastAction;
}

interface ToastOptions {
  type?: ToastType;
  duration?: number;
  action?: ToastAction;
}

// 默认配置
const DEFAULT_DURATION = 3000;
const THROTTLE_MS = 300;

// 全局状态
let nextId = 1;
const items: Ref<ToastItem[]> = ref([]);
const lastMessageTime = new Map<string, number>();

/**
 * 检查消息是否应该被节流
 */
const shouldThrottle = (message: string): boolean => {
  const now = Date.now();
  const lastTime = lastMessageTime.get(message);
  if (lastTime && now - lastTime < THROTTLE_MS) {
    return true;
  }
  lastMessageTime.set(message, now);
  return false;
};

/**
 * 添加 toast 通知
 */
const addToast = (message: string, options: ToastOptions = {}): number => {
  if (shouldThrottle(message)) {
    return -1;
  }

  nextId += 1;
  const id = nextId;
  const toast: ToastItem = {
    id,
    type: options.type ?? 'info',
    message,
    // 带操作按钮的 toast 需要用户注意，默认延长展示时间
    duration: options.duration ?? (options.action ? 8000 : DEFAULT_DURATION),
    action: options.action,
  };

  items.value.push(toast);

  // 自动移除
  if (toast.duration > 0) {
    setTimeout(() => {
      dismissNotify(id);
    }, toast.duration);
  }

  return id;
};

/**
 * 移除 toast
 */
export const dismissNotify = (id: number): void => {
  const index = items.value.findIndex((t) => t.id === id);
  if (index !== -1) {
    items.value.splice(index, 1);
  }
};

export const toasts = readonly(items);

export function notifyInfo(message: string): void {
  addToast(message);
}

export function notifySuccess(message: string): void {
  addToast(message, { type: 'success' });
}

export function notifyWarning(message: string): void {
  addToast(message, { type: 'warning' });
}

export function notifyError(message: string): void {
  console.error(message);
  addToast(message, { type: 'error' });
}

// 持续显示到调用方主动关闭，节流返回的 -1 不匹配任何消息。
export const notifyLoading = (message: string): number => addToast(message, { duration: 0 });

export const notifyAction = (
  message: string,
  action: ToastAction,
  options: Omit<ToastOptions, 'action'> = {},
): number => addToast(message, { ...options, action });
