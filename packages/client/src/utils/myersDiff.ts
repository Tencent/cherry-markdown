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
 * Myers 行差异的线性空间实现。每条对角线只保留最远位置和首次越过
 * 路径中线的坐标。找到最短路径后从该坐标分治，无需保存每轮轨迹。
 */
function midpoint(before: string[], after: string[]) {
  const length = before.length + after.length;
  const half = Math.floor(length / 2);
  const offset = length + 1;
  const frontier = new Int32Array(2 * length + 3);
  const splitX = new Int32Array(frontier.length);
  const splitY = new Int32Array(frontier.length);

  for (let d = 0; d <= length; d += 1) {
    // 插入和删除的次数分别不会超过新旧文档行数。
    const minK = Math.max(-d, d - 2 * after.length);
    const maxK = Math.min(d, 2 * before.length - d);
    for (let k = minK; k <= maxK; k += 2) {
      const i = offset + k;
      const insert = k === -d || (k !== d && frontier[i - 1] < frontier[i + 1]);
      const prev = insert ? i + 1 : i - 1;
      let x = frontier[prev] + (insert ? 0 : 1);
      let y = x - k;
      const step = x + y;
      while (x < before.length && y < after.length && before[x] === after[y]) {
        x += 1;
        y += 1;
      }
      frontier[i] = x;
      if (step > half) {
        splitX[i] = splitX[prev];
        splitY[i] = splitY[prev];
      } else if (x + y >= half) {
        // 长连续相同行可能直接到达终点，仍从中线处分开。
        const overshoot = Math.floor((x + y - half) / 2);
        splitX[i] = x - overshoot;
        splitY[i] = y - overshoot;
      }
      if (x === before.length && y === after.length) return [splitX[i], splitY[i]];
    }
  }
  throw new Error('No diff path');
}

export type LineChange = 'equal' | 'delete' | 'insert';

export function compareLines(before: string[], after: string[], emit: (type: LineChange, lines: string[]) => void) {
  let start = 0;
  const min = Math.min(before.length, after.length);
  while (start < min && before[start] === after[start]) start += 1;

  if (start) emit('equal', before.slice(0, start));
  const oldLines = before.slice(start);
  const newLines = after.slice(start);
  // 整段替换、纯新增和纯删除不需要搜索编辑路径。
  const oldSet = new Set(oldLines);
  if (!newLines.some((line) => oldSet.has(line))) {
    emit('delete', oldLines);
    emit('insert', newLines);
  } else {
    const [x, y] = midpoint(oldLines, newLines);
    compareLines(oldLines.slice(0, x), newLines.slice(0, y), emit);
    compareLines(oldLines.slice(x), newLines.slice(y), emit);
  }
}
