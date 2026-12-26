/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {
  Component, ElementRef, EventEmitter, HostBinding, Inject, Input, LOCALE_ID, NgZone, OnChanges, OnDestroy, OnInit,
  Output
} from '@angular/core';
import {formatValue} from '../../../../common/pipes/number-format';

export interface ChartPeriod {
  key: string;
  label: string;
  /** Axis label; defaults to the key */
  short?: string;
  /** Axis label on several lines (e.g. start and end date); takes precedence over short */
  axisLines?: string[];
}

/**
 * A row of the report tree, as far as the charts need it: its return for each
 * period is accountValues[periodKey][field], BaseTotalRor unless the screen picks another,
 * and the benchmark's is benchmarkValues[periodKey][field] (none without a benchmark).
 */
export interface ReturnNode {
  name: string;
  pmaExportRow?: { id?: number; accountValues?: any; benchmarkValues?: any };
  children?: ReturnNode[];
}

interface Column {
  key: string;
  label: string;
  /** Axis label, one entry per line */
  lines: string[];
  showPeriod: boolean;
  value: number | null;
  display: string;
  bandX: number;
  bandWidth: number;
  path: string;
  negative: boolean;
  labelY: number;
  showLabel: boolean;
  /** The benchmark's column beside it (no path without a benchmark value) */
  bench: number | null;
  benchPath: string;
  benchNegative: boolean;
  /** Tooltip lines and screen-reader text */
  tip: TipLine[];
  aria: string;
}

/** One line of a tooltip: the value, with the series' name when there are two */
export interface TipLine {
  name?: string;
  display: string;
  negative: boolean;
}

interface Segment {
  name: string;
  shortName: string;
  value: number | null;
  display: string;
  /** Top of the row (hit area), top of the portfolio's bar, and the baselines of the name and value texts */
  rowY: number;
  y: number;
  nameY: number;
  labelY: number;
  path: string;
  negative: boolean;
  labelX: number;
  labelAnchor: 'start' | 'end';
  emphasised: boolean;
  /** The benchmark's bar under it */
  bench: number | null;
  benchDisplay: string;
  benchY: number;
  benchPath: string;
  benchNegative: boolean;
  benchLabelX: number;
  benchLabelAnchor: 'start' | 'end';
  benchLabelY: number;
  tip: TipLine[];
  aria: string;
}

interface Tick {
  y: number;
  label: string;
}

const MIN_WIDTH = 260;
const MAX_WIDTH = 1000;
const COLUMN_GAP = 25;    // between the two charts when side by side (matches the CSS gap + divider)
const PERIOD_PLOT_HEIGHT = 150;
const COLLAPSED_KEY = 'pmaReturnCharts.collapsed';
const BAR_MAX = 24;       // mark spec: bars never thicker than 24px
const RADIUS = 4;         // rounded data end, square at the baseline
const AXIS_LINE = 12;     // height of one line of period label
const PERIOD_BOTTOM = 42; // value label under a negative column + one line of period label
const PAIR_GAP = 2;       // between the portfolio's and the benchmark's column
const SEGMENT_PAIR_GAP = 4; // between a segment's two bars, room for their value labels

/**
 * Two SVG charts in a strip above the Performance Summary / History tables:
 *  1. Returns by period for the selected row (columns above/below zero).
 *  2. Returns of the row's sub-segments for one period (ranked bars).
 * Positive and negative returns use a validated blue/red diverging pair.
 * With a benchmark, each period and segment also gets the benchmark's return: the
 * portfolio solid, the benchmark outlined in the same sign colours, side by side.
 * The table itself is the charts' table view.
 * The charts sit side by side when the panel has room for two, otherwise stacked.
 * The strip can be collapsed to give the table the room; that choice is remembered.
 */
