/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, Output, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {UntypedFormControl, UntypedFormGroup, Validators} from '@angular/forms';
import {MatDatepicker} from '@angular/material/datepicker';
import {EMPTY, Observable, Subscription, timer} from 'rxjs';
import {catchError, finalize, switchMap} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {lastDayOfMonth, localDate, monthEnd, monthStart} from '../../../accountmgmt/data/dates';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {GipsJob, isActive, MONTH_MESSAGES, REASON_MAX_LENGTH, RematchSetup} from '../../data/gips';
import {GipsService} from '../../services/gips.service';

/** How often the list is refreshed while a job is queued or running */
export const POLL_MS = 2000;

/**
 * Starts a composite's monthly jobs and follows them. A job carries on when the user leaves; the list picks it up
 * again. Which months a job may have is checked by the API, whose message shows above the list.
 */
@Component({
  selector: 'app-gips-jobs',
  templateUrl: './gips-jobs.component.html',
  styleUrls: ['./gips-jobs.component.css'],
  standalone: false
})
export class GipsJobsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) composite!: CompositeSettings;
  /** Fills the form in to match the accounts again, e.g. after an exception changed */
  @Input() setup: RematchSetup | null = null;
  /** A job ended, whichever way: the months it finished are there */
  @Output() calculated = new EventEmitter<void>();
  /** The first day of a job that matches the accounts again */
  @Output() rematchStarted = new EventEmitter<string>();

  readonly reasonMaxLength = REASON_MAX_LENGTH;
  /** The last day of the last month that is over */
  readonly maxDate = new Date(today().getFullYear(), today().getMonth(), 0);
  readonly form: UntypedFormGroup;
  readonly check: FormCheck;

  jobs: GipsJob[] = [];
  loaded = false;
  submitting = false;
  /** Why the last start, cancel or retry was refused */
  actionError = '';
  /** Why the list couldn't be refreshed; cleared by the next refresh that works */
  refreshError = '';
  /** A job with a cancel or retry call out */
  busyJobId: number | null = null;

  private compositeId = 0;
  private load?: Subscription;
  private poll?: Subscription;
  private action?: Subscription;

  constructor(private gipsService: GipsService, @Inject(LOCALE_ID) private locale: string) {
    this.form = new UntypedFormGroup({
      start: new UntypedFormControl(null, [Validators.required, monthStart]),
      end: new UntypedFormControl(null, [Validators.required, monthEnd]),
      rematch: new UntypedFormControl(false),
      reason: new UntypedFormControl('', [control => this.form?.get('rematch')!.value && !control.value?.trim() ? {required: true} : null,
        Validators.maxLength(REASON_MAX_LENGTH)])
    }, {validators: FormValidators.dateOrder()});
    this.form.get('rematch')!.valueChanges.subscribe(() => this.form.get('reason')!.updateValueAndValidity());
    this.check = new FormCheck(this.form, [...MONTH_MESSAGES, ['matDatepickerMax', 'This month isn\'t over']]);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const id = this.composite.account!.accountId;
    if (id !== this.compositeId) {
      this.compositeId = id;
      this.jobs = [];
      this.loaded = false;
      this.actionError = '';
      this.stopPolling();
      this.suggestNext();
      this.refresh();
    } else if (changes['composite'] && this.form.pristine) {
      this.suggestNext();
    }
    if (changes['setup'] && this.setup) {
      this.form.reset({
        start: localDate(this.setup.from),
        end: this.composite.membersTo ? localDate(this.composite.membersTo) : this.maxDate,
        rematch: true,
        reason: this.setup.reason
      });
      this.form.markAsDirty();
      this.check.submitted = false;
    }
  }

  ngOnDestroy(): void {
    this.load?.unsubscribe();
    this.action?.unsubscribe();
    this.stopPolling();
  }

  get canRun(): boolean {
    return this.composite.version != null && !this.submitting && !this.anyActive;
  }

  get anyActive(): boolean {
    return this.jobs.some(isActive);
  }

  isActive(job: GipsJob): boolean {
    return isActive(job);
  }

  percent(job: GipsJob): number {
    return job.monthsTotal ? Math.round(100 * job.monthsDone / job.monthsTotal) : 0;
  }

  /** The calendar asks for a month only: its first day for the start, its last for the end */
  onMonth(field: 'start' | 'end', month: Date, picker: MatDatepicker<Date>): void {
    const control = this.form.get(field)!;
    control.setValue(field === 'start' ? new Date(month.getFullYear(), month.getMonth(), 1) : lastDayOfMonth(month));
    control.markAsDirty();
    picker.close();
  }

  run(): void {
    this.form.get('reason')!.updateValueAndValidity();
    if (!this.canRun || !this.check.submit()) {
      return;
    }
    const v = this.form.value;
    const startDate = this.iso(v.start);
    this.submitting = true;
    this.actionError = '';
    this.action = this.gipsService.submitJob({
      compositeId: this.compositeId, startDate, endDate: this.iso(v.end), rematch: !!v.rematch, reason: v.reason?.trim() || null
    }).pipe(finalize(() => this.submitting = false)).subscribe({
      next: job => {
        if (job.rematch) {
          this.rematchStarted.emit(startDate);
        }
        this.form.patchValue({rematch: false, reason: ''});
        this.form.markAsPristine();
        this.form.markAsUntouched();
        this.check.submitted = false;
        this.show([job, ...this.jobs.filter(j => j.jobId !== job.jobId)]);
      },
      error: error => this.actionError = apiErrorMessage(error)
    });
  }

  cancel(job: GipsJob): void {
    this.act(job, this.gipsService.cancelJob(job.jobId));
  }

  retry(job: GipsJob): void {
    this.act(job, this.gipsService.retryJob(job.jobId));
  }

  refresh(): void {
    this.load?.unsubscribe();
    this.load = this.gipsService.recentJobs(this.compositeId).subscribe({
      next: jobs => this.show(jobs),
      error: error => {
        this.loaded = true;
        this.refreshError = apiErrorMessage(error);
      }
    });
  }

  trackJob(_: number, job: GipsJob): number {
    return job.jobId;
  }

  private act(job: GipsJob, call: Observable<GipsJob>): void {
    this.busyJobId = job.jobId;
    this.actionError = '';
    this.action = call.pipe(finalize(() => this.busyJobId = null)).subscribe({
      next: updated => this.show(this.jobs.map(j => j.jobId === updated.jobId ? updated : j)),
      error: error => {
        this.actionError = apiErrorMessage(error);
        this.refresh();
      }
    });
  }

  private show(jobs: GipsJob[]): void {
    const active = this.jobs.filter(isActive).map(j => j.jobId);
    this.jobs = jobs ?? [];
    this.loaded = true;
    this.refreshError = '';
    if (this.anyActive && !this.poll) {
      this.poll = timer(POLL_MS, POLL_MS).pipe(
        // a failed refresh is shown and the polling carries on: the backend may be restarting
        switchMap(() => this.gipsService.recentJobs(this.compositeId).pipe(catchError(error => {
          this.refreshError = apiErrorMessage(error);
          return EMPTY;
        })))
      ).subscribe(latest => this.show(latest));
    } else if (!this.anyActive) {
      this.stopPolling();
    }
    if (active.some(id => !this.jobs.some(j => j.jobId === id && isActive(j)))) {
      this.calculated.emit();
    }
  }

  /** The months not calculated yet; empty when there are none */
  private suggestNext(): void {
    const {membersTo, account} = this.composite;
    let start: Date | null = null;
    if (membersTo) {
      const last = localDate(membersTo);
      start = new Date(last.getFullYear(), last.getMonth() + 1, 1);
    } else if (account?.inceptionDate) {
      const inception = localDate(account.inceptionDate);
      start = new Date(inception.getFullYear(), inception.getMonth(), 1);
    }
    const open = start !== null && start < this.maxDate;
    this.form.reset({start: open ? start : null, end: open ? this.maxDate : null, rematch: false, reason: ''});
    this.check.submitted = false;
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = undefined;
  }

  private iso(date: Date): string {
    return formatDate(date, 'yyyy-MM-dd', this.locale);
  }
}
