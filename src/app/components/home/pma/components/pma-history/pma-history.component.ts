/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, ElementRef, HostListener, Inject, LOCALE_ID, ViewChild} from '@angular/core';
import {isSpacerRow, VirtualRows} from '../../../../common/virtual-rows';
import {formatDate} from '@angular/common';
import {formatValue} from '../../../../common/pipes/number-format';
import {AMOUNT_DIGITS, DEFAULT_PERCENT_DECIMALS, fixedDigits, loadDecimals, saveDecimals} from '../../../../common/decimals-control/decimals-control.component';
import {FormBuilder, FormGroup, UntypedFormControl, Validators} from '@angular/forms';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {AssistantContextService} from '../../../../../services/ai/assistant-context.service';
import {ActivatedRoute} from '@angular/router';
import {IborLinkService} from '../../../../../services/ibor-link.service';

import {PmaHistoryRequest} from '../../data/pma-history/pma-history-request';
import {PmaExportService} from '../../services/pmaexport/pma-export.service';
import {MatTreeFlattener} from '@angular/material/tree';
import {PmaHistoryRow} from '../../data/pma-history/pma-history-row';
import {PmaHistoryResponse} from '../../data/pma-history/pma-history-response';
import {FlatTreeControl} from '@angular/cdk/tree';
import {finalize} from 'rxjs/operators';
import {ColumnWidths} from '../../../../common/column-resize.directive';
import {Sort} from '@angular/material/sort';
import {ChartPeriod, findWithParent, ReturnNode} from '../return-charts/pma-return-charts.component';
import {
  buildRowFilter, compareValues, countTree, FilterContext, filterTreeMatches, HiddenRowKinds, hideRowKinds, rowKindsPresent, showFlatTree,
  sortTree, visibleFlatRows
} from '../../../../common/tree-table.utils';
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, flattenForExport, isoDate,
  TableExport
} from '../../../../common/table-export/table-export';
import {ReportViewService} from '../../services/report-view.service';
import {OpenView} from '../report-views/report-views-menu.component';
import {
  ColumnSide, columnId, columnLabel, isoDay, localDate as isoLocalDate, pickerValue, ReportColumn, ReportViewState
} from '../../data/report-views/report-view';

const COLUMN_WIDTHS_KEY = 'minerva.pmaHistory.columnWidths';
const SHOW_FILTERS_KEY = 'minerva.pmaHistory.showColumnFilters';
const PERCENT_DECIMALS_KEY = 'minerva.pmaHistory.percentDecimals';
/** Before saved views: the metric columns hidden with the old chooser, read once into the working layout */
const HIDDEN_COLUMNS_KEY = 'minerva.pmaHistory.hiddenColumns';
/** The working layout (columns and row options), kept per browser like the widths */
const LAYOUT_KEY = 'minerva.pmaHistory.layout';
export const HISTORY_STORAGE_KEY = 'minerva.pmaHistory';


interface PmaHistoryRowView extends FilterContext {
  /** Unique across periods: row ids repeat in each period's tree */
  key: string;
  name: string;
  pmaExportRow?: PmaHistoryRow;
  children?: PmaHistoryRowView[];
}


/** Period codes from the PERIOD code group, as the request sends them */
const PERIOD_NAMES: Record<string, string> = {D: 'Daily', M: 'Monthly', Q: 'Quarterly', Y: 'Yearly', C: 'Cumulative'};
/** Coarse to fine: a row drills into the first finer period that splits it into more than one part */
const PERIOD_RANK: Record<string, number> = {C: 0, Y: 1, Q: 2, M: 3, D: 4};
const DRILL_LABELS: Record<string, string> = {Y: 'years', M: 'months', D: 'days'};

/**
 * The period to drill a row into: years, then months, then days, skipping any that would give the row's
 * dates as a single part (a cumulative row inside one year goes straight to months). Null for a single day.
 */
export function drillPeriod(period: string, startDate: string, endDate: string): 'Y' | 'M' | 'D' | null {
  if (!startDate || !endDate || startDate >= endDate) {
    return null;
  }
  const rank = PERIOD_RANK[period] ?? 0;
  if (rank < PERIOD_RANK['Y'] && startDate.slice(0, 4) !== endDate.slice(0, 4)) {
    return 'Y';
  }
  if (rank < PERIOD_RANK['M'] && startDate.slice(0, 7) !== endDate.slice(0, 7)) {
    return 'M';
  }
  return rank < PERIOD_RANK['D'] ? 'D' : null;
}

/** A yyyy-MM-dd date as local midnight, like the datepicker's */
function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** One step of the drill-down: the Retrieve, then each drilled row. The last one is shown. */
export interface DrillLevel {
  /** Breadcrumb text, e.g. "Monthly, Jan 1 – Mar 31, 2026" */
  label: string;
  request: PmaHistoryRequest;
  response: PmaHistoryResponse;
  /** The row drilled from this level (or selected when leaving it), selected again when coming back */
  selectedPath?: string;
  selectedPeriod?: string;
}

interface ExampleFlatNode {
  key: string;
  /** Shown only because a descendant matches the column filters */
  filterContext?: boolean;
  expandable: boolean;
  name: string;
  pmaExportRow?: PmaHistoryRow;
  level: number;
  /** The period this row drills into, or null when it can't be split further */
  drillTo?: 'Y' | 'M' | 'D' | null;
}


export type MetricGroup = 'account' | 'benchmark';

interface Metric {
  /** The field: a column's id is its group and the field, e.g. account-BaseTotalRor */
  key: string;
  label: string;
  field: string;
  /**
   * Sent in percent by the API; the header says "(%)", the values have no unit. Percent columns
   * show the toolbar's number of decimals, the others AMOUNT_DIGITS.
   */
  percent?: boolean;
}

