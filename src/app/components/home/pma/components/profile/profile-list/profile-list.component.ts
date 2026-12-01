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
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, TableExport
} from '../../../../../common/table-export/table-export';
import {Page} from '../../../../../../models/page';
import {
  ClassificationOption, levelLabel, PROFILE_TYPES, ProfilePageRequest, ProfileRow, ProfileSearch, profileTypeName
} from '../../../data/profile';
import {ProfileService} from '../../../services/profile.service';

export interface ProfileColumn {
  key: keyof ProfileRow;
  label: string;
  kind: 'lock' | 'text' | 'id' | 'count' | 'type' | 'levels' | 'datetime';
  width: number;
  sortable: boolean;
  /** Takes the room left when the table is wider than the columns, so the others keep their set widths */
  fill?: boolean;
}

export const PROFILE_COLUMNS: ProfileColumn[] = [
  {key: 'systemRecord', label: 'System', kind: 'lock', width: 22, sortable: false},
  {key: 'profileId', label: 'ID', kind: 'id', width: 70, sortable: true},
  {key: 'name', label: 'Name', kind: 'text', width: 220, sortable: true},
  {key: 'description', label: 'Description', kind: 'text', width: 220, sortable: true},
  {key: 'profileTypeCode', label: 'Type', kind: 'type', width: 120, sortable: true},
  {key: 'levels', label: 'Levels', kind: 'levels', width: 300, sortable: false, fill: true},
  {key: 'accountCount', label: 'Accounts', kind: 'count', width: 90, sortable: true},
  {key: 'fieldCount', label: 'Fields', kind: 'count', width: 80, sortable: true},
  {key: 'lastModifiedDate', label: 'Last modified', kind: 'datetime', width: 130, sortable: true}
];

export const EXPORT_ROW_LIMIT = 20000;
const EXPORT_PAGE_SIZE = 1000;

@Component({
  selector: 'app-profile-list',
  templateUrl: './profile-list.component.html',
  styleUrls: ['./profile-list.component.css'],
  standalone: false
})
export class ProfileListComponent implements OnInit, OnDestroy {
  /** The profile id of the row the user picked */
  @Output() open = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();

  readonly columns = PROFILE_COLUMNS;
  readonly displayedColumns = PROFILE_COLUMNS.map(c => c.key);
  readonly totalWidth = PROFILE_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly profileTypes = PROFILE_TYPES;
  readonly pageSizeOptions = [50, 100, 250, 500];
  readonly form: FormGroup;

  /** For the level names; the list shows aliases until they arrive */
  private classifications: ClassificationOption[] = [];

  /** The search the table shows; the form may have been edited since */
  search: ProfileSearch = {};
  rows: ProfileRow[] = [];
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

  constructor(formBuilder: FormBuilder, private profileService: ProfileService, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      profileTypeCode: new UntypedFormControl('')
    });
  }

  ngOnInit(): void {
    this.lookups.add(this.profileService.findClassifications().subscribe({next: c => this.classifications = c ?? [], error: () => undefined}));
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.lookups.unsubscribe();
  }

  onSubmit(): void {
    const {text, profileTypeCode} = this.form.value;
    this.search = {text: text?.trim() || undefined, profileTypeCode: profileTypeCode || undefined};
    this.pageIndex = 0;
    this.load();
  }

  onReset(): void {
    this.form.reset({text: '', profileTypeCode: ''});
    this.onSubmit();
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
  pageRequest(page = this.pageIndex, size = this.pageSize): ProfilePageRequest {
    return {page, size, sort: this.sort.direction ? this.sort.active : '', direction: this.sort.direction};
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.profileService.findProfiles(this.search, this.pageRequest())
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: (page: Page<ProfileRow>) => {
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

  get filterNotes(): string[] {
    const notes: string[] = [];
    if (this.search.text) {
      notes.push(`Name, description or ID contains "${this.search.text}"`);
    }
    if (this.search.profileTypeCode) {
      notes.push(`Type ${profileTypeName(this.search.profileTypeCode)}`);
    }
    return notes;
  }

  get emptyNote(): string {
    return this.hasFilters ? `No profiles match: ${this.filterNotes.join(', ')}.` : 'No profiles yet.';
  }

  typeName(row: ProfileRow): string {
    return profileTypeName(row.profileTypeCode);
  }

  /** e.g. "Account › GICS sector › Security" */
  levelsText(row: ProfileRow): string {
    return (row.levels ?? [])
      .map(alias => levelLabel(alias, this.classifications.find(c => c.alias === alias)?.name))
      .join(' › ');
  }

  value(row: ProfileRow, key: keyof ProfileRow): unknown {
    return row[key];
  }

  get exportViewNote(): string {
    return `This page, ${this.rows.length} rows`;
  }

  get pageRangeNote(): string {
    if (!this.totalRows) {
      return '0 profiles';
    }
    const first = this.pageIndex * this.pageSize + 1;
    const last = Math.min(this.totalRows, first + this.rows.length - 1);
    return `${first.toLocaleString(this.locale)}–${last.toLocaleString(this.locale)} of ${this.totalRows.toLocaleString(this.locale)} profiles`;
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
        exportFileName(['Profiles', this.hasFilters ? 'filtered' : ''], request.format));
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  /** Every matching row in the current sort, up to EXPORT_ROW_LIMIT */
  private async fetchAll(): Promise<ProfileRow[]> {
    const rows: ProfileRow[] = [];
    for (let page = 0; rows.length < EXPORT_ROW_LIMIT; page++) {
      const result = await lastValueFrom(this.profileService.findProfiles(this.search, this.pageRequest(page, EXPORT_PAGE_SIZE)));
      rows.push(...(result.content ?? []));
      if (!result.content?.length || rows.length >= result.totalElements) {
        break;
      }
    }
    return rows.slice(0, EXPORT_ROW_LIMIT);
  }

  buildExport(rows: ProfileRow[], all: boolean): TableExport {
    const columns: ExportColumn[] = this.columns.map(c => ({key: c.key, header: c.label, widthPx: c.width}));
    const details: [string, string][] = [['Filters', this.hasFilters ? this.filterNotes.join(', ') : 'None']];
    details.push(['Rows', all ? `All data, ${rows.length} of ${this.totalRows} rows` : `This page, ${this.pageRangeNote}`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {
      title: 'Profiles',
      details,
      columns,
      rows: rows.map(row => ({level: 0, values: exportValues(columns, key => this.exportValue(row, key as keyof ProfileRow))}))
    };
  }

  private exportValue(row: ProfileRow, key: keyof ProfileRow): unknown {
    switch (key) {
      case 'profileTypeCode':
        return this.typeName(row);
      case 'levels':
        return this.levelsText(row);
      case 'systemRecord':
        return row.systemRecord ? 'Yes' : '';
      case 'lastModifiedDate':
        return row.lastModifiedDate ? formatDate(row.lastModifiedDate, 'yyyy-MM-dd HH:mm', this.locale) : '';
      default:
        return row[key];
    }
  }
}
