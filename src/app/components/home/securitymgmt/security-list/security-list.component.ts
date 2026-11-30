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
import {SectorOption, SecurityPageRequest, SecurityRow, SecuritySearch, SecurityStatus, SecurityTypeOption} from '../data/security';
import {SecurityService} from '../services/security.service';

export interface SecurityColumn {
  key: keyof SecurityRow;
  label: string;
  kind: 'text' | 'id' | 'status' | 'datetime';
  width: number;
}

/** Every column is sortable by the API: its key is one of the native query's column aliases */
export const SECURITY_COLUMNS: SecurityColumn[] = [
  {key: 'securityId', label: 'ID', kind: 'id', width: 80},
  {key: 'ticker', label: 'Ticker', kind: 'text', width: 110},
  {key: 'securityName', label: 'Name', kind: 'text', width: 280},
  {key: 'securityTypeName', label: 'Type', kind: 'text', width: 110},
  {key: 'sectorName', label: 'GICS sector', kind: 'text', width: 180},
  {key: 'countryName', label: 'Country', kind: 'text', width: 170},
  {key: 'currencyName', label: 'Currency', kind: 'text', width: 140},
  {key: 'active', label: 'Status', kind: 'status', width: 80},
  {key: 'lastModifiedDate', label: 'Last modified', kind: 'datetime', width: 130}
];

export const STATUS_OPTIONS: { id: SecurityStatus, name: string }[] = [
  {id: 'active', name: 'Active'},
  {id: 'inactive', name: 'Inactive'},
  {id: 'all', name: 'All'}
];

/** Export of every matching row stops here; the API pages at most EXPORT_PAGE_SIZE per call */
export const EXPORT_ROW_LIMIT = 20000;
const EXPORT_PAGE_SIZE = 1000;

/** The names behind the applied search's ids, for the filter notes */
interface SearchNames {
  country?: string;
  currency?: string;
}

/**
 * The Security screen's list: search securities by name, ticker or id and their attributes, in a server-paged,
 * server-sorted table. Active securities are listed as soon as the page opens. A row opens the security, and
 * New security starts one; the parent screen shows the detail.
 */
@Component({
  selector: 'app-security-list',
  templateUrl: './security-list.component.html',
  styleUrls: ['./security-list.component.css'],
  standalone: false
})
export class SecurityListComponent implements OnInit, OnDestroy {
  /** The security id of the row the user picked */
  @Output() open = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();

  readonly columns = SECURITY_COLUMNS;
  readonly displayedColumns = SECURITY_COLUMNS.map(c => c.key);
  readonly totalWidth = SECURITY_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly statusOptions = STATUS_OPTIONS;
  readonly pageSizeOptions = [50, 100, 250, 500];
  readonly form: FormGroup;
  readonly check: FormCheck;

  securityTypes: SecurityTypeOption[] = [];
  sectors: SectorOption[] = [];

  /** The search the table shows; the form may have been edited since */
  search: SecuritySearch = {status: 'active'};
  private searchNames: SearchNames = {};
  rows: SecurityRow[] = [];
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

