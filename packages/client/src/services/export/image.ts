import { writeFile } from '@tauri-apps/plugin-fs';
import { dismissNotify, notifyError, notifyLoading, notifySuccess } from '../../utils/notifications';
import { t } from '../../i18n';
import { clonePreview, askSavePath, type CherryLikeInstance } from './shared';
import { inlineImagesAsDataURL } from './inlineImages';

import html2canvas from 'html2canvas';

const canvasToUint8Array = (canvas: HTMLCanvasElement): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(t('export.emptyBlob')));
        return;
      }
      blob
        .arrayBuffer()
        .then((buffer) => resolve(new Uint8Array(buffer)))
        .catch((err: unknown) => reject(err instanceof Error ? err : new Error(String(err))));
    }, 'image/png');
  });

function createCapture(previewDom: HTMLElement) {
  const clone = clonePreview(previewDom);
  clone.style.setProperty('width', '100%', 'important');
  clone.style.setProperty('height', 'auto', 'important');
  clone.style.setProperty('max-height', 'none', 'important');
  clone.style.setProperty('min-height', 'auto', 'important');
  clone.style.setProperty('overflow', 'visible', 'important');

  const wrapper = document.createElement('div');
  wrapper.className = 'cherry-export-wrapper';
  const cherryInstance = previewDom.closest('.cherry');
  if (cherryInstance) {
    wrapper.className = `${wrapper.className} ${cherryInstance.className}`;
  }

  // 纯编辑模式下预览不可见，按编辑器宽度估算导出宽度。
  const previewerWidth = previewDom.clientWidth || previewDom.offsetWidth;
  const cherryWidth =
    cherryInstance instanceof HTMLElement ? cherryInstance.clientWidth || cherryInstance.offsetWidth : 0;

  const wrapperWidth = previewerWidth || (cherryWidth ? Math.max(Math.floor(cherryWidth / 2), 480) : 800);
  wrapper.style.setProperty('position', 'absolute');
  wrapper.style.setProperty('left', '-99999px');
  wrapper.style.setProperty('top', '0');
  wrapper.style.setProperty('width', `${wrapperWidth}px`);
  wrapper.style.setProperty('height', 'auto');
  wrapper.style.setProperty('max-height', 'none');
  wrapper.style.setProperty('overflow', 'visible');
  wrapper.style.setProperty('pointer-events', 'none');
  wrapper.style.setProperty('z-index', '-1');
  wrapper.appendChild(clone);

  return { clone, wrapper };
}

function expandContent(clone: HTMLElement) {
  // 保留媒体标签里的备用文本，避免跨域音视频污染画布。
  clone.querySelectorAll('audio, video').forEach((media) => media.replaceWith(...Array.from(media.childNodes)));

  // ── 让代码块自动换行 ──
  // 长图导出时不存在横向滚动，超宽的代码会被右侧裁掉。
  // 主包 markdown.scss 里对 code[class*="language-"].wrap 定义了 white-space: pre-wrap，
  // 给 <code> 加上 wrap 类即可复用主包换行样式；同时把外层 codeBlock 容器/pre 的 overflow-x
  // 覆盖为 visible、white-space 兜底为 pre-wrap，保证不同主题下都能正确折行。
  clone.querySelectorAll<HTMLElement>('code[class*="language-"]').forEach((code) => {
    code.classList.add('wrap');
    code.style.setProperty('white-space', 'pre-wrap', 'important');
    code.style.setProperty('word-break', 'break-word', 'important');
  });
  clone.querySelectorAll<HTMLElement>('div[data-type="codeBlock"], pre').forEach((el) => {
    el.style.setProperty('overflow-x', 'visible', 'important');
    el.style.setProperty('white-space', 'pre-wrap', 'important');
    el.style.setProperty('word-break', 'break-word', 'important');
  });

  // ── 修正行内代码在长图中的错位 ──
  // 行内 <code> 默认是 inline 元素，padding/border/background 不会计入行高，
  // html2canvas 对这种「视觉溢出行盒」的行内元素渲染不精确，会出现背景比字高、
  // 位置偏移的问题。把行内代码在 clone 上改成 inline-block + 显式 line-height，
  // 让 padding/背景框与文字一体渲染，同时用 vertical-align:middle 与相邻文字对齐。
  // 注意：只处理 :not(pre) > code，避免影响代码块内部的 <code>。
  clone.querySelectorAll<HTMLElement>('code').forEach((code) => {
    // 跳过代码块内部的 code（父级是 pre）
    if (code.parentElement?.tagName === 'PRE') return;
    code.style.setProperty('display', 'inline-block', 'important');
    code.style.setProperty('line-height', '1.4', 'important');
    code.style.setProperty('vertical-align', 'middle', 'important');
    code.style.setProperty('padding', '0 0.3em', 'important');
    code.style.setProperty('box-sizing', 'border-box', 'important');
  });
}

