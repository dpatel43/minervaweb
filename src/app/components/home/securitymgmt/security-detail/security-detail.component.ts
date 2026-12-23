/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnDestroy, OnInit, Output} from '@angular/core';
import {formatDate} from '@angular/common';
import {AbstractControl, FormBuilder, FormGroup, UntypedFormControl, ValidationErrors, Validators} from '@angular/forms';
import {Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormCheck, FormValidators} from '../../common/form-validation/form-validation';
import {AlertService} from '../../../../services/alert.service';
import {
  BOND_TYPE_ALIAS, BondTerms, Coupon, COUPON_FREQUENCIES, DAY_COUNTS, SECURITY_NAME_MAX_LENGTH, SecurityDetail,
  SecurityTypeOption, TICKER_PATTERN
} from '../data/security';
import {
  ClassificationSchemeItem, CodePick, emptyMappings, pickOfMapping, SecurityClassification
} from '../data/classification';
import {SecurityService} from '../services/security.service';
import {ClassificationService} from '../services/classification.service';

const tickerFormat = (control: AbstractControl): ValidationErrors | null =>
  control.value && !TICKER_PATTERN.test(control.value) ? {tickerFormat: true} : null;

/** On the bond group: the maturity is after the issue date */
const maturityAfterIssue = (group: AbstractControl): ValidationErrors | null => {
  const issue = group.get('issueDate')?.value;
  const maturity = group.get('maturityDate')?.value;
  return issue instanceof Date && maturity instanceof Date && maturity <= issue ? {maturityOrder: true} : null;
};

/** On the bond group: a zero-coupon bond has a rate of 0, and a bond with coupons a rate above 0 */
const rateMatchesFrequency = (group: AbstractControl): ValidationErrors | null => {
  const rate = group.get('couponRate')?.value;
  const frequency = group.get('couponFrequency')?.value;
  if (rate === null || rate === '' || rate === undefined) {
    return null;
  }
  return (Number(frequency) === 0) !== (Number(rate) === 0) ? {rateFrequency: true} : null;
};

/**
 * One security, new or existing, on the Security screen. The ticker is set once, on create, since feeds find
 * securities by it. Save sends the last-modified time that was loaded, and the API refuses the save if someone
 * else saved the security since; its message shows in the page alert.
 */
@Component({
  selector: 'app-security-detail',
  templateUrl: './security-detail.component.html',
  styleUrls: ['./security-detail.component.css'],
  standalone: false
})
export class SecurityDetailComponent implements OnInit, OnDestroy {
  /** The security to edit; 0 starts a new one */
  @Input({required: true}) securityId!: number;
  /** Back to the list; true when anything was saved, so the list reloads */
  @Output() closed = new EventEmitter<boolean>();

  readonly nameMaxLength = SECURITY_NAME_MAX_LENGTH;
  readonly form: FormGroup;
  readonly check: FormCheck;

  securityTypes: SecurityTypeOption[] = [];
  /** One row per classification scheme the security can be mapped in (the form's classifications group, by scheme) */
  mappings: SecurityClassification[] = [];
  /** The active schemes, for a new security's rows */
  private schemes: ClassificationSchemeItem[] = [];
  readonly frequencies = COUPON_FREQUENCIES;
  readonly dayCounts = DAY_COUNTS;
  /** The saved bond's coupons, worked out by the API; empty for any other security */
  coupons: Coupon[] = [];
  couponsLoading = false;

  /** The security as last loaded or saved; null while a new one isn't saved yet */
  security: SecurityDetail | null = null;
  loading = false;
  saving = false;
  /** Shown after a save, while the form has no newer edits */
  savedNote = '';

