/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate} from '@angular/common';
import {AbstractControl, FormBuilder, FormGroup, UntypedFormControl, ValidationErrors, Validators} from '@angular/forms';
import {MatDatepicker} from '@angular/material/datepicker';
import {Observable, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormCheck, today} from '../../common/form-validation/form-validation';
import {MODEL_FEE_MAX_RATE, MODEL_FEE_REASON_MAX_LENGTH, ModelFee} from '../data/composite';
import {localDate} from '../data/dates';
import {numberField, parseNumber} from '../data/numbers';
import {AlertService} from '../../../../services/alert.service';
import {CompositeService} from '../services/composite.service';

const MESSAGES: [string, string][] = [
  ['monthStart', 'The first day of a month'],
  ['number', 'Enter a number, e.g. 0.75'],
  ['range', `From 0 to ${MODEL_FEE_MAX_RATE}`],
  ['decimals', 'At most 4 decimals'],
  ['reason', 'Required for past months']
];

const monthStart = (control: AbstractControl): ValidationErrors | null =>
  control.value instanceof Date && control.value.getDate() !== 1 ? {monthStart: true} : null;

/**
 * An account's model fees: yearly rates, each from one month until the next one starts. Net returns take 1/12 of
 * the rate in force off each month. Every add, change and remove is saved at once; one that reaches past months
 * needs a reason, since it changes net returns that may have been reported.
 */
@Component({
  selector: 'app-model-fees',
  templateUrl: './model-fees.component.html',
  styleUrls: ['./model-fees.component.css'],
  standalone: false
})
export class ModelFeesComponent implements OnChanges, OnDestroy {
  @Input({required: true}) accountId!: number;

  readonly reasonMaxLength = MODEL_FEE_REASON_MAX_LENGTH;
  readonly addForm: FormGroup;
  readonly addCheck: FormCheck;
  /** The row being changed: its new rate (not used by a removal) and the reason */
  readonly rowForm: FormGroup;
  readonly rowCheck: FormCheck;

  /** Latest first */
  fees: ModelFee[] = [];
  loading = false;
  /** The fees couldn't be loaded, which isn't the same as having none */
  failed = false;
  /** A change is being saved */
  busy = false;
  note = '';
  /** The first month whose net returns the last change made out of date (yyyy-MM-dd), or null */
  recalculateFrom: string | null = null;
  /** The row being changed or removed, or null */
  active: { fee: ModelFee, removing: boolean } | null = null;

  private request?: Subscription;
  private change?: Subscription;

  constructor(formBuilder: FormBuilder, private compositeService: CompositeService, private alerts: AlertService,
              @Inject(LOCALE_ID) private locale: string) {
    const rate = () => new UntypedFormControl('', [Validators.required, numberField({min: 0, max: MODEL_FEE_MAX_RATE, decimals: 4})]);
    const reason = (from: () => Date | null) => new UntypedFormControl('', [Validators.maxLength(MODEL_FEE_REASON_MAX_LENGTH),
      control => isPast(from()) && !control.value?.trim() ? {reason: true} : null]);
    this.addForm = formBuilder.group({
      from: new UntypedFormControl(null, [Validators.required, monthStart]),
      rate: rate(),
      reason: reason(() => this.addForm?.get('from')!.value ?? null)
    });
    this.addForm.get('from')!.valueChanges.subscribe(() => this.addForm.get('reason')!.updateValueAndValidity());
    this.addCheck = new FormCheck(this.addForm, MESSAGES);
    this.rowForm = formBuilder.group({
      rate: rate(),
      reason: reason(() => this.active ? localDate(this.active.fee.effectiveFrom) : null)
    });
    this.rowCheck = new FormCheck(this.rowForm, MESSAGES);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['accountId']) {
      this.change?.unsubscribe();
      this.fees = [];
      this.resetAdd();
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.change?.unsubscribe();
  }

  /** Something typed that isn't saved */
  get dirty(): boolean {
    return this.addForm.dirty || (!!this.active && this.rowForm.dirty);
  }