async function renderCapture(clone: HTMLElement, wrapper: HTMLElement) {
  await inlineImagesAsDataURL(clone);
  // 用 scrollWidth/scrollHeight（完整内容尺寸）而不是 clientWidth/clientHeight（可视区尺寸），
  // 否则超出视口的部分会被 html2canvas 直接裁掉。
  const fullWidth = Math.max(clone.scrollWidth, clone.clientWidth);
  const fullHeight = Math.max(clone.scrollHeight, clone.clientHeight);

  // 分片渲染后拼接为一张 PNG，限制单片尺寸和合成画布的像素总数。
  const MAX_CANVAS_SIDE = 16384;
  const MAX_CANVAS_AREA = 250_000_000;
  const TARGET_SCALE_RAW = Math.max(window.devicePixelRatio || 1, 2);

  // 主画布也受面积上限约束：若 fullWidth*fullHeight*scale² 超过 MAX_CANVAS_AREA，
  // 需要整体压低 scale。宽度还需 ≤ MAX_CANVAS_SIDE。
  const maxScaleByWidth = MAX_CANVAS_SIDE / fullWidth;
  const maxScaleByArea = Math.sqrt(MAX_CANVAS_AREA / (fullWidth * fullHeight));
  const scale = Math.max(1, Math.min(TARGET_SCALE_RAW, maxScaleByWidth, maxScaleByArea));

  // 每片在 CSS 像素下的最大高度：sliceHeight * scale ≤ MAX_CANVAS_SIDE
  // 留一点余量避免边界舍入；如果单片就够放整个内容则只截一片。
  const sliceHeight = Math.max(1, Math.floor(MAX_CANVAS_SIDE / scale) - 4);
  const sliceCount = Math.ceil(fullHeight / sliceHeight);

  // 主 canvas 用来拼接所有片段
  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = Math.round(fullWidth * scale);
  mainCanvas.height = Math.round(fullHeight * scale);
  const ctx = mainCanvas.getContext('2d');
  if (!ctx) throw new Error(t('export.noContext'));

  const commonOptions = {
    // 只克隆导出容器，避免每个分片重复复制编辑器、侧栏和浮层。
    ignoreElements: (element: Element) => element.parentElement === document.body && element !== wrapper,
    allowTaint: false,
    useCORS: true,
    backgroundColor: null,
    scale,
    width: fullWidth,
    windowWidth: fullWidth,
    windowHeight: fullHeight,
    scrollX: 0,
    scrollY: 0,
    logging: false,
  } as const;

  for (let i = 0; i < sliceCount; i += 1) {
    const y = i * sliceHeight;
    const h = Math.min(sliceHeight, fullHeight - y);
    // html2canvas 的 y/height 用于从源 DOM 裁切该段区域，
    // 每一片单独渲染，output canvas 尺寸约为 fullWidth*scale × h*scale，
    // 保证在单边上限内。
    const sliceCanvas = await html2canvas(clone, {
      ...commonOptions,
      y,
      height: h,
    });
    // 把片段贴到主 canvas 的对应位置
    ctx.drawImage(sliceCanvas, 0, Math.round(y * scale));
  }

  return canvasToUint8Array(mainCanvas);
}

export const exportScreenShot = async (cherry: CherryLikeInstance, fileName: string): Promise<void> => {
  const previewDom = cherry.previewer.getDomContainer();
  if (!previewDom) {
    notifyError(t('export.captureUnavailable'));
    return;
  }

  const path = await askSavePath(fileName, 'png', 'PNG');
  if (!path) return;

  const { clone, wrapper } = createCapture(previewDom);
  const loadingId = notifyLoading(t('export.generatingImage'));
  const bodyOverflow = document.body.style.overflow;
  try {
    document.body.appendChild(wrapper);
    document.body.style.overflow = 'visible';
    expandContent(clone);
    const bytes = await renderCapture(clone, wrapper);
    await writeFile(path, bytes);
    notifySuccess(t('export.image', { path }));
  } finally {
    wrapper.remove();
    document.body.style.overflow = bodyOverflow;
    dismissNotify(loadingId);
  }
};
