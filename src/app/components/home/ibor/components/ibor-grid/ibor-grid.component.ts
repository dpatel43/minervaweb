/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {PageEvent} from '@angular/material/paginator';
import {Sort} from '@angular/material/sort';
import {lastValueFrom, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {AMOUNT_DIGITS} from '../../../../common/decimals-control/decimals-control.component';
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, TableExport
} from '../../../../common/table-export/table-export';
import {Page} from '../../../../../models/page';
import {
  IborKind, IborPageRequest, IborPositionRow, IborSearch, IborSelection, IborTotal, IborTransactionRow,
  selectionAccountLabel, selectionDatesLabel
} from '../../data/ibor';
import {IborService} from '../../services/ibor.service';

export type IborRow = IborPositionRow | IborTransactionRow;

export interface IborColumn {
  key: string;
  label: string;
  /** date: yyyy-MM-dd shown as MM/dd/yyyy; a DecimalPipe digits string makes it a number column */
  kind: 'text' | 'date' | 'number';
  digits?: string;
  /** Sorted by the API: the key is one of the native query's column aliases */
  sortable: boolean;
  width: number;
  /** Shown only when no account is picked, so rows from different accounts can be told apart */
  allAccountsOnly?: boolean;
}

const QUANTITY_DIGITS = '.4-4';

export const IBOR_COLUMNS: Record<IborKind, IborColumn[]> = {
  positions: [
    {key: 'accountName', label: 'Account', kind: 'text', sortable: true, width: 160, allAccountsOnly: true},
    {key: 'tradeDate', label: 'Trade date', kind: 'date', sortable: true, width: 100},
    {key: 'securityId', label: 'Security ID', kind: 'text', sortable: true, width: 90},
    {key: 'securityName', label: 'Security', kind: 'text', sortable: true, width: 220},
    {key: 'ticker', label: 'Ticker', kind: 'text', sortable: true, width: 70},
    {key: 'longShortCode', label: 'L/S', kind: 'text', sortable: true, width: 50},
    {key: 'quantity', label: 'Quantity', kind: 'number', digits: QUANTITY_DIGITS, sortable: true, width: 120},
    {key: 'marketValue', label: 'Market value', kind: 'number', digits: AMOUNT_DIGITS, sortable: true, width: 150},
    {key: 'accruedIncome', label: 'Accrued income', kind: 'number', digits: AMOUNT_DIGITS, sortable: true, width: 130},
    {key: 'exposure', label: 'Exposure', kind: 'number', digits: AMOUNT_DIGITS, sortable: true, width: 150}
  ],
  transactions: [
    {key: 'accountName', label: 'Account', kind: 'text', sortable: true, width: 160, allAccountsOnly: true},
    {key: 'tradeDate', label: 'Trade date', kind: 'date', sortable: true, width: 100},
    {key: 'securityId', label: 'Security ID', kind: 'text', sortable: true, width: 90},
    {key: 'securityName', label: 'Security', kind: 'text', sortable: true, width: 220},
    {key: 'ticker', label: 'Ticker', kind: 'text', sortable: true, width: 70},
    {key: 'transactionTypeCode', label: 'Type', kind: 'text', sortable: true, width: 70},
    {key: 'longShortCode', label: 'L/S', kind: 'text', sortable: true, width: 50},
    {key: 'quantity', label: 'Quantity', kind: 'number', digits: QUANTITY_DIGITS, sortable: true, width: 120},
    {key: 'amount', label: 'Amount', kind: 'number', digits: AMOUNT_DIGITS, sortable: true, width: 150},
    {key: 'externalId', label: 'External ID', kind: 'text', sortable: true, width: 260}
  ]
};

/** Export of every matching row stops here; the API pages at most this many per call */
export const EXPORT_ROW_LIMIT = 20000;
const EXPORT_PAGE_SIZE = 1000;

/**
 * One tab of the IBOR Workspace: a server-paged, server-sorted table of positions or transactions
 * for the filter bar's account and dates. It loads only while its tab is active, so a Retrieve
 * doesn't query the hidden tab until the user opens it.
 */