/** The built-in Default view's metrics, shown for the portfolio and the benchmark; the old column keys for migration */
export const DEFAULT_METRICS: { oldKey: string; field: string; percent?: boolean }[] = [
  {oldKey: 'bmv', field: 'CompositeBeginMV'},
  {oldKey: 'emv', field: 'CompositeEndMV'},
  {oldKey: 'bodInflow', field: 'CompositeBODInflow'},
  {oldKey: 'bodOutflow', field: 'CompositeBODOutflow'},
  // Flows after the day's price move: in the end value, but not in the value the day's return is measured on
  {oldKey: 'eodInflow', field: 'CompositeEODInflow'},
  {oldKey: 'eodOutflow', field: 'CompositeEODOutflow'},
  // Dividends and coupons paid (profit, not a flow), the income credited to cash from other holdings, and fees paid
  {oldKey: 'incomeReceived', field: 'CompositeIncomeReceived'},
  {oldKey: 'incomeCashIn', field: 'CompositeIncomeCashIn'},
  {oldKey: 'feesPaid', field: 'CompositeFeesPaid'},
  {oldKey: 'weight', field: 'CompositeBeginWeight', percent: true},
  {oldKey: 'return', field: 'BaseTotalRor', percent: true},
  // Return is gross of fees; this one takes the fees paid off. Only the Total row has it (backend migration 082)
  {oldKey: 'netOfFeeReturn', field: 'NetOfFeeTotalRor', percent: true},
  {oldKey: 'contribution', field: 'CompositeBaseContribution', percent: true},
  // In each security's local currency (FX moves taken out); categories weight their securities by base weight
  {oldKey: 'localReturn', field: 'CompositeLocalTotalRor', percent: true},
  {oldKey: 'localContribution', field: 'CompositeLocalContribution', percent: true},
  {oldKey: 'currencyReturn', field: 'CurrencyTotalRor', percent: true},
  {oldKey: 'currencyContribution', field: 'CurrencyContribution', percent: true},
  // Return = income + principal: income is dividends, coupons and the change in accrued interest
  {oldKey: 'incomeReturn', field: 'CompositeIncomeTotalRor', percent: true},
  {oldKey: 'incomeContribution', field: 'CompositeIncomeContribution', percent: true},
  {oldKey: 'principalReturn', field: 'PrincipalTotalRor', percent: true},
  {oldKey: 'principalContribution', field: 'PrincipalContribution', percent: true}
];

/** The Default view: every default metric for the portfolio, then for the benchmark */
export const DEFAULT_HISTORY_COLUMNS: ReportColumn[] = [
  ...DEFAULT_METRICS.map(m => ({field: m.field, side: 'ACCOUNT' as ColumnSide})),
  ...DEFAULT_METRICS.map(m => ({field: m.field, side: 'BENCHMARK' as ColumnSide}))
];

/** Fields known to be percentages before the field list is read */
const KNOWN_PERCENT_FIELDS = new Set(DEFAULT_METRICS.filter(m => m.percent).map(m => m.field));

@Component({
  selector: 'app-pma-history',
  templateUrl: './pma-history.component.html',
  styleUrl: './pma-history.component.css',
  standalone: false
})
export class PmaHistoryComponent {

  treeControl = new FlatTreeControl<ExampleFlatNode>(
    node => node.level, node => node.expandable);
  /** The table's rows (see showFlatTree); null until a response is loaded */
  get dataSource(): ExampleFlatNode[] | null {
    return this.rows;
  }

  set dataSource(rows: ExampleFlatNode[] | null) {
    this.rows = rows;
    this.virtual.setRows(rows);
    // Once rows are rendered: measure their height and size the spacers with it
    setTimeout(() => this.virtual.refresh());
  }

  private rows: ExampleFlatNode[] | null = null;
  /**
   * The table renders only the rows in view (virtual.rendered): a 10-year Monthly History on a Country and
   * Sector profile has ~43,000 rows, which took ~8 s to render all at once.
   */
  readonly virtual = new VirtualRows<ExampleFlatNode>();
  /** Row def predicate for the spacer rows that stand in for the rows not rendered */
  readonly isSpacer = (_: number, row: unknown) => isSpacerRow(row);

  @ViewChild('tableScroller')
  set tableScroller(el: ElementRef<HTMLElement> | undefined) {
    this.virtual.attach(el?.nativeElement ?? null);
  }

  /** Moves the rendered window as the table scrolls or the page resizes */
  @HostListener('window:resize')
  onTableScroll() {
    this.virtual.refresh();
  }

  /** Tree as returned by the API; sorting and filtering always start from this */
  private sourceTree: PmaHistoryRowView[] = [];
  /** Tree as shown: source with the current filter and sort applied (what "Current view" exports) */
  private viewTree: PmaHistoryRowView[] = [];
  /** Rows the user collapsed by hand (by row key); kept across sort/filter */
  private collapsedKeys = new Set<string>();

  /**
   * Charts beside the table. Each period has its own tree in the API response;
   * the charts use one tree (shaped like the latest period's) holding every
   * period's portfolio return per row.
   */
  chartTree: ReturnNode[] = [];
  chartPeriods: ChartPeriod[] = [];
  /** Period shown in the segment chart; the latest by default */
  chartPeriod: string = null;
  /** Table row being charted (row key, so one period's copy is highlighted) */
  selectedKey: string = null;
  selectedRow: ReturnNode = null;
  selectedParent: ReturnNode = null;

  /** Text of each column's filter box, by column id */
  columnFilters: Record<string, string> = {};

  /** Code flag: false removes the Filters button and the filter row entirely */
  readonly columnFiltersEnabled = true;
  /** Whether the filter row shows on a user's first visit (afterwards their choice is remembered) */
  readonly columnFiltersVisibleByDefault = false;
  /** Filter row currently shown; toggled by the Filters button */
  filtersVisible = this.columnFiltersEnabled && this.loadFiltersVisible();
  sort: Sort = {active: '', direction: ''};
  totalRows = 0;
  visibleRows = 0;