@Component({
  selector: 'app-pma-return-charts',
  templateUrl: './pma-return-charts.component.html',
  styleUrls: ['./pma-return-charts.component.css'],
  standalone: false
})
export class PmaReturnChartsComponent implements OnInit, OnChanges, OnDestroy {
  /** Row being charted */
  @Input() row: ReturnNode;
  /** Its parent; used to compare a leaf with its siblings */
  @Input() parent: ReturnNode | null = null;
  @Input() periods: ChartPeriod[] = [];
  /** Period shown in the segment chart */
  @Input() period: string;
  /** Number format of the returns (DecimalPipe digits info) */
  @Input() valueFormat = '.3-3';
  /** The return charted: a field of accountValues (Performance Summary's Return picker) */
  @Input() field = 'BaseTotalRor';
  /** Its name in the titles and messages ('Income', 'Net of Fee'); none for the total return */
  @Input() returnLabel = '';
  @Output() periodChange = new EventEmitter<string>();

  /** Width of one chart */
  width = 360;
  /** Two charts side by side (the panel is wide enough) rather than stacked */
  @HostBinding('class.side-by-side') sideBySide = false;
  @HostBinding('class.collapsed') collapsed = readCollapsed();

  // Chart 1: returns by period
  // grows by one line for each extra line of period label, so the plot keeps its height
  periodHeight = PERIOD_PLOT_HEIGHT;
  // bottom: room for a value label under a negative column, then the period labels
  private readonly m = {top: 18, right: 8, bottom: PERIOD_BOTTOM, left: 44};
  columns: Column[] = [];
  ticks: Tick[] = [];
  zeroY = 0;
  plotLeft = this.m.left;
  plotRight = 0;

  // Chart 2: segment returns
  segments: Segment[] = [];
  segmentHeight = 0;
  segmentZeroX = 0;
  segmentContainer: ReturnNode | null = null;
  private rowHeight = 26;
  private segBar = 14;
  private readonly nameWidth = 128;

  /** The row or one of the segments has a benchmark return: the charts show both series */
  withBenchmark = false;

  tooltip: { x: number; y: number; lines: TipLine[]; label: string } | null = null;

  private resizeObserver: ResizeObserver;

  constructor(private host: ElementRef<HTMLElement>, private zone: NgZone, @Inject(LOCALE_ID) private locale: string) {
  }

  /** 'returns', or e.g. 'income returns' */
  get returnsName(): string {
    return this.returnLabel ? this.returnLabel.toLowerCase() + ' returns' : 'returns';
  }

  get periodTitle(): string {
    return this.returnLabel ? `${this.returnLabel} returns by period (%)` : 'Returns by period (%)';
  }

  /** Height of a segment row, for the hit area */
  get segmentRowHeight(): number {
    return this.rowHeight;
  }

  get segmentTitle(): string {
    return `Segment ${this.returnsName} (%)`;
  }

  /** The selected row has the return, its own or the benchmark's, for at least one period */
  get periodHasValues(): boolean {
    return this.columns.some(c => c.value !== null || c.bench !== null);
  }

  /** At least one segment has the return for the period (Net of Fee: only the Total row has it) */
  get segmentsHaveValues(): boolean {
    return this.segments.some(s => s.value !== null || s.bench !== null);
  }

  get periodLabel(): string {
    return this.periods.find(p => p.key === this.period)?.label ?? this.period;
  }

