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
import {PageEvent} from '@angular/material/paginator';
import {Observable, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {CacheResult} from '../../../../../models/cache-result';
import {AlertService} from '../../../../../services/alert.service';
import {lastDayOfMonth, monthEnd, monthStart} from '../../../accountmgmt/data/dates';
import {AccountService} from '../../../accountmgmt/services/account.service';
import {FormCheck, FormValidators} from '../../../common/form-validation/form-validation';
import {MemberOverride, MONTH_MESSAGES, OverrideAction, REASON_MAX_LENGTH, RematchSetup} from '../../data/gips';
import {GipsService} from '../../services/gips.service';

const notBlank = (control: { value: unknown }) => String(control.value ?? '').trim() ? null : {required: true};

/**
 * The exceptions to a composite's rule: an account kept in or out for some months, with the reason. They are never
 * changed or deleted, only cancelled, so the list is also their history. The API checks them (Funds only, no
 * non-discretionary account included, no overlap); its message shows in the page alert.
 */
@Component({
  selector: 'app-gips-exceptions',
  templateUrl: './gips-exceptions.component.html',
  styleUrls: ['./gips-exceptions.component.css'],
  standalone: false
})
export class GipsExceptionsComponent implements OnChanges, OnDestroy {
  @Input({required: true}) compositeId!: number;
  /** A change reached months already built: they keep their members until the accounts are matched again */
  @Output() rematchNeeded = new EventEmitter<RematchSetup>();

  readonly reasonMaxLength = REASON_MAX_LENGTH;
  readonly pageSizeOptions = [25, 50, 100];
  readonly actions: { value: OverrideAction, label: string }[] = [
    {value: 'EXCLUDE', label: 'Leave out'}, {value: 'INCLUDE', label: 'Include'}
  ];
  readonly findFunds: (text: string) => Observable<CacheResult<number>[]>;
  readonly form = new UntypedFormGroup({
    member: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
    action: new UntypedFormControl('EXCLUDE'),
    start: new UntypedFormControl(null, [Validators.required, monthStart]),
    end: new UntypedFormControl(null, [monthEnd]),
    reason: new UntypedFormControl('', [notBlank, Validators.maxLength(REASON_MAX_LENGTH)])
  }, {validators: FormValidators.dateOrder()});
  readonly check = new FormCheck(this.form, MONTH_MESSAGES);
  readonly cancelForm = new UntypedFormGroup({
    reason: new UntypedFormControl('', [notBlank, Validators.maxLength(REASON_MAX_LENGTH)])
  });
  readonly cancelCheck = new FormCheck(this.cancelForm);

  rows: MemberOverride[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 25;
  loading = false;
  loaded = false;
  /** A change is being saved */
  busy = false;
  note = '';
  /** The exception whose cancelling is being confirmed */
  cancellingId: number | null = null;

  private request?: Subscription;
  private change?: Subscription;

  constructor(private gipsService: GipsService, accountService: AccountService, private alerts: AlertService,
              @Inject(LOCALE_ID) private locale: string) {
    this.findFunds = text => accountService.findAllFunds(text);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['compositeId']) {
      this.change?.unsubscribe();
      this.pageIndex = 0;
      this.note = '';
      this.cancellingId = null;
      this.resetForm();
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.change?.unsubscribe();
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.gipsService.findOverrides(this.compositeId, this.pageIndex, this.pageSize)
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

  onPage(event: PageEvent): void {
    this.pageIndex = event.pageSize !== this.pageSize ? 0 : event.pageIndex;
    this.pageSize = event.pageSize;
    this.load();
  }

  onMonth(field: 'start' | 'end', month: Date, picker: MatDatepicker<Date>): void {
    this.form.get(field)!.setValue(field === 'start' ? new Date(month.getFullYear(), month.getMonth(), 1) : lastDayOfMonth(month));
    picker.close();
  }

  actionLabel(action: OverrideAction): string {
    return action === 'INCLUDE' ? 'Included' : 'Left out';
  }

  add(): void {
    if (this.busy || !this.check.submit()) {
      return;
    }
    const v = this.form.value;
    const iso = (date: Date) => formatDate(date, 'yyyy-MM-dd', this.locale);
    this.save(this.gipsService.addOverride(this.compositeId, {
      memberId: v.member.id, action: v.action, startDate: iso(v.start), endDate: v.end ? iso(v.end) : null, reason: v.reason.trim()
    }), saved => {
      this.note = `Added: ${saved.memberCode} is ${saved.action === 'INCLUDE' ? 'included' : 'left out'}`;
      this.pageIndex = 0;
      this.resetForm();
    }, v.reason.trim());
  }

  askCancel(override: MemberOverride): void {
    this.cancellingId = override.overrideId;
    this.cancelForm.reset({reason: ''});
    this.cancelCheck.submitted = false;
  }

  cancel(override: MemberOverride): void {
    if (this.busy || !this.cancelCheck.submit()) {
      return;
    }
    const reason = this.cancelForm.value.reason.trim();
    this.save(this.gipsService.cancelOverride(this.compositeId, override.overrideId, reason), () => {
      this.note = `Cancelled the exception for ${override.memberCode}`;
      this.cancellingId = null;
    }, reason);
  }

  private save(request: Observable<MemberOverride>, done: (saved: MemberOverride) => void, reason: string): void {
    this.busy = true;
    this.note = '';
    this.change = request.pipe(finalize(() => this.busy = false)).subscribe({
      next: saved => {
        // an earlier refusal no longer applies
        this.alerts.clear();
        done(saved);
        if (saved.rematchFrom) {
          this.rematchNeeded.emit({from: saved.rematchFrom, reason});
        }
        this.load();
      },
      error: () => undefined
    });
  }

  private resetForm(): void {
    this.form.reset({member: null, action: 'EXCLUDE', start: null, end: null, reason: ''});
    this.check.submitted = false;
  }
}
