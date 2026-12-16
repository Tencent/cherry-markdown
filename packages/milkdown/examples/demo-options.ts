import { createEChartsRenderers } from '@cherry-markdown/milkdown/echarts';
import type { CherryMilkdownOptions, CherryVisualRenderer } from '@cherry-markdown/milkdown';
// Kept out of the initial document: this small renderer makes the generic
// fenced-renderer contract reproducible in the browser test without adding a
// second editor or demo-only editor mode.
const customPreview: CherryVisualRenderer = ({ container, source }) => {
  const output = document.createElement('output');
  output.dataset.customPreview = '';
  output.textContent = source;
  container.replaceChildren(output);
};

export function createDemoOptions(params: URLSearchParams): Pick<CherryMilkdownOptions, 'renderers' | 'fileUpload'> {
  const charts = createEChartsRenderers({
    transformOption:
      params.get('chart-transform') === '1'
        ? (option) => {
            const series = Array.isArray(option.series) ? option.series : [option.series];
            for (const item of series) {
              if (item?.type === 'line' && item.name === 'Demo sales' && Array.isArray(item.data)) {
                item.data = item.data.map((value) => (typeof value === 'number' ? value * 10 : value));
              }
            }
          }
        : undefined,
  });
  return {
    renderers: { ...charts, 'custom-preview': customPreview },
    fileUpload: (file, { signal }) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        signal.addEventListener('abort', () => reader.abort(), { once: true });
        reader.addEventListener('load', () => resolve(String(reader.result ?? '')));
        reader.addEventListener('error', () => reject(reader.error));
        reader.addEventListener('abort', () => reject(new DOMException('Image upload cancelled', 'AbortError')));
        reader.readAsDataURL(file);
      }),
  };
}
