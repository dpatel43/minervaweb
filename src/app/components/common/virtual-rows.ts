/**
 * Virtual scrolling for a mat-table inside a scrolling container: of all its rows the table gets only
 * the ones in view (plus a buffer), between two spacer rows that stand in for the rest, so the scroll bar
 * and the sticky header rows behave as if every row were rendered.
 *
 * Rows must all be the same height; it is measured from the first rendered data row.
 */

/** Stands in for the rows above or below the rendered window */
export interface SpacerRow {
  spacer: true;
  key: string;
  height: number;
}

/** Row height until one has been measured (a one-line row of the app's 11px tables) */
const DEFAULT_ROW_HEIGHT = 26;
/** Extra rows rendered above and below the visible ones, so short scrolls need no re-render */
const BUFFER = 40;
/** The window moves once the visible rows come within this many rows of its edge */
const MARGIN = 10;
/** Viewport height when the container has no layout yet (hidden, or a unit test) */
const FALLBACK_VIEWPORT = 2000;

export class VirtualRows<T> {
  /** What the table renders: spacers and the rows in the window */
  rendered: (T | SpacerRow)[] = [];

  private all: T[] = [];
  private start = -1;
  private end = -1;
  private rowHeight = DEFAULT_ROW_HEIGHT;
  /** The row height the spacers were sized with */
  private spacedHeight = 0;
  private container: HTMLElement | null = null;

  /** The scrolling element around the table; set when it is rendered */
  attach(container: HTMLElement | null) {
    this.container = container;
  }

  /** All rows changed (new data, toggles, filters, sort): rebuild the window at the current scroll position */
  setRows(rows: T[] | null) {
    this.all = rows ?? [];
    this.start = this.end = -1;
    this.refresh();
  }

  /** Call on scroll and resize; re-renders only when the visible rows get near the window's edge */
  refresh() {
    this.measure();
    const el = this.container;
    const count = this.all.length;
    const viewport = el?.clientHeight || FALLBACK_VIEWPORT;
    // The sticky header rows cover the top of the box, so the first row under them is scrollTop / rowHeight
    const first = Math.min(Math.floor((el?.scrollTop ?? 0) / this.rowHeight), count);
    const last = Math.min(count, first + Math.ceil(viewport / this.rowHeight));
    const covered = this.start >= 0 && this.spacedHeight === this.rowHeight
      && (this.start === 0 || first - MARGIN >= this.start)
      && (this.end === count || last + MARGIN <= this.end);
    if (covered) {
      return;
    }
    const start = Math.max(0, first - BUFFER);
    const end = Math.min(count, last + BUFFER);
    this.start = start;
    this.end = end;
    this.spacedHeight = this.rowHeight;
    const rows: (T | SpacerRow)[] = this.all.slice(start, end);
    if (start > 0) {
      rows.unshift({spacer: true, key: 'spacer-top', height: start * this.rowHeight});
    }
    if (end < count) {
      rows.push({spacer: true, key: 'spacer-bottom', height: (count - end) * this.rowHeight});
    }
    this.rendered = rows;
  }

  /** Scrolls so the row at `index` of all rows is in view (it may not be rendered yet) */
  scrollToIndex(index: number) {
    const el = this.container;
    if (!el || index < 0 || index >= this.all.length) {
      return;
    }
    const top = index * this.rowHeight;
    const visible = el.clientHeight - this.headerHeight();
    if (top < el.scrollTop || top + this.rowHeight > el.scrollTop + visible) {
      el.scrollTop = Math.max(0, top - visible / 2);
    }
    this.refresh();
  }

  /** The window's first index in all rows (for tests) */
  get windowStart(): number {
    return this.start;
  }

  private headerHeight(): number {
    return this.container?.querySelector('thead')?.getBoundingClientRect().height ?? 0;
  }

  private measure() {
    const row = this.container?.querySelector<HTMLElement>('tbody tr.mat-mdc-row:not(.spacer-row)');
    const h = row?.getBoundingClientRect().height;
    // Ignore sub-pixel differences between rows, so they don't rebuild the window
    if (h && h > 0 && Math.abs(h - this.rowHeight) > 0.5) {
      this.rowHeight = h;
    }
  }
}

export function isSpacerRow(row: unknown): row is SpacerRow {
  return !!row && (row as SpacerRow).spacer === true;
}
