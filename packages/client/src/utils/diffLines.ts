import { compareLines, type LineChange } from './myersDiff';

const PREVIEW_LIMIT = 5000;

// 统计覆盖全文，只为可见的行创建渲染对象。
export function diffLines(currentText: string, versionText: string) {
  const lines: Array<{ type: LineChange; text: string }> = [];
  let added = 0;
  let removed = 0;
  let total = 0;
  compareLines(currentText.split('\n'), versionText.split('\n'), (type, block) => {
    if (type === 'insert') added += block.length;
    if (type === 'delete') removed += block.length;
    total += block.length;
    for (let i = 0; i < block.length && lines.length < PREVIEW_LIMIT; i += 1) {
      lines.push({ type, text: block[i] });
    }
  });
  return { lines, added, removed, total };
}
