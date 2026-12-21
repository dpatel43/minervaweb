/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, LOCALE_ID, OnDestroy, OnInit, Output} from '@angular/core';
import {formatDate} from '@angular/common';
import {FormBuilder, FormGroup, UntypedFormControl} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Sort} from '@angular/material/sort';
import {lastValueFrom, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormCheck, FormValidators} from '../../common/form-validation/form-validation';
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, TableExport
} from '../../../common/table-export/table-export';
import {Page} from '../../../../models/page';
import {
  ASSET_CODE_GROUP, AccountOption, BLEND_SUB_TYPE, AccountPageRequest, AccountRow, AccountSearch, AccountStatus, REGION_CODE_GROUP,
  STYLE_CODE_GROUP
} from '../data/account';
import {AccountService} from '../services/account.service';

export interface AccountColumn {
  key: keyof AccountRow;
  label: string;
  kind: 'id' | 'text' | 'type' | 'status' | 'date' | 'datetime';
  width: number;
}

/** Every column is sortable by the API: its key is one of the native query's column aliases */
export const ACCOUNT_COLUMNS: AccountColumn[] = [
  {key: 'accountId', label: 'ID', kind: 'id', width: 80},
  {key: 'accountCode', label: 'Code', kind: 'text', width: 130},
  {key: 'accountName', label: 'Name', kind: 'text', width: 240},
  {key: 'accountTypeName', label: 'Type', kind: 'type', width: 130},
  {key: 'styleName', label: 'Style', kind: 'text', width: 90},
  {key: 'assetName', label: 'Asset type', kind: 'text', width: 100},
  {key: 'regionName', label: 'Region', kind: 'text', width: 110},
  {key: 'returnTypeName', label: 'Return type', kind: 'text', width: 110},
  {key: 'calculationMethod', label: 'Calc method', kind: 'text', width: 100},
  {key: 'currencyName', label: 'Currency', kind: 'text', width: 100},
  {key: 'active', label: 'Status', kind: 'status', width: 80},
  {key: 'perfInceptionDate', label: 'Perf inception', kind: 'date', width: 110},
  {key: 'lastModifiedDate', label: 'Last modified', kind: 'datetime', width: 130}
];

export const STATUS_OPTIONS: { id: AccountStatus, name: string }[] = [
  {id: 'active', name: 'Active'},
  {id: 'inactive', name: 'Inactive'},
  {id: 'all', name: 'All'}
];

/** Export of every matching row stops here; the API pages at most EXPORT_PAGE_SIZE per call */
export const EXPORT_ROW_LIMIT = 20000;
const EXPORT_PAGE_SIZE = 1000;

/**
 * The Account screen's list: search accounts by code or name and their attributes, in a server-paged,
 * server-sorted table. Active accounts are listed as soon as the page opens. A row opens the account, and
 * New account starts one; the parent screen shows the detail.
 */
@Component({
  selector: 'app-account-list',
  templateUrl: './account-list.component.html',
  styleUrls: ['./account-list.component.css'],
  standalone: false
})
export class AccountListComponent implements OnInit, OnDestroy {
  /** The account id of the row the user picked */
  @Output() open = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();

  readonly columns = ACCOUNT_COLUMNS;
  readonly displayedColumns = ACCOUNT_COLUMNS.map(c => c.key);
  readonly totalWidth = ACCOUNT_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly statusOptions = STATUS_OPTIONS;
  readonly pageSizeOptions = [50, 100, 250, 500];
  readonly form: FormGroup;
  readonly check: FormCheck;

  accountTypes: AccountOption[] = [];
  styles: AccountOption[] = [];
  assets: AccountOption[] = [];
  regions: AccountOption[] = [];

  /** The search the table shows; the form may have been edited since */
  search: AccountSearch = {status: 'active'};
  /** The picked currency's name, for the filter notes */
  searchCurrencyName?: string;
  rows: AccountRow[] = [];
  totalRows = 0;
  pageIndex = 0;
  pageSize = 100;
  sort: Sort = {active: '', direction: ''};
  loading = false;
  loaded = false;
  exporting = false;
  exportError = '';

  private request?: Subscription;
  private readonly lookups = new Subscription();

