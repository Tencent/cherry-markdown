// 限制最终 PNG 的画布尺寸和像素数，避免多片合成时再次超出 WebView 上限。
const MAX_SIDE = 16384;
const MAX_PIXELS = 4096 * 4096;

export function captureSize(width: number, height: number, pixelRatio: number) {
  const scale = Math.min(
    Math.max(pixelRatio || 1, 2),
    MAX_SIDE / Math.max(width, height),
    Math.sqrt(MAX_PIXELS / (width * height)),
  );
  // 向上取整保留右侧和底部像素，避免取整后突破面积上限。
  const outputWidth = Math.max(1, Math.min(MAX_SIDE, Math.ceil(width * scale)));
  const outputHeight = Math.max(1, Math.min(MAX_SIDE, Math.ceil(height * scale), Math.floor(MAX_PIXELS / outputWidth)));
  return { width: outputWidth, height: outputHeight, scale: Math.min(scale, outputHeight / height) };
}
