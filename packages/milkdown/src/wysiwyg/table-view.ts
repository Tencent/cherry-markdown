import { TableNodeView, tableBlockConfig } from '@milkdown/kit/component/table-block';
import { commandsCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import {
  moveColCommand,
  moveRowCommand,
  selectColCommand,
  selectRowCommand,
  tableCellSchema,
  tableHeaderSchema,
  tableSchema,
} from '@milkdown/kit/preset/gfm';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { tableNodes } from '@milkdown/kit/prose/tables';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $view } from '@milkdown/kit/utils';
import { tableChartControlText } from './table-chart.js';

export { tableBlockConfig };

/** Preserve Markdown's unspecified alignment instead of turning it into explicit left. */
export function configureTableCells(ctx: Ctx) {
  const cells = tableNodes({
    tableGroup: 'block',
    cellContent: 'paragraph',
    cellAttributes: {
      alignment: {
        default: null,
        getFromDOM: (dom) => (dom.style.textAlign || dom.getAttribute('align'))?.toLowerCase() || null,
        setDOMAttr: (alignment, attrs) => {
          if (alignment) attrs.style = `text-align: ${String(alignment)}`;
        },
      },
    },
  });
  for (const [schema, cell] of [
    [tableCellSchema, cells.table_cell],
    [tableHeaderSchema, cells.table_header],
  ] as const) {
    ctx.update(schema.key, (getSchema) => (schemaCtx) => {
      const base = getSchema(schemaCtx);
      return {
        ...base,
        attrs: { ...base.attrs, alignment: cell.attrs!.alignment },
        parseDOM: cell.parseDOM,
        toDOM: cell.toDOM,
        toMarkdown: {
          ...base.toMarkdown,
          runner: (state, node) => {
            const row = state.top();
            const control = tableChartControlText(node);
            if (
              schema === tableHeaderSchema &&
              row?.type === 'tableRow' &&
              !row.children?.length &&
              control !== undefined
            ) {
              state.openNode('tableCell').addNode('cherryTableChartControl', undefined, control).closeNode();
              return;
            }
            base.toMarkdown.runner(state, node);
          },
        },
      };
    });
  }
}

class MilkdownTableView extends TableNodeView {
  private drag?: { axis: 'row' | 'col'; from: number };
  private readonly controls: NodeListOf<HTMLElement>;

  constructor(ctx: Ctx, node: ProseNode, view: EditorView, getPos: () => number | undefined) {
    super(ctx, node, view, getPos);
    // Capture component UI before ProseMirror mounts authored cell content.
    this.controls = this.dom.querySelectorAll<HTMLElement>('[data-role$="-drag-handle"]');
    this.controls.forEach((control) => { control.dataset.cherryTableControl = ''; });
    this.dom.querySelector('.drag-preview')?.setAttribute('data-cherry-table-preview', '');
    this.dom.addEventListener('pointerdown', this.captureHandle, true);
    this.dom.addEventListener('dragstart', this.startDrag, true);
    this.dom.addEventListener('dragend', this.endDrag, true);
  }

  override update(node: ProseNode) {
    // Selection decorations also invoke update. Retain the component and its
    // scroll viewport when the document node has not changed.
    if (node.eq(this.node)) return true;
    const updated = super.update(node);
    if (updated) {
      // Hover controls belong to the previous grid snapshot. Keep the viewport,
      // but let the next pointer gesture derive controls from the current grid.
      this.controls.forEach((control) => {
        control.dataset.show = 'false';
        // Hidden, measurable controls must not retain the previous grid's bounds.
        for (const property of ['left', 'top', 'width', 'height']) control.style.removeProperty(property);
        control.querySelectorAll<HTMLElement>('.button-group[data-show="true"]').forEach((menu) => {
          menu.dataset.show = 'false';
        });
      });
    }
    return updated;
  }