  /** The new fee starts in a month that is over */
  get addIsPast(): boolean {
    return isPast(this.addForm.get('from')!.value);
  }

  get rowIsPast(): boolean {
    return !!this.active && isPast(localDate(this.active.fee.effectiveFrom));
  }

  /** The saved fees, with whatever was typed put aside */
  reload(): void {
    this.resetAdd();
    this.load();
  }

  private load(): void {
    this.request?.unsubscribe();
    this.active = null;
    this.note = '';
    this.recalculateFrom = null;
    this.loadFees();
  }

  private loadFees(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.failed = false;
    this.request = this.compositeService.findModelFees(this.accountId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({next: fees => this.fees = fees ?? [], error: () => this.failed = true});
  }

  /** The calendar asks for a month only and fills in its first day */
  onMonth(month: Date, picker: MatDatepicker<Date>): void {
    const from = this.addForm.get('from')!;
    from.setValue(new Date(month.getFullYear(), month.getMonth(), 1));
    from.markAsDirty();
    picker.close();
  }

  add(): void {
    if (this.busy || !this.addCheck.submit()) {
      return;
    }
    const v = this.addForm.value;
    const from = formatDate(v.from, 'yyyy-MM-dd', this.locale);
    const rate = parseNumber(v.rate)!;
    this.save(this.compositeService.addModelFee(this.accountId, {effectiveFrom: from, annualRatePct: rate, reason: text(v.reason)}),
      from, `Added ${rate}% from ${this.show(from)}`, () => this.resetAdd());
  }

  edit(fee: ModelFee): void {
    this.open(fee, false);
  }

  askRemove(fee: ModelFee): void {
    this.open(fee, true);
  }

  cancel(): void {
    this.active = null;
  }

  saveRow(): void {
    if (this.busy || !this.active) {
      return;
    }
    const {fee, removing} = this.active;
    // a removal doesn't use the rate, which keeps the stored value
    if (!this.rowCheck.submit()) {
      return;
    }
    const reason = text(this.rowForm.value.reason);
    const from = fee.effectiveFrom;
    if (removing) {
      this.save(this.compositeService.removeModelFee(this.accountId, fee, reason), from,
        `Removed ${fee.annualRatePct}% from ${this.show(from)}`);
      return;
    }
    const rate = parseNumber(this.rowForm.value.rate)!;
    this.save(this.compositeService.updateModelFee(this.accountId, {...fee, annualRatePct: rate, reason}), from,
      `Changed the fee from ${this.show(from)} to ${rate}%`);
  }

  private open(fee: ModelFee, removing: boolean): void {
    this.active = {fee, removing};
    // the stored reason was for an earlier change, so it isn't filled in
    this.rowForm.reset({rate: String(fee.annualRatePct), reason: ''});
    this.rowCheck.submitted = false;
  }

  private save(request: Observable<unknown>, from: string, done: string, after?: () => void): void {
    this.busy = true;
    this.note = '';
    this.change = request.pipe(finalize(() => this.busy = false)).subscribe({
      next: () => {
        // an earlier refusal no longer applies
        this.alerts.clear();
        this.note = done;
        // several changes in a row: the earliest month counts
        if (isPast(localDate(from)) && (!this.recalculateFrom || from < this.recalculateFrom)) {
          this.recalculateFrom = from;
        }
        this.active = null;
        after?.();
        this.loadFees();
      },
      // the page alert shows the API's message, e.g. a month that already has a fee
      error: () => undefined
    });
  }

  private resetAdd(): void {
    this.addForm.reset({from: null, rate: '', reason: ''});
    this.addCheck.submitted = false;
  }

  private show(iso: string): string {
    return formatDate(localDate(iso), 'MM/dd/yyyy', this.locale);
  }
}

/** Before the current month, as the API checks it */
function isPast(from: Date | null): boolean {
  const now = today();
  return from instanceof Date && from < new Date(now.getFullYear(), now.getMonth(), 1);
}

function text(value: string | null): string | null {
  return value?.trim() || null;
}
