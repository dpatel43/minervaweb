/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Inject, Input, LOCALE_ID, OnDestroy, OnInit, Output, ViewChild} from '@angular/core';
import {formatDate} from '@angular/common';
import {AbstractControl, FormBuilder, FormGroup, UntypedFormControl, ValidationErrors, Validators} from '@angular/forms';
import {Observable, Subscription} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {FormCheck, FormValidators} from '../../common/form-validation/form-validation';
import {
  ACCOUNT_CODE_PATTERN, ACCOUNT_NAME_MAX_LENGTH, ASSET_CODE_GROUP, AccountDetail, AccountOption, COMPOSITE_TYPE,
  CurrencyOption, EDITABLE_ACCOUNT_TYPES, FUND_OF_FUNDS_TYPE, FUND_TYPE, INDEX_TYPE, REGION_CODE_GROUP, RETURN_TYPE_CODE_GROUP, STYLE_CODE_GROUP
} from '../data/account';
import {localDate} from '../data/dates';
import {AccountService} from '../services/account.service';
import {CacheResult} from '../../../../models/cache-result';
import {CompositeSettingsComponent} from '../composite-settings/composite-settings.component';
import {ModelFeesComponent} from '../model-fees/model-fees.component';
import {AlertService} from '../../../../services/alert.service';

/** Starting values for a new account: a Fund with the Default codes, active */
const NEW_ACCOUNT: AccountDetail = {
  accountId: 0, accountCode: '', accountName: '', accountTypeId: 'ACTY01', styleId: 'DEFAULT', assetId: 'DEFAULT',
  regionId: 'DEFAULT', returnTypeCode: 'DEFAULT', currencyId: 0, active: true, perfInceptionDate: null,
  defaultBenchmarkId: null, discretionary: true, feePaying: true
};

const codeFormat = (control: AbstractControl): ValidationErrors | null =>
  control.value && !ACCOUNT_CODE_PATTERN.test(control.value) ? {codeFormat: true} : null;

/**
 * One account, new or existing, on the Account screen. The code is set once, on create, since feeds find
 * accounts by code. Save sends the last-modified time that was loaded, and the API refuses the save if someone
 * else saved the account since; its message shows in the page alert.
 */
@Component({
  selector: 'app-account-detail',
  templateUrl: './account-detail.component.html',
  styleUrls: ['./account-detail.component.css'],
  standalone: false
})
export class AccountDetailComponent implements OnInit, OnDestroy {
  /** The account to edit; 0 starts a new one */
  @Input({required: true}) accountId!: number;
  /** Back to the list; true when anything was saved, so the list reloads */
  @Output() closed = new EventEmitter<boolean>();

  readonly nameMaxLength = ACCOUNT_NAME_MAX_LENGTH;
  readonly form: FormGroup;
  readonly check: FormCheck;

  accountTypes: AccountOption[] = [];
  styles: AccountOption[] = [];
  assets: AccountOption[] = [];
  regions: AccountOption[] = [];
  returnTypes: AccountOption[] = [];
  /** Every currency a user can pick, by code */
  currencies: CurrencyOption[] = [];

  /** The account as last loaded or saved; null while a new one isn't saved yet */
  account: AccountDetail | null = null;
  loading = false;
  saving = false;
  readonly findIndexes: (text: string) => Observable<CacheResult<number>[]>;
  /** Shown after a save, while the form has no newer edits */
  savedNote = '';

  /** A saved Composite's cards, which save on their own */
  @ViewChild(CompositeSettingsComponent) private settingsCard?: CompositeSettingsComponent;
  @ViewChild(ModelFeesComponent) private feesCard?: ModelFeesComponent;

