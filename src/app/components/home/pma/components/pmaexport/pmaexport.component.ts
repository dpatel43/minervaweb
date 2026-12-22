/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, LOCALE_ID, OnInit} from '@angular/core';
import {formatDate} from '@angular/common';
import {formatValue} from '../../../../common/pipes/number-format';
import {AMOUNT_DIGITS, DEFAULT_PERCENT_DECIMALS, fixedDigits, loadDecimals, saveDecimals} from '../../../../common/decimals-control/decimals-control.component';
import {MatTreeFlattener} from "@angular/material/tree";
import {FlatTreeControl} from "@angular/cdk/tree";
import {PmaSummaryExportRequest} from "../../data/pmaexport/pma-summary-export-request";
import {PmaExportService} from "../../services/pmaexport/pma-export.service";
import {PmaSummaryExportRow} from "../../data/pmaexport/pma-summary-export-row";
import {PmaSummaryExportResponse} from "../../data/pmaexport/pma-summary-export-response";
import {UntypedFormControl, UntypedFormGroup, Validators} from "@angular/forms";
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {AssistantContextService} from '../../../../../services/ai/assistant-context.service';
import {ActivatedRoute} from '@angular/router';

import {finalize} from "rxjs/operators";
import {ColumnWidths} from "../../../../common/column-resize.directive";
import {Sort} from "@angular/material/sort";
import {findWithParent} from '../return-charts/pma-return-charts.component';
import {
  buildRowFilter, compareValues, countTree, FilterContext, filterTreeMatches, HiddenRowKinds, hideRowKinds, rowKindsPresent, showFlatTree,
  sortTree, visibleFlatRows
} from "../../../../common/tree-table.utils";
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, flattenForExport, isoDate,
  TableExport
} from '../../../../common/table-export/table-export';
import {ReportViewService} from '../../services/report-view.service';
import {OpenView} from '../report-views/report-views-menu.component';
import {
  ColumnSide, columnId, columnLabel, fieldLabel, isoDay, localDate, pickerValue, ReportColumn, ReportViewState, SIDE_LABELS
} from '../../data/report-views/report-view';

const COLUMN_WIDTHS_KEY = 'minerva.pmaExport.columnWidths';
const SHOW_FILTERS_KEY = 'minerva.pmaExport.showColumnFilters';
const PERCENT_DECIMALS_KEY = 'minerva.pmaExport.percentDecimals';
/** The working layout (columns and periods), kept per browser */
const LAYOUT_KEY = 'minerva.pmaExport.layout';

/** The Default view: the total return of the portfolio and, when retrieved with one, the benchmark */
export const DEFAULT_SUMMARY_COLUMNS: ReportColumn[] = [
  {field: 'BaseTotalRor', side: 'ACCOUNT'},
  {field: 'BaseTotalRor', side: 'BENCHMARK'}
];

/** A table column: one of the layout's columns in one period, id e.g. YTD|account-BaseTotalRor */
interface PeriodColumn {
  id: string;
  period: { key: string; label: string };
  column: ReportColumn;
  /** The header under the period's */
  header: string;
  percent: boolean;
  /** The period's first column draws the group's left border */
  groupStart: boolean;
}

export interface PmaExportRowView extends FilterContext {
  name: string;
  pmaExportRow?: PmaSummaryExportRow;
  children?: PmaExportRowView[];
}


interface ExampleFlatNode {
  id: number;
  /** Shown only because a descendant matches the column filters */
  filterContext?: boolean;
  expandable: boolean;
  name: string;
  pmaExportRow?: PmaSummaryExportRow;
  level: number;
}


/** The return a Summary column shows */
export type ReturnType = 'total' | 'income' | 'principal' | 'netOfFee';

@Component({
  selector: 'app-pmaexport',
  templateUrl: './pmaexport.component.html',
  styleUrls: ['./pmaexport.component.css'],
  standalone: false
})
export class PMAExportComponent implements OnInit {

