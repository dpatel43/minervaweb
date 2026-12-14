/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, Inject, Input, LOCALE_ID, OnChanges, OnDestroy, SimpleChanges} from '@angular/core';
import {formatDate, formatNumber} from '@angular/common';
import {AbstractControl, FormBuilder, FormGroup, UntypedFormControl, Validators} from '@angular/forms';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormCheck, FormValidators, today} from '../../common/form-validation/form-validation';
import {COMPOSITE_TEXT_MAX_LENGTH, CompositeSettings} from '../data/composite';
import {localDate} from '../data/dates';
import {numberField, parseNumber} from '../data/numbers';
import {AlertService} from '../../../../services/alert.service';
import {CompositeService} from '../services/composite.service';

/** 13 digits and 2 decimals: the most a JavaScript number holds exactly */
const MAX_MIN_ASSETS = 9_999_999_999_999.99;

const notBlank = (control: { value: unknown }) => String(control.value ?? '').trim() ? null : {required: true};

/** The other date of the examined period: both or neither */
const withOther = (other: string) => (control: AbstractControl) =>
  !control.value && control.parent?.get(other)?.value ? {required: true} : null;

/**
 * A composite's GIPS settings, beside its account on the Account screen. They have their own Save, and the API
 * refuses it when someone else saved them since they were loaded; its message shows in the page alert.
 */
@Component({
  selector: 'app-composite-settings',
  templateUrl: './composite-settings.component.html',
  styleUrls: ['./composite-settings.component.css'],
  standalone: false
})
export class CompositeSettingsComponent implements OnChanges, OnDestroy {
  /** The composite, already saved as an account */
  @Input({required: true}) accountId!: number;
  /** Its base currency, which the minimum size is in */
  @Input() currencyName = '';

  readonly textMaxLength = COMPOSITE_TEXT_MAX_LENGTH;
  readonly today = today();
  readonly form: FormGroup;
  readonly check: FormCheck;

  /** The settings as last loaded or saved; null until they are loaded */
  settings: CompositeSettings | null = null;
  loading = false;
  saving = false;
  savedNote = '';

  private request?: Subscription;
  private readonly links = new Subscription();

  constructor(formBuilder: FormBuilder, private compositeService: CompositeService, private alerts: AlertService,
              @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      creationDate: new UntypedFormControl(null, [Validators.required, FormValidators.notFuture]),
      description: new UntypedFormControl('', [notBlank, Validators.maxLength(COMPOSITE_TEXT_MAX_LENGTH)]),
      minAssets: new UntypedFormControl('', [numberField({above: 0, max: MAX_MIN_ASSETS, decimals: 2})]),
      cashFlowLimitPct: new UntypedFormControl('', [numberField({above: 0, max: 100, decimals: 2})]),
      benchmarkDescription: new UntypedFormControl('', [Validators.maxLength(COMPOSITE_TEXT_MAX_LENGTH)]),
      feeSchedule: new UntypedFormControl('', [Validators.maxLength(COMPOSITE_TEXT_MAX_LENGTH)]),
      noBenchmarkReason: new UntypedFormControl('', [Validators.maxLength(COMPOSITE_TEXT_MAX_LENGTH)]),
      // the examined period
      start: new UntypedFormControl(null, [withOther('end')]),
      end: new UntypedFormControl(null, [withOther('start'), FormValidators.notFuture])
    }, {validators: FormValidators.dateOrder()});
    // each date decides whether the other one is needed
    for (const [field, other] of [['start', 'end'], ['end', 'start']]) {
      this.links.add(this.form.get(field)!.valueChanges.subscribe(() => this.form.get(other)!.updateValueAndValidity({emitEvent: false})));
    }
    this.check = new FormCheck(this.form, [
      ['number', 'Enter a number'],
      ['decimals', 'At most 2 decimals'],
      ['maxlength', `At most ${COMPOSITE_TEXT_MAX_LENGTH} characters`]
    ]);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['accountId']) {
      this.settings = null;
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.links.unsubscribe();
  }

  /** Never saved: no job can run yet */
  get isNew(): boolean {
    return !!this.settings && this.settings.version == null;
  }

  get dirty(): boolean {
    return this.form.dirty;
  }

  get canSave(): boolean {
    return this.form.dirty && !this.saving && !this.loading;
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.savedNote = '';
    this.request = this.compositeService.findSettings(this.accountId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({next: settings => this.show(settings), error: () => undefined});
  }

  /** The limits have their own messages; the shared ones don't say what they are */
  numberError(field: 'minAssets' | 'cashFlowLimitPct'): string | null {
    if (this.form.get(field)!.hasError('range') && (this.form.get(field)!.touched || this.check.submitted)) {
      return field === 'minAssets' ? 'More than 0, at most 13 digits' : 'More than 0%, at most 100%';
    }
    return this.check.error(field);
  }

  save(): void {
    if (this.saving || !this.settings || !this.check.submit()) {
      return;
    }
    this.saving = true;
    this.request?.unsubscribe();
    this.request = this.compositeService.saveSettings(this.accountId, this.toSettings())
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          // an earlier refusal no longer applies
          this.alerts.clear();
          this.show(saved);
          this.savedNote = 'Settings saved';
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  private show(settings: CompositeSettings): void {
    this.settings = settings;
    this.form.reset({
      creationDate: settings.creationDate ? localDate(settings.creationDate) : null,
      description: settings.description ?? '',
      minAssets: this.numberText(settings.minAssets),
      cashFlowLimitPct: this.numberText(settings.cashFlowLimitPct),
      benchmarkDescription: settings.benchmarkDescription ?? '',
      feeSchedule: settings.feeSchedule ?? '',
      noBenchmarkReason: settings.noBenchmarkReason ?? '',
      start: settings.examinedFrom ? localDate(settings.examinedFrom) : null,
      end: settings.examinedTo ? localDate(settings.examinedTo) : null
    });
    this.check.submitted = false;
  }

  private toSettings(): CompositeSettings {
    const v = this.form.value;
    const text = (value: string | null) => value?.trim() || null;
    return {
      creationDate: formatDate(v.creationDate, 'yyyy-MM-dd', this.locale),
      description: text(v.description),
      minAssets: parseNumber(v.minAssets),
      cashFlowLimitPct: parseNumber(v.cashFlowLimitPct),
      benchmarkDescription: text(v.benchmarkDescription),
      feeSchedule: text(v.feeSchedule),
      noBenchmarkReason: text(v.noBenchmarkReason),
      examinedFrom: v.start ? formatDate(v.start, 'yyyy-MM-dd', this.locale) : null,
      examinedTo: v.end ? formatDate(v.end, 'yyyy-MM-dd', this.locale) : null,
      version: this.settings?.version ?? null
    };
  }

  private numberText(value: number | null): string {
    return value == null ? '' : formatNumber(value, this.locale, '1.0-2');
  }
}
