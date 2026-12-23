/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, LOCALE_ID, OnDestroy, OnInit} from '@angular/core';
import {FormBuilder, FormGroup, UntypedFormControl} from '@angular/forms';
import {Sort} from '@angular/material/sort';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../services/api-error';
import {AccessService, Actions} from '../../../../services/access.service';
import {ClassificationSchemeItem, schemeMatches} from '../data/classification';
import {ClassificationService} from '../services/classification.service';

export interface ClassificationColumn {
  key: keyof ClassificationSchemeItem;
  label: string;
  kind: 'lock' | 'code' | 'text' | 'count' | 'status';
  width: number;
  fill?: boolean;
}

export const CLASSIFICATION_COLUMNS: ClassificationColumn[] = [
  {key: 'system', label: 'Built in', kind: 'lock', width: 22},
  {key: 'name', label: 'Name', kind: 'text', width: 240},
  {key: 'alias', label: 'Alias', kind: 'code', width: 130},
  {key: 'levelCount', label: 'Levels', kind: 'count', width: 80},
  {key: 'codeCount', label: 'Codes', kind: 'count', width: 90},
  {key: 'mappedSecurityCount', label: 'Securities', kind: 'count', width: 100},
  {key: 'active', label: 'Status', kind: 'status', width: 90},
  {key: 'description', label: 'Description', kind: 'text', width: 300, fill: true}
];

/**
 * The classification schemes (GICS, and the users' own such as SIC), with their levels, codes and how many securities
 * are mapped. They are few, so the filter and the sort work on the loaded list. A row, or New classification, opens
 * the editor in place, as Transaction Types does.
 */
@Component({
  selector: 'app-classifications',
  templateUrl: './classifications.component.html',
  styleUrls: ['./classifications.component.css'],
  standalone: false
})
export class ClassificationsComponent implements OnInit, OnDestroy {
  readonly columns = CLASSIFICATION_COLUMNS;
  readonly displayedColumns = CLASSIFICATION_COLUMNS.map(c => c.key);
  readonly totalWidth = CLASSIFICATION_COLUMNS.reduce((sum, c) => sum + c.width, 0);
  readonly form: FormGroup;

  schemes: ClassificationSchemeItem[] = [];
  rows: ClassificationSchemeItem[] = [];
  sort: Sort = {active: '', direction: ''};
  loading = false;
  loaded = false;
  error: string | null = null;
  /** The scheme whose editor shows instead of the list: 0 is a new one */
  openId: number | null = null;

  private load?: Subscription;
  private readonly changes: Subscription;

  constructor(formBuilder: FormBuilder, private classificationService: ClassificationService, private access: AccessService,
              @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      text: new UntypedFormControl(''),
      showInactive: new UntypedFormControl(true)
    });
    this.changes = this.form.valueChanges.subscribe(() => this.applyView());
  }

  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_CLASSIFICATIONS);
  }

  get inactiveCount(): number {
    return this.schemes.filter(s => !s.active).length;
  }

  ngOnInit(): void {
    this.refresh();
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.changes.unsubscribe();
  }

  value(row: ClassificationSchemeItem, key: keyof ClassificationSchemeItem): unknown {
    return row[key];
  }

  count(value: unknown): string {
    return Number(value ?? 0).toLocaleString(this.locale);
  }

  onSort(sort: Sort): void {
    this.sort = sort;
    this.applyView();
  }

  onReset(): void {
    this.form.reset({text: '', showInactive: true});
  }

  applyView(): void {
    const {text, showInactive} = this.form.value;
    const rows = this.schemes.filter(s => (showInactive || s.active) && schemeMatches(s, text ?? ''));
    const key = this.sort.direction ? this.sort.active as keyof ClassificationSchemeItem : null;
    if (key) {
      const factor = this.sort.direction === 'asc' ? 1 : -1;
      rows.sort((a, b) => factor * this.compare(a[key], b[key]));
    }
    this.rows = rows;
  }

  get filterNotes(): string[] {
    const {text, showInactive} = this.form.value;
    const notes: string[] = [];
    if (text?.trim()) {
      notes.push(`Name, alias or description contains "${text.trim()}"`);
    }
    if (!showInactive && this.inactiveCount) {
      notes.push('Active only');
    }
    return notes;
  }

  get rowCountNote(): string {
    const noun = this.schemes.length === 1 ? 'classification' : 'classifications';
    return this.rows.length === this.schemes.length
      ? `${this.count(this.schemes.length)} ${noun}`
      : `${this.count(this.rows.length)} of ${this.count(this.schemes.length)} ${noun}`;
  }

  get emptyNote(): string {
    return this.schemes.length ? `No classifications match: ${this.filterNotes.join(', ')}.` : 'No classifications yet.';
  }

  open(schemeId: number): void {
    this.openId = schemeId;
  }

  close(): void {
    this.openId = null;
    this.refresh();
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.loading = true;
    this.load = this.classificationService.findSchemes()
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: schemes => {
          this.schemes = schemes ?? [];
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

  private compare(a: unknown, b: unknown): number {
    if (typeof a === 'number' && typeof b === 'number') {
      return a - b;
    }
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      return Number(b) - Number(a);
    }
    return String(a ?? '').localeCompare(String(b ?? ''), this.locale);
  }
}
