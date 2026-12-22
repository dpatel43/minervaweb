/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, Output} from '@angular/core';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ReportViewService} from '../../services/report-view.service';
import {
  ColumnSide, columnLabel, fieldLabel, ReportColumn, ReportField, ReportType, SIDE_LABELS
} from '../../data/report-views/report-view';

/**
 * The column chooser of a report screen's toolbar: the columns shown, in order (move up or down, remove), and the
 * report fields of the profile to add, for the portfolio or the benchmark. Only report fields are offered (Composite,
 * Calculated, Difference and, on Attribution, the attribution fields), never building blocks. Summary also picks
 * its periods here.
 */
@Component({
  selector: 'app-report-column-chooser',
  templateUrl: './report-column-chooser.component.html',
  styleUrl: './report-column-chooser.component.css',
  standalone: false
})
export class ReportColumnChooserComponent {

  @Input({required: true}) reportType!: ReportType;
  /** The profile picked on the screen; null offers every report field */
  @Input() profileId: number | null = null;
  @Input({required: true}) columns: ReportColumn[] = [];
  @Input() sides: ColumnSide[] = ['ACCOUNT', 'BENCHMARK'];
  /** The built-in Default view's columns, for Reset */
  @Input() defaultColumns: ReportColumn[] = [];
  @Output() columnsChange = new EventEmitter<ReportColumn[]>();

  /** Summary: every period, and the ones shown */
  @Input() periodOptions: { key: string; label: string }[] = [];
  @Input() periods: string[] = [];
  @Output() periodsChange = new EventEmitter<string[]>();

  readonly sideLabels = SIDE_LABELS;
  fields: ReportField[] = [];
  loading = false;
  error = '';
  search = '';
  private loadedFor: string | null = null;

  constructor(private views: ReportViewService) {
  }

  /** Reads the fields when the menu opens, once per profile */
  load() {
    const key = `${this.reportType}|${this.profileId ?? ''}`;
    if (this.loadedFor === key && !this.error) {
      return;
    }
    this.loading = true;
    this.error = '';
    this.views.fields(this.reportType, this.profileId).subscribe({
      next: fields => {
        this.fields = [...fields].sort((a, b) => fieldLabel(a.name).localeCompare(fieldLabel(b.name)));
        this.loadedFor = key;
        this.loading = false;
      },
      error: e => {
        this.views.forgetFields(this.reportType, this.profileId);
        this.error = apiErrorMessage(e);
        this.loading = false;
      }
    });
  }

  get shownFields(): ReportField[] {
    const text = this.search.trim().toLowerCase();
    return !text ? this.fields
      : this.fields.filter(f => fieldLabel(f.name).toLowerCase().includes(text) || f.name.toLowerCase().includes(text));
  }

  label(column: ReportColumn): string {
    return columnLabel(column);
  }

  fieldLabel(field: ReportField): string {
    return fieldLabel(field.name) + (field.percent ? ' (%)' : '');
  }

  isShown(field: string, side: ColumnSide): boolean {
    return this.columns.some(c => c.field === field && c.side === side);
  }

  toggle(field: string, side: ColumnSide) {
    this.columnsChange.emit(this.isShown(field, side)
      ? this.columns.filter(c => !(c.field === field && c.side === side))
      : [...this.columns, {field, side}]);
  }

  move(index: number, by: -1 | 1) {
    const to = index + by;
    if (to < 0 || to >= this.columns.length) {
      return;
    }
    const columns = [...this.columns];
    [columns[index], columns[to]] = [columns[to], columns[index]];
    this.columnsChange.emit(columns);
  }

  remove(index: number) {
    this.columnsChange.emit(this.columns.filter((_, i) => i !== index));
  }

  reset() {
    this.columnsChange.emit(this.defaultColumns.map(c => ({...c})));
  }

  isPeriodShown(key: string): boolean {
    return this.periods.includes(key);
  }

  /** Periods stay in their usual order; the last one can't be cleared */
  togglePeriod(key: string) {
    const shown = this.isPeriodShown(key);
    if (shown && this.periods.length === 1) {
      return;
    }
    const next = new Set(this.periods);
    shown ? next.delete(key) : next.add(key);
    this.periodsChange.emit(this.periodOptions.map(p => p.key).filter(k => next.has(k)));
  }

  readonly trackColumn = (_: number, c: ReportColumn) => c.side + '|' + c.field;
}