  exportForm = new UntypedFormGroup({
    account: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
    /** Optional: with one, each period shows the portfolio's and the benchmark's return */
    benchmark: new UntypedFormControl(null, FormValidators.picked),
    profile: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
    end: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture]),
    /** Leave out the security rows, so only the segments come back */
    filterSecurities: new UntypedFormControl(true),
    /** Leave out the category rows, so only Total (and the securities, unless filtered) come back */
    filterCategories: new UntypedFormControl(false)
  }, {validators: FormValidators.differentAccounts()});

  /** The input form's error messages */
  readonly check = new FormCheck(this.exportForm);
  /** The latest date the pickers offer */
  readonly maxDate = today();


  readonly periods = [
    {key: '1D', label: '1 Day'},
    {key: 'MTD', label: 'Month to Date'},
    {key: '1M', label: 'Last Month'},
    {key: '1MP', label: 'Previous Month'},
    {key: 'QTD', label: 'Quarter to Date'},
    {key: '3M', label: 'Last 3 Months'},
    {key: 'YTD', label: 'Year to Date'},
    {key: 'ITD', label: 'Inception to Date'}
  ];

  readonly defaultColumns = DEFAULT_SUMMARY_COLUMNS;
  /** The working layout: the columns each period shows, and the periods, from the open view and the chooser */
  layoutColumns: ReportColumn[] = DEFAULT_SUMMARY_COLUMNS.map(c => ({...c}));
  layoutPeriods: string[] = this.periods.map(p => p.key);
  /** Which fields are percentages: returns until the API's field list says otherwise */
  private percentFields = new Set(['BaseTotalRor', 'CompositeIncomeTotalRor', 'PrincipalTotalRor', 'NetOfFeeTotalRor']);

  /** Whether the retrieved data has a benchmark: only then are the benchmark's columns shown */
  showBenchmark = false;
  displayedColumns: string[] = ['name'];
  /** Period headers above each period's columns, shown when a period has more than one */
  groupColumns: string[] = ['group-name'];
  periodColumns: PeriodColumn[] = [];
  /** The periods shown, in order */
  shownPeriods: { key: string; label: string }[] = [];
  /** Columns under each period; with one, the period is the column's header and there is no group row */
  columnsPerPeriod = 1;

  /** Rebuilds the table's columns from the layout and showBenchmark */
  private updateColumns() {
    this.shownPeriods = this.periods.filter(p => this.layoutPeriods.includes(p.key));
    const columns = this.layoutColumns.filter(c => c.side === 'ACCOUNT' || this.showBenchmark);
    const oneField = new Set(columns.map(c => c.field)).size === 1;
    this.columnsPerPeriod = columns.length;
    this.periodColumns = [];
    for (const period of this.shownPeriods) {
      columns.forEach((column, i) => {
        const percent = this.percentFields.has(column.field);
        const header = columns.length === 1 ? period.label + (percent ? ' (%)' : '')
          : oneField ? SIDE_LABELS[column.side]
            : (column.side === 'BENCHMARK' ? 'Benchmark ' : '') + columnLabel(column) + (percent ? ' (%)' : '');
        this.periodColumns.push({id: `${period.key}|${columnId(column)}`, period, column, header, percent, groupStart: i === 0 && columns.length > 1});
      });
    }
    for (const c of this.periodColumns) {
      if (!(this.columnWidths[c.id] > 0)) {
        this.columnWidths[c.id] = c.column.side === 'BENCHMARK' ? 100 : 120;
      }
    }
    this.displayedColumns = ['name', ...this.periodColumns.map(c => c.id)];
    this.groupColumns = ['group-name', ...this.shownPeriods.map(p => 'group-' + p.key)];
    // A filter or sort on a column that went goes with it
    const ids = new Set(this.displayedColumns);
    const filters = {...this.columnFilters};
    Object.keys(filters).filter(c => !ids.has(c)).forEach(c => delete filters[c]);
    this.columnFilters = filters;
    if (this.sort.active && !ids.has(this.sort.active)) {
      this.sort = {active: '', direction: ''};
    }
  }

  /** The group header's text: the period, with (%) when all its columns are percentages */
  groupLabel(period: { key: string; label: string }): string {
    const all = this.periodColumns.filter(c => c.period.key === period.key);
    return period.label + (all.length && all.every(c => c.percent) && new Set(all.map(c => c.column.field)).size === 1 ? ' (%)' : '');
  }

  readonly trackPeriodColumn = (_: number, c: PeriodColumn) => c.id;
  loading = false;
  /** The response's data warnings, shown above the results (app-data-warnings) */
  warnings: string[] = [];
  exporting = false;
  exportError = '';

  /** Column widths in px; updated by the resize handles and remembered per browser */
  /** Decimals in the return columns and the charts; the toolbar changes it, remembered per browser */
  percentDecimals = loadDecimals(PERCENT_DECIMALS_KEY);

  get percentDigits(): string {
    return fixedDigits(this.percentDecimals);
  }

  /**
   * Which return the period columns show: total (gross of fees), its income or principal part (income + principal =
   * total), or the account's net of fee return, which only the Total row has
   */
  readonly returnTypes: { key: ReturnType; label: string; field: string }[] = [
    {key: 'total', label: 'Total', field: 'BaseTotalRor'},
    {key: 'income', label: 'Income', field: 'CompositeIncomeTotalRor'},
    {key: 'principal', label: 'Principal', field: 'PrincipalTotalRor'},
    {key: 'netOfFee', label: 'Net of Fee', field: 'NetOfFeeTotalRor'}
  ];
  /** The return picker's choice: shown only while every column shows the same one of its returns */
  get returnType(): ReturnType | null {
    const fields = new Set(this.layoutColumns.map(c => c.field));
    return fields.size === 1 ? this.returnTypes.find(t => fields.has(t.field))?.key ?? null : null;
  }

  /** The field the charts show: the portfolio's first percentage column, else the total return */
  get returnField(): string {
    return this.layoutColumns.find(c => c.side === 'ACCOUNT' && this.percentFields.has(c.field))?.field ?? 'BaseTotalRor';
  }

  get returnLabel(): string {
    return this.returnTypes.find(t => t.field === this.returnField)?.label ?? fieldLabel(this.returnField);
  }

  /** Swaps the return every column shows */
  onReturnTypeChange(type: ReturnType) {
    const field = this.returnTypes.find(t => t.key === type)!.field;
    this.onColumnsChange(this.layoutColumns.map(c => ({...c, field})));
  }

  onColumnsChange(columns: ReportColumn[]) {
    this.layoutColumns = columns;
    this.updateColumns();
    this.saveLayout();
    // Sorting and text filters work on the shown numbers, which just changed
    this.applyView();
  }

  onPeriodsChange(periods: string[]) {
    this.layoutPeriods = periods;
    this.updateColumns();
    this.saveLayout();
    this.applyView();
  }

  private loadLayout() {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null');
      if (Array.isArray(saved?.columns) && saved.columns.length) {
        this.layoutColumns = saved.columns.filter((c: ReportColumn) => typeof c?.field === 'string' && (c.side === 'ACCOUNT' || c.side === 'BENCHMARK'));
      }
      if (Array.isArray(saved?.periods) && saved.periods.length) {
        this.layoutPeriods = this.periods.map(p => p.key).filter(k => saved.periods.includes(k));
      }
    } catch {
      // unreadable: the Default view
    }
  }

  private saveLayout() {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({columns: this.layoutColumns, periods: this.layoutPeriods}));
    } catch {
      // storage unavailable: the choice just won't be remembered
    }
  }

  /** What the screen has now, for the Views menu's Save */
  readonly captureView = (): ReportViewState => {
    const form = this.exportForm.value;
    const widths: Record<string, number> = {};
    for (const c of this.displayedColumns) {
      if (this.columnWidths[c] > 0) {
        widths[c] = Math.round(this.columnWidths[c]);
      }
    }
    return {
      criteria: {
        accountId: form.account?.id ?? undefined,
        benchmarkId: form.benchmark?.id ?? undefined,
        profileId: form.profile?.id ?? undefined,
        filterSecurities: !!form.filterSecurities,
        filterCategories: !!form.filterCategories,
        endDate: form.end ? {rule: 'FIXED', date: isoDay(form.end)} : undefined
      },
      layout: {
        columns: this.layoutColumns,
        periods: this.layoutPeriods,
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
    this.layoutColumns = layout?.columns?.length ? layout.columns.map(c => ({...c})) : DEFAULT_SUMMARY_COLUMNS.map(c => ({...c}));
    this.layoutPeriods = layout?.periods?.length ? this.periods.map(p => p.key).filter(k => layout.periods!.includes(k)) : this.periods.map(p => p.key);
    if (layout?.columnWidths) {
      this.columnWidths = {...this.columnWidths, ...layout.columnWidths};
      this.saveColumnWidths();
    }
    this.percentDecimals = layout?.percentDecimals ?? DEFAULT_PERCENT_DECIMALS;
    saveDecimals(PERCENT_DECIMALS_KEY, this.percentDecimals);
    this.hiddenRows = {categories: !!layout?.hideCategories, securities: !!layout?.hideSecurities};
    this.sort = layout?.sortColumn && layout.sortDirection ? {active: layout.sortColumn, direction: layout.sortDirection} : {active: '', direction: ''};
    this.updateColumns();
    this.saveLayout();
    if (view && !layoutOnly) {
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
      if (c.filterSecurities != null) {
        patch['filterSecurities'] = c.filterSecurities;
      }
      if (c.filterCategories != null) {
        patch['filterCategories'] = c.filterCategories;
      }
      if (c.resolvedEndDate) {
        patch['end'] = localDate(c.resolvedEndDate);
      }
      this.exportForm.patchValue(patch);
    }
    this.applyView();
    // A saved report opens with its results: it runs when its criteria fill in the whole form
    if (view && !layoutOnly && view.criteria?.accountId != null && this.exportForm.valid) {
      this.onSubmit();
    }
  }

  /** The profile picked now, for the column chooser's fields */
  get pickedProfileId(): number | null {
    return this.exportForm.value.profile?.id ?? null;
  }

  onPercentDecimalsChange(decimals: number) {
    this.percentDecimals = decimals;
    saveDecimals(PERCENT_DECIMALS_KEY, decimals);
    // Text filters match the displayed numbers, which just changed
    if (this.hasFilters) {
      this.applyView();
    }
  }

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
    const widths: ColumnWidths = {name: 240};
    try {
      const saved = JSON.parse(localStorage.getItem(COLUMN_WIDTHS_KEY) ?? '{}');
      for (const [key, width] of Object.entries(saved)) {
        if (typeof width !== 'number' || width <= 0) {
          continue;
        }
        // Widths saved before views: YTD and bench-YTD were the total return's columns
        const period = this.periods.find(p => p.key === key || 'bench-' + p.key === key);
        widths[period ? `${period.key}|${key.startsWith('bench-') ? 'benchmark' : 'account'}-BaseTotalRor` : key] = width;
      }
    } catch {
      // ignore unreadable saved widths
    }
    return widths;
  }
  treeControl = new FlatTreeControl<ExampleFlatNode>(
    node => node.level, node => node.expandable);
  /** The table's rows (see showFlatTree); null until a response is loaded */
  dataSource: ExampleFlatNode[] | null;

  /** Tree as returned by the API; sorting and filtering always start from this */
  private sourceTree: PmaExportRowView[] = [];
  /** Tree as shown: source with the current filter and sort applied (what "Current view" exports) */
  private viewTree: PmaExportRowView[] = [];
  /** Rows the user collapsed by hand (by row id); kept across sort/filter */
  private collapsedIds = new Set<number>();

  /** Row charted beside the table (by row id; the root by default) */
  selectedRowId: number = null;
  selectedRow: PmaExportRowView = null;
  selectedParent: PmaExportRowView = null;
  /** Period shown in the segment chart */
  chartPeriod = 'YTD';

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

  /** Ids of the filter row's cells, one per displayed column */
  get filterColumns(): string[] {
    return this.displayedColumns.map(c => 'filter-' + c);
  }

  get hasFilters(): boolean {
    return Object.values(this.columnFilters).some(v => !!v?.trim());
  }

  get activeFilterCount(): number {
    return Object.values(this.columnFilters).filter(v => !!v?.trim()).length;
  }

  /** This screen's tab, for sharing its selection with the app-level AI assistant */
  private readonly tabUrl: string;

  constructor(private pmaExportService: PmaExportService, @Inject(LOCALE_ID) private locale: string,
              private assistant: AssistantContextService, route: ActivatedRoute, reportViews: ReportViewService) {
    this.tabUrl = AssistantContextService.tabUrlOf(route);
    this.loadLayout();
    this.updateColumns();
    reportViews.fields('SUMMARY').subscribe({
      next: fields => {
        fields.forEach(f => f.percent ? this.percentFields.add(f.name) : this.percentFields.delete(f.name));
        this.updateColumns();
      },
      error: () => undefined
    });
  }

  hasChild = (_: number, node: ExampleFlatNode) => node.expandable;

  ngOnInit(): void {
    // this.onSubmit();
  }

  onSubmit() {
    if (this.loading || !this.check.submit()) {
      return;
    }
    let calculationRequest = new PmaSummaryExportRequest();
    calculationRequest.accountId = this.exportForm.value.account.id;
    calculationRequest.profileId = this.exportForm.value.profile.id;
    const benchmark = this.exportForm.value.benchmark;
    calculationRequest.benchmarkId = benchmark?.id ?? 0;
    calculationRequest.endDate = this.exportForm.value.end;////new Date("2024-10-10");
    console.log(calculationRequest.endDate);
    //calculationRequest.endDate.setHours(0, 0, 0, 0);
    calculationRequest.periods = [...this.layoutPeriods];
    calculationRequest.filterSecurities = !!this.exportForm.value.filterSecurities;
    calculationRequest.filterCategories = !!this.exportForm.value.filterCategories;

    this.clearResults();
    this.loading = true;
    this.pmaExportService.runPmaSummaryExport(calculationRequest)
      .pipe(finalize(() => this.loading = false))
      .subscribe((data: PmaSummaryExportResponse) => {
        this.warnings = data.warnings ?? [];
        this.setBenchmarkShown(!!benchmark?.id);
        this.convertResponse(data);
        this.assistant.publish('summary', {
          accountId: this.exportForm.value.account.id, benchmarkId: benchmark?.id, profileId: this.exportForm.value.profile.id,
          endDate: formatDate(this.exportForm.value.end, 'yyyy-MM-dd', this.locale)
        }, this.tabUrl);
      }
    );
  }

  /**
   * Before a new Retrieve the last results go: a request that fails then leaves an empty page, never results
   * that look current but belong to the previous request. The assistant stops seeing them too.
   */
  private clearResults() {
    this.dataSource = null;
    this.warnings = [];
    this.sourceTree = [];
    this.viewTree = [];
    this.selectedRowId = null;
    this.selectedRow = null;
    this.selectedParent = null;
    this.totalRows = 0;
    this.visibleRows = 0;
    this.assistant.clear(this.tabUrl);
  }

  /** Shows or hides the Benchmark columns; their filters and sort go with them */
  setBenchmarkShown(shown: boolean) {
    this.showBenchmark = shown;
    this.updateColumns();
    if (!this.layoutPeriods.includes(this.chartPeriod)) {
      this.chartPeriod = this.layoutPeriods[this.layoutPeriods.length - 1];
    }
  }

  private transformer = (node: PmaExportRowView, level: number) => {
    return {
      id: node.pmaExportRow?.id,
      filterContext: !!node.filterContext,
      expandable: !!node.children && node.children.length > 0,
      name: node.name,
      pmaExportRow: node.pmaExportRow,
      level: level,
    };
  }

  treeFlattener = new MatTreeFlattener(
    this.transformer, node => node.level,
    node => node.expandable, node => node.children);

  private convertResponse(pmaExportResponse: PmaSummaryExportResponse) {
    this.dataSource = [];
    let map = new Map<number, PmaExportRowView>();
    let rootTreeView = null;
    for (let i = 0; i < pmaExportResponse.exportRows.length; i++) {
      let exportRow = pmaExportResponse.exportRows[i];
      let exportRowView = {
        name: exportRow.name,
        pmaExportRow: exportRow,
        children: []
      }
      map.set(exportRow.id, exportRowView);
      if (exportRow.id == 0) {
        rootTreeView = exportRowView;
      }
    }

    for (let i = 0; i < pmaExportResponse.exportRows.length; i++) {
      let exportRow = pmaExportResponse.exportRows[i];
      let parentExportRowView = map.get(exportRow.parentId);
      let exportRowView = map.get(exportRow.id);
      if (parentExportRowView != null) {
        parentExportRowView.children.push(exportRowView);
      }
    }

    this.sourceTree = rootTreeView ? [rootTreeView] : [];
    this.totalRows = countTree(this.sourceTree);
    this.rowsPresent = rowKindsPresent(this.sourceTree, this.isSecurityRow);
    this.collapsedIds.clear();
    this.selectRowById(this.sourceTree[0]?.pmaExportRow?.id ?? null);
    this.applyView();
  }

  /** Clicking a table row charts it */
  selectRow(node: ExampleFlatNode) {
    this.selectRowById(node.id);
  }

  private selectRowById(id: number) {
    const found = findWithParent(this.sourceTree, id);
    this.selectedRowId = found ? id : null;
    this.selectedRow = found?.node ?? null;
    this.selectedParent = found?.parent ?? null;
  }

  toggle(node: ExampleFlatNode) {
    this.treeControl.toggle(node);
    this.dataSource = visibleFlatRows(this.treeFlattener, this.treeControl);
    if (this.treeControl.isExpanded(node)) {
      this.collapsedIds.delete(node.id);
    } else {
      this.collapsedIds.add(node.id);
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
  private readonly isSecurityRow = (n: PmaExportRowView) => (n.pmaExportRow?.securityId ?? 0) > 0;

  /** Rebuilds the visible tree from the source using the current filter and sort. */
  private applyView() {
    if (!this.dataSource) {
      return;
    }
    let tree = hideRowKinds(this.sourceTree, this.hiddenRows, this.isSecurityRow);

    const rowFilter = buildRowFilter<PmaExportRowView>(this.columnFilters, (n, c) => this.cell(n, c));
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
    this.dataSource = showFlatTree(tree, this.treeFlattener, this.treeControl, node => filter || !this.collapsedIds.has(node.id));
  }

  /** Keeps a row's DOM when the rows are rebuilt (toggles, sort, filters): only rows that come or go are rendered */
  readonly trackRow = (_: number, node: ExampleFlatNode) => node.id;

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
      const {account, end} = this.exportForm.value;
      const name = exportFileName(
        [table.title, account?.displayValue, isoDate(end), request.scope === 'view' && this.hasFilters ? 'filtered' : ''],
        request.format);
      downloadBlob(await buildExportFile(table, request.format), name);
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  /** The table as an export: all columns, with rows from the current view or from everything retrieved. */
  buildExport({scope}: ExportRequest): TableExport {
    const one = this.columnsPerPeriod === 1;
    const columns: ExportColumn[] = [
      {key: 'name', header: 'Name', widthPx: this.columnWidths['name']},
      ...this.periodColumns.map(c => ({
        key: c.id,
        header: one ? c.period.label : c.header.replace(/ \(%\)$/, ''),
        group: one ? columnLabel(c.column) : c.period.label,
        digits: c.percent ? this.percentDigits : AMOUNT_DIGITS, percent: c.percent, widthPx: this.columnWidths[c.id]
      }))
    ];
    const view = scope === 'view';
    const rows = flattenForExport(
      view ? this.viewTree : this.sourceTree,
      node => exportValues(columns, key => this.cell(node, key).value),
      node => view && !!node.filterContext);

    const {account, benchmark, profile, end} = this.exportForm.value;
    const details: [string, string][] = [
      ['Account', account?.displayValue ?? ''],
      ['Benchmark', this.showBenchmark ? benchmark?.displayValue ?? '' : 'None'],
      ['Profile', profile?.displayValue ?? ''],
      ...(this.returnType ? [['Return', this.returnLabel] as [string, string]] : []),
      ['As of', isoDate(end)],
      ['Rows', view ? this.describeView() : `All data, ${this.totalRows} rows`],
      ['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]
    ];
    return {title: 'Performance Summary', details, columns, rows, treeColumn: 'name'};
  }

  /** "Current view, 12 of 40 rows; filters: Name "tech"; sorted by Year to Date, descending" */
  private describeView(): string {
    const label = (key: string) => {
      if (key === 'name') {
        return 'Name';
      }
      const column = this.periodColumns.find(c => c.id === key);
      return !column ? key : this.columnsPerPeriod === 1 ? column.period.label : `${column.period.label} ${column.header.replace(/ \(%\)$/, '')}`;
    };
    const parts = [`Current view, ${this.visibleRows} of ${this.totalRows} rows`];
    const filters = Object.entries(this.columnFilters)
      .filter(([, v]) => v?.trim())
      .map(([k, v]) => `${label(k)} "${v.trim()}"`);
    if (filters.length) {
      parts.push('filters: ' + filters.join(', '));
    }
    if (this.sort.active && this.sort.direction) {
      parts.push(`sorted by ${label(this.sort.active)}, ${this.sort.direction === 'asc' ? 'ascending' : 'descending'}`);
    }
    return parts.join('; ');
  }

  private sortValue(node: PmaExportRowView, column: string): string | number {
    return this.cell(node, column).value as string | number;
  }

  /** Value in percentage points (for sorting, numeric filters and export) and the text shown in the cell. */
  private cell(node: PmaExportRowView, column: string): { value: unknown; display: string } {
    if (column === 'name') {
      return {value: node.name, display: node.name ?? ''};
    }
    // The values are typed as Maps but arrive as plain JSON objects, keyed by period
    const c = this.periodColumns.find(pc => pc.id === column);
    if (!c) {
      return {value: null, display: ''};
    }
    const value = this.valueOf(node.pmaExportRow, c);
    return {value, display: formatValue(value, this.locale, c.percent ? this.percentDigits : AMOUNT_DIGITS)};
  }

  /** A row's value in a column: the period's values of the portfolio or the benchmark, then the field */
  valueOf(row: PmaSummaryExportRow | undefined, c: PeriodColumn): any {
    const values = (c.column.side === 'BENCHMARK' ? row?.benchmarkValues : row?.accountValues) as any;
    return values?.[c.period.key]?.[c.column.field];
  }



}
