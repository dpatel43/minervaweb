/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, LOCALE_ID, OnDestroy, OnInit} from '@angular/core';
import {formatDate} from '@angular/common';
import {FormBuilder, FormGroup, UntypedFormControl} from '@angular/forms';
import {Sort} from '@angular/material/sort';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, TableExport
} from '../../../../common/table-export/table-export';
import {fieldMatchesText, FieldItem, formatName} from '../../data/field-catalog';
import {FieldCatalogService} from '../../services/field-catalog.service';

export interface FieldColumn {
  key: keyof FieldItem;
  label: string;
  kind: 'lock' | 'id' | 'name' | 'text' | 'format' | 'column' | 'count';
  width: number;
  /** Takes the room left when the table is wider than the columns, so the others keep their set widths */
  fill?: boolean;
}

export const FIELD_COLUMNS: FieldColumn[] = [
  {key: 'system', label: 'Built in', kind: 'lock', width: 22},
  {key: 'fieldId', label: 'ID', kind: 'id', width: 60},
  {key: 'name', label: 'Name', kind: 'name', width: 240},
  {key: 'typeName', label: 'Type', kind: 'text', width: 110},
  {key: 'summary', label: 'How it\'s worked out', kind: 'text', width: 420, fill: true},
  {key: 'displayFormat', label: 'Format', kind: 'format', width: 90},
  {key: 'persistColumn', label: 'Stored as', kind: 'column', width: 150},
  {key: 'profileCount', label: 'Profiles', kind: 'count', width: 80}
];

/**
 * The calculation fields and how each is worked out, read only. They are a few dozen, so the filters and the sort
 * work on the loaded list. A row opens its detail in place; a field named on a detail opens in turn, and Back walks
 * the trail. Laid out like the Profile list.
 */
@Component({
  selector: 'app-fields',
  templateUrl: './fields.component.html',
  styleUrls: ['./fields.component.css'],
  standalone: false
})
export class FieldsComponent implements OnInit, OnDestroy {
  readonly columns = FIELD_COLUMNS;
  readonly displayedColumns = FIELD_COLUMNS.map(c => c.key);
  readonly totalWidth = FIELD_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly form: FormGroup;

  fields: FieldItem[] = [];
  /** The fields the table shows: filtered and sorted */
  rows: FieldItem[] = [];
  /** The type names in the loaded list, for the Type filter */
  typeNames: string[] = [];
  sort: Sort = {active: '', direction: ''};
  loading = false;
  loaded = false;
  error: string | null = null;
  exporting = false;
  exportError = '';
  /** The fields opened, in order: the last one shows; empty shows the list */
  trail: number[] = [];

  private load?: Subscription;
  private readonly changes: Subscription;