  constructor(formBuilder: FormBuilder, private securityService: SecurityService, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      securityTypeId: new UntypedFormControl(''),
      sectorCode: new UntypedFormControl(''),
      country: new UntypedFormControl(null, [FormValidators.picked]),
      currency: new UntypedFormControl(null, [FormValidators.picked]),
      status: new UntypedFormControl('active')
    });
    this.check = new FormCheck(this.form);
  }

  ngOnInit(): void {
    this.lookups.add(this.securityService.findSecurityTypes().subscribe({next: t => this.securityTypes = t ?? [], error: () => undefined}));
    this.lookups.add(this.securityService.findSectors().subscribe({next: s => this.sectors = s ?? [], error: () => undefined}));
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
    const {country, currency} = this.form.value;
    this.searchNames = {country: country?.displayValue, currency: currency?.displayValue};
    this.pageIndex = 0;
    this.load();
  }

  /** Back to every active security */
  onReset(): void {
    this.form.reset({text: '', securityTypeId: '', sectorCode: '', country: null, currency: null, status: 'active'});
    this.onSubmit();
  }

  searchFromForm(): SecuritySearch {
    const {text, securityTypeId, sectorCode, country, currency, status} = this.form.value;
    return {
      text: text?.trim() || undefined,
      securityTypeId: securityTypeId === '' || securityTypeId == null ? undefined : Number(securityTypeId),
      sectorCode: sectorCode || undefined,
      countryId: country?.id ?? undefined,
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
  pageRequest(page = this.pageIndex, size = this.pageSize): SecurityPageRequest {
    return {page, size, sort: this.sort.direction ? this.sort.active : '', direction: this.sort.direction};
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.securityService.findSecurities(this.search, this.pageRequest())
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (page: Page<SecurityRow>) => {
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

  /** e.g. ['Name, ticker or ID contains "micro"', 'GICS sector Information Technology'], for the empty note and the export */
  get filterNotes(): string[] {
    const s = this.search;
    const notes: string[] = [];
    if (s.text) {
      notes.push(`Name, ticker or ID contains "${s.text}"`);
    }
    if (s.securityTypeId != null) {
      notes.push(`Type ${this.securityTypes.find(t => t.securityTypeId === s.securityTypeId)?.name ?? s.securityTypeId}`);
    }
    if (s.sectorCode) {
      notes.push(`GICS sector ${this.sectors.find(o => o.code === s.sectorCode)?.name ?? s.sectorCode}`);
    }
    if (s.countryId != null) {
      notes.push(`Country ${this.searchNames.country ?? s.countryId}`);
    }
    if (s.currencyId != null) {
      notes.push(`Currency ${this.searchNames.currency ?? s.currencyId}`);
    }
    if (s.status && s.status !== 'all') {
      notes.push(s.status === 'active' ? 'Active only' : 'Inactive only');
    }
    return notes;
  }

  get emptyNote(): string {
    return this.hasFilters ? `No securities match: ${this.filterNotes.join(', ')}.` : 'No securities yet.';
  }

  value(row: SecurityRow, key: keyof SecurityRow): unknown {
    return row[key];
  }

  statusLabel(row: SecurityRow): string {
    return row.active ? 'Active' : 'Inactive';
  }

  get exportViewNote(): string {
    return `This page, ${this.rows.length} rows`;
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 securities';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} securities`;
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
        exportFileName(['Securities', this.hasFilters ? 'filtered' : ''], request.format));
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  /** Every matching row in the current sort, up to EXPORT_ROW_LIMIT */
  private async fetchAll(): Promise<SecurityRow[]> {
    const rows: SecurityRow[] = [];
    for (let page = 0; rows.length < EXPORT_ROW_LIMIT; page++) {
      const result = await lastValueFrom(this.securityService.findSecurities(this.search, this.pageRequest(page, EXPORT_PAGE_SIZE)));
      rows.push(...(result.content ?? []));
      if (!result.content?.length || rows.length >= result.totalElements) {
        break;
      }
    }
    return rows.slice(0, EXPORT_ROW_LIMIT);
  }

  buildExport(rows: SecurityRow[], all: boolean): TableExport {
    const columns: ExportColumn[] = this.columns.map(c => ({key: c.key, header: c.label, widthPx: c.width}));
    const details: [string, string][] = [['Filters', this.hasFilters ? this.filterNotes.join(', ') : 'None']];
    const capped = all && this.totalRows > EXPORT_ROW_LIMIT;
    details.push(['Rows', all
      ? `All data, ${rows.length} of ${this.totalRows} rows${capped ? ` (export limit ${EXPORT_ROW_LIMIT})` : ''}`
      : `This page, ${this.pageRangeNote}`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {
      title: 'Securities',
      details,
      columns,
      rows: rows.map(row => ({level: 0, values: exportValues(columns, key => this.exportValue(row, key as keyof SecurityRow))}))
    };
  }

  private exportValue(row: SecurityRow, key: keyof SecurityRow): unknown {
    if (key === 'active') {
      return this.statusLabel(row);
    }
    if (key === 'lastModifiedDate') {
      return row.lastModifiedDate ? formatDate(row.lastModifiedDate, 'yyyy-MM-dd HH:mm', this.locale) : '';
    }
    return row[key];
  }
}