  private changed = false;
  private request?: Subscription;
  private couponRequest?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private securityService: SecurityService, private alerts: AlertService,
              private classificationService: ClassificationService, @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      ticker: new UntypedFormControl('', [Validators.required, tickerFormat]),
      securityName: new UntypedFormControl('', [Validators.required, Validators.maxLength(SECURITY_NAME_MAX_LENGTH)]),
      securityTypeId: new UntypedFormControl('', [Validators.required]),
      // a control per scheme ('s' + schemeId): the CodePick, or null for none
      classifications: formBuilder.group({}),
      country: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
      currency: new UntypedFormControl(null, [Validators.required, FormValidators.picked]),
      active: new UntypedFormControl(true),
      // checked only for a bond: disabled for every other type
      bond: formBuilder.group({
        couponRate: new UntypedFormControl(null, [Validators.required, Validators.min(0), Validators.max(100)]),
        couponFrequency: new UntypedFormControl(2, [Validators.required]),
        dayCount: new UntypedFormControl(DAY_COUNTS[0], [Validators.required]),
        issueDate: new UntypedFormControl(null, [Validators.required]),
        firstCouponDate: new UntypedFormControl(null),
        maturityDate: new UntypedFormControl(null, [Validators.required])
      }, {validators: [maturityAfterIssue, rateMatchesFrequency]})
    });
    this.check = new FormCheck(this.form, [
      ['tickerFormat', 'Capitals, digits and . & _ -, up to 20'],
      ['maxlength', `At most ${SECURITY_NAME_MAX_LENGTH} characters`],
      ['min', 'At least 0'],
      ['max', 'At most 100']
    ]);
    this.subscriptions.add(this.form.get('securityTypeId')!.valueChanges.subscribe(() => this.enableBond()));
  }

  ngOnInit(): void {
    // a message about another security's save doesn't apply here
    this.alerts.clear();
    this.enableBond();
    this.subscriptions.add(this.securityService.findSecurityTypes().subscribe({
      next: types => {
        this.securityTypes = types ?? [];
        this.enableBond();
        // a new security starts as the first type that can be set (Common Stock)
        if (!this.security && !this.form.get('securityTypeId')!.value) {
          this.form.get('securityTypeId')!.reset(this.typeOptions[0]?.securityTypeId ?? '');
        }
      },
      error: () => undefined
    }));
    this.subscriptions.add(this.classificationService.findSchemes().subscribe({
      next: schemes => {
        this.schemes = schemes ?? [];
        // a new security's rows come from the schemes; a loaded one brings its own
        if (!this.security && !this.form.get('classifications')!.dirty) {
          this.showMappings(emptyMappings(this.schemes));
        }
      },
      error: () => undefined
    }));
    if (this.securityId) {
      this.load();
    } else {
      this.show(null);
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.couponRequest?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  get isNew(): boolean {
    return !this.security?.securityId;
  }

  get title(): string {
    return this.security ? `${this.security.ticker} · ${this.security.securityName}` : 'New security';
  }

  get canSave(): boolean {
    return this.form.dirty && !this.saving && !this.loading;
  }

  /** Whether the type picked is Bond, which has bond terms */
  get isBond(): boolean {
    const id = Number(this.form.get('securityTypeId')!.value);
    return this.securityTypes.some(t => t.securityTypeId === id && t.alias === BOND_TYPE_ALIAS);
  }

  /** The bond's errors that belong to no one field, for under the dates */
  get bondError(): string | null {
    const group = this.form.get('bond')!;
    if (!this.isBond || !(group.touched || this.check.submitted)) {
      return null;
    }
    if (group.errors?.['maturityOrder']) {
      return 'The maturity date must be after the issue date.';
    }
    if (group.errors?.['rateFrequency']) {
      return 'A zero-coupon bond has a rate of 0, and a bond with coupons a rate above 0.';
    }
    return null;
  }

  /** Coupons still to be paid, from today */
  get upcomingCoupons(): Coupon[] {
    const today = formatDate(new Date(), 'yyyy-MM-dd', this.locale);
    return this.coupons.filter(c => c.paymentDate >= today);
  }

  /** The bond's terms are checked only when the type is Bond */
  private enableBond(): void {
    const bond = this.form.get('bond')!;
    if (this.isBond && bond.disabled) {
      bond.enable({emitEvent: false});
    } else if (!this.isBond && bond.enabled) {
      bond.disable({emitEvent: false});
    }
  }

  /** The types that can be set, plus the security's own type when it is a system one */
  get typeOptions(): SecurityTypeOption[] {
    const editable = this.securityTypes.filter(t => t.editable);
    const own = this.security?.securityTypeId;
    if (own != null && !editable.some(t => t.securityTypeId === own)) {
      editable.push(this.securityTypes.find(t => t.securityTypeId === own) ?? {securityTypeId: own, alias: '', name: String(own), editable: false});
    }
    return editable;
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.securityService.findSecurity(this.security?.securityId || this.securityId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: security => {
          this.show(security);
          // e.g. "changed by someone else": no longer true once the newer version is loaded
          this.alerts.clear();
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  /** Puts a security (or a new one, for null) into the form, with nothing left to save */
  private show(security: SecurityDetail | null): void {
    this.security = security;
    this.form.reset({
      ticker: security?.ticker ?? '',
      securityName: security?.securityName ?? '',
      securityTypeId: security?.securityTypeId ?? this.typeOptions[0]?.securityTypeId ?? '',
      country: security?.countryId ? {id: security.countryId, displayValue: security.countryName ?? String(security.countryId)} : null,
      currency: security?.currencyId ? {id: security.currencyId, displayValue: security.currencyName ?? String(security.currencyId)} : null,
      active: security?.active ?? true,
      bond: {
        couponRate: security?.bond?.couponRate ?? null,
        couponFrequency: security?.bond?.couponFrequency ?? 2,
        dayCount: security?.bond?.dayCount ?? DAY_COUNTS[0],
        issueDate: security?.bond?.issueDate ? localDate(security.bond.issueDate) : null,
        firstCouponDate: security?.bond?.firstCouponDate ? localDate(security.bond.firstCouponDate) : null,
        maturityDate: security?.bond?.maturityDate ? localDate(security.bond.maturityDate) : null
      }
    });
    this.showMappings(security?.classifications ?? emptyMappings(this.schemes));
    this.enableBond();
    this.loadCoupons();
    const ticker = this.form.get('ticker')!;
    if (security) {
      ticker.disable({emitEvent: false});
    } else {
      ticker.enable({emitEvent: false});
    }
    this.check.submitted = false;
  }

  /** A picker per scheme; an inactive scheme's code shows but can't change */
  private showMappings(mappings: SecurityClassification[]): void {
    this.mappings = mappings;
    const group = new FormGroup<Record<string, UntypedFormControl>>({});
    for (const mapping of mappings) {
      group.addControl(this.mappingKey(mapping), new UntypedFormControl({value: pickOfMapping(mapping), disabled: !mapping.schemeActive}));
    }
    this.form.setControl('classifications', group, {emitEvent: false});
  }

  mappingKey(mapping: SecurityClassification): string {
    return 's' + mapping.schemeId;
  }

  /** A saved security's classifications were changed: its stored results keep the old grouping until recalculated */
  get classificationsChanged(): boolean {
    return !!this.security && !!this.form.get('classifications')?.dirty;
  }

  /** The saved bond's coupons; none for any other security */
  private loadCoupons(): void {
    this.couponRequest?.unsubscribe();
    this.coupons = [];
    if (!this.security?.securityId || !this.security.bond) {
      return;
    }
    this.couponsLoading = true;
    this.couponRequest = this.securityService.findCoupons(this.security.securityId)
      .pipe(finalize(() => this.couponsLoading = false))
      .subscribe({next: coupons => this.coupons = coupons ?? [], error: () => undefined});
  }

  /** Tickers are capitals: what's typed is upper-cased as it goes in */
  onTickerInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const upper = input.value.toUpperCase();
    if (upper !== input.value) {
      const at = input.selectionStart;
      this.form.get('ticker')!.setValue(upper);
      input.setSelectionRange(at, at);
    }
  }

  /** The form as the API takes it; the loaded last-modified time goes back for the API's check */
  toDetail(): SecurityDetail {
    const v = this.form.getRawValue();
    return {
      securityId: this.security?.securityId ?? 0,
      ticker: (v.ticker ?? '').trim(),
      securityName: (v.securityName ?? '').trim(),
      securityTypeId: Number(v.securityTypeId),
      // ignored by the API when classifications are sent
      sectorCode: null,
      countryId: v.country?.id ?? 0,
      currencyId: v.currency?.id ?? 0,
      active: !!v.active,
      lastModifiedDate: this.security?.lastModifiedDate ?? null,
      bond: this.isBond ? this.toBond(v.bond) : null,
      // exactly these codes; an inactive scheme isn't sent, so it keeps its code
      classifications: this.mappings.filter(m => m.schemeActive).map(m => {
        const pick: CodePick | null = v.classifications?.[this.mappingKey(m)] ?? null;
        return {...m, codeId: pick?.codeId ?? null};
      })
    };
  }

  private toBond(v: any): BondTerms {
    const iso = (date: Date | null) => date ? formatDate(date, 'yyyy-MM-dd', this.locale) : null;
    return {
      couponRate: Number(v.couponRate),
      couponFrequency: Number(v.couponFrequency),
      dayCount: v.dayCount,
      issueDate: iso(v.issueDate)!,
      firstCouponDate: iso(v.firstCouponDate),
      maturityDate: iso(v.maturityDate)!
    };
  }

  save(): void {
    if (this.saving || !this.check.submit()) {
      return;
    }
    this.saving = true;
    this.securityService.saveSecurity(this.toDetail())
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          const created = this.isNew;
          this.show(saved);
          this.changed = true;
          this.savedNote = created ? 'Security created' : 'Changes saved';
        },
        // the page alert shows the API's message, e.g. a ticker that is taken or a newer save by someone else
        error: () => undefined
      });
  }

  reload(): void {
    if (this.confirmDiscard()) {
      this.savedNote = '';
      this.load();
    }
  }

  back(): void {
    if (this.confirmDiscard()) {
      this.alerts.clear();
      this.closed.emit(this.changed);
    }
  }

  private confirmDiscard(): boolean {
    return !this.form.dirty || window.confirm('Discard your changes to this security?');
  }
}

/** A yyyy-MM-dd date as local midnight, as the datepicker uses */
function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