  private changed = false;
  private request?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private accountService: AccountService, private alerts: AlertService,
              @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      accountCode: new UntypedFormControl('', [Validators.required, codeFormat]),
      accountName: new UntypedFormControl('', [Validators.required, Validators.maxLength(ACCOUNT_NAME_MAX_LENGTH)]),
      accountTypeId: new UntypedFormControl('', [Validators.required]),
      styleId: new UntypedFormControl('', [Validators.required]),
      assetId: new UntypedFormControl('', [Validators.required]),
      regionId: new UntypedFormControl('', [Validators.required]),
      returnTypeCode: new UntypedFormControl('', [Validators.required]),
      /** The base currency: positions, transactions and returns are in it. 0 = none picked */
      currencyId: new UntypedFormControl(0, [Validators.required, Validators.min(1)]),
      active: new UntypedFormControl(true),
      /** A Date, or null for every date */
      perfInceptionDate: new UntypedFormControl(null, [control => this.isComposite ? Validators.required(control) : null]),
      /** An Index picked from the list, or null for none */
      defaultBenchmark: new UntypedFormControl(null, [FormValidators.picked]),
      discretionary: new UntypedFormControl(true),
      feePaying: new UntypedFormControl(true)
    });
    this.findIndexes = text => this.accountService.findIndexes(text);
    // a composite needs an inception date and the other types don't
    this.subscriptions.add(this.form.get('accountTypeId')!.valueChanges
      .subscribe(() => this.form.get('perfInceptionDate')!.updateValueAndValidity()));
    this.check = new FormCheck(this.form, [
      ['codeFormat', 'Up to 20 capital letters, digits and _'],
      ['maxlength', `At most ${ACCOUNT_NAME_MAX_LENGTH} characters`],
      // the base currency's "none picked" (0)
      ['min', 'Required']
    ]);
  }

  ngOnInit(): void {
    // a message about another account's save doesn't apply here
    this.alerts.clear();
    const options = (target: (o: AccountOption[]) => void) => ({next: target, error: () => undefined});
    this.subscriptions.add(this.accountService.findAccountTypes().subscribe(options(o => this.accountTypes = o)));
    this.subscriptions.add(this.accountService.findCodes(STYLE_CODE_GROUP).subscribe(options(o => this.styles = o)));
    this.subscriptions.add(this.accountService.findCodes(ASSET_CODE_GROUP).subscribe(options(o => this.assets = o)));
    this.subscriptions.add(this.accountService.findCodes(REGION_CODE_GROUP).subscribe(options(o => this.regions = o)));
    this.subscriptions.add(this.accountService.findCodes(RETURN_TYPE_CODE_GROUP).subscribe(options(o => this.returnTypes = o)));
    this.subscriptions.add(this.accountService.findCurrencies().subscribe({next: c => this.currencies = c ?? [], error: () => undefined}));
    if (this.accountId) {
      this.load();
    } else {
      this.show(null);
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  get isNew(): boolean {
    return !this.account?.accountId;
  }

  get title(): string {
    return this.account ? `${this.account.accountCode} · ${this.account.accountName}` : 'New account';
  }

  get canSave(): boolean {
    return this.form.dirty && !this.saving && !this.loading;
  }

  /** The picked currencies, plus the account's own when it isn't one a user can pick (e.g. hidden since) */
  get currencyOptions(): CurrencyOption[] {
    const id = this.account?.currencyId;
    if (id && !this.currencies.some(c => c.currencyId === id)) {
      return [{currencyId: id, code: '', name: this.account?.currencyName ?? String(id)}, ...this.currencies];
    }
    return this.currencies;
  }

  /** The type as the form has it now, saved or not */
  get formType(): string {
    return this.form?.get('accountTypeId')!.value;
  }

  get isComposite(): boolean {
    return this.formType === COMPOSITE_TYPE;
  }

  /** An index isn't compared with another one */
  get showGips(): boolean {
    return this.formType !== INDEX_TYPE;
  }

  /** What decides whether an account can be in a composite, so only for a Fund */
  get showFundFlags(): boolean {
    return this.formType === FUND_TYPE;
  }

  /** A fund of funds keeps its type while it has members, a Fund once it is a member, and a Composite always */
  get typeLockReason(): string | null {
    if (this.account?.accountTypeId === COMPOSITE_TYPE) {
      return 'A Composite keeps its type.';
    }
    if (this.account?.accountTypeId === FUND_OF_FUNDS_TYPE && (this.account.memberCount ?? 0) > 0) {
      return 'Locked while this fund of funds has members.';
    }
    if (this.account?.accountTypeId === FUND_TYPE && (this.account.memberOfCount ?? 0) > 0) {
      return 'Locked while this Fund is, or was, a member of a fund of funds or a composite.';
    }
    return null;
  }

  /** The Member funds card: for a fund of funds, or an account about to become one */
  get showMembers(): boolean {
    return this.formType === FUND_OF_FUNDS_TYPE;
  }

  /** Members can be changed once the account is saved as a fund of funds; 0 until then */
  get memberAccountId(): number {
    return this.account?.accountTypeId === FUND_OF_FUNDS_TYPE ? this.account.accountId : 0;
  }

  /** The Member of card: for a saved Fund */
  get showMemberOf(): boolean {
    return !!this.account && this.account.accountTypeId === FUND_TYPE;
  }

  /** The GIPS settings and Model fees cards: for a saved Composite */
  get showComposite(): boolean {
    return !!this.account && this.account.accountTypeId === COMPOSITE_TYPE;
  }

  onMemberCountChange(count: number): void {
    if (this.account) {
      this.account = {...this.account, memberCount: count};
      this.changed = true;
      this.updateTypeLock();
    }
  }

  /** Opens another account (from Member of), after asking about unsaved edits */
  openAccount(accountId: number): void {
    if (this.confirmDiscard()) {
      this.alerts.clear();
      this.savedNote = '';
      this.account = null;
      this.accountId = accountId;
      this.load();
    }
  }

  /** Fund, Index and Fund of funds; Composite only for a new account or one that is a Composite */
  get typeOptions(): AccountOption[] {
    const editable = this.accountTypes.filter(t => EDITABLE_ACCOUNT_TYPES.includes(t.id));
    const own = this.account ? this.account.accountTypeId : COMPOSITE_TYPE;
    if (own && !EDITABLE_ACCOUNT_TYPES.includes(own)) {
      editable.push(this.accountTypes.find(t => t.id === own) ?? {id: own, name: own});
    }
    return editable;
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.accountService.findAccount(this.account?.accountId || this.accountId)
      .pipe(finalize(() => this.loading = false))
      .subscribe({
        next: account => {
          this.show(account);
          // e.g. "changed by someone else": no longer true once the newer version is loaded
          this.alerts.clear();
        },
        // the page alert shows the API's message
        error: () => undefined
      });
  }

  /** Puts an account (or a new one, for null) into the form, with nothing left to save */
  private show(account: AccountDetail | null): void {
    this.account = account;
    const value = account ?? NEW_ACCOUNT;
    this.form.reset({
      accountCode: value.accountCode,
      accountName: value.accountName,
      accountTypeId: value.accountTypeId,
      styleId: value.styleId,
      assetId: value.assetId,
      regionId: value.regionId,
      returnTypeCode: value.returnTypeCode,
      currencyId: value.currencyId ?? 0,
      active: value.active,
      perfInceptionDate: value.perfInceptionDate ? localDate(value.perfInceptionDate) : null,
      defaultBenchmark: value.defaultBenchmarkId
        ? {id: value.defaultBenchmarkId, displayValue: value.defaultBenchmarkName ?? String(value.defaultBenchmarkId)} : null,
      discretionary: value.discretionary ?? true,
      feePaying: value.feePaying ?? true
    });
    const code = this.form.get('accountCode')!;
    if (account) {
      code.disable({emitEvent: false});
    } else {
      code.enable({emitEvent: false});
    }
    this.updateTypeLock();
    this.check.submitted = false;
  }

  private updateTypeLock(): void {
    const type = this.form.get('accountTypeId')!;
    if (this.typeLockReason) {
      type.disable({emitEvent: false});
    } else {
      type.enable({emitEvent: false});
    }
  }

  /** Codes are capitals: what's typed is upper-cased as it goes in */
  onCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const upper = input.value.toUpperCase();
    if (upper !== input.value) {
      const at = input.selectionStart;
      this.form.get('accountCode')!.setValue(upper);
      input.setSelectionRange(at, at);
    }
  }

  /** The form as the API takes it; the loaded last-modified time goes back for the API's check */
  toDetail(): AccountDetail {
    const v = this.form.getRawValue();
    return {
      accountId: this.account?.accountId ?? 0,
      accountCode: (v.accountCode ?? '').trim(),
      accountName: (v.accountName ?? '').trim(),
      accountTypeId: v.accountTypeId,
      styleId: v.styleId,
      assetId: v.assetId,
      regionId: v.regionId,
      returnTypeCode: v.returnTypeCode,
      currencyId: Number(v.currencyId) || 0,
      active: !!v.active,
      perfInceptionDate: v.perfInceptionDate ? formatDate(v.perfInceptionDate, 'yyyy-MM-dd', this.locale) : null,
      // a field the type doesn't show is left as it is stored
      defaultBenchmarkId: this.showGips ? v.defaultBenchmark?.id ?? 0 : null,
      discretionary: this.showFundFlags ? !!v.discretionary : null,
      feePaying: this.showFundFlags ? !!v.feePaying : null,
      lastModifiedDate: this.account?.lastModifiedDate ?? null
    };
  }

  save(): void {
    if (this.saving || !this.check.submit()) {
      return;
    }
    this.saving = true;
    this.accountService.saveAccount(this.toDetail())
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          const created = this.isNew;
          this.show(saved);
          this.changed = true;
          this.savedNote = created ? 'Account created' : 'Changes saved';
        },
        // the page alert shows the API's message, e.g. a code that is taken or a newer save by someone else
        error: () => undefined
      });
  }

  reload(): void {
    if (this.confirmDiscard()) {
      this.savedNote = '';
      this.load();
      this.settingsCard?.load();
      this.feesCard?.reload();
    }
  }

  back(): void {
    if (this.confirmDiscard()) {
      this.alerts.clear();
      this.closed.emit(this.changed);
    }
  }

  private confirmDiscard(): boolean {
    const dirty = this.form.dirty || !!this.settingsCard?.dirty || !!this.feesCard?.dirty;
    return !dirty || window.confirm('Discard your changes to this account?');
  }
}
