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
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {lastDayOfMonth, localDate, monthEnd, monthStart} from '../../../accountmgmt/data/dates';
import {FormCheck, FormValidators, today} from '../../../common/form-validation/form-validation';
import {MONTH_MESSAGES, REASON_MAX_LENGTH, RematchSetup} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {JobFollower} from '../../services/job-follower';

/**
 * Starts a composite's monthly jobs and follows them. Which months a job may have is checked by the API, whose message shows above the list.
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

  readonly reasonMaxLength = REASON_MAX_LENGTH;
  /** The last day of the last month that is over */
  readonly maxDate = new Date(today().getFullYear(), today().getMonth(), 0);
  readonly form: UntypedFormGroup;
  readonly check: FormCheck;

  readonly follower: JobFollower;
  submitting = false;

  private compositeId = 0;
  private request?: Subscription;

  constructor(private gipsService: GipsService, @Inject(LOCALE_ID) private locale: string) {
    this.follower = new JobFollower(gipsService, () => this.gipsService.recentJobs(this.compositeId), () => this.calculated.emit());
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
      this.request?.unsubscribe();
      this.follower.reset();
      this.suggestNext();
      this.follower.refresh();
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
    this.request?.unsubscribe();
    this.follower.stop();
  }

  get canRun(): boolean {
    return this.composite.version != null && !this.submitting && !this.follower.anyActive;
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
    this.submitting = true;
    this.follower.actionError = '';
    this.request = this.gipsService.submitJob({
      compositeId: this.compositeId, startDate: this.iso(v.start), endDate: this.iso(v.end), rematch: !!v.rematch, reason: v.reason?.trim() || null
    }).pipe(finalize(() => this.submitting = false)).subscribe({
      next: job => {
        this.form.patchValue({rematch: false, reason: ''});
        this.form.markAsPristine();
        this.form.markAsUntouched();
        this.check.submitted = false;
        this.follower.add(job);
      },
      error: error => this.follower.actionError = apiErrorMessage(error)
    });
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

  private iso(date: Date): string {
    return formatDate(date, 'yyyy-MM-dd', this.locale);
  }
}
