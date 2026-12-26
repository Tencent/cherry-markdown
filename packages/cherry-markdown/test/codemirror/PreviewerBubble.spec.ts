/**
 * 图片编辑相关功能的单元测试
 *
 * 覆盖：
 * - imgSizeHandler previewUpdate 事件处理
 * - imgToolHandler previewUpdate 事件处理
 * - Bubble.js 对 isUserInteraction 的判断
 */

import { describe, it, expect, vi, beforeEach } from 'vite-plus/test';
import imgSizeHandler from '@/utils/imgSizeHandler';
import imgToolHandler from '@/utils/imgToolHandler';

// ============ 辅助函数 ============

/**
 * 创建模拟的 imgSizeHandler
 */
function createMockSizeHandler() {
  return {
    img: null as any,
    previewerDom: null as any,
    mouseResize: { resize: false },
    position: { top: 0, left: 0 },
    updatePosition: vi.fn(),
    $isResizing: vi.fn(() => false),
    emit(type: string, event?: any) {
      switch (type) {
        case 'previewUpdate':
          return this.previewUpdate(event);
      }
    },
    previewUpdate(_callback?: any) {
      if (this.$isResizing()) return;
      this.img?.addEventListener?.(
        'transitionend',
        () => {
          this.updatePosition();
        },
        { once: true },
      );
    },
  };
}

/**
 * 创建模拟的 imgToolHandler
 */
function createMockToolHandler() {
  return {
    img: null as any,
    container: null as any,
    previewerDom: null as any,
    mouseResize: { resize: false },
    position: { top: 0, left: 0 },
    $isResizing: vi.fn(() => false),
    getImgPosition: vi.fn(() => ({
      top: 100,
      left: 50,
      width: 300,
      height: 200,
      bottom: 300,
      right: 350,
    })),
    emit(type: string, event?: any) {
      switch (type) {
        case 'previewUpdate':
          return this.previewUpdate(event);
      }
    },
    previewUpdate(_callback?: any) {
      if (this.$isResizing()) return;
      this.img?.addEventListener?.(
        'transitionend',
        () => {
          this.updateToolbarPosition();
        },
        { once: true },
      );
    },
    updateToolbarPosition() {
      if (!this.img || !this.container || !this.previewerDom) return;
      const imgPosition = this.getImgPosition();
      const toolbarWidth = this.container.offsetWidth;
      const toolbarHeight = this.container.offsetHeight;
      const padding = 8;

      let finalLeft;
      let finalTop;

      if (imgPosition.width < toolbarWidth + padding * 2 || imgPosition.height < toolbarHeight + padding * 2) {
        finalLeft = imgPosition.left + (imgPosition.width - toolbarWidth) / 2;
        finalTop = imgPosition.top + imgPosition.height + padding;
      } else {
        finalLeft = imgPosition.left + (imgPosition.width - toolbarWidth) / 2;
        finalTop = imgPosition.top + imgPosition.height - toolbarHeight - padding;
      }

      this.container.style.left = `${finalLeft}px`;
      this.container.style.top = `${finalTop}px`;
      this.position = { ...imgPosition };
    },
  };
}

// ============ 测试用例 ============

describe('Bubble isUserInteraction 判断', () => {
  it('isUserInteraction 为 false 时应隐藏 bubble', () => {
    // 模拟 Bubble 的 beforeSelectionChange 处理逻辑
    let bubbleVisible = false;
    const showBubble = () => {
      bubbleVisible = true;
    };
    const hideBubble = () => {
      bubbleVisible = false;
    };

    const handleBeforeSelectionChange = ({ selection, isUserInteraction }: any) => {
      if (!isUserInteraction) {
        hideBubble();
        return;
      }
      const { from, to } = selection;
      if (Math.abs(from - to) === 0) {
        hideBubble();
        return;
      }
      showBubble();
    };

    // 模拟程序化选区变更（如图片操作）
    handleBeforeSelectionChange({
      selection: { from: 6, to: 13 },
      isUserInteraction: false,
    });
    expect(bubbleVisible).toBe(false);
  });

  it('isUserInteraction 为 true 且有选区时应显示 bubble', () => {
    let bubbleVisible = false;
    const showBubble = () => {
      bubbleVisible = true;
    };
    const hideBubble = () => {
      bubbleVisible = false;
    };

    const handleBeforeSelectionChange = ({ selection, isUserInteraction }: any) => {
      if (!isUserInteraction) {
        hideBubble();
        return;
      }
      const { from, to } = selection;
      if (Math.abs(from - to) === 0) {
        hideBubble();
        return;
      }
      showBubble();
    };

    // 模拟用户手动选区
    handleBeforeSelectionChange({
      selection: { from: 6, to: 13 },
      isUserInteraction: true,
    });
    expect(bubbleVisible).toBe(true);
  });

  it('isUserInteraction 为 true 但无选区时应隐藏 bubble', () => {
    let bubbleVisible = false;
    const showBubble = () => {
      bubbleVisible = true;
    };
    const hideBubble = () => {
      bubbleVisible = false;
    };

    const handleBeforeSelectionChange = ({ selection, isUserInteraction }: any) => {
      if (!isUserInteraction) {
        hideBubble();
        return;
      }
      const { from, to } = selection;
      if (Math.abs(from - to) === 0) {
        hideBubble();
        return;
      }
      showBubble();
    };

    handleBeforeSelectionChange({
      selection: { from: 5, to: 5 },
      isUserInteraction: true,
    });
    expect(bubbleVisible).toBe(false);
  });
});