  /**
   * The columns shown, in order: the working layout, from the open view and the column chooser, kept per browser.
   * The table shows the portfolio's columns, then the benchmark's.
   */
  layoutColumns: ReportColumn[] = this.loadLayoutColumns();
  readonly defaultColumns = DEFAULT_HISTORY_COLUMNS;
  /** Which fields are percentages: the known ones, then the API's field list */
  private percentFields = new Set(KNOWN_PERCENT_FIELDS);

  /** Decimals in percent columns and the charts; the toolbar changes it, remembered per browser */
  percentDecimals = loadDecimals(PERCENT_DECIMALS_KEY);

  get percentDigits(): string {
    return fixedDigits(this.percentDecimals);
  }

  /** DecimalPipe digits info of a metric column */
  digitsFor(metric: Metric): string {
    return metric.percent ? this.percentDigits : AMOUNT_DIGITS;
  }

  onPercentDecimalsChange(decimals: number) {
    this.percentDecimals = decimals;
    saveDecimals(PERCENT_DECIMALS_KEY, decimals);
    // Text filters match the displayed numbers, which just changed
    if (this.hasFilters) {
      this.applyView();
    }
  }

  /** Non-metric columns, filtered by text. Always shown: the column chooser can't hide them. */
  readonly textFilterColumns = [
    {key: 'name', label: 'Name'},
    {key: 'startDate', label: 'Start Date'},
    {key: 'endDate', label: 'End Date'}
  ];

  /** Metric groups as the column chooser and the group header row show them */
  readonly metricGroups: { key: MetricGroup; label: string }[] = [
    {key: 'account', label: 'Portfolio'},
    {key: 'benchmark', label: 'Benchmark'}
  ];

  /** Whether the report was retrieved with a benchmark; without one its columns are left out */
  showBenchmark = true;

  /** The groups the report has: Portfolio, and Benchmark when it was retrieved with one */
  get shownGroups(): { key: MetricGroup; label: string }[] {
    return this.metricGroups.filter(g => g.key !== 'benchmark' || this.showBenchmark);
  }

  /** Rebuilt by updateColumns() whenever the layout's columns or showBenchmark change */
  displayedColumns: string[] = [];
  filterColumns: string[] = [];
  groupColumns: string[] = [];
  /** Shown metrics per group, in layout order */
  visibleMetrics: Record<MetricGroup, Metric[]> = {account: [], benchmark: []};

  /**
   * Drill-down: the Retrieve is the first level and each drilled row adds one; the last is shown, and the
   * breadcrumb goes back without asking the server again. Account, benchmark and profile come from the
   * form as it was at the Retrieve (retrievedForm), so editing the form doesn't change what is shown.
   */
  drillLevels: DrillLevel[] = [];
  private retrievedForm: any = null;

  get currentLevel(): DrillLevel | null {
    return this.drillLevels.length ? this.drillLevels[this.drillLevels.length - 1] : null;
  }

  loading = false;
  /** The response's data warnings, shown above the results (app-data-warnings) */
  warnings: string[] = [];
  exporting = false;
  exportError = '';

  /** Column widths in px; updated by the resize handles and remembered per browser */
  columnWidths: ColumnWidths = this.loadColumnWidths();

  get totalWidth(): number {
    return this.displayedColumns.reduce((sum, c) => sum + (this.columnWidths[c] ?? 0), 0);
  }

  saveColumnWidths() {
    try {
      localStorage.setItem(COLUMN_WIDTHS_KEY, JSON.stringify(this.columnWidths));
    } catch {
      // storage unavailable (private mode etc.): widths just won't persist
    }
  }

  private loadColumnWidths(): ColumnWidths {
    const widths: ColumnWidths = {name: 200, startDate: 100, endDate: 100};
    try {
      const saved = JSON.parse(localStorage.getItem(COLUMN_WIDTHS_KEY) ?? '{}');
      for (const [key, width] of Object.entries(saved)) {
        if (typeof width !== 'number' || width <= 0) {
          continue;
        }
        // Widths saved before views were keyed by the old metric keys (account-bmv)
        const [group, rest] = [key.slice(0, key.indexOf('-')), key.slice(key.indexOf('-') + 1)];
        const old = DEFAULT_METRICS.find(m => m.oldKey === rest);
        widths[old && (group === 'account' || group === 'benchmark') ? `${group}-${old.field}` : key] = width;
      }
    } catch {
      // ignore unreadable saved widths
    }
    return widths;
  }

  /** A metric column's usual width: narrow for returns and weights, wide for amounts */
  private defaultWidth(field: string): number {
    return field === 'CompositeBeginWeight' || field === 'BaseTotalRor' ? 84
      : ['CompositeBaseContribution', 'CompositeLocalTotalRor', 'CurrencyTotalRor', 'CompositeIncomeTotalRor'].includes(field) ? 96
        : field === 'PrincipalTotalRor' || field === 'NetOfFeeTotalRor' ? 104
          : this.percentFields.has(field) ? 104 : 125;
  }

  /** Gives every shown column a width */
  private ensureWidths() {
    for (const c of this.layoutColumns) {
      const id = columnId(c);
      if (!(this.columnWidths[id] > 0)) {
        this.columnWidths[id] = this.defaultWidth(c.field);
      }
    }
  }

  exportForm: FormGroup;
  /** The input form's error messages */
  readonly check: FormCheck;
  /** The latest date the pickers offer */
  readonly maxDate = today();

  private updateColumns() {
    this.ensureWidths();
    for (const g of this.metricGroups) {
      const side: ColumnSide = g.key === 'benchmark' ? 'BENCHMARK' : 'ACCOUNT';
      this.visibleMetrics[g.key] = !this.shownGroups.includes(g) ? []
        : this.layoutColumns.filter(c => c.side === side).map(c => this.metricOf(c));
    }
    this.displayedColumns = [
      ...this.textFilterColumns.map(c => c.key),
      ...this.shownMetricColumns().map(c => c.column)
    ];
    this.filterColumns = this.displayedColumns.map(c => 'filter-' + c);
    // A group with no columns left loses its header cell, which would otherwise span nothing
    this.groupColumns = ['group-info', ...this.metricGroups.filter(g => this.visibleMetrics[g.key].length).map(g => 'group-' + g.key)];
    this.metricColumns = this.shownMetricColumns();
  }

