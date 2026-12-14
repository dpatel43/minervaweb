/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {UntypedFormControl, UntypedFormGroup, Validators} from '@angular/forms';
import {PageEvent} from '@angular/material/paginator';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {AlertService} from '../../../../../services/alert.service';
import {FormCheck} from '../../../common/form-validation/form-validation';
import {ISSUED_TEXT_MAX_LENGTH, IssuedReport} from '../../data/gips';
import {GipsService} from '../../services/gips.service';

/**
 * The reports of a composite that were issued, with who has one whose figures are different now. They are never changed or
 * deleted, only withdrawn.
 */
@Component({
  selector: 'app-gips-issued-reports',
  templateUrl: './gips-issued-reports.component.html',
  styleUrls: ['./gips-issued-reports.component.css'],
  standalone: false
})
export class GipsIssuedReportsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) compositeId!: number;
  /** Its tab is showing. It loads each time, since a job may have changed the figures */
  @Input() active = false;
  /** The one open above the list */
  @Input() shownId: number | null = null;
  @Output() readonly opened = new EventEmitter<IssuedReport>();
  @Output() readonly withdrawn = new EventEmitter<IssuedReport>();

  readonly reasonMaxLength = ISSUED_TEXT_MAX_LENGTH;
  readonly pageSizeOptions = [25, 50, 100];
  readonly form = new UntypedFormGroup({
    reason: new UntypedFormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(ISSUED_TEXT_MAX_LENGTH)])
  });
  readonly check = new FormCheck(this.form, [['pattern', 'Required']]);

  rows: IssuedReport[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 25;
  loading = false;
  loaded = false;
  /** A withdrawal is being saved */
  busy = false;
  /** The report whose withdrawal is being confirmed */
  withdrawingId: number | null = null;

  private request?: Subscription;
  private change?: Subscription;

  constructor(private gipsService: GipsService, private alerts: AlertService) {
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['compositeId']) {
      this.request?.unsubscribe();
      this.change?.unsubscribe();
      this.rows = [];
      this.total = 0;
      this.pageIndex = 0;
      this.loaded = false;
      this.withdrawingId = null;
    }
    if (this.active && (changes['compositeId'] || changes['active'])) {
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.change?.unsubscribe();
  }

  /** The first page, where a report just issued is */
  reload(): void {
    this.pageIndex = 0;
    this.load();
  }

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  years(report: IssuedReport): string {
    const first = report.startDate.substring(0, 4);
    const last = report.endDate.substring(0, 4);
    return first === last ? first : `${first} – ${last}`;
  }

  askWithdraw(report: IssuedReport): void {
    this.withdrawingId = report.reportId;
    this.form.reset({reason: ''});
    this.check.submitted = false;
  }

  withdraw(report: IssuedReport): void {
    if (this.busy || !this.check.submit()) {
      return;
    }
    this.busy = true;
    this.change = this.gipsService.withdrawReport(report.reportId, this.form.value.reason.trim())
      .pipe(finalize(() => this.busy = false))
      .subscribe({
        next: saved => {
          // an earlier refusal no longer applies
          this.alerts.clear();
          this.withdrawingId = null;
          this.rows = this.rows.map(r => r.reportId === saved.reportId ? saved : r);
          this.withdrawn.emit(saved);
        },
        error: () => undefined
      });
  }

  private load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.gipsService.findIssuedReports(this.compositeId, this.pageIndex, this.pageSize)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: page => {
          this.rows = page?.content ?? [];
          this.total = page?.totalElements ?? 0;
          this.loaded = true;
        },
        error: () => undefined
      });
  }
}