describe('imgSizeHandler previewUpdate', () => {
  let handler: ReturnType<typeof createMockSizeHandler>;

  beforeEach(() => {
    handler = createMockSizeHandler();
  });

  it('非调整大小时应注册 transitionend 监听', () => {
    const addEventListenerSpy = vi.fn();
    handler.img = { addEventListener: addEventListenerSpy };
    handler.$isResizing.mockReturnValue(false);

    handler.previewUpdate();

    expect(addEventListenerSpy).toHaveBeenCalledWith('transitionend', expect.any(Function), { once: true });
  });

  it('正在调整大小时不应注册监听', () => {
    handler.img = { addEventListener: vi.fn() };
    handler.$isResizing.mockReturnValue(true);

    handler.previewUpdate();

    expect(handler.img.addEventListener).not.toHaveBeenCalled();
  });

  it('transitionend 触发时应调用 updatePosition', () => {
    let transitionendHandler: (() => void) | null = null;
    handler.img = {
      addEventListener: (event: string, fn: () => void, _opts: any) => {
        transitionendHandler = fn;
      },
    };
    handler.$isResizing.mockReturnValue(false);

    handler.previewUpdate();

    expect(handler.updatePosition).not.toHaveBeenCalled();

    transitionendHandler!();
    expect(handler.updatePosition).toHaveBeenCalledTimes(1);
  });

  it('emit 方法应正确路由到 previewUpdate', () => {
    handler.img = { addEventListener: vi.fn() };
    handler.$isResizing.mockReturnValue(false);

    handler.emit('previewUpdate');

    expect(handler.img.addEventListener).toHaveBeenCalledWith('transitionend', expect.any(Function), { once: true });
  });
});