  ngOnInit(): void {
    // Fill whatever width the panel has: two charts side by side when both get at
    // least MIN_WIDTH, otherwise one per line
    this.resizeObserver = new ResizeObserver(entries => {
      const w = Math.round(entries[0].contentRect.width);
      if (w <= 0) {
        return; // collapsed or hidden: keep the last layout
      }
      const sideBySide = w >= 2 * MIN_WIDTH + COLUMN_GAP;
      const column = sideBySide ? Math.floor((w - COLUMN_GAP) / 2) : w;
      const width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, column));
      if (sideBySide !== this.sideBySide || Math.abs(width - this.width) >= 2) {
        this.zone.run(() => {
          this.sideBySide = sideBySide;
          this.width = width;
          this.build();
        });
      }
    });
    this.resizeObserver.observe(this.host.nativeElement);
  }

  ngOnChanges(): void {
    this.build();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  toggleCollapsed() {
    this.collapsed = !this.collapsed;
    this.tooltip = null;
    try {
      localStorage.setItem(COLLAPSED_KEY, String(this.collapsed));
    } catch {
      // storage unavailable: the choice just isn't remembered
    }
  }

  selectPeriod(key: string) {
    if (key !== this.period) {
      this.periodChange.emit(key);
    }
  }

  showTooltip(event: MouseEvent | FocusEvent, label: string, lines: TipLine[]) {
    const box = this.host.nativeElement.getBoundingClientRect();
    let x: number;
    let y: number;
    if (event instanceof MouseEvent) {
      x = event.clientX - box.left;
      y = event.clientY - box.top;
    } else {
      const r = (event.target as Element).getBoundingClientRect();
      x = r.left + r.width / 2 - box.left;
      y = r.top - box.top;
    }
    // keep the centred tooltip inside the panel
    this.tooltip = {x: Math.max(60, Math.min(x, box.width - 60)), y, lines, label};
  }

  hideTooltip() {
    this.tooltip = null;
  }

  private build() {
    if (!this.row) {
      this.columns = [];
      this.segments = [];
      this.withBenchmark = false;
      return;
    }
    this.withBenchmark = this.hasBenchmark();
    this.buildPeriodChart();
    this.buildSegmentChart();
  }

  private value(node: ReturnNode, period: string): number | null {
    return numberOrNull(node?.pmaExportRow?.accountValues?.[period]?.[this.field]);
  }

  private benchValue(node: ReturnNode, period: string): number | null {
    return this.withBenchmark ? numberOrNull(node?.pmaExportRow?.benchmarkValues?.[period]?.[this.field]) : null;
  }

  /** The selected row, or a row the segment chart compares, has the benchmark's return for some period */
  private hasBenchmark(): boolean {
    const container = this.row.children?.length ? this.row : this.parent;
    const nodes = [this.row, ...(container?.children ?? [])];
    return nodes.some(n => this.periods.some(p =>
      numberOrNull(n?.pmaExportRow?.benchmarkValues?.[p.key]?.[this.field]) !== null));
  }

  /** Tooltip lines: the value alone, or with a benchmark the portfolio's, the benchmark's and the difference */
  private tipLines(v: number | null, b: number | null): TipLine[] {
    if (!this.withBenchmark) {
      return [{display: this.format(v), negative: v !== null && v < 0}];
    }
    const lines: TipLine[] = [
      {name: 'Portfolio', display: this.format(v), negative: v !== null && v < 0},
      {name: 'Benchmark', display: this.format(b), negative: b !== null && b < 0}
    ];
    if (v !== null && b !== null) {
      const d = v - b;
      lines.push({name: 'Difference', display: this.format(d), negative: d < 0});
    }
    return lines;
  }

  private ariaText(lines: TipLine[]): string {
    return lines.map(l => (l.name ? l.name + ' ' : '') + l.display).join(', ');
  }

  private format(v: number | null): string {
    return v === null ? 'No value' : formatValue(v, this.locale, this.valueFormat);
  }

  private buildPeriodChart() {
    const lines = this.periods.map(p => p.axisLines?.length ? p.axisLines : [p.short ?? p.key]);
    const extraLines = Math.max(0, ...lines.map(l => l.length - 1));
    this.periodHeight = PERIOD_PLOT_HEIGHT + extraLines * AXIS_LINE;
    this.m.bottom = PERIOD_BOTTOM + extraLines * AXIS_LINE;

    const values = this.periods.map(p => this.value(this.row, p.key));
    const benches = this.periods.map(p => this.benchValue(this.row, p.key));
    const present = values.filter((v): v is number => v !== null);
    const all = [...present, ...benches.filter((v): v is number => v !== null)];
    const {lo, hi, step} = niceDomain(Math.min(0, ...all), Math.max(0, ...all));

    this.plotRight = this.width - this.m.right;
    const top = this.m.top;
    const bottom = this.periodHeight - this.m.bottom;
    const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    this.zeroY = y(0);

    this.ticks = [];
    for (let v = lo; v <= hi + step / 2; v += step) {
      const rounded = Math.abs(v) < step / 1e6 ? 0 : v;
      this.ticks.push({y: y(rounded), label: formatValue(rounded, this.locale, decimalsFor(step))});
    }

    const band = (this.plotRight - this.plotLeft) / this.periods.length;
    // with the benchmark's returns, two columns share the band, each a little thinner;
    // a row the benchmark doesn't hold keeps one column, centred
    const paired = benches.some(b => b !== null);
    const barWidth = paired ? Math.min(BAR_MAX, (band * 0.7 - PAIR_GAP) / 2) : Math.min(BAR_MAX, band * 0.55);
    const groupWidth = paired ? 2 * barWidth + PAIR_GAP : barWidth;
    // Label only the portfolio's extremes; the axis, tooltip and table carry the rest
    const max = present.length ? Math.max(...present) : null;
    const min = present.length ? Math.min(...present) : null;
    // Many periods: label every n-th one, counting back from the latest
    const labelWidth = Math.max(...[].concat(...lines).map((t: string) => t.length)) * 6 + 8;
    const every = Math.max(1, Math.ceil(labelWidth / band));
    const last = this.periods.length - 1;

    this.columns = this.periods.map((p, i) => {
      const v = values[i];
      const b = benches[i];
      const bandX = this.plotLeft + i * band;
      const x = bandX + (band - groupWidth) / 2;
      const negative = v !== null && v < 0;
      const end = v === null ? this.zeroY : y(v);
      const tip = this.tipLines(v, b);
      // the value label goes past whichever column of the pair reaches further, never on the benchmark's
      const benchEnd = b === null ? this.zeroY : y(b);
      const outer = negative ? Math.max(end, benchEnd) : Math.min(end, benchEnd);
      return {
        key: p.key,
        label: p.label,
        lines: lines[i],
        showPeriod: (last - i) % every === 0,
        value: v,
        display: this.format(v),
        bandX,
        bandWidth: band,
        path: v === null ? '' : verticalBar(x, barWidth, this.zeroY, end),
        negative,
        labelY: negative ? outer + 12 : outer - 5,
        showLabel: v !== null && v !== 0 && (v === max || v === min),
        bench: b,
        benchPath: b === null ? '' : verticalBar(x + barWidth + PAIR_GAP, barWidth, this.zeroY, benchEnd),
        benchNegative: b !== null && b < 0,
        tip,
        aria: this.ariaText(tip)
      };
    });
  }

  private buildSegmentChart() {
    // A row with sub-segments compares them; a leaf is compared with its siblings
    const hasChildren = !!this.row.children?.length;
    this.segmentContainer = hasChildren ? this.row : this.parent;
    const nodes = this.segmentContainer?.children ?? [];
    if (!nodes.length) {
      this.segments = [];
      this.segmentHeight = 0;
      return;
    }

    // with a benchmark, each row has two thinner bars: the portfolio's over the benchmark's
    this.rowHeight = this.withBenchmark ? 32 : 26;
    this.segBar = this.withBenchmark ? 11 : 14;
    const rows = nodes
      .map(n => ({node: n, value: this.value(n, this.period), bench: this.benchValue(n, this.period)}))
      // ranked by the portfolio's return, largest first; rows without a value last
      .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
    const present = [...rows.map(r => r.value), ...rows.map(r => r.bench)].filter((v): v is number => v !== null);
    const lo = Math.min(0, ...present);
    const hi = Math.max(0, ...present);
    // room for the value labels beside the bars, which grow with the number of decimals
    const labelRoom = Math.max(48, ...present.map(v => this.format(v).length * 6 + 8));
    const left = this.nameWidth + (lo < 0 ? labelRoom : 4);
    const right = this.width - 8 - (hi > 0 ? labelRoom : 4);
    const span = hi - lo || 1;
    const x = (v: number) => left + ((v - lo) / span) * (right - left);
    this.segmentZeroX = x(0);
    this.segmentHeight = rows.length * this.rowHeight + 8;

    this.segments = rows.map((r, i) => {
      const pair = this.withBenchmark ? 2 * this.segBar + SEGMENT_PAIR_GAP : this.segBar;
      const yTop = 4 + i * this.rowHeight + (this.rowHeight - pair) / 2;
      const v = r.value;
      const negative = v !== null && v < 0;
      const end = v === null ? this.segmentZeroX : x(v);
      const b = r.bench;
      const benchNegative = b !== null && b < 0;
      const benchEnd = b === null ? this.segmentZeroX : x(b);
      const benchY = yTop + this.segBar + SEGMENT_PAIR_GAP;
      const tip = this.tipLines(v, b);
      return {
        name: r.node.name,
        shortName: truncate(r.node.name, 20),
        value: v,
        display: this.format(v),
        rowY: 4 + i * this.rowHeight,
        y: yTop,
        nameY: yTop + pair / 2 + 3.5,
        labelY: yTop + this.segBar / 2 + 3.5,
        path: v === null ? '' : horizontalBar(this.segmentZeroX, end, yTop, this.segBar),
        negative,
        labelX: negative ? end - 4 : end + 4,
        labelAnchor: negative ? 'end' : 'start',
        emphasised: !hasChildren && r.node === this.row,
        bench: b,
        benchDisplay: this.format(b),
        benchY,
        benchPath: b === null ? '' : horizontalBar(this.segmentZeroX, benchEnd, benchY, this.segBar),
        benchNegative,
        benchLabelX: benchNegative ? benchEnd - 4 : benchEnd + 4,
        benchLabelAnchor: benchNegative ? 'end' : 'start',
        benchLabelY: benchY + this.segBar / 2 + 3.5,
        tip,
        aria: this.ariaText(tip)
      };
    });
  }
}

