import type { EditorState } from '@milkdown/kit/prose/state';
import { CellSelection } from '@milkdown/kit/prose/tables';
import { tableChartControlText } from './table-chart.js';
import { isTableChartControlValue } from './table-chart-render-engine.js';

/** First-header chart parameters are control data, including unfinished drafts. */
export function isTableChartControlInput(state: EditorState, position: number, input = '') {
  const { selection } = state;
  const selectedCell =
    selection instanceof CellSelection && selection.$anchorCell.pos === selection.$headCell.pos ? selection : undefined;
  const resolved = state.doc.resolve(selectedCell ? selectedCell.$anchorCell.pos + 1 : position);
  for (let { depth } = resolved; depth >= 2; depth -= 1) {
    const cell = resolved.node(depth);
    if (cell.type.spec.tableRole !== 'header_cell') continue;
    return (
      resolved.node(depth - 1).type.spec.tableRole === 'row' &&
      resolved.node(depth - 2).type.spec.tableRole === 'table' &&
      resolved.index(depth - 1) === 0 &&
      resolved.index(depth - 2) === 0 &&
      (tableChartControlText(cell) !== undefined ||
        ((selectedCell || !cell.textContent.trim()) && isTableChartControlValue(input)))
    );
  }
  return false;
}

/** Milkdown's custom runner does not apply the complete literal-input policy. */
export function isLiteralInput(state: EditorState, start: number, end: number) {
  if (isTableChartControlInput(state, end)) return true;
  if (state.selection.$from.parent.type.spec.code) return true;
  if ((state.storedMarks ?? state.selection.$from.marks()).some((mark) => mark.type.spec.code)) return true;
  let containsCode = false;
  state.doc.nodesBetween(start, end, (node) => {
    if (node.marks.some((mark) => mark.type.spec.code)) containsCode = true;
  });
  return containsCode;
}