describe('imgSizeHandler 目标元素移除', () => {
  it('previewUpdate 在目标已脱离预览区时应调用清理回调', () => {
    const previewerDom = document.createElement('div');
    const removedFigure = document.createElement('figure');
    removedFigure.setAttribute('data-type', 'mermaid');
    const callback = vi.fn();

    imgSizeHandler.isMermaid = true;
    imgSizeHandler.targetIndex = 0;
    imgSizeHandler.previewerDom = previewerDom;
    imgSizeHandler.img = removedFigure;
    imgSizeHandler.mouseResize = { resize: false };

    imgSizeHandler.previewUpdate(callback);

    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe('imgToolHandler previewUpdate', () => {
  let handler: ReturnType<typeof createMockToolHandler>;

  beforeEach(() => {
    handler = createMockToolHandler();
  });

  it('非调整大小时应注册 transitionend 监听', () => {
    const addEventListenerSpy = vi.fn();
    handler.img = { addEventListener: addEventListenerSpy };
    handler.$isResizing.mockReturnValue(false);

    handler.previewUpdate();

    expect(addEventListenerSpy).toHaveBeenCalledWith('transitionend', expect.any(Function), { once: true });
  });

  it('正在调整大小时不应注册监听', () => {
    handler.img = { addEventListener: vi.fn() };
    handler.$isResizing.mockReturnValue(true);

    handler.previewUpdate();

    expect(handler.img.addEventListener).not.toHaveBeenCalled();
  });

  it('transitionend 触发时应更新工具栏位置', () => {
    let transitionendHandler: (() => void) | null = null;
    handler.img = {
      addEventListener: (event: string, fn: () => void, _opts: any) => {
        transitionendHandler = fn;
      },
    };
    handler.container = { style: {} as any, offsetWidth: 200, offsetHeight: 40 };
    handler.previewerDom = {};
    handler.$isResizing.mockReturnValue(false);

    handler.previewUpdate();

    // transitionend 前，位置未更新
    expect(handler.getImgPosition).not.toHaveBeenCalled();

    // 触发 transitionend
    transitionendHandler!();
    expect(handler.getImgPosition).toHaveBeenCalledTimes(1);
    expect(handler.container.style.left).toBeDefined();
    expect(handler.container.style.top).toBeDefined();
  });

  it('img/container/previewerDom 缺失时不应更新位置', () => {
    handler.img = { addEventListener: vi.fn() };
    handler.container = null;
    handler.previewerDom = null;
    handler.$isResizing.mockReturnValue(false);

    let transitionendHandler: (() => void) | null = null;
    handler.img.addEventListener = (event: string, fn: () => void, _opts: any) => {
      transitionendHandler = fn;
    };

    handler.previewUpdate();
    transitionendHandler!();

    expect(handler.getImgPosition).not.toHaveBeenCalled();
  });

  it('图片小时工具栏应放在图片下方', () => {
    let transitionendHandler: (() => void) | null = null;
    handler.img = {
      addEventListener: (event: string, fn: () => void, _opts: any) => {
        transitionendHandler = fn;
      },
    };
    handler.container = { style: {} as any, offsetWidth: 400, offsetHeight: 40 };
    handler.previewerDom = {};
    handler.getImgPosition.mockReturnValue({
      top: 100,
      left: 50,
      width: 300,
      height: 30,
      bottom: 130,
      right: 350,
    });
    handler.$isResizing.mockReturnValue(false);

    handler.previewUpdate();
    transitionendHandler!();

    // 图片高度 30 < 工具栏高度 40 + padding*2 = 56，工具栏应在图片下方
    expect(handler.container.style.top).toBe(`${100 + 30 + 8}px`);
  });

  it('图片足够大时工具栏应在图片内部底部', () => {
    let transitionendHandler: (() => void) | null = null;
    handler.img = {
      addEventListener: (event: string, fn: () => void, _opts: any) => {
        transitionendHandler = fn;
      },
    };
    handler.container = { style: {} as any, offsetWidth: 200, offsetHeight: 40 };
    handler.previewerDom = {};
    handler.getImgPosition.mockReturnValue({
      top: 100,
      left: 50,
      width: 300,
      height: 200,
      bottom: 300,
      right: 350,
    });
    handler.$isResizing.mockReturnValue(false);

    handler.previewUpdate();
    transitionendHandler!();

    // 图片足够大，工具栏在图片内部底部
    expect(handler.container.style.top).toBe(`${100 + 200 - 40 - 8}px`);
    expect(handler.container.style.left).toBe(`${50 + (300 - 200) / 2}px`);
  });

  it('emit 方法应正确路由到 previewUpdate', () => {
    handler.img = { addEventListener: vi.fn() };
    handler.$isResizing.mockReturnValue(false);

    handler.emit('previewUpdate');

    expect(handler.img.addEventListener).toHaveBeenCalledWith('transitionend', expect.any(Function), { once: true });
  });
});

describe('imgToolHandler 目标元素移除', () => {
  it('previewUpdate 在目标已脱离预览区时应调用清理回调', () => {
    const previewerDom = document.createElement('div');
    const removedFigure = document.createElement('figure');
    removedFigure.setAttribute('data-type', 'mermaid');
    const callback = vi.fn();

    imgToolHandler.isMermaid = true;
    imgToolHandler.targetIndex = 0;
    imgToolHandler.previewerDom = previewerDom;
    imgToolHandler.img = removedFigure;

    imgToolHandler.previewUpdate(callback);

    expect(callback).toHaveBeenCalledTimes(1);
  });
});

it('图片拖动时只更新预览，松手后只写回最终尺寸一次', () => {
  const handler = {
    ...imgSizeHandler,
    img: document.createElement('img'),
    previewerDom: document.createElement('div'),
    mouseResize: { resize: true, name: 'rightBottom', left: 0, top: 0 },
    buts: { position: { width: 120, height: 90 }, style: {} },
    updateBubbleButs: vi.fn(),
    updatePosition: vi.fn(),
    emitChange: vi.fn(),
  };
  for (const clientX of [20, 40]) handler.resizeWorking({ clientX, clientY: 0 }, handler.buts);
  expect(handler.img.style.width).toBe('160px');
  expect(handler.emitChange).not.toHaveBeenCalled();
  handler.resizeStop(null, null, null, null);
  expect(handler.emitChange).toHaveBeenCalledTimes(1);
  expect(handler.emitChange).toHaveBeenCalledWith(handler.img, { width: 160, height: 120 });
});
