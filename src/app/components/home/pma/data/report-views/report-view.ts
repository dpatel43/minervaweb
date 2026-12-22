/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** Saved report views (/api/reports/definitions): the criteria and layout of a Summary, History or Attribution report */

export type ReportType = 'SUMMARY' | 'HISTORY' | 'ATTRIBUTION';
export type ColumnSide = 'ACCOUNT' | 'BENCHMARK';
export type Visibility = 'PRIVATE' | 'ALL' | 'GROUP';

/** A fixed date (yyyy-MM-dd) or one relative to the day the report runs */
export interface DateRule {
  rule: string;
  date?: string;
  count?: number;
}

export interface ReportCriteria {
  accountId?: number;
  benchmarkId?: number;
  profileId?: number;
  period?: string;
  filterSecurities?: boolean;
  filterCategories?: boolean;
  startDate?: DateRule;
  endDate?: DateRule;
  // Read only, from the API
  accountName?: string;
  benchmarkName?: string;
  profileName?: string;
  resolvedStartDate?: string;
  resolvedEndDate?: string;
}

/** A column: a field of the portfolio's or the benchmark's values */
export interface ReportColumn {
  field: string;
  side: ColumnSide;
  label?: string;
  group?: string;
}

export interface ReportLayout {
  columns: ReportColumn[];
  /** Summary only */
  periods?: string[];
  hideCategories?: boolean;
  hideSecurities?: boolean;
  percentDecimals?: number;
  sortColumn?: string;
  sortDirection?: 'asc' | 'desc';
  columnWidths?: Record<string, number>;
}