function numberOrNull(v: unknown): number | null {
  return typeof v === 'number' && !isNaN(v) ? v : null;
}

/** Domain rounded out to clean ticks (about four intervals), always including zero */
export function niceDomain(min: number, max: number): { lo: number; hi: number; step: number } {
  if (min === max) {
    max = min + 0.01;
  }
  const step = niceStep((max - min) / 4);
  return {lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step};
}

function niceStep(x: number): number {
  const exp = Math.floor(Math.log10(x));
  const f = x / Math.pow(10, exp);
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * Math.pow(10, exp);
}

function decimalsFor(step: number): string {
  const d = Math.max(0, Math.min(4, -Math.floor(Math.log10(step))));
  return `1.${d}-${d}`;
}

export function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/** Column from the baseline y0 to y1, rounded at the data end only */
function verticalBar(x: number, w: number, y0: number, y1: number): string {
  const h = Math.abs(y1 - y0);
  if (h < 0.5) {
    return '';
  }
  const r = Math.min(RADIUS, h, w / 2);
  const dir = y1 < y0 ? 1 : -1; // 1: grows up
  return `M${x},${y0} L${x},${y1 + dir * r} Q${x},${y1} ${x + r},${y1} L${x + w - r},${y1} ` +
    `Q${x + w},${y1} ${x + w},${y1 + dir * r} L${x + w},${y0} Z`;
}

/** Bar from the baseline x0 to x1, rounded at the data end only */
export function horizontalBar(x0: number, x1: number, y: number, h: number): string {
  const w = Math.abs(x1 - x0);
  if (w < 0.5) {
    return '';
  }
  const r = Math.min(RADIUS, w, h / 2);
  const dir = x1 > x0 ? 1 : -1; // 1: grows right
  return `M${x0},${y} L${x1 - dir * r},${y} Q${x1},${y} ${x1},${y + r} L${x1},${y + h - r} ` +
    `Q${x1},${y + h} ${x1 - dir * r},${y + h} L${x0},${y + h} Z`;
}

/** Finds a row by id in a report tree, with its parent (null for a top-level row). */
export function findWithParent<T extends ReturnNode>(nodes: T[], id: number, parent: T | null = null)
  : { node: T; parent: T | null } | null {
  for (const node of nodes ?? []) {
    if (node.pmaExportRow?.id === id) {
      return {node, parent};
    }
    const found = findWithParent((node.children ?? []) as T[], id, node);
    if (found) {
      return found;
    }
  }
  return null;
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}