@Component({
  selector: 'app-ibor-grid',
  templateUrl: './ibor-grid.component.html',
  styleUrl: './ibor-grid.component.css',
  standalone: false
})
export class IborGridComponent implements OnChanges, OnDestroy {
  @Input({required: true}) kind!: IborKind;
  @Input() selection: IborSelection | null = null;
  @Input() active = false;

  readonly pageSizeOptions = [50, 100, 250, 500, 1000];

  rows: IborRow[] = [];
  totalRows = 0;
  totals: IborTotal[] = [];
  pageIndex = 0;
  pageSize = 100;
  sort: Sort = {active: '', direction: ''};
  /** Text in the box; applied on Enter or after the user stops typing */
  securityText = '';
  appliedSecurityText = '';
  loading = false;
  loaded = false;
  exporting = false;
  exportError = '';

  /** The selection the table needs to (re)load for when its tab is shown */
  private stale = false;
  /** Totals cover every matching row, so they reload only when the search changes, not the page or sort */
  private totalsStale = false;
  private request?: Subscription;
  private totalsRequest?: Subscription;
  private typingTimer?: ReturnType<typeof setTimeout>;

  constructor(private iborService: IborService, @Inject(LOCALE_ID) private locale: string) {
  }

  get columns(): IborColumn[] {
    const allAccounts = !this.selection?.accountId;
    return IBOR_COLUMNS[this.kind].filter(c => allAccounts || !c.allAccountsOnly);
  }

  get accountLabel(): string {
    return this.selection ? selectionAccountLabel(this.selection) : '';
  }

  /** The dates as the user reads them (MM/dd/yyyy) */
  get datesLabel(): string {
    return this.selection ? selectionDatesLabel(this.selection, date => this.displayDate(date)) : '';
  }

  /** e.g. No positions for Growth Equity, from 11/01/2026, matching "micro". */
  get emptyNote(): string {
    if (!this.selection) {
      return '';
    }
    const parts = [
      `No ${this.title.toLowerCase()} for ${this.selection.accountId ? this.accountLabel : 'any account'}`,
      this.datesLabel.charAt(0).toLowerCase() + this.datesLabel.slice(1)
    ];
    if (this.appliedSecurityText) {
      parts.push(`matching "${this.appliedSecurityText}"`);
    }
    return parts.join(', ') + '.';
  }

  private displayDate(date: string): string {
    const [y, m, d] = date.split('-').map(Number);
    return formatDate(new Date(y, m - 1, d), 'MM/dd/yyyy', this.locale);
  }

  get displayedColumns(): string[] {
    return this.columns.map(c => c.key);
  }

  get totalWidth(): number {
    return this.columns.reduce((sum, c) => sum + c.width, 0);
  }

  get title(): string {
    return this.kind === 'positions' ? 'Positions' : 'Transactions';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selection']) {
      this.pageIndex = 0;
      // Opened for a security from another screen: show it in the filter box and apply it
      if (this.selection?.securityText !== undefined) {
        clearTimeout(this.typingTimer);
        this.securityText = this.appliedSecurityText = this.selection.securityText;
      }
      this.stale = !!this.selection;
      this.totalsStale = this.stale;
      if (!this.selection) {
        this.clear();
      }
    }
    if (this.active && this.stale) {
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.totalsRequest?.unsubscribe();
    clearTimeout(this.typingTimer);
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  onSort(sort: Sort): void {
    this.sort = sort;
    this.pageIndex = 0;
    this.load();
  }

  onSecurityTextChange(text: string): void {
    this.securityText = text;
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => this.applySecurityText(), 400);
  }

  applySecurityText(): void {
    clearTimeout(this.typingTimer);
    const text = this.securityText.trim();
    if (text === this.appliedSecurityText) {
      return;
    }
    this.appliedSecurityText = text;
    this.totalsStale = true;
    this.pageIndex = 0;
    this.load();
  }

  clearSecurityText(): void {
    this.securityText = '';
    this.applySecurityText();
  }

  /** The filter bar's account and dates plus the security filter */
  search(): IborSearch {
    const selection = this.selection!;
    return {
      accountId: selection.accountId,
      startDate: selection.startDate,
      endDate: selection.endDate,
      securityText: this.appliedSecurityText || undefined
    };
  }

