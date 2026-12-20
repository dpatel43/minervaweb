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
import {forkJoin, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AccessService, Actions} from '../../../../../services/access.service';
import {
  buildExportFile, downloadBlob, ExportColumn, exportFileName, ExportRequest, exportValues, TableExport
} from '../../../../common/table-export/table-export';
import {matchesText, optionName, TransactionType, TransactionTypeOptions} from '../../data/transaction-type';
import {TransactionTypeService} from '../../services/transaction-type.service';

export interface TransactionTypeColumn {
  key: keyof TransactionType;
  label: string;
  kind: 'lock' | 'code' | 'text' | 'category' | 'role' | 'sign' | 'status';
  width: number;
  /** Takes the room left when the table is wider than the columns, so the others keep their set widths */
  fill?: boolean;
}

export const TRANSACTION_TYPE_COLUMNS: TransactionTypeColumn[] = [
  {key: 'system', label: 'Built in', kind: 'lock', width: 22},
  {key: 'code', label: 'Code', kind: 'code', width: 170},
  {key: 'name', label: 'Name', kind: 'text', width: 200},
  {key: 'category', label: 'Category', kind: 'category', width: 120},
  {key: 'calcRole', label: 'Role', kind: 'role', width: 170},
  {key: 'sign', label: 'Sign', kind: 'sign', width: 60},
  {key: 'active', label: 'Status', kind: 'status', width: 130},
  {key: 'description', label: 'Description', kind: 'text', width: 300, fill: true}
];

/**
 * The transaction types, shipped (with a lock) and the users' own, with how the calculations treat each (role and
 * sign). They are few, so the filters and the sort work on the loaded list. A row, or New type, opens the editor in
 * place. Laid out like the Profile list.
 */
@Component({
  selector: 'app-transaction-types',
  templateUrl: './transaction-types.component.html',
  styleUrls: ['./transaction-types.component.css'],
  standalone: false
})
export class TransactionTypesComponent implements OnInit, OnDestroy {
  readonly columns = TRANSACTION_TYPE_COLUMNS;
  readonly displayedColumns = TRANSACTION_TYPE_COLUMNS.map(c => c.key);
  readonly totalWidth = TRANSACTION_TYPE_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly form: FormGroup;

  types: TransactionType[] = [];
  /** The types the table shows: filtered and sorted */
  rows: TransactionType[] = [];
  options: TransactionTypeOptions = {roles: [], categories: []};
  sort: Sort = {active: '', direction: ''};
  loading = false;
  loaded = false;
  error: string | null = null;
  exporting = false;
  exportError = '';
  /** The type whose editor shows instead of the list: '' is a new one */
  openCode: string | null = null;

  private load?: Subscription;
  private readonly changes: Subscription;