  private metricOf(column: ReportColumn): Metric {
    return {key: column.field, field: column.field, label: columnLabel(column), percent: this.percentFields.has(column.field)};
  }

  readonly trackMetricColumn = (_: number, c: { column: string }) => c.column;

  /** The shown metric columns in table order, for the template's column definitions */
  metricColumns: { column: string; group: { key: MetricGroup; label: string }; metric: Metric }[] = [];

  /** Shown metric columns in table order: the group's metrics, Portfolio then Benchmark */
  private shownMetricColumns(): { column: string; group: { key: MetricGroup; label: string }; metric: Metric }[] {
    const columns = [];
    for (const group of this.metricGroups) {
      for (const metric of this.visibleMetrics[group.key]) {
        columns.push({column: group.key + '-' + metric.key, group, metric});
      }
    }
    return columns;
  }

  /** The group's first shown metric draws the group's left border */
  isGroupStart(group: MetricGroup, metric: Metric): boolean {
    return this.visibleMetrics[group][0]?.key === metric.key;
  }

  /** The chooser's columns: the shown ones change, and a filter or sort on a column that went goes with it */
  onColumnsChange(columns: ReportColumn[]) {
    this.setLayoutColumns(columns);
    this.saveLayout();
  }

  private setLayoutColumns(columns: ReportColumn[]) {
    this.layoutColumns = columns;
    this.updateColumns();
    const shown = new Set(this.layoutColumns.map(c => columnId(c)));
    const isMetric = (c: string) => c.startsWith('account-') || c.startsWith('benchmark-');
    let viewChanged = false;
    const filters = {...this.columnFilters};
    for (const c of Object.keys(filters)) {
      if (isMetric(c) && !shown.has(c)) {
        viewChanged = viewChanged || !!filters[c]?.trim();
        delete filters[c];
      }
    }
    this.columnFilters = filters;
    if (isMetric(this.sort.active) && !shown.has(this.sort.active)) {
      this.sort = {active: '', direction: ''};
      viewChanged = true;
    }
    if (viewChanged) {
      this.applyView();
    }
  }

  /** A filter or sort on a benchmark column goes with the column, or it would act on rows unseen */
  private setBenchmarkShown(show: boolean) {
    if (show === this.showBenchmark) {
      return;
    }
    this.showBenchmark = show;
    this.updateColumns();
    if (!show) {
      const filters = {...this.columnFilters};
      Object.keys(filters).filter(c => c.startsWith('benchmark-')).forEach(c => delete filters[c]);
      this.columnFilters = filters;
      if (this.sort.active.startsWith('benchmark-')) {
        this.sort = {active: '', direction: ''};
      }
    }
  }

