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
  BLEND_SUB_TYPE, CurrencyOption, EDITABLE_ACCOUNT_TYPES, FUND_OF_FUNDS_TYPE, FUND_TYPE, REGION_CODE_GROUP, RETURN_TYPE_CODE_GROUP, STYLE_CODE_GROUP, INDEX_TYPE} from '../data/account';
import {localDate} from '../data/dates';
import {AccountService} from '../services/account.service';
import {CacheResult} from '../../../../models/cache-result';
import {CompositeSettingsComponent} from '../composite-settings/composite-settings.component';
import {ModelFeesComponent} from '../model-fees/model-fees.component';
import {BlendVersionsComponent} from '../blend-versions/blend-versions.component';
import {UsedInBlendsComponent} from '../used-in-blends/used-in-blends.component';
import {AlertService} from '../../../../services/alert.service';
import {SectionLink} from '../../../common/section-rail/section-rail.component';

/** The Account screen's sections, picked in its left rail */
export type AccountSection = 'main' | 'fundOfFunds' | 'gips' | 'composite' | 'blend' | 'usedInBlends';

/** The rail's links, in order; an account shows those of its type */
export const ACCOUNT_SECTIONS: SectionLink<AccountSection>[] = [
  {section: 'main', name: 'Main', icon: 'bi-card-text', title: 'Classification and performance'},
  {section: 'fundOfFunds', name: 'Fund of funds', icon: 'bi-diagram-3', title: 'Fund of funds membership'},
  {section: 'gips', name: 'GIPS', icon: 'bi-award', title: 'Whether the Fund can be in a composite'},
  {section: 'composite', name: 'Composite', icon: 'bi-collection', title: 'GIPS settings and model fees'},
  {section: 'blend', name: 'Blend', icon: 'bi-pie-chart', title: 'Versions and rebalances'},
  {section: 'usedInBlends', name: 'Used in blends', icon: 'bi-link-45deg', title: 'Blend versions with this Index in them'}
];

/** The Account card's fields, always in view; every other checked field is in Main */
const ACCOUNT_CARD_FIELDS = ['accountCode', 'accountName', 'accountTypeId', 'subTypeCode', 'active'];