  override stopEvent(event: Event) {
    // The component owns its controls' complete event sequence. ProseMirror's
    // click handling must not replace a row/column selection after it opens.
    return Boolean(this.ownedControl(event.target)) || super.stopEvent(event);
  }

  override destroy() {
    this.endDrag();
    this.dom.removeEventListener('pointerdown', this.captureHandle, true);
    this.dom.removeEventListener('dragstart', this.startDrag, true);
    this.dom.removeEventListener('dragend', this.endDrag, true);
    super.destroy();
  }
  private drop = (event: DragEvent) => {
    const { drag } = this;
    if (!drag) return;
    this.endDrag();
    // Table Block throttles its preview. Commit using the release position,
    // and cancel drops outside this table instead of using a stale hover cell.
    event.preventDefault();
    event.stopPropagation();
    if (!event.composedPath().includes(this.dom) || !this.view.editable) return;
    const { axis, from } = drag;
    const to = Math.max(axis === 'row' ? 1 : 0, this.dragIndex(axis, event));
    const position = this.getPos();
    // Markdown owns a fixed header row; data rows cannot replace that header.
    if (position === undefined || from < (axis === 'row' ? 1 : 0) || from === to) return;
    const commands = this.ctx.get(commandsCtx);
    const pos = position + 1;
    commands.call(axis === 'row' ? selectRowCommand.key : selectColCommand.key, { pos, index: from });
    commands.call(axis === 'row' ? moveRowCommand.key : moveColCommand.key, { pos, from, to });
    this.view.focus();
  };

  private dragIndex(axis: 'row' | 'col', event: MouseEvent) {
    const cells = Array.from(
      this.contentDOM.querySelectorAll(axis === 'row' ? ':scope > tr' : ':scope > tr:first-child > *'),
    );
    const pointer = axis === 'row' ? event.clientY : event.clientX;
    const index = cells.findIndex((cell) => {
      const rect = cell.getBoundingClientRect();
      return pointer <= (axis === 'row' ? rect.bottom : rect.right);
    });
    return index < 0 ? cells.length - 1 : index;
  }

  private ownedControl(target: EventTarget | null) {
    if (!(target instanceof Node)) return undefined;
    return Array.from(this.controls).find((control) => control.contains(target));
  }

  private startDrag = (event: DragEvent) => {
    const role = this.ownedControl(event.target)?.dataset.role;
    if (!this.view.editable || !['row-drag-handle', 'col-drag-handle'].includes(role ?? '')) return;
    const axis = role === 'row-drag-handle' ? 'row' : 'col';
    this.drag = { axis, from: this.dragIndex(axis, event) };
    this.dom.ownerDocument.addEventListener('drop', this.drop, true);
  };

  private captureHandle = (event: PointerEvent) => {
    if (!this.view.editable || event.button !== 0) return;
    const handle = this.ownedControl(event.target);
    if (!handle || !['row-drag-handle', 'col-drag-handle'].includes(handle.dataset.role ?? '')) return;
    // Menu buttons own their pointer sequence. Capturing it on the parent
    // retargets pointerup/click to the drag handle and changes cell selection
    // after the button's pointerdown command has already run.
    if (event.target instanceof Element && event.target.closest('button')) return;
    // A grip is UI, not an editable caret target. Native focus outside the
    // content prevents selectionchange from replacing the command's CellSelection.
    handle.tabIndex = -1;
    handle.focus({ preventScroll: true });
    // Retain the grabbed handle until native dragstart, even when the first
    // pointer move crosses its edge before Chrome begins the drag.
    handle.setPointerCapture(event.pointerId);
  };

  private endDrag = () => {
    this.dom.ownerDocument.removeEventListener('drop', this.drop, true);
    this.drag = undefined;
  };
}

export const tableBlock = [
  tableBlockConfig,
  $view(tableSchema.node, (ctx) => (node, view, getPos) => new MilkdownTableView(ctx, node, view, getPos)),
];