  /** The working layout, else the columns the old chooser left shown, else the Default view's */
  private loadLayoutColumns(): ReportColumn[] {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null');
      if (Array.isArray(saved?.columns)) {
        return saved.columns.filter((c: ReportColumn) => typeof c?.field === 'string' && (c.side === 'ACCOUNT' || c.side === 'BENCHMARK'));
      }
      const hidden = JSON.parse(localStorage.getItem(HIDDEN_COLUMNS_KEY) ?? '[]');
      if (Array.isArray(hidden) && hidden.length) {
        const hiddenIds = new Set(hidden.map((key: string) => {
          const [group, old] = [key.slice(0, key.indexOf('-')), key.slice(key.indexOf('-') + 1)];
          const metric = DEFAULT_METRICS.find(m => m.oldKey === old);
          return metric ? `${group}-${metric.field}` : key;
        }));
        return DEFAULT_HISTORY_COLUMNS.filter(c => !hiddenIds.has(columnId(c)));
      }
    } catch {
      // unreadable: the Default view
    }
    return DEFAULT_HISTORY_COLUMNS.map(c => ({...c}));
  }

  private saveLayout() {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({columns: this.layoutColumns}));
      localStorage.removeItem(HIDDEN_COLUMNS_KEY);
    } catch {
      // storage unavailable: the choice just won't be remembered
    }
  }

  /** What the screen has now, for the Views menu's Save */
  readonly captureView = (): ReportViewState => {
    const form = this.exportForm.value;
    const shown = new Set(this.displayedColumns);
    const widths: Record<string, number> = {};
    for (const c of shown) {
      if (this.columnWidths[c] > 0) {
        widths[c] = Math.round(this.columnWidths[c]);
      }
    }
    return {
      criteria: {
        accountId: form.account?.id ?? undefined,
        benchmarkId: form.benchmark?.id ?? undefined,
        profileId: form.profile?.id ?? undefined,
        period: form.period || undefined,
        filterSecurities: !!form.filterSecurities,
        filterCategories: !!form.filterCategories,
        startDate: form.start ? {rule: 'FIXED', date: isoDay(form.start)} : undefined,
        endDate: form.end ? {rule: 'FIXED', date: isoDay(form.end)} : undefined
      },
      layout: {
        columns: this.layoutColumns,
        hideCategories: this.hiddenRows.categories || undefined,
        hideSecurities: this.hiddenRows.securities || undefined,
        percentDecimals: this.percentDecimals,
        sortColumn: this.sort.active && this.sort.direction ? this.sort.active : undefined,
        sortDirection: this.sort.active && this.sort.direction ? this.sort.direction : undefined,
        columnWidths: widths
      }
    };
  };

  /** A view opened in the Views menu: its layout, and unless layoutOnly its criteria. Default restores the defaults. */
  onOpenView({view, layoutOnly}: OpenView) {
    const layout = view?.layout;
    this.setLayoutColumns(layout?.columns?.length ? layout.columns.map(c => ({...c})) : DEFAULT_HISTORY_COLUMNS.map(c => ({...c})));
    this.saveLayout();
    if (layout?.columnWidths) {
      this.columnWidths = {...this.columnWidths, ...layout.columnWidths};
      this.saveColumnWidths();
    }
    this.percentDecimals = layout?.percentDecimals ?? DEFAULT_PERCENT_DECIMALS;
    saveDecimals(PERCENT_DECIMALS_KEY, this.percentDecimals);
    this.hiddenRows = {categories: !!layout?.hideCategories, securities: !!layout?.hideSecurities};
    this.sort = layout?.sortColumn && layout.sortDirection ? {active: layout.sortColumn, direction: layout.sortDirection} : {active: '', direction: ''};
    if (view && !layoutOnly) {
      this.applyCriteria(view);
    }
    this.applyView();
    // A saved report opens with its results: it runs when its criteria fill in the whole form
    if (view && !layoutOnly && view.criteria?.accountId != null && this.exportForm.valid) {
      this.onSubmit();
    }
  }

  /** Fills the filter bar from a view's criteria; parts it doesn't have stay as they are */
  private applyCriteria(view: NonNullable<OpenView['view']>) {
    const c = view.criteria ?? {};
    const patch: Record<string, unknown> = {};
    if (c.accountId != null) {
      patch['account'] = pickerValue(c.accountId, c.accountName);
    }
    if (c.accountId != null || c.benchmarkId != null) {
      patch['benchmark'] = pickerValue(c.benchmarkId, c.benchmarkName);
    }
    if (c.profileId != null) {
      patch['profile'] = pickerValue(c.profileId, c.profileName);
    }
    if (c.period) {
      patch['period'] = c.period;
    }
    if (c.filterSecurities != null) {
      patch['filterSecurities'] = c.filterSecurities;
    }
    if (c.filterCategories != null) {
      patch['filterCategories'] = c.filterCategories;
    }
    if (c.resolvedStartDate) {
      patch['start'] = isoLocalDate(c.resolvedStartDate);
    }
    if (c.resolvedEndDate) {
      patch['end'] = isoLocalDate(c.resolvedEndDate);
    }
    this.exportForm.patchValue(patch);
  }

  /** The profile picked now, for the column chooser's fields */
  get pickedProfileId(): number | null {
    return this.exportForm.value.profile?.id ?? null;
  }

  get hasFilters(): boolean {
    return Object.values(this.columnFilters).some(v => !!v?.trim());
  }

  get activeFilterCount(): number {
    return Object.values(this.columnFilters).filter(v => !!v?.trim()).length;
  }

  /** This screen's tab, for sharing its selection with the app-level AI assistant */
  private readonly tabUrl: string;

  constructor(private pmaExportService: PmaExportService, private formBuilder: FormBuilder,
              @Inject(LOCALE_ID) private locale: string, private assistant: AssistantContextService, route: ActivatedRoute,
              private host: ElementRef<HTMLElement>, private iborLinks: IborLinkService, reportViews: ReportViewService) {
    this.tabUrl = AssistantContextService.tabUrlOf(route);
    this.exportForm = this.formBuilder.group({
      account: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
      /** Optional: without one the Benchmark columns stay empty */
      benchmark: new UntypedFormControl(null, FormValidators.picked),
      profile: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
      start: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture]),
      end: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture]),
      filterSecurities: [true],
      filterCategories: [false],
      period: new UntypedFormControl()
    }, {validators: [FormValidators.dateOrder(), FormValidators.differentAccounts()]});
    this.check = new FormCheck(this.exportForm);
    this.updateColumns();
    // Which fields are percentages, for columns added from views or the chooser
    reportViews.fields('HISTORY').subscribe({
      next: fields => {
        fields.forEach(f => f.percent ? this.percentFields.add(f.name) : this.percentFields.delete(f.name));
        this.updateColumns();
      },
      error: () => undefined
    });
  }

  ngOnInit(): void {
    // this.onSubmit();
  }


  onSubmit() {
    if (this.loading || !this.check.submit()) {
      return;
    }
    let calculationRequest = new PmaHistoryRequest();
    calculationRequest.accountId = this.exportForm.value.account.id;
    calculationRequest.profileId = this.exportForm.value.profile.id;
    calculationRequest.benchmarkId = this.exportForm.value.benchmark?.id ?? 0;
    calculationRequest.startDate = this.exportForm.value.start;////new Date("2024-10-10");
    calculationRequest.endDate = this.exportForm.value.end;////new Date("2024-10-10");
    calculationRequest.filterSecurities = this.exportForm.value.filterSecurities;
    calculationRequest.filterCategories = !!this.exportForm.value.filterCategories;
    calculationRequest.period = this.exportForm.value.period;
    const form = {...this.exportForm.value};
    this.clearResults();
    this.load(calculationRequest, data => {
      this.retrievedForm = form;
      this.setBenchmarkShown(!!form.benchmark);
      this.drillLevels = [{label: this.levelLabel(calculationRequest), request: calculationRequest, response: data}];
      this.show(this.drillLevels[0]);
    });
  }

  /**
   * Before a new Retrieve the last results go: a request that fails then leaves an empty page, never results
   * that look current but belong to the previous request. The assistant stops seeing them too.
   */
  private clearResults() {
    this.dataSource = null;
    this.drillLevels = [];
    this.retrievedForm = null;
    this.warnings = [];
    this.sourceTree = [];
    this.viewTree = [];
    this.chartTree = [];
    this.chartPeriods = [];
    this.chartPeriod = null;
    this.selectedKey = null;
    this.selectedRow = null;
    this.selectedParent = null;
    this.totalRows = 0;
    this.visibleRows = 0;
    this.assistant.clear(this.tabUrl);
  }

  /** Reruns History for the row's dates at the next finer period, as a new drill-down level */
  drill(node: ExampleFlatNode) {
    const current = this.currentLevel;
    const row = node.pmaExportRow;
    if (this.loading || !current || !row || !node.drillTo) {
      return;
    }
    const request: PmaHistoryRequest = {
      ...current.request,
      startDate: localDate(String(row.startDate)),
      endDate: localDate(String(row.endDate)),
      period: node.drillTo
    };
    const period = node.key.slice(0, node.key.lastIndexOf('|'));
    this.load(request, data => {
      current.selectedPath = row.nodePath;
      current.selectedPeriod = period;
      const level: DrillLevel = {label: this.levelLabel(request), request, response: data, selectedPath: row.nodePath};
      this.drillLevels = [...this.drillLevels, level];
      this.show(level);
    });
  }

  /** Breadcrumb: back to an earlier level, from the responses already loaded */
  goToLevel(index: number) {
    if (this.loading || index < 0 || index >= this.drillLevels.length - 1) {
      return;
    }
    this.drillLevels = this.drillLevels.slice(0, index + 1);
    this.show(this.drillLevels[index]);
  }

  /**
   * Opens IBOR Workspace for the row: the account from the last Retrieve and the row's own dates (a monthly row
   * gives that month), plus the security on a security row. Category rows aren't narrowed to their securities.
   */
  openInIbor(node: ExampleFlatNode) {
    const row = node.pmaExportRow;
    const account = this.retrievedForm?.account;
    if (!row || !account?.id) {
      return;
    }
    this.iborLinks.open({
      accountId: account.id,
      accountName: account.displayValue,
      startDate: String(row.startDate),
      endDate: String(row.endDate),
      securityId: row.securityId ?? undefined
    });
  }

  /** "Drill into months" */
  drillLabel(node: ExampleFlatNode): string {
    return node.drillTo ? `Drill into ${DRILL_LABELS[node.drillTo]}` : '';
  }

  private load(request: PmaHistoryRequest, done: (data: PmaHistoryResponse) => void) {
    this.loading = true;
    this.pmaExportService.runPmaHistory(request)
      .pipe(finalize(() => this.loading = false))
      .subscribe((data: PmaHistoryResponse) => done(data));
  }

  /** Shows a level: its table and charts, its warnings, its selected row; tells the assistant its dates */
  private show(level: DrillLevel) {
    this.warnings = level.response.warnings ?? [];
    this.convertResponse(level.response);
    if (level.selectedPath) {
      this.selectByNodePath(level.selectedPath, level.selectedPeriod);
      // After the table renders: the selected row can be far down (the latest month), outside the rendered rows
      setTimeout(() => {
        this.virtual.scrollToIndex(this.dataSource?.findIndex(r => r.key === this.selectedKey) ?? -1);
        setTimeout(() => this.host.nativeElement.querySelector('tr.row-selected')?.scrollIntoView({block: 'nearest'}));
      });
    }
    const {account, benchmark, profile} = this.retrievedForm ?? {};
    this.assistant.publish('history', {
      accountId: account?.id, benchmarkId: benchmark?.id, profileId: profile?.id,
      startDate: formatDate(level.request.startDate, 'yyyy-MM-dd', this.locale),
      endDate: formatDate(level.request.endDate, 'yyyy-MM-dd', this.locale)
    }, this.tabUrl);
  }

  /** "Monthly, Jan 1 – Mar 31, 2026" */
  private levelLabel(request: PmaHistoryRequest): string {
    const start = request.startDate, end = request.endDate;
    const sameYear = start.getFullYear() === end.getFullYear();
    const from = formatDate(start, sameYear ? 'MMM d' : 'MMM d, y', this.locale);
    const dates = start.getTime() === end.getTime() ? formatDate(end, 'MMM d, y', this.locale)
      : `${from} – ${formatDate(end, 'MMM d, y', this.locale)}`;
    const period = PERIOD_NAMES[request.period];
    return period ? `${period}, ${dates}` : dates;
  }

  private drillTarget(row?: PmaHistoryRow): 'Y' | 'M' | 'D' | null {
    const period = this.currentLevel?.request.period;
    return row && period ? drillPeriod(period, String(row.startDate), String(row.endDate)) : null;
  }

  /**
   * Selects the row with this node path, in the given period or else the latest one that has it. Row ids are
   * numbered per response, so the path is what finds the same node again.
   */
  private selectByNodePath(nodePath: string, period?: string) {
    // A plain object in the JSON, though the response class declares a Map
    const rows = (this.currentLevel?.response.exportRows ?? {}) as unknown as Record<string, PmaHistoryRow[]>;
    const candidates = period && rows[period] ? [period] : Object.keys(rows).reverse();
    for (const key of candidates) {
      const row = rows[key].find(r => r.nodePath === nodePath);
      if (row) {
        this.chartPeriod = key;
        this.selectRowById(row.id, key);
        return;
      }
    }
  }


  private transformer = (node: PmaHistoryRowView, level: number) => {
    return {
      key: node.key,
      filterContext: !!node.filterContext,
      expandable: !!node.children && node.children.length > 0,
      name: node.name,
      pmaExportRow: node.pmaExportRow,
      level: level,
      drillTo: this.drillTarget(node.pmaExportRow),
    };
  }

  treeFlattener = new MatTreeFlattener(
    this.transformer, node => node.level,
    node => node.expandable, node => node.children);

  private convertResponse(pmaExportResponse: PmaHistoryResponse) {
    this.dataSource = [];

    let rootTreeView = [];
    const byKey = new Map<string, PmaHistoryRowView>();
    let rowsMap: Map<string, PmaHistoryRow[]> = new Map(Object.entries(pmaExportResponse.exportRows));
    for (const [key, value] of rowsMap.entries()) {
      let map = new Map<number, PmaHistoryRowView>();
      let exportRows = value;
      for (let i = 0; i < exportRows.length; i++) {
        let exportRow = exportRows[i];
        let exportRowView = {
          key: `${key}|${exportRow.id}`,
          name: exportRow.name,
          pmaExportRow: exportRow,
          children: []
        }
        map.set(exportRow.id, exportRowView);
        byKey.set(exportRowView.key, exportRowView);
        if (exportRow.id == 0) {
          rootTreeView.push(exportRowView);
        }
      }
      for (let i = 0; i < exportRows.length; i++) {
        let exportRow = exportRows[i];
        let parentExportRowView = map.get(exportRow.parentId);
        let exportRowView = map.get(exportRow.id);
        if (parentExportRowView != null) {
          parentExportRowView.children.push(exportRowView);
        }
      }
    }
    this.sourceTree = rootTreeView;
    this.totalRows = countTree(this.sourceTree);
    this.rowsPresent = rowKindsPresent(this.sourceTree, this.isSecurityRow);
    this.collapsedKeys.clear();
    this.buildCharts([...rowsMap.keys()], byKey, rowsMap);
    this.applyView();
  }

  /** Clicking a table row charts that row, with its period selected */
  selectRow(node: ExampleFlatNode) {
    const period = node.key.slice(0, node.key.lastIndexOf('|'));
    this.chartPeriod = period;
    this.selectRowById(node.pmaExportRow?.id, period);
  }

  /** A period picked in the charts moves the table highlight to that period's row */
  onChartPeriodChange(period: string) {
    this.chartPeriod = period;
    this.selectRowById(this.selectedRow?.pmaExportRow?.id, period);
  }

  private selectRowById(id: number, period: string) {
    const found = id == null ? null : findWithParent(this.chartTree, id);
    this.selectedRow = found?.node ?? null;
    this.selectedParent = found?.parent ?? null;
    this.selectedKey = found ? `${period}|${id}` : null;
  }

  private buildCharts(periodKeys: string[], byKey: Map<string, PmaHistoryRowView>,
                      rowsMap: Map<string, PmaHistoryRow[]>) {
    const latest = periodKeys[periodKeys.length - 1];
    const shape = this.sourceTree.find(n => n.key.startsWith(latest + '|')) ?? this.sourceTree[0];
    const build = (n: PmaHistoryRowView): ReturnNode => {
      const id = n.pmaExportRow?.id;
      const accountValues: Record<string, { BaseTotalRor: number }> = {};
      for (const p of periodKeys) {
        accountValues[p] = {BaseTotalRor: (byKey.get(`${p}|${id}`)?.pmaExportRow?.accountValues as any)?.BaseTotalRor};
      }
      return {name: n.name, pmaExportRow: {id, accountValues}, children: (n.children ?? []).map(build)};
    };
    this.chartTree = shape ? [build(shape)] : [];
    this.chartPeriods = this.periodLabels(periodKeys, rowsMap);
    this.chartPeriod = latest ?? null;
    this.selectRowById(shape?.pmaExportRow?.id, latest);
  }

  /**
   * Each period is labelled with its start and end date, taken from its rows (tooltip, segment chart
   * title); the axis shows only the end date. A period whose rows carry no dates is shown by its key.
   */
  private periodLabels(keys: string[], rowsMap: Map<string, PmaHistoryRow[]>): ChartPeriod[] {
    const dates = keys.map(key => {
      const row = (rowsMap.get(key) ?? []).find(r => r.startDate && r.endDate);
      return row ? {start: String(row.startDate), end: String(row.endDate)} : null;
    });
    // Leave the year off the axis when every date is in the same year; the tooltip always has it
    const years = new Set(dates.filter(d => d).map(d => d.end.slice(0, 4)));
    const axisFormat = years.size <= 1 ? 'MMM d' : 'MM/dd/yy';
    const fmt = (d: string, f: string) => formatDate(d, f, this.locale);
    return keys.map((key, i) => {
      const d = dates[i];
      return d
        ? {
          key,
          label: `${fmt(d.start, 'mediumDate')} – ${fmt(d.end, 'mediumDate')}`,
          short: fmt(d.end, axisFormat)
        }
        : {key, label: key};
    });
  }

  toggle(node: ExampleFlatNode) {
    this.treeControl.toggle(node);
    this.dataSource = visibleFlatRows(this.treeFlattener, this.treeControl);
    if (this.treeControl.isExpanded(node)) {
      this.collapsedKeys.delete(node.key);
    } else {
      this.collapsedKeys.add(node.key);
    }
  }

  /** Row kinds hidden in the table (a display choice on the loaded rows; no new request) */
  hiddenRows: HiddenRowKinds = {categories: false, securities: false};
  /** Row kinds the loaded data has; a toggle with nothing to show is disabled */
  rowsPresent: HiddenRowKinds = {categories: false, securities: false};

  get hidingRows(): boolean {
    return (this.hiddenRows.categories && this.rowsPresent.categories) || (this.hiddenRows.securities && this.rowsPresent.securities);
  }

  toggleRowKind(kind: keyof HiddenRowKinds) {
    this.hiddenRows = {...this.hiddenRows, [kind]: !this.hiddenRows[kind]};
    this.applyView();
  }

  onSortChange(sort: Sort) {
    this.sort = sort;
    this.applyView();
  }

  onFilterChange(column: string, text: string) {
    this.columnFilters = {...this.columnFilters, [column]: text};
    this.applyView();
  }

  clearFilters() {
    this.columnFilters = {};
    this.applyView();
  }

  toggleFilters() {
    this.filtersVisible = !this.filtersVisible;
    if (!this.filtersVisible && this.hasFilters) {
      // Don't leave rows hidden by filters the user can no longer see
      this.clearFilters();
    }
    try {
      localStorage.setItem(SHOW_FILTERS_KEY, String(this.filtersVisible));
    } catch {
      // storage unavailable: the choice just won't be remembered
    }
  }

  private loadFiltersVisible(): boolean {
    try {
      const saved = localStorage.getItem(SHOW_FILTERS_KEY);
      return saved === null ? this.columnFiltersVisibleByDefault : saved === 'true';
    } catch {
      return this.columnFiltersVisibleByDefault;
    }
  }

  /** Security rows carry a security id; Total and the categories don't */
  private readonly isSecurityRow = (n: PmaHistoryRowView) => (n.pmaExportRow?.securityId ?? 0) > 0;

  /** Rebuilds the visible tree from the source using the current filter and sort. */
  private applyView() {
    if (!this.dataSource) {
      return;
    }
    let tree = hideRowKinds(this.sourceTree, this.hiddenRows, this.isSecurityRow);

    const rowFilter = buildRowFilter<PmaHistoryRowView>(this.columnFilters, (n, c) => this.cell(n, c));
    const filter = !!rowFilter;
    if (rowFilter) {
      tree = filterTreeMatches(tree, rowFilter);
    }

    const {active, direction} = this.sort;
    if (active && direction) {
      tree = sortTree(tree, (a, b) => compareValues(this.sortValue(a, active), this.sortValue(b, active), direction));
    }

    this.visibleRows = countTree(tree);
    this.viewTree = tree;
    // Expand everything except rows the user collapsed; while filtering, expand all so matches are visible
    this.dataSource = showFlatTree(tree, this.treeFlattener, this.treeControl, node => filter || !this.collapsedKeys.has(node.key));
  }

  /** Keeps a row's DOM when the rows are rebuilt (toggles, sort, filters): only rows that come or go are rendered */
  readonly trackRow = (_: number, node: {key: string}) => node.key;

  /** Note under "Current view" in the export menu */
  get exportViewNote(): string {
    return this.hasFilters || this.hidingRows ? `${this.visibleRows} of ${this.totalRows} rows, sorted as shown` : '';
  }

  async onExport(request: ExportRequest) {
    if (!this.dataSource || this.exporting) {
      return;
    }
    this.exporting = true;
    this.exportError = '';
    try {
      const table = this.buildExport(request);
      const {account} = this.retrievedForm ?? {};
      const {startDate: start, endDate: end} = this.currentLevel?.request ?? {} as PmaHistoryRequest;
      const name = exportFileName(
        [table.title, account?.displayValue, `${isoDate(start)} to ${isoDate(end)}`, request.scope === 'view' && this.hasFilters ? 'filtered' : ''],
        request.format);
      downloadBlob(await buildExportFile(table, request.format), name);
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  /** The table as an export: the shown columns, with rows from the current view or from everything retrieved. */
  buildExport({scope}: ExportRequest): TableExport {
    const columns: ExportColumn[] = [
      ...this.textFilterColumns.map(c => ({key: c.key, header: c.label, widthPx: this.columnWidths[c.key]})),
      ...this.shownMetricColumns().map(({column, group, metric}) => ({
        key: column, header: metric.label, group: group.label, digits: this.digitsFor(metric), percent: metric.percent,
        widthPx: this.columnWidths[column]
      }))
    ];
    const view = scope === 'view';
    const rows = flattenForExport(
      view ? this.viewTree : this.sourceTree,
      node => exportValues(columns, key => this.cell(node, key).value),
      node => view && !!node.filterContext);

    const {account, benchmark, profile} = this.retrievedForm ?? {};
    const {startDate: start, endDate: end, period} = this.currentLevel?.request ?? {} as PmaHistoryRequest;
    const details: [string, string][] = [
      ['Account', account?.displayValue ?? ''],
      ['Benchmark', benchmark?.displayValue ?? 'None'],
      ['Profile', profile?.displayValue ?? ''],
      ['Dates', `${isoDate(start)} to ${isoDate(end)}`]
    ];
    if (period) {
      details.push(['Period', PERIOD_NAMES[period] ?? String(period)]);
    }
    if (this.drillLevels.length > 1) {
      details.push(['Drill-down', this.drillLevels.map(l => l.label).join(' › ')]);
    }
    details.push(['Rows', view ? this.describeView() : `All data, ${this.totalRows} rows`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {title: 'Performance History', details, columns, rows, treeColumn: 'name'};
  }

  /** "Current view, 12 of 132 rows; filters: Name "tech", Portfolio Return ">0"; sorted by Return, descending" */
  private describeView(): string {
    const parts = [`Current view, ${this.visibleRows} of ${this.totalRows} rows`];
    const filters = Object.entries(this.columnFilters)
      .filter(([, v]) => v?.trim())
      .map(([k, v]) => `${this.columnLabel(k)} "${v.trim()}"`);
    if (filters.length) {
      parts.push('filters: ' + filters.join(', '));
    }
    if (this.sort.active && this.sort.direction) {
      parts.push(`sorted by ${this.columnLabel(this.sort.active)}, ${this.sort.direction === 'asc' ? 'ascending' : 'descending'}`);
    }
    return parts.join('; ');
  }

  private columnLabel(column: string): string {
    const text = this.textFilterColumns.find(c => c.key === column);
    if (text) {
      return text.label;
    }
    const metric = this.metricColumns.find(c => c.column === column)?.metric;
    return `${column.startsWith('account-') ? 'Portfolio' : 'Benchmark'} ${metric?.label ?? column.slice(column.indexOf('-') + 1)}`;
  }

  private sortValue(node: PmaHistoryRowView, column: string): string | number {
    return this.cell(node, column).value as string | number;
  }

  /**
   * Value (for sorting, numeric filters and export) and the text shown in the cell. Percent
   * metrics are in percentage points, as shown, so a filter of >25 means above 25%.
   */
  private cell(node: PmaHistoryRowView, column: string): { value: unknown; display: string } {
    const row = node.pmaExportRow as any;
    switch (column) {
      case 'name':
        return {value: node.name, display: node.name ?? ''};
      case 'startDate':
      case 'endDate': {
        // ISO date strings sort correctly as text
        const value = row?.[column] == null ? null : String(row[column]);
        return {value, display: value ?? ''};
      }
    }
    // Metric columns are 'account-<field>' / 'benchmark-<field>'
    const metric = this.metricColumns.find(c => c.column === column)?.metric;
    const values = column.startsWith('account-') ? row?.accountValues : row?.benchmarkValues;
    const value = metric ? values?.[metric.field] : null;
    if (typeof value !== 'number') {
      return {value, display: ''};
    }
    return {value, display: formatValue(value, this.locale, this.digitsFor(metric))};
  }



}