/** Starting values for a new account: a Fund with the Default codes, active */
const NEW_ACCOUNT: AccountDetail = {
  accountId: 0, accountCode: '', accountName: '', accountTypeId: 'ACTY01', subTypeCode: null, styleId: 'DEFAULT', assetId: 'DEFAULT',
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
  /** The section picked under the Account card; Main when the account has no such section */
  section: AccountSection = 'main';

  /** A saved Composite's cards, which save on their own */
  @ViewChild(CompositeSettingsComponent) private settingsCard?: CompositeSettingsComponent;
  @ViewChild(ModelFeesComponent) private feesCard?: ModelFeesComponent;
  @ViewChild(BlendVersionsComponent) private blendCard?: BlendVersionsComponent;
  @ViewChild(UsedInBlendsComponent) private usedInBlendsCard?: UsedInBlendsComponent;

  private changed = false;
  private request?: Subscription;
  private readonly subscriptions = new Subscription();

  constructor(formBuilder: FormBuilder, private accountService: AccountService, private alerts: AlertService,
              @Inject(LOCALE_ID) private locale: string) {
    this.form = formBuilder.group({
      accountCode: new UntypedFormControl('', [Validators.required, codeFormat]),
      accountName: new UntypedFormControl('', [Validators.required, Validators.maxLength(ACCOUNT_NAME_MAX_LENGTH)]),
      accountTypeId: new UntypedFormControl('', [Validators.required]),
      /** '' for none; only offered when the type has sub-types, and set once, on create */
      subTypeCode: new UntypedFormControl(''),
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
    // a sub-type belongs to one type, so picking another type clears it
    this.subscriptions.add(this.form.get('accountTypeId')!.valueChanges.subscribe(() => {
      const subType = this.form.get('subTypeCode')!;
      if (subType.value && !this.subTypeOptions.some(o => o.id === subType.value)) {
        subType.setValue('');
      }
    }));
    // a blend is a benchmark itself, so it has no default benchmark
    this.subscriptions.add(this.form.get('subTypeCode')!.valueChanges.subscribe(subType => {
      if (subType === BLEND_SUB_TYPE) {
        this.form.get('defaultBenchmark')!.setValue(null);
      }
    }));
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

  /** The form type's sub-types, plus the account's own when it isn't one a user can pick */
  get subTypeOptions(): AccountOption[] {
    const options = [...(this.accountTypes.find(t => t.id === this.formType)?.subTypes ?? [])];
    const own = this.account?.subTypeCode;
    if (own && !options.some(o => o.id === own)) {
      options.push({id: own, name: own});
    }
    return options;
  }

  /** The Sub-type select: only for a type that has sub-types, or an account that has one */
  get showSubType(): boolean {
    return this.subTypeOptions.length > 0;
  }

  /** A blended benchmark, saved or about to be */
  get isBlend(): boolean {
    return (this.form?.get('subTypeCode')!.value ?? '') === BLEND_SUB_TYPE;
  }

  get isComposite(): boolean {
    return this.formType === COMPOSITE_TYPE;
  }

  /** What decides whether an account can be in a composite, so only for a Fund */
  get showFundFlags(): boolean {
    return this.formType === FUND_TYPE;
  }

  /** The type is picked when the account is created and never changes: composites, results and benchmarks depend on it */
  get typeLockReason(): string | null {
    return this.account ? 'Set when the account is created.' : null;
  }

  /** The Member funds card: for a saved fund of funds */
  get showMembers(): boolean {
    return this.account?.accountTypeId === FUND_OF_FUNDS_TYPE;
  }

  /** Members can be changed once the account is saved as a fund of funds; 0 until then */
  get memberAccountId(): number {
    return this.account?.accountTypeId === FUND_OF_FUNDS_TYPE ? this.account.accountId : 0;
  }

  /** The Member of card: for a saved Fund */
  get showMemberOf(): boolean {
    return !!this.account && this.account.accountTypeId === FUND_TYPE;
  }

  /** The Used in blends card: for a saved plain Index */
  get showUsedInBlends(): boolean {
    return !!this.account && this.account.accountTypeId === INDEX_TYPE && !this.account.subTypeCode;
  }

  /** Blend versions using this Index, from the Used in blends card; 0 until it has loaded */
  usedInBlends = 0;

  /** Turning off an Index that blends use is allowed, with a warning */
  get warnInactiveInBlends(): boolean {
    return this.showUsedInBlends && this.usedInBlends > 0 && !this.form.controls.active.value;
  }

  /** The Blend section: for a saved blend */
  get showBlend(): boolean {
    return this.account?.subTypeCode === BLEND_SUB_TYPE;
  }

  /** The blend's versions can be edited once the account is saved as a blend; 0 until then */
  get blendAccountId(): number {
    return this.account?.subTypeCode === BLEND_SUB_TYPE ? this.account.accountId : 0;
  }

  /** The GIPS settings and Model fees cards: for a saved Composite */
  get showComposite(): boolean {
    return !!this.account && this.account.accountTypeId === COMPOSITE_TYPE;
  }

  /** The rail's links: Main, then those of the account's type. A section that saves on its own needs the saved account */
  get sections(): SectionLink<AccountSection>[] {
    return ACCOUNT_SECTIONS.filter(s => this.hasSection(s.section))
      .map(s => s.section === 'usedInBlends' ? {...s, count: this.usedInBlends} : s);
  }

  hasSection(section: AccountSection): boolean {
    switch (section) {
      case 'main':
        return true;
      case 'fundOfFunds':
        return this.showMembers || this.showMemberOf;
      case 'gips':
        return this.showFundFlags;
      case 'composite':
        return this.showComposite;
      case 'blend':
        return this.showBlend;
      case 'usedInBlends':
        return this.showUsedInBlends;
    }
  }

  /** The section in view */
  get shown(): AccountSection {
    return this.hasSection(this.section) ? this.section : 'main';
  }

  showSection(section: string): void {
    this.section = section as AccountSection;
  }

  onMemberCountChange(count: number): void {
    if (this.account) {
      this.account = {...this.account, memberCount: count};
      this.changed = true;
    }
  }

  /** Opens another account (from Member of), after asking about unsaved edits */
  openAccount(accountId: number): void {
    if (this.confirmDiscard()) {
      this.alerts.clear();
      this.savedNote = '';
      this.account = null;
      this.accountId = accountId;
      this.section = 'main';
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
    if (account?.accountId !== this.account?.accountId) {
      // the Used in blends card reports again for the new account
      this.usedInBlends = 0;
    }
    this.account = account;
    const value = account ?? NEW_ACCOUNT;
    this.form.reset({
      accountCode: value.accountCode,
      accountName: value.accountName,
      accountTypeId: value.accountTypeId,
      subTypeCode: value.subTypeCode ?? '',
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

  /** The type and sub-type are picked on create and never change */
  private updateTypeLock(): void {
    for (const name of ['accountTypeId', 'subTypeCode']) {
      const control = this.form.get(name)!;
      if (this.typeLockReason) {
        control.disable({emitEvent: false});
      } else {
        control.enable({emitEvent: false});
      }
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
      // set on create only; null on update keeps the stored one
      subTypeCode: this.account ? null : (v.subTypeCode || null),
      styleId: v.styleId,
      assetId: v.assetId,
      regionId: v.regionId,
      returnTypeCode: v.returnTypeCode,
      currencyId: Number(v.currencyId) || 0,
      active: !!v.active,
      perfInceptionDate: v.perfInceptionDate ? formatDate(v.perfInceptionDate, 'yyyy-MM-dd', this.locale) : null,
      // a blend has none: 0 also removes one stored before
      defaultBenchmarkId: this.isBlend ? 0 : (v.defaultBenchmark?.id ?? 0),
      // only a Fund shows these; any other type leaves them as stored
      discretionary: this.showFundFlags ? !!v.discretionary : null,
      feePaying: this.showFundFlags ? !!v.feePaying : null,
      lastModifiedDate: this.account?.lastModifiedDate ?? null
    };
  }

  save(): void {
    if (this.saving) {
      return;
    }
    if (!this.check.submit()) {
      // the messages are under the fields: bring Main into view when they are there
      if (Object.entries(this.form.controls).some(([name, c]) => c.invalid && !ACCOUNT_CARD_FIELDS.includes(name))) {
        this.section = 'main';
      }
      return;
    }
    this.saving = true;
    this.accountService.saveAccount(this.toDetail())
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: saved => {
          const created = this.isNew;
          this.show(saved);
          // a new fund of funds, composite or blend goes on to what it is made of
          if (created) {
            this.section = this.showMembers ? 'fundOfFunds' : this.showComposite ? 'composite' : this.showBlend ? 'blend' : this.section;
          }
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
      if (this.blendAccountId) {
        this.blendCard?.load();
      }
      this.usedInBlendsCard?.load();
    }
  }

  back(): void {
    if (this.confirmDiscard()) {
      this.alerts.clear();
      this.closed.emit(this.changed);
    }
  }

  private confirmDiscard(): boolean {
    const dirty = this.form.dirty || !!this.settingsCard?.dirty || !!this.feesCard?.dirty || !!this.blendCard?.dirty;
    return !dirty || window.confirm('Discard your changes to this account?');
  }
}
