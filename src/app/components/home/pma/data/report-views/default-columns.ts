/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ColumnSide, ReportColumn, ReportType} from './report-view';

/*
 * The built-in Default view of each report screen: its column set from before saved views. Here rather than in the
 * screens so the Reports screen's builder can start a new report from them without loading the screens' code.
 */

/** The Default view: the total return of the portfolio and, when retrieved with one, the benchmark */
export const DEFAULT_SUMMARY_COLUMNS: ReportColumn[] = [
  {field: 'BaseTotalRor', side: 'ACCOUNT'},
  {field: 'BaseTotalRor', side: 'BENCHMARK'}
];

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

const column = (field: string, side: ColumnSide, label: string, group: string, oldKey: string) => ({field, side, label, group, oldKey});

/** The built-in Default view's columns, with the column keys used before views (for saved widths) */
export const DEFAULT_ATTRIBUTION_COLUMN_KEYS = [
  // Begin weights as stored; Active is their difference for a single day and the period's average otherwise
  column('CompositeBeginWeight', 'ACCOUNT', 'Portfolio', 'Weight', 'accountWeight'),
  column('CompositeBeginWeight', 'BENCHMARK', 'Benchmark', 'Weight', 'benchmarkWeight'),
  column('ActiveWeight', 'ACCOUNT', 'Active', 'Weight', 'activeWeight'),
  column('BaseTotalRor', 'ACCOUNT', 'Portfolio', 'Return', 'accountReturn'),
  column('BaseTotalRor', 'BENCHMARK', 'Benchmark', 'Return', 'benchmarkReturn'),
  column('ExcessReturn', 'ACCOUNT', 'Excess', 'Return', 'excessReturn'),
  column('AllocationEffect', 'ACCOUNT', 'Allocation', 'Attribution', 'allocation'),
  column('SelectionEffect', 'ACCOUNT', 'Selection', 'Attribution', 'selection'),
  column('InteractionEffect', 'ACCOUNT', 'Interaction', 'Attribution', 'interaction'),
  // Allocation, selection and interaction are on local returns; the currency effect is the rest of the excess return
  column('CurrencyEffect', 'ACCOUNT', 'Currency', 'Attribution', 'currencyEffect'),
  column('TotalEffect', 'ACCOUNT', 'Total', 'Attribution', 'totalEffect'),
  // The currency effect split: at the period's begin weights, and timing for changes in exposure during it
  column('CurrencyAllocation', 'ACCOUNT', 'Allocation', 'Currency', 'currencyAllocation'),
  column('CurrencySelection', 'ACCOUNT', 'Selection', 'Currency', 'currencySelection'),
  column('CurrencyTiming', 'ACCOUNT', 'Timing', 'Currency', 'currencyTiming')
];

export const DEFAULT_ATTRIBUTION_COLUMNS: ReportColumn[] = DEFAULT_ATTRIBUTION_COLUMN_KEYS.map(({field, side, label, group}) => ({field, side, label, group}));

/** The Default view's columns of a report type */
export function defaultColumns(reportType: ReportType): ReportColumn[] {
  const columns = reportType === 'SUMMARY' ? DEFAULT_SUMMARY_COLUMNS
    : reportType === 'HISTORY' ? DEFAULT_HISTORY_COLUMNS : DEFAULT_ATTRIBUTION_COLUMNS;
  return columns.map(c => ({...c}));
}
