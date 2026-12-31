/**
 * Copyright (C) 2021 Tencent.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
/**
 * 用于在图片四周画出调整图片尺寸的边框
 */
import imgAltHelper from './image.js';

function getBubbleStyle(position) {
  return {
    width: position.width,
    height: position.height,
    left: position.left - 1,
    top: position.top - 1,
    marginTop: 0,
    marginLeft: 0,
  };
}

const imgSizeHandler = {
  mouseResize: {},
  getImgPosition() {
    const position = this.img.getBoundingClientRect();
    const editorPosition = this.previewerDom.parentNode.getBoundingClientRect();
    const padding = parseFloat(this.img.style.padding) || 0;
    let alignment = '';
    if (this.isMermaid) {
      // mermaid figure 的对齐信息从 class 中获取
      const alignMatch = (this.img.className || '').match(
        /cherry-mermaid-align-(center|right|left|float-right|float-left)/,
      );
      alignment = alignMatch ? alignMatch[1] : '';
    } else {
      const alt = this.img.getAttribute('alt') || '';
      alignment = imgAltHelper.$getAlignment(alt);
    }

    return {
      bottom: position.bottom - editorPosition.bottom,
      top: position.top - editorPosition.top + padding * 1.5,
      height: position.height,
      width: position.width,
      right: position.right - editorPosition.right,
      left: position.left - editorPosition.left + padding * 1.5,
      x: position.x - editorPosition.x,
      y: position.y - editorPosition.y,
      alignment,
    };
  },
  initBubbleButtons() {
    const position = this.getImgPosition();
    return {
      points: {
        arr: [
          'leftTop',
          'leftBottom',
          'rightTop',
          'rightBottom',
          'leftMiddle',
          'middleBottom',
          'middleTop',
          'rightMiddle',
        ],
        arrInfo: {
          leftTop: { name: '20', left: 0, top: 0 },
          leftBottom: { name: '00', left: 0, top: 0 },
          rightTop: { name: '22', left: 0, top: 0 },
          rightBottom: { name: '02', left: 0, top: 0 },
          leftMiddle: { name: '10', left: 0, top: 0 },
          middleBottom: { name: '01', left: 0, top: 0 },
          middleTop: { name: '21', left: 0, top: 0 },
          rightMiddle: { name: '12', left: 0, top: 0 },
        },
      },
      style: getBubbleStyle(position),
      scrollTop: this.previewerDom.scrollTop,
      position,
    };
  },
  showBubble(img, container, previewerDom, options = {}) {
    if (this.$isResizing()) {
      return;
    }
    this.img = img;
    this.isMermaid = options.isMermaid || false;
    this.targetIndex = Number.isInteger(options.targetIndex) ? options.targetIndex : -1;
    this.onInvalidTarget = options.onInvalidTarget || null;
    this.validateTarget = options.validateTarget || null;
    this.resolveTarget = options.resolveTarget || null;
    this.previewerDom = previewerDom;
    this.container = container;
    this.buts = this.initBubbleButtons();
    this.drawBubbleButs();
  },
  emit(type, event = {}) {
    switch (type) {
      case 'mousedown':
        return this.resizeBegin(event);
      case 'mouseup':
        if (event.button) return;
        return this.resizeStop();
      case 'mousemove':
        return this.resizeWorking(event);
      case 'scroll':
        return this.dealScroll(event);
      case 'remove':
        return this.remove();
      case 'previewUpdate':
        return this.previewUpdate(event);
      case 'resize':
        requestAnimationFrame(() => this.updatePosition());
    }
  },
  $isTargetValid() {
    if (typeof this.validateTarget === 'function') {
      return this.validateTarget();
    }
    return !!(this.img && document.contains(this.img) && this.previewerDom?.contains(this.img));
  },
  $clearPreviewUpdateTimer() {
    if (this._fallbackTimer) {
      clearTimeout(this._fallbackTimer);
      this._fallbackTimer = null;
    }
  },
  previewUpdate(callback) {
    if (this.$isResizing()) {
      return;
    }
    this.$clearPreviewUpdateTimer();
    this.refreshTarget();
    // 目标元素已从预览区移除（如删除了 mermaid 源码），清理选择框和浮动工具栏
    if (!this.$isTargetValid()) {
      (callback || this.onInvalidTarget)?.();
      return;
    }
    // 预览区更新后图片位置可能变化（如对齐方式改变），需要更新选择框位置
    // 图片有 CSS transition (all 0.1s)，需等待过渡动画结束后再获取最终位置
    this.img.addEventListener(
      'transitionend',
      () => {
        if (!this.$isTargetValid()) {
          this.onInvalidTarget?.();
          return;
        }
        this.updatePosition();
      },
      { once: true },
    );
    // 兜底：如果过渡没有触发（如属性没变化），100ms 后也更新
    this._fallbackTimer = setTimeout(() => {
      this._fallbackTimer = null;
      if (!this.$isTargetValid()) {
        (callback || this.onInvalidTarget)?.();
        return;
      }
      this.updatePosition();
    }, 120);
  },
  refreshTarget() {
    if (!this.isMermaid || !this.previewerDom) {
      return;
    }
    if (typeof this.resolveTarget === 'function') {
      const resolved = this.resolveTarget();
      if (resolved) {
        this.img = resolved;
        return;
      }
    }
    if (this.img && this.previewerDom.contains(this.img)) {
      return;
    }
  },
  drawBubbleButs() {
    if (this.butsLayout) {
      return this.updateBubbleButs();
    }
    this.butsLayout = this.container;

    this.butsPoints = {};
    Object.keys(this.buts.points.arr).forEach((index) => {
      const name = this.buts.points.arr[index];
      const tmp = document.createElement('div');
      tmp.className = [
        'cherry-previewer-img-size-handler__points',
        `cherry-previewer-img-size-handler__points-${name}`,
      ].join(' ');
      tmp.dataset.name = name;
      this.butsLayout.appendChild(tmp);
      this.butsPoints[`pints-${name}`] = tmp;
    });
    return this.updateBubbleButs();
  },
  remove() {
    this.resizeStop(true);
    this.$clearPreviewUpdateTimer();
    this.butsLayout = false;
    this.butsPoints = null;
    this.onInvalidTarget = null;
    this.validateTarget = null;
    this.resolveTarget = null;
    this.onPositionUpdated = null;
  },
  updateBubbleButs() {
    this.$updatePointsInfo();
    Object.keys(this.buts.style).forEach((name) => {
      this.butsLayout.style[name] = `${this.buts.style[name]}px`;
    });
    Object.keys(this.buts.points.arr).forEach((index) => {
      const name = this.buts.points.arr[index];
      this.butsPoints[`pints-${name}`].style.top = `${this.buts.points.arrInfo[name].top}px`;
      this.butsPoints[`pints-${name}`].style.left = `${this.buts.points.arrInfo[name].left}px`;
    });
    if (this.isMermaid) {
      this.onPositionUpdated?.();
    }
  },
  $updatePointsInfo() {
    const pointLeft = this.buts.style.width;
    const pointTop = this.buts.style.height;
    const newPointsInfo = this.$getPointsInfo(pointLeft, pointTop);
    Object.keys(this.buts.points.arr).forEach((index) => {
      const name = this.buts.points.arr[index];
      if (this.buts.points.arrInfo[name].left !== newPointsInfo[name].left) {
        this.buts.points.arrInfo[name].left = newPointsInfo[name].left;
      }
      if (this.buts.points.arrInfo[name].top !== newPointsInfo[name].top) {
        this.buts.points.arrInfo[name].top = newPointsInfo[name].top;
      }
    });
  },
  $getPointsInfo(left, top) {
    return {
      leftTop: { left: 0, top: 0 },
      leftBottom: { left: 0, top },
      rightTop: { left, top: 0 },
      rightBottom: { left, top },
      leftMiddle: { left: 0, top: top / 2 },
      middleBottom: { left: left / 2, top },
      middleTop: { left: left / 2, top: 0 },
      rightMiddle: { left, top: top / 2 },
    };
  },
  $isResizing() {
    return this.mouseResize.resize;
  },
  dealScroll(event) {
    const position = this.getImgPosition();
    if (this.butsLayout.style.marginTop !== position.top - this.buts.position.top) {
      this.butsLayout.style.marginTop = `${position.top - this.buts.position.top}px`;
      this.buts.style.marginTop = `${position.top - this.buts.position.top}px`;
    }
    if (this.butsLayout.style.marginLeft !== position.left - this.buts.position.left) {
      this.butsLayout.style.marginLeft = `${position.left - this.buts.position.left}px`;
      this.buts.style.marginLeft = `${position.left - this.buts.position.left}px`;
    }
  },
  resizeBegin(event) {
    if (event.button) return false;
    // 漏收 mouseup 后可能原地再次按下，期间没有 mousemove。
    if (this.$isResizing()) this.resizeStop(true);
    const point = event.target;
    if (!this.container.contains(point) || !point.classList.contains('cherry-previewer-img-size-handler__points')) {
      return false;
    }
    // 百分比图片可能已随容器变化，两轴都以按下时的渲染尺寸为准。
    const position = this.getImgPosition();
    const { width, height } = position;
    if (![width, height].every((size) => Number.isFinite(size) && size > 0)) return false;

    this.buts.position = position;
    this.buts.style = getBubbleStyle(position);
    const { img } = this;
    const svg = this.isMermaid ? img.querySelector('svg') : null;
    const cancel = (event) => {
      if (event.type === 'blur' || event.key === 'Escape') this.resizeStop(true);
    };
    this.mouseResize = {
      left: event.clientX,
      top: event.clientY,
      resize: true,
      name: point.dataset.name,
      cancel,
      img,
      draggable: img.getAttribute('draggable'),
      style: { ...this.buts.style },
      width: img.style.width,
      height: img.style.height,
      svg,
      svgAttrs: svg && ['width', 'height', 'style'].map((key) => [key, svg.getAttribute(key)]),
    };
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', cancel, true);
    this.previewerDom.classList.add('doing-resize-img');
    img.draggable = false;
    if (svg) {
      svg.removeAttribute('width');
      svg.removeAttribute('height');
      svg.style.width = '100%';
      svg.style.height = '100%';
    }
  },
  resizeStop(cancelled = false) {
    if (!this.$isResizing()) return;
    const drag = this.mouseResize;
    this.mouseResize = {};
    window.removeEventListener('blur', drag.cancel);
    window.removeEventListener('keydown', drag.cancel, true);
    this.previewerDom.classList.remove('doing-resize-img');
    if (drag.draggable === null) drag.img.removeAttribute('draggable');
    else drag.img.setAttribute('draggable', drag.draggable);

    if (!cancelled) this.refreshTarget();
    const valid = !cancelled && this.$isTargetValid();
    if (!valid || !drag.changed) {
      // 保留百分比、auto 及未显式指定的尺寸。
      drag.img.style.width = drag.width;
      drag.img.style.height = drag.height;
      drag.svgAttrs?.forEach(([key, value]) => {
        if (value === null) drag.svg.removeAttribute(key);
        else drag.svg.setAttribute(key, value);
      });
      this.buts.style = drag.style;
      this.updateBubbleButs();
      if (!cancelled && !valid) this.onInvalidTarget?.();
      return;
    }
    this.change();
    this.updatePosition();
  },
  resizeWorking(event) {
    if (!this.$isResizing()) return;
    // 跨 iframe 等情况可能漏收 mouseup，主键已松开时取消本次拖动。
    if (typeof event.buttons === 'number' && (event.buttons & 1) === 0) return this.resizeStop(true);
    const { left, top, name } = this.mouseResize;
    const { width: originalWidth, height: originalHeight, left: originalLeft, alignment } = this.buts.position;
    const dx = event.clientX - left;
    const dy = event.clientY - top;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;

    const { style } = this.buts;
    if (name === 'middleTop' || name === 'middleBottom') {
      style.height = Math.max(1, originalHeight + (name === 'middleTop' ? -dy : dy));
    } else {
      const width = originalWidth + (name.startsWith('left') ? -dx : dx);
      if (name.endsWith('Middle')) {
        style.width = Math.max(1, width);
      } else {
        // 四角等比缩放，短边至少保留一个像素。
        const scale = Math.max(width / originalWidth, 1 / Math.min(originalWidth, originalHeight));
        style.width = originalWidth * scale;
        style.height = originalHeight * scale;
      }
    }
    this.mouseResize.changed =
      Math.round(style.width) !== Math.round(originalWidth) || Math.round(style.height) !== Math.round(originalHeight);
    const deltaWidth = this.buts.style.width - originalWidth;

    if (alignment === 'center') {
      // 居中对齐：left 偏移量是宽度变化量的一半
      this.buts.style.left = originalLeft - deltaWidth / 2;
    } else if (alignment === 'right') {
      // 右对齐：left 偏移量等于宽度的变化量，以保持右侧边缘不动
      this.buts.style.left = originalLeft - deltaWidth;
    }
    // 左对齐 (left): 均不需要移动 left

    this.updateBubbleButs();
    // 拖动时只更新预览，松手后由 resizeStop 一次写回，保证一次撤销恢复原尺寸。
    this.img.style.width = `${this.buts.style.width}px`;
    this.img.style.height = `${this.buts.style.height}px`;
  },
  change() {
    this.emitChange(this.img, { width: this.buts.style.width, height: this.buts.style.height });
  },
  bindChange(func) {
    this.emitChange = func;
  },
  /**
   * 更新图片大小处理器的位置
   */
  updatePosition() {
    if (!this.img || !this.butsLayout || !this.previewerDom || this.$isResizing()) {
      return;
    }
    this.refreshTarget();
    if (!this.$isTargetValid()) {
      this.onInvalidTarget?.();
      return;
    }
    // 重新计算图片位置
    const newPosition = this.getImgPosition();
    this.buts.position = newPosition;
    this.buts.style = getBubbleStyle(newPosition);
    this.updateBubbleButs();
  },
};

export default imgSizeHandler;