export interface ReportDefinition {
  reportId?: number;
  name: string;
  description?: string;
  reportType: ReportType;
  visibility: Visibility;
  aclGroupId?: number;
  criteria: ReportCriteria;
  layout: ReportLayout;
  version?: number;
  // Read only
  aclGroupName?: string;
  ownerName?: string;
  mine?: boolean;
  /** May change and delete it: their own, or a shared one with EDIT_SHARED_REPORTS */
  editable?: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

/** A field the column chooser offers */
export interface ReportField {
  name: string;
  type: string;
  percent: boolean;
}

/** What a screen has now, to save as a view */
export interface ReportViewState {
  criteria: ReportCriteria;
  layout: ReportLayout;
}

/** The labels the screens have always used; any other field is named from its name (fieldLabel) */
export const FIELD_LABELS: Record<string, string> = {
  CompositeBeginMV: 'BMV',
  CompositeEndMV: 'EMV',
  CompositeBODInflow: 'BOD Inflow',
  CompositeBODOutflow: 'BOD Outflow',
  CompositeEODInflow: 'EOD Inflow',
  CompositeEODOutflow: 'EOD Outflow',
  CompositeIncomeReceived: 'Income Received',
  CompositeIncomeCashIn: 'Income to Cash',
  CompositeFeesPaid: 'Fees Paid',
  CompositeBeginWeight: 'Weight',
  CompositeBaseAdjustedMarketValue: 'Adjusted MV',
  BaseTotalRor: 'Return',
  NetOfFeeTotalRor: 'Net of Fee Return',
  CompositeBaseContribution: 'Contribution',
  CompositeLocalTotalRor: 'Local Return',
  CompositeLocalContribution: 'Local Contribution',
  CurrencyTotalRor: 'Currency Return',
  CurrencyContribution: 'Currency Contribution',
  CompositeIncomeTotalRor: 'Income Return',
  CompositeIncomeContribution: 'Income Contribution',
  PrincipalTotalRor: 'Principal Return',
  PrincipalContribution: 'Principal Contribution',
  ActiveWeight: 'Active Weight',
  ExcessReturn: 'Excess Return',
  AllocationEffect: 'Allocation',
  SelectionEffect: 'Selection',
  InteractionEffect: 'Interaction',
  CurrencyEffect: 'Currency Effect',
  TotalEffect: 'Total Effect',
  CurrencyAllocation: 'Currency Allocation',
  CurrencySelection: 'Currency Selection',
  CurrencyTiming: 'Currency Timing'
};

/** "Return" for BaseTotalRor; a field without a label gets its name in words: CompositeFooBar → "Foo Bar" */
export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.replace(/^Composite/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');
}

/** The header a column shows: its own label, else its field's */
export function columnLabel(column: ReportColumn): string {
  return column.label || fieldLabel(column.field);
}

/** The column id in the tables: account-BaseTotalRor, benchmark-CompositeEndMV */
export function columnId(column: { field: string; side: ColumnSide }): string {
  return (column.side === 'BENCHMARK' ? 'benchmark-' : 'account-') + column.field;
}

export const SIDE_LABELS: Record<ColumnSide, string> = {ACCOUNT: 'Portfolio', BENCHMARK: 'Benchmark'};

/** End date rules, as the Save dialog offers them (FIXED = the date entered) */
export const END_RULES: { rule: string; label: string }[] = [
  {rule: 'FIXED', label: 'The date entered'},
  {rule: 'LAST_BUSINESS_DAY', label: 'Last business day'},
  {rule: 'LAST_MONTH_END', label: 'Last month end'},
  {rule: 'LAST_QUARTER_END', label: 'Last quarter end'},
  {rule: 'LAST_YEAR_END', label: 'Last year end'}
];

/** Start date rules, counted from the end date */
export const START_RULES: { rule: string; label: string; count?: boolean }[] = [
  {rule: 'FIXED', label: 'The date entered'},
  {rule: 'START_OF_MONTH', label: 'Start of the month'},
  {rule: 'START_OF_QUARTER', label: 'Start of the quarter'},
  {rule: 'START_OF_YEAR', label: 'Start of the year'},
  {rule: 'MONTHS_BACK', label: 'Months back', count: true},
  {rule: 'YEARS_BACK', label: 'Years back', count: true}
];

/** A yyyy-MM-dd date as local midnight, like the datepicker's */
export function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** A datepicker date as yyyy-MM-dd, in local time */
export function isoDay(date: Date | null | undefined): string | undefined {
  if (!date) {
    return undefined;
  }
  const d = new Date(date);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A picker's value for an id and a name from the API */
export function pickerValue(id: number | undefined, name: string | undefined): { id: number; displayValue: string } | null {
  return id == null ? null : {id, displayValue: name ?? String(id)};
}

/** The columns in the order given, with the ones of the side asked for */
export function columnsOfSide(columns: ReportColumn[], side: ColumnSide): ReportColumn[] {
  return columns.filter(c => c.side === side);
}

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {SUMMARY: 'Summary', HISTORY: 'History', ATTRIBUTION: 'Attribution'};

export const PERIOD_LABELS: Record<string, string> = {D: 'Daily', M: 'Monthly', Q: 'Quarterly', Y: 'Yearly', C: 'Cumulative'};

/** Summary's periods, in the screen's order */
export const SUMMARY_PERIODS: { key: string; label: string }[] = [
  {key: '1D', label: '1 Day'},
  {key: 'MTD', label: 'Month to Date'},
  {key: '1M', label: '1 Month'},
  {key: '1MP', label: 'Prior Month'},
  {key: 'QTD', label: 'Quarter to Date'},
  {key: '3M', label: '3 Months'},
  {key: 'YTD', label: 'Year to Date'},
  {key: 'ITD', label: 'Inception to Date'}
];

/** A date rule in words: "Last month end", "12 months back", "2026-11-30" */
export function describeRule(rule: DateRule | undefined | null): string {
  if (!rule) {
    return '';
  }
  if (rule.rule === 'FIXED') {
    return rule.date ?? '';
  }
  if (rule.rule === 'MONTHS_BACK' || rule.rule === 'YEARS_BACK') {
    const unit = rule.rule === 'MONTHS_BACK' ? 'month' : 'year';
    return `${rule.count} ${unit}${rule.count === 1 ? '' : 's'} back`;
  }
  return [...END_RULES, ...START_RULES].find(r => r.rule === rule.rule)?.label ?? rule.rule;
}

/** A report's dates in words: "Start of the year to Last month end"; Summary only "As of …" */
export function describeDates(definition: Pick<ReportDefinition, 'reportType' | 'criteria'>): string {
  const c = definition.criteria ?? {};
  const end = describeRule(c.endDate);
  if (definition.reportType === 'SUMMARY') {
    return end ? `As of ${end.toLowerCase()}` : 'Chosen at run time';
  }
  const start = describeRule(c.startDate);
  if (!start && !end) {
    return 'Chosen at run time';
  }
  return `${start || 'Chosen at run time'} to ${end ? end.toLowerCase() : 'chosen at run time'}`;
}

/** Which reports a Reports list shows */
export type ReportScope = 'mine' | 'shared' | 'allShared';

/** What a run changes: the account, benchmark and dates in place of the report's own; a preview also sends the report */
export interface ReportRunRequest {
  definition?: ReportDefinition;
  accountId?: number;
  benchmarkId?: number;
  startDate?: string;
  endDate?: string;
}

/** A row of a run's response: the export's, with only the layout's fields */
export interface ReportRunRow {
  name: string;
  id: number;
  parentId: number;
  securityId?: number;
  startDate?: string;
  endDate?: string;
  /** History: field → value; Summary: period → field → value */
  accountValues: Record<string, any>;
  benchmarkValues: Record<string, any>;
}

/** A report run: the criteria it ran with (names and dates filled in) and the export's response */
export interface ReportRun {
  reportId?: number;
  name?: string;
  reportType: ReportType;
  criteria: ReportCriteria;
  layout: ReportLayout;
  /** History and Attribution: rows by period end date */
  history?: { exportRows: Record<string, ReportRunRow[]>; warnings?: string[] };
  summary?: { exportRows: ReportRunRow[]; warnings?: string[] };
}