  constructor(formBuilder: FormBuilder, private catalog: FieldCatalogService, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      typeName: new UntypedFormControl(''),
      storedOnly: new UntypedFormControl(false)
    });
    this.changes = this.form.valueChanges.subscribe(() => this.applyView());
  }

  ngOnInit(): void {
    this.refresh();
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.changes.unsubscribe();
  }

  get openFieldId(): number | null {
    return this.trail.length ? this.trail[this.trail.length - 1] : null;
  }

  /** The trail's names, for the detail's breadcrumb; an id the list doesn't have shows as its number */
  get trailNames(): string[] {
    return this.trail.map(id => this.fields.find(f => f.fieldId === id)?.name ?? `Field ${id}`);
  }

  /** From the list: starts a new trail */
  open(fieldId: number): void {
    this.trail = [fieldId];
  }

  /** From a detail: a field it links to */
  follow(fieldId: number): void {
    if (fieldId && fieldId !== this.openFieldId) {
      this.trail = [...this.trail, fieldId];
    }
  }

  back(): void {
    this.trail = this.trail.slice(0, -1);
  }

  /** A breadcrumb step: -1 is the list */
  goTo(index: number): void {
    this.trail = this.trail.slice(0, index + 1);
  }

  value(row: FieldItem, key: keyof FieldItem): unknown {
    return row[key];
  }

  formatName(row: FieldItem): string {
    return formatName(row.displayFormat);
  }

  onSort(sort: Sort): void {
    this.sort = sort;
    this.applyView();
  }

  onReset(): void {
    this.form.reset({text: '', typeName: '', storedOnly: false});
  }

  /** The filters, then the sort, on the loaded fields */
  applyView(): void {
    const {text, typeName, storedOnly} = this.form.value;
    const rows = this.fields.filter(f => (!typeName || f.typeName === typeName) && (!storedOnly || !!f.persistColumn)
      && fieldMatchesText(f, text ?? ''));
    const key = this.sort.direction ? this.sort.active as keyof FieldItem : null;
    if (key) {
      const factor = this.sort.direction === 'asc' ? 1 : -1;
      rows.sort((a, b) => factor * this.compare(a[key], b[key]));
    }
    this.rows = rows;
  }

  get filterNotes(): string[] {
    const {text, typeName, storedOnly} = this.form.value;
    const notes: string[] = [];
    if (text?.trim()) {
      notes.push(`Name or setup contains "${text.trim()}"`);
    }
    if (typeName) {
      notes.push(`Type ${typeName}`);
    }
    if (storedOnly) {
      notes.push('Stored only');
    }
    return notes;
  }

  get hasFilters(): boolean {
    return this.filterNotes.length > 0;
  }

  get rowCountNote(): string {
    const n = (count: number) => count.toLocaleString(this.locale);
    return this.rows.length === this.fields.length
      ? `${n(this.fields.length)} fields`
      : `${n(this.rows.length)} of ${n(this.fields.length)} fields`;
  }

  get emptyNote(): string {
    return this.fields.length ? `No fields match: ${this.filterNotes.join(', ')}.` : 'No fields.';
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = this.catalog.findFields()
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: fields => {
          this.fields = fields ?? [];
          this.typeNames = [...new Set(this.fields.map(f => f.typeName))].sort();
          this.loaded = true;
          this.error = null;
          this.applyView();
        },
        error: error => {
          this.loaded = true;
          this.error = apiErrorMessage(error);
        }
      });
  }

  get exportViewNote(): string {
    return `${this.rows.length} rows, filters and sort applied`;
  }

  async onExport(request: ExportRequest): Promise<void> {
    if (this.exporting) {
      return;
    }
    this.exporting = true;
    this.exportError = '';
    try {
      const all = request.scope === 'all';
      const rows = all ? this.fields : this.rows;
      downloadBlob(await buildExportFile(this.buildExport(rows, all), request.format),
        exportFileName(['Fields', !all && this.hasFilters ? 'filtered' : ''], request.format));
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  buildExport(rows: FieldItem[], all: boolean): TableExport {
    const columns: ExportColumn[] = this.columns.map(c => ({key: c.key, header: c.label, widthPx: c.kind === 'lock' ? 70 : c.width}));
    const details: [string, string][] = [['Filters', !all && this.hasFilters ? this.filterNotes.join(', ') : 'None']];
    details.push(['Rows', `${rows.length} of ${this.fields.length}`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {
      title: 'Fields',
      details,
      columns,
      rows: rows.map(row => ({level: 0, values: exportValues(columns, key => this.exportValue(row, key as keyof FieldItem))}))
    };
  }

  private exportValue(row: FieldItem, key: keyof FieldItem): unknown {
    switch (key) {
      case 'system':
        return row.system ? 'Yes' : '';
      case 'displayFormat':
        return this.formatName(row);
      default:
        return row[key];
    }
  }

  private compare(a: unknown, b: unknown): number {
    if (typeof a === 'number' && typeof b === 'number') {
      return a - b;
    }
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      return Number(a) - Number(b);
    }
    return String(a ?? '').localeCompare(String(b ?? ''), this.locale);
  }
}
