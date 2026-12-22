/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Input, OnChanges} from '@angular/core';
import {AMOUNT_DIGITS, fixedDigits} from '../../../../common/decimals-control/decimals-control.component';
import {
  columnLabel,
  PERIOD_LABELS,
  ReportColumn,
  ReportField,
  ReportRun,
  ReportRunRow,
  SIDE_LABELS,
  SUMMARY_PERIODS
} from '../../../pma/data/report-views/report-view';

/** The most rows a preview shows: enough to judge the layout, few enough to draw at once */
export const PREVIEW_ROWS = 200;

export interface PreviewRow {
  row: ReportRunRow;
  depth: number;
}

export interface PreviewColumn {
  column: ReportColumn;
  /** Summary: the period it shows */
  period?: string;
  label: string;
}

/**
 * A report run drawn as a plain table: the rows in the profile's order, indented by level, and the layout's columns
 * (Summary: each column in each period, under the period's name). History and Attribution show one period end at a
 * time, the latest first. At most PREVIEW_ROWS rows; the report's screen shows them all.
 */
@Component({
  selector: 'app-report-preview',
  templateUrl: './report-preview.component.html',
  styleUrls: ['./report-preview.component.css'],
  standalone: false
})
export class ReportPreviewComponent implements OnChanges {

  @Input({required: true}) run!: ReportRun;
  @Input() fields: ReportField[] = [];

  /** History and Attribution: the response's period keys, latest first, and the one shown */
  periodEnds: string[] = [];
  periodEnd = '';
  rows: PreviewRow[] = [];
  totalRows = 0;
  columns: PreviewColumn[] = [];
  /** Summary: the periods over the columns */
  periodGroups: { label: string; span: number }[] = [];
  warnings: string[] = [];

  ngOnChanges(): void {
    const run = this.run;
    const layoutColumns = run.layout?.columns ?? [];
    if (run.summary) {
      const periods = run.layout?.periods?.length ? run.layout.periods : SUMMARY_PERIODS.map(p => p.key);
      this.columns = ([] as PreviewColumn[]).concat(...periods.map(period => layoutColumns.map(column => ({column, period, label: this.headerOf(column)}))));
      this.periodGroups = periods.map(p => ({label: SUMMARY_PERIODS.find(s => s.key === p)?.label ?? p, span: layoutColumns.length}));
      this.periodEnds = [];
      this.warnings = run.summary.warnings ?? [];
      this.showRows(run.summary.exportRows ?? []);
    } else {
      this.columns = layoutColumns.map(column => ({column, label: this.headerOf(column)}));
      this.periodGroups = [];
      const byEnd = run.history?.exportRows ?? {};
      // Keys are e.g. Q_2026-10-01_2026-11-30: by end date, latest first
      this.periodEnds = Object.keys(byEnd).sort((a, b) => this.endOf(b, byEnd).localeCompare(this.endOf(a, byEnd)));
      this.periodEnd = this.periodEnds[0] ?? '';
      this.warnings = run.history?.warnings ?? [];
      this.showRows(byEnd[this.periodEnd] ?? []);
    }
  }

  get summaryLine(): string {
    const c = this.run.criteria ?? {};
    const parts = [c.accountName ?? (c.accountId != null ? `Account ${c.accountId}` : '')];
    if (c.benchmarkId != null) {
      parts.push(`against ${c.benchmarkName ?? 'account ' + c.benchmarkId}`);
    }
    if (c.profileName) {
      parts.push(`by ${c.profileName}`);
    }
    const dates = this.run.reportType === 'SUMMARY' ? `as of ${c.resolvedEndDate}` : `${c.resolvedStartDate} to ${c.resolvedEndDate}`;
    const period = this.run.reportType === 'SUMMARY' ? '' : `, ${(PERIOD_LABELS[c.period ?? ''] ?? '').toLowerCase()}`;
    return `${parts.filter(p => p).join(' ')}, ${dates}${period}`;
  }

  get rowNote(): string {
    return this.totalRows > this.rows.length ? `First ${this.rows.length} of ${this.totalRows} rows` : `${this.totalRows} rows`;
  }

  /** A period's dates from its rows ("2026-10-01 to 2026-11-30"), not its key ("Q_2026-10-01_2026-11-30") */
  periodLabel(key: string): string {
    const first = this.run.history?.exportRows?.[key]?.[0];
    if (!first?.endDate) {
      return key;
    }
    return first.startDate && first.startDate !== first.endDate ? `${first.startDate} to ${first.endDate}` : first.endDate;
  }

  pickPeriod(end: string): void {
    this.periodEnd = end;
    this.showRows(this.run.history?.exportRows?.[end] ?? []);
  }

  private endOf(key: string, byEnd: Record<string, ReportRunRow[]>): string {
    return byEnd[key]?.[0]?.endDate ?? key;
  }

  value(row: ReportRunRow, column: PreviewColumn): unknown {
    const side = column.column.side === 'BENCHMARK' ? row.benchmarkValues : row.accountValues;
    const values = column.period ? side?.[column.period] : side;
    return values?.[column.column.field];
  }

  digits(column: PreviewColumn): string {
    return this.isPercent(column.column.field) ? fixedDigits(this.run.layout?.percentDecimals ?? 4) : AMOUNT_DIGITS;
  }

  isNegative(value: unknown): boolean {
    return typeof value === 'number' && value < 0;
  }

  private isPercent(field: string): boolean {
    return this.fields.find(f => f.name === field)?.percent ?? false;
  }

  private headerOf(column: ReportColumn): string {
    const label = columnLabel(column);
    const unit = this.isPercent(column.field) ? ' (%)' : '';
    return column.side === 'BENCHMARK' && !column.label ? `${SIDE_LABELS.BENCHMARK} ${label}${unit}` : label + unit;
  }

  /** The rows in tree order (a parent before its children), each with its depth */
  private showRows(rows: ReportRunRow[]): void {
    const ids = new Set(rows.map(r => r.id));
    const children = new Map<number, ReportRunRow[]>();
    const roots: ReportRunRow[] = [];
    for (const row of rows) {
      if (ids.has(row.parentId) && row.parentId !== row.id) {
        const list = children.get(row.parentId) ?? [];
        list.push(row);
        children.set(row.parentId, list);
      } else {
        roots.push(row);
      }
    }
    const ordered: PreviewRow[] = [];
    const walk = (row: ReportRunRow, depth: number) => {
      ordered.push({row, depth});
      (children.get(row.id) ?? []).forEach(child => walk(child, depth + 1));
    };
    roots.forEach(root => walk(root, 0));
    this.totalRows = ordered.length;
    this.rows = ordered.slice(0, PREVIEW_ROWS);
  }
}