  constructor(formBuilder: FormBuilder, private accountService: AccountService, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      accountTypeId: new UntypedFormControl(''),
      styleId: new UntypedFormControl(''),
      assetId: new UntypedFormControl(''),
      regionId: new UntypedFormControl(''),
      currency: new UntypedFormControl(null, [FormValidators.picked]),
      status: new UntypedFormControl('active')
    });
    this.check = new FormCheck(this.form);
  }

  ngOnInit(): void {
    this.lookups.add(this.accountService.findAccountTypes().subscribe({next: o => this.accountTypes = o, error: () => undefined}));
    this.lookups.add(this.accountService.findCodes(STYLE_CODE_GROUP).subscribe({next: o => this.styles = o, error: () => undefined}));
    this.lookups.add(this.accountService.findCodes(ASSET_CODE_GROUP).subscribe({next: o => this.assets = o, error: () => undefined}));
    this.lookups.add(this.accountService.findCodes(REGION_CODE_GROUP).subscribe({next: o => this.regions = o, error: () => undefined}));
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.lookups.unsubscribe();
  }

  onSubmit(): void {
    if (!this.check.submit()) {
      return;
    }
    this.search = this.searchFromForm();
    this.searchCurrencyName = this.form.value.currency?.displayValue;
    this.pageIndex = 0;
    this.load();
  }

  /** Back to every active account */
  onReset(): void {
    this.form.reset({text: '', accountTypeId: '', styleId: '', assetId: '', regionId: '', currency: null, status: 'active'});
    this.onSubmit();
  }

  searchFromForm(): AccountSearch {
    const {text, accountTypeId, styleId, assetId, regionId, currency, status} = this.form.value;
    return {
      text: text?.trim() || undefined,
      accountTypeId: accountTypeId || undefined,
      styleId: styleId || undefined,
      assetId: assetId || undefined,
      regionId: regionId || undefined,
      currencyId: currency?.id ?? undefined,
      status: status || 'all'
    };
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

  /** One page in the current sort */
  pageRequest(page = this.pageIndex, size = this.pageSize): AccountPageRequest {
    return {page, size, sort: this.sort.direction ? this.sort.active : '', direction: this.sort.direction};
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.accountService.findAccounts(this.search, this.pageRequest())
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (page: Page<AccountRow>) => {
          this.rows = page.content ?? [];
          this.totalRows = page.totalElements ?? 0;
          this.loaded = true;
        },
        // the page alert shows the API's message; keep what was on screen
        error: () => undefined
      });
  }

  get hasFilters(): boolean {
    return this.filterNotes.length > 0;
  }

  /** e.g. ['Code or name contains "growth"', 'Type Index'], for the empty note and the export */
  get filterNotes(): string[] {
    const s = this.search;
    const notes: string[] = [];
    if (s.text) {
      notes.push(`Code or name contains "${s.text}"`);
    }
    const named = (label: string, id: string | undefined, options: AccountOption[]) => {
      if (id) {
        notes.push(`${label} ${options.find(o => o.id === id)?.name ?? id}`);
      }
    };
    named('Type', s.accountTypeId, this.accountTypes);
    named('Style', s.styleId, this.styles);
    named('Asset type', s.assetId, this.assets);
    named('Region', s.regionId, this.regions);
    if (s.currencyId != null) {
      notes.push(`Currency ${this.searchCurrencyName ?? s.currencyId}`);
    }
    if (s.status && s.status !== 'all') {
      notes.push(s.status === 'active' ? 'Active only' : 'Inactive only');
    }
    return notes;
  }

  get emptyNote(): string {
    return this.hasFilters ? `No accounts match: ${this.filterNotes.join(', ')}.` : 'No accounts yet.';
  }

  value(row: AccountRow, key: keyof AccountRow): unknown {
    return row[key];
  }

  /** A short tag for the sub-type, to fit beside the type: "Blend" for a blended benchmark */
  subTypeLabel(row: AccountRow): string {
    return row.subTypeCode === BLEND_SUB_TYPE ? 'Blend' : (row.subTypeName ?? row.subTypeCode ?? '');
  }

  statusLabel(row: AccountRow): string {
    return row.active ? 'Active' : 'Inactive';
  }

  get exportViewNote(): string {
    return `This page, ${this.rows.length} rows`;
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 accounts';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} accounts`;
  }

  async onExport(request: ExportRequest): Promise<void> {
    if (this.exporting) {
      return;
    }
    this.exporting = true;
    this.exportError = '';
    try {
      const all = request.scope === 'all';
      const rows = all ? await this.fetchAll() : this.rows;
      downloadBlob(await buildExportFile(this.buildExport(rows, all), request.format),
        exportFileName(['Accounts', this.hasFilters ? 'filtered' : ''], request.format));
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  /** Every matching row in the current sort, up to EXPORT_ROW_LIMIT */
  private async fetchAll(): Promise<AccountRow[]> {
    const rows: AccountRow[] = [];
    for (let page = 0; rows.length < EXPORT_ROW_LIMIT; page++) {
      const result = await lastValueFrom(this.accountService.findAccounts(this.search, this.pageRequest(page, EXPORT_PAGE_SIZE)));
      rows.push(...(result.content ?? []));
      if (!result.content?.length || rows.length >= result.totalElements) {
        break;
      }
    }
    return rows.slice(0, EXPORT_ROW_LIMIT);
  }

  buildExport(rows: AccountRow[], all: boolean): TableExport {
    const columns: ExportColumn[] = this.columns.map(c => ({key: c.key, header: c.label, widthPx: c.width}));
    const details: [string, string][] = [['Filters', this.hasFilters ? this.filterNotes.join(', ') : 'None']];
    const capped = all && this.totalRows > EXPORT_ROW_LIMIT;
    details.push(['Rows', all
      ? `All data, ${rows.length} of ${this.totalRows} rows${capped ? ` (export limit ${EXPORT_ROW_LIMIT})` : ''}`
      : `This page, ${this.pageRangeNote}`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {
      title: 'Accounts',
      details,
      columns,
      rows: rows.map(row => ({level: 0, values: exportValues(columns, key => this.exportValue(row, key as keyof AccountRow))}))
    };
  }

  private exportValue(row: AccountRow, key: keyof AccountRow): unknown {
    if (key === 'active') {
      return this.statusLabel(row);
    }
    if (key === 'accountTypeName' && row.subTypeName) {
      return `${row.accountTypeName} (${row.subTypeName})`;
    }
    if (key === 'lastModifiedDate') {
      return row.lastModifiedDate ? formatDate(row.lastModifiedDate, 'yyyy-MM-dd HH:mm', this.locale) : '';
    }
    return row[key];
  }
}