  constructor(formBuilder: FormBuilder, private typeService: TransactionTypeService, private access: AccessService,
              @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      category: new UntypedFormControl(''),
      showInactive: new UntypedFormControl(false)
    });
    this.changes = this.form.valueChanges.subscribe(() => this.applyView());
  }

  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_TRANSACTION_TYPES);
  }

  get inactiveCount(): number {
    return this.types.filter(t => !t.active).length;
  }

  ngOnInit(): void {
    this.refresh();
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.changes.unsubscribe();
  }

  roleName(code: string): string {
    return optionName(this.options.roles, code);
  }

  categoryName(code: string): string {
    return optionName(this.options.categories, code);
  }

  value(row: TransactionType, key: keyof TransactionType): unknown {
    return row[key];
  }

  onSort(sort: Sort): void {
    this.sort = sort;
    this.applyView();
  }

  onReset(): void {
    this.form.reset({text: '', category: '', showInactive: false});
  }

  /** The filters, then the sort, on the loaded types */
  applyView(): void {
    const {text, category, showInactive} = this.form.value;
    const rows = this.types.filter(t => (showInactive || t.active) && (!category || t.category === category)
      && matchesText(t, text ?? ''));
    const key = this.sort.direction ? this.sort.active as keyof TransactionType : null;
    if (key) {
      const factor = this.sort.direction === 'asc' ? 1 : -1;
      rows.sort((a, b) => factor * this.compare(this.sortValue(a, key), this.sortValue(b, key)));
    }
    this.rows = rows;
  }

  get filterNotes(): string[] {
    const {text, category, showInactive} = this.form.value;
    const notes: string[] = [];
    if (text?.trim()) {
      notes.push(`Code, name or description contains "${text.trim()}"`);
    }
    if (category) {
      notes.push(`Category ${this.categoryName(category)}`);
    }
    if (!showInactive && this.inactiveCount) {
      notes.push('Active only');
    }
    return notes;
  }

  get hasFilters(): boolean {
    return this.filterNotes.length > 0;
  }

  get rowCountNote(): string {
    const n = (count: number) => count.toLocaleString(this.locale);
    return this.rows.length === this.types.length
      ? `${n(this.types.length)} transaction types`
      : `${n(this.rows.length)} of ${n(this.types.length)} transaction types`;
  }

  get emptyNote(): string {
    return this.types.length ? `No transaction types match: ${this.filterNotes.join(', ')}.` : 'No transaction types yet.';
  }

  open(code: string): void {
    this.openCode = code;
  }

  /** Back from the editor: the list as it is now */
  close(): void {
    this.openCode = null;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = forkJoin({types: this.typeService.findTypes(), options: this.typeService.options()})
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: ({types, options}) => {
          this.types = types ?? [];
          this.options = options ?? {roles: [], categories: []};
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
      const rows = all ? this.types : this.rows;
      downloadBlob(await buildExportFile(this.buildExport(rows, all), request.format),
        exportFileName(['Transaction types', !all && this.hasFilters ? 'filtered' : ''], request.format));
    } catch (e) {
      console.error('Export failed', e);
      this.exportError = 'Export failed. Please try again.';
    } finally {
      this.exporting = false;
    }
  }

  buildExport(rows: TransactionType[], all: boolean): TableExport {
    const columns: ExportColumn[] = this.columns.map(c => ({key: c.key, header: c.label, widthPx: c.kind === 'lock' ? 70 : c.width}));
    const details: [string, string][] = [['Filters', !all && this.hasFilters ? this.filterNotes.join(', ') : 'None']];
    details.push(['Rows', `${rows.length} of ${this.types.length}`]);
    details.push(['Exported', formatDate(new Date(), 'yyyy-MM-dd HH:mm', this.locale)]);
    return {
      title: 'Transaction types',
      details,
      columns,
      rows: rows.map(row => ({level: 0, values: exportValues(columns, key => this.exportValue(row, key as keyof TransactionType))}))
    };
  }

  private exportValue(row: TransactionType, key: keyof TransactionType): unknown {
    switch (key) {
      case 'system':
        return row.system ? 'Yes' : '';
      case 'category':
        return this.categoryName(row.category);
      case 'calcRole':
        return this.roleName(row.calcRole);
      case 'sign':
        return row.sign;
      case 'active':
        return this.statusText(row);
      default:
        return row[key] as unknown;
    }
  }

  statusText(row: TransactionType): string {
    return (row.active ? 'Active' : 'Inactive') + (row.inUse ? ', in use' : '');
  }

  /** What the sort compares: names as shown, not codes */
  private sortValue(row: TransactionType, key: keyof TransactionType): string | number {
    switch (key) {
      case 'category':
        return this.categoryName(row.category);
      case 'calcRole':
        return this.roleName(row.calcRole);
      case 'sign':
        return row.sign;
      case 'active':
        return (row.active ? 0 : 2) + (row.inUse ? 0 : 1);
      default:
        return String(row[key] ?? '');
    }
  }

  private compare(a: string | number, b: string | number): number {
    return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), this.locale);
  }
}