  /** One page in the current sort */
  pageRequest(page = this.pageIndex, size = this.pageSize): IborPageRequest {
    return {page, size, sort: this.sort.direction ? this.sort.active : '', direction: this.sort.direction};
  }

  load(): void {
    if (!this.selection) {
      return;
    }
    this.stale = false;
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.iborService.find(this.kind, this.search(), this.pageRequest())
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (page: Page<IborRow>) => {
          this.rows = page.content ?? [];
          this.totalRows = page.totalElements ?? 0;
          this.loaded = true;
        },
        // the page alert shows the API's message; keep what was on screen
        error: () => undefined
      });
    if (this.kind === 'transactions' && this.totalsStale) {
      this.loadTotals();
    }
  }

  private loadTotals(): void {
    this.totalsStale = false;
    this.totalsRequest?.unsubscribe();
    this.totals = [];
    this.totalsRequest = this.iborService.findTransactionTotals(this.search()).subscribe({
      next: totals => this.totals = totals ?? [],
      error: () => undefined
    });
  }

  value(row: IborRow, key: string): unknown {
    return (row as unknown as Record<string, unknown>)[key];
  }

  /** A yyyy-MM-dd value for the date pipe (which reads a date-only string as a local date) */
  dateValue(row: IborRow, key: string): string | null {
    const value = this.value(row, key);
    return typeof value === 'string' ? value : null;
  }

  isNegative(row: IborRow, column: IborColumn): boolean {
    const value = this.value(row, column.key);
    return column.kind === 'number' && typeof value === 'number' && value < 0;
  }

  get exportViewNote(): string {
    return `This page, ${this.rows.length} rows`;
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 rows';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} rows`;
  }

  async onExport(request: ExportRequest): Promise<void> {
    if (!this.selection || this.exporting) {
      return;
    }
    this.exporting = true;
    this.exportError = '';
    try {
      const all = request.scope === 'all';
      const rows = all ? await this.fetchAll() : this.rows;
      const table = this.buildExport(rows, all);
      const name = exportFileName(
        [table.title, selectionAccountLabel(this.selection), selectionDatesLabel(this.selection),
          this.appliedSecurityText ? 'filtered' : ''],
        request.format);
      downloadBlob(await buildExportFile(table, request.format), name);
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  /** Every matching row in the current sort, up to EXPORT_ROW_LIMIT */
  private async fetchAll(): Promise<IborRow[]> {
    const rows: IborRow[] = [];
    for (let page = 0; rows.length < EXPORT_ROW_LIMIT; page++) {
      const result = await lastValueFrom(this.iborService.find(this.kind, this.search(), this.pageRequest(page, EXPORT_PAGE_SIZE)));
      rows.push(...(result.content ?? []));
      if (!result.content?.length || rows.length >= result.totalElements) {
        break;
      }
    }
    return rows.slice(0, EXPORT_ROW_LIMIT);
  }

  buildExport(rows: IborRow[], all: boolean): TableExport {
    const columns: ExportColumn[] = this.columns.map(c => ({
      key: c.key, header: c.label, digits: c.kind === 'number' ? c.digits : undefined, widthPx: c.width
    }));
    const selection = this.selection!;
    const details: [string, string][] = [
      ['Account', selectionAccountLabel(selection)],
      ['Dates', selectionDatesLabel(selection)]
    ];
    if (this.appliedSecurityText) {
      details.push(['Security', `contains "${this.appliedSecurityText}"`]);
    }
    const capped = all && this.totalRows > EXPORT_ROW_LIMIT;
    details.push(['Rows', all
      ? `All data, ${rows.length} of ${this.totalRows} rows${capped ? ` (export limit ${EXPORT_ROW_LIMIT})` : ''}`
      : `This page, ${this.pageRangeNote}`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {
      title: this.title,
      details,
      columns,
      rows: rows.map(row => ({level: 0, values: exportValues(columns, key => this.value(row, key))}))
    };
  }

  private clear(): void {
    this.request?.unsubscribe();
    this.totalsRequest?.unsubscribe();
    this.rows = [];
    this.totalRows = 0;
    this.totals = [];
    this.loaded = false;
  }
}
