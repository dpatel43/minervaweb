/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {HomeModule} from '../../home.module';
import {AccountDetail} from '../data/account';
import {AccountMembersComponent} from '../account-members/account-members.component';
import {AccountMemberOfComponent} from '../account-member-of/account-member-of.component';
import {AccountService} from '../services/account.service';
import {CompositeService} from '../services/composite.service';
import {CompositeSettingsComponent} from '../composite-settings/composite-settings.component';
import {ModelFeesComponent} from '../model-fees/model-fees.component';
import {BlendVersionsComponent} from '../blend-versions/blend-versions.component';
import {BlendService} from '../services/blend.service';
import {UsedInBlendsComponent} from '../used-in-blends/used-in-blends.component';
import {AccountDetailComponent} from './account-detail.component';
import {AlertService} from '../../../../services/alert.service';

describe('AccountDetailComponent', () => {
  let component: AccountDetailComponent;
  let fixture: ComponentFixture<AccountDetailComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;
  let uses: jasmine.Spy;
  let findMembers: jasmine.Spy;
  let findMemberOf: jasmine.Spy;
  let findSettings: jasmine.Spy;
  let findModelFees: jasmine.Spy;

  const sp500: AccountDetail = {
    accountId: 100009, accountCode: 'SP500', accountName: 'S&P 500', accountTypeId: 'INDEX', styleId: 'LOW_CAP',
    assetId: 'BALANCED', regionId: 'ASIA', returnTypeCode: 'LINKED', currencyId: 1, currencyName: 'US Dollar', active: true,
    perfInceptionDate: '2026-03-16',
    createDate: '2026-11-23T02:54:03', lastModifiedDate: '2026-11-29T14:57:27'
  };

  const create = (accountId: number) => {
    fixture = TestBed.createComponent(AccountDetailComponent);
    component = fixture.componentInstance;
    component.accountId = accountId;
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccountDetailComponent, AccountMembersComponent, AccountMemberOfComponent, CompositeSettingsComponent,
        ModelFeesComponent, BlendVersionsComponent, UsedInBlendsComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(AccountService);
    find = spyOn(service, 'findAccount').and.returnValue(of(sp500));
    uses = spyOn(TestBed.inject(BlendService), 'findUses').and.returnValue(of({content: [], totalElements: 0} as any));
    save = spyOn(service, 'saveAccount').and.callFake((a: AccountDetail) =>
      of({...a, accountId: a.accountId || 300001, currencyName: 'US Dollar', lastModifiedDate: '2026-11-30T09:00:00'}));
    spyOn(service, 'findAccountTypes').and.returnValue(of([
      {id: 'ACTY03', name: 'Composite'}, {id: 'ACTY01', name: 'Fund'}, {id: 'ACTY02', name: 'Fund of funds'},
      {id: 'INDEX', name: 'Index', subTypes: [{id: 'BLEND', name: 'Blended Benchmark'}]}]));
    spyOn(service, 'findCodes').and.returnValue(of([{id: 'DEFAULT', name: 'Default'}, {id: 'ASIA', name: 'Asia'}]));
    spyOn(service, 'findCurrencies').and.returnValue(of([
      {currencyId: 2, code: 'EUR', name: 'European Euro'}, {currencyId: 1, code: 'USD', name: 'US Dollar'}]));
    const emptyPage = {content: [], totalElements: 0, totalPages: 0, last: true, first: true, size: 25, sort: '', numberOfElements: 0};
    findMembers = spyOn(service, 'findMembers').and.returnValue(of(emptyPage));
    findMemberOf = spyOn(service, 'findMemberOf').and.returnValue(of(emptyPage));
    const composites = TestBed.inject(CompositeService);
    findSettings = spyOn(composites, 'findSettings').and.returnValue(of({
      creationDate: '2022-01-15', description: 'Growth', minAssets: null, cashFlowLimitPct: null, benchmarkDescription: null,
      feeSchedule: null, noBenchmarkReason: null, examinedFrom: null, examinedTo: null, version: 0
    }));
    findModelFees = spyOn(composites, 'findModelFees').and.returnValue(of([]));
  });

  it('starts a new account as an active Fund with the Default codes and an editable code', () => {
    create(0);

    expect(find).not.toHaveBeenCalled();
    expect(component.title).toBe('New account');
    expect(component.form.get('accountCode')!.enabled).toBeTrue();
    expect(component.form.getRawValue()).toEqual(jasmine.objectContaining(
      {accountTypeId: 'ACTY01', styleId: 'DEFAULT', regionId: 'DEFAULT', returnTypeCode: 'DEFAULT', currencyId: 0, active: true}));
    expect(component.typeOptions.map(t => t.name)).toEqual(['Fund', 'Fund of funds', 'Index', 'Composite']);
    expect(component.canSave).toBeFalse();
  });

  it('loads an existing account with its code read-only', () => {
    create(100009);

    expect(find).toHaveBeenCalledOnceWith(100009);
    expect(component.title).toBe('SP500 · S&P 500');
    expect(component.form.get('accountCode')!.disabled).toBeTrue();
    expect(component.form.value.currencyId).toBe(1);
    const id: HTMLInputElement = fixture.nativeElement.querySelector('#accountRecordId');
    expect(id.value).toBe('100009');
    expect(id.readOnly).toBeTrue();
  });

  const railNames = () => (Array.from(fixture.nativeElement.querySelectorAll('app-section-rail .rail-links .rail-name')) as HTMLElement[])
    .map(l => l.textContent!.trim());
  const isShown = (id: string) => {
    const section: HTMLElement | null = fixture.nativeElement.querySelector('#' + id);
    return !!section && !section.hidden;
  };

  it('puts the Account card on top and Main under it, opening on Main', () => {
    create(100009);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelector('#accountCard #accountCode')).not.toBeNull();
    expect(page.querySelector('#accountCard #styleId')).toBeNull();
    expect(page.querySelector('#mainSection #styleId')).not.toBeNull();
    expect(page.querySelector('#mainSection #perfInceptionDate')).not.toBeNull();
    expect(page.querySelector('app-section-rail .rail-link.active')!.textContent).toContain('Main');
    expect(component.shown).toBe('main');
    expect(isShown('mainSection')).toBeTrue();
  });

  it("shows the links of the account's type, and only Main and GIPS on a new account", () => {
    spyOn(TestBed.inject(BlendService), 'findBlend').and.returnValue(
      of({rebalanceFrequency: null, versions: [], version: null, lockedThrough: null}));
    const links: [Partial<AccountDetail>, string[]][] = [
      [{accountTypeId: 'ACTY01'}, ['Main', 'Fund of funds', 'GIPS']],
      [{accountTypeId: 'ACTY02'}, ['Main', 'Fund of funds']],
      [{accountTypeId: 'ACTY03'}, ['Main', 'Composite']],
      [{accountTypeId: 'INDEX', subTypeCode: 'BLEND'}, ['Main', 'Blend']],
      [{accountTypeId: 'INDEX'}, ['Main', 'Used in blends']]];
    for (const [type, names] of links) {
      find.and.returnValue(of({...sp500, memberCount: 0, memberOfCount: 0, ...type}));
      create(100009);
      fixture.detectChanges();
      expect(railNames()).withContext(JSON.stringify(type)).toEqual(names);
    }

    create(0);
    expect(railNames()).toEqual(['Main', 'GIPS']);
    for (const accountTypeId of ['ACTY02', 'ACTY03', 'INDEX']) {
      component.form.patchValue({accountTypeId, subTypeCode: accountTypeId === 'INDEX' ? 'BLEND' : ''});
      fixture.detectChanges();
      expect(railNames()).withContext(accountTypeId).toEqual(['Main']);
    }
  });

  it('switches sections, keeping the hidden ones, and falls back to Main when the type loses one', () => {
    create(0);
    (fixture.nativeElement.querySelectorAll('app-section-rail .rail-links .rail-link')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.shown).toBe('gips');
    expect(isShown('gipsSection')).toBeTrue();
    expect(isShown('mainSection')).toBeFalse();
    expect(fixture.nativeElement.querySelector('#mainSection #styleId')).not.toBeNull();

    component.form.patchValue({accountTypeId: 'INDEX'});
    fixture.detectChanges();
    expect(component.shown).toBe('main');
    expect(isShown('mainSection')).toBeTrue();
  });

  it("brings Main into view when Save finds a problem there, and stays put when it's on the Account card", () => {
    create(0);
    component.showSection('gips');
    component.form.patchValue({accountCode: 'GROWTH_EQ', accountName: 'Growth'});

    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.shown).toBe('main');

    component.showSection('gips');
    component.form.patchValue({currencyId: 1, accountName: ''});
    component.save();
    expect(component.shown).toBe('gips');
  });

  it('counts the blend versions using a plain Index on its link', () => {
    uses.and.returnValue(of({content: [], totalElements: 2} as any));
    create(100009);
    fixture.detectChanges();
    fixture.detectChanges();

    const link: HTMLElement = fixture.nativeElement.querySelectorAll('app-section-rail .rail-links .rail-link')[1];
    expect(link.querySelector('.rail-name')!.textContent!.trim()).toBe('Used in blends');
    expect(link.querySelector('.rail-count')!.textContent!.trim()).toBe('2');
  });

  it('opens another account on Main', () => {
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY01', memberCount: 0, memberOfCount: 1}));
    create(100010);
    component.showSection('fundOfFunds');
    expect(component.shown).toBe('fundOfFunds');

    component.openAccount(300001);

    expect(component.section).toBe('main');
  });

  it("doesn't offer Composite to an existing account, and locks the type of a Composite", () => {
    create(100009);
    expect(component.typeOptions.map(t => t.name)).toEqual(['Fund', 'Fund of funds', 'Index']);

    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY03'}));
    create(100009);
    fixture.detectChanges();

    expect(component.typeOptions.map(t => t.name)).toEqual(['Fund', 'Fund of funds', 'Index', 'Composite']);
    expect(component.form.get('accountTypeId')!.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('#typeLock').textContent).toContain('Set when the account is created.');
  });

  it('needs an inception date for a Composite only, and explains its rule', () => {
    create(0);
    component.form.patchValue({accountCode: 'US_LCG', accountName: 'US Large Cap Growth', currencyId: 1, accountTypeId: 'ACTY03'});
    component.form.markAsDirty();
    fixture.detectChanges();

    component.save();
    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('perfInceptionDate')).toBe('Required');
    expect(fixture.nativeElement.querySelector('#compositeRule')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#discretionary')).toBeNull();

    component.form.patchValue({accountTypeId: 'ACTY01'});
    expect(component.form.valid).toBeTrue();

    component.form.patchValue({accountTypeId: 'ACTY03', perfInceptionDate: new Date(2020, 0, 1),
      defaultBenchmark: {id: 100009, displayValue: 'SP500 · S&P 500'}});
    component.save();
    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({accountTypeId: 'ACTY03', perfInceptionDate: '2020-01-01',
      defaultBenchmarkId: 100009, discretionary: null, feePaying: null}));
  });

  it("loads and saves a Fund's benchmark and flags, and 0 removes the benchmark", () => {
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY01', defaultBenchmarkId: 100008, defaultBenchmarkName: 'MSCI World',
      discretionary: false, feePaying: true}));
    create(100010);
    fixture.detectChanges();

    expect(component.form.value.defaultBenchmark).toEqual({id: 100008, displayValue: 'MSCI World'});
    expect(fixture.nativeElement.querySelector('#discretionary').checked).toBeFalse();
    expect(component.toDetail()).toEqual(jasmine.objectContaining({defaultBenchmarkId: 100008, discretionary: false, feePaying: true}));

    component.form.patchValue({defaultBenchmark: null, discretionary: true, feePaying: false});
    expect(component.toDetail()).toEqual(jasmine.objectContaining({defaultBenchmarkId: 0, discretionary: true, feePaying: false}));
  });

  it("doesn't save a benchmark that isn't picked from the list", () => {
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY01'}));
    create(100010);
    component.form.patchValue({defaultBenchmark: 'msci'});
    component.form.markAsDirty();

    component.save();

    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('defaultBenchmark')).toBe('Pick one from the list');
  });

  it('shows no GIPS card for an index and leaves its stored values alone', () => {
    create(100009);

    expect(fixture.nativeElement.querySelector('#gipsCard')).toBeNull();
    expect(component.toDetail()).toEqual(jasmine.objectContaining({discretionary: null, feePaying: null}));
    // any type can have a default benchmark
    expect(fixture.nativeElement.querySelector('#defaultBenchmark')).not.toBeNull();
    component.form.patchValue({defaultBenchmark: {id: 100008, displayValue: 'MSCI World'}});
    expect(component.toDetail().defaultBenchmarkId).toBe(100008);
  });

  it('does not save until the fields are valid, and says why', () => {
    create(0);
    component.form.patchValue({accountCode: 'new fund', accountName: 'x'.repeat(41)});
    component.form.markAsDirty();

    component.save();
    fixture.detectChanges();

    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('accountCode')).toBe('Up to 20 capital letters, digits and _');
    expect(component.check.error('accountName')).toBe('At most 40 characters');
    expect(component.check.error('currencyId')).toBe('Required');
  });

  it('upper-cases the code as it is typed', () => {
    create(0);
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#accountCode');
    input.value = 'growth_eq';
    input.dispatchEvent(new Event('input'));

    expect(component.form.value.accountCode).toBe('GROWTH_EQ');
  });

  it('creates the account, then shows it as saved with the code locked', () => {
    create(0);
    const id: HTMLInputElement = fixture.nativeElement.querySelector('#accountRecordId');
    expect(id.value).toBe('');
    component.form.patchValue({accountCode: 'GROWTH_EQ', accountName: ' Growth Equity ', currencyId: 1});
    component.form.markAsDirty();

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining(
      {accountId: 0, accountCode: 'GROWTH_EQ', accountName: 'Growth Equity', currencyId: 1, active: true, lastModifiedDate: null}));
    expect(component.account?.accountId).toBe(300001);
    expect(component.form.get('accountCode')!.disabled).toBeTrue();
    expect(component.form.dirty).toBeFalse();
    expect(component.savedNote).toBe('Account created');
    fixture.detectChanges();
    expect(id.value).toBe('300001');
  });

  it('sends the loaded last-modified time with an update, and keeps the edits when the save is refused', () => {
    create(100009);
    component.form.patchValue({accountName: 'S&P 500 Index', active: false});
    component.form.markAsDirty();
    save.and.returnValue(throwError(() => new Error('changed by someone else')));

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining(
      {accountId: 100009, accountCode: 'SP500', accountName: 'S&P 500 Index', active: false, lastModifiedDate: '2026-11-29T14:57:27'}));
    expect(component.form.value.accountName).toBe('S&P 500 Index');
    expect(component.form.dirty).toBeTrue();
    expect(component.saving).toBeFalse();
  });

  it('asks before going back with unsaved changes, and tells the list whether anything was saved', () => {
    create(100009);
    const closed = spyOn(component.closed, 'emit');
    const confirm = spyOn(window, 'confirm').and.returnValue(false);

    component.form.patchValue({accountName: 'Changed'});
    component.form.markAsDirty();
    component.back();
    expect(confirm).toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();

    component.save();
    component.back();
    expect(closed).toHaveBeenCalledOnceWith(true);
  });

  it('reloads the saved account', () => {
    create(100009);
    find.calls.reset();

    component.reload();

    expect(find).toHaveBeenCalledOnceWith(100009);
  });

  it('clears a stale-save message once the newer version is reloaded or the user leaves', () => {
    const clear = spyOn(TestBed.inject(AlertService), 'clear');
    create(100009);
    clear.calls.reset();

    component.reload();
    expect(clear).toHaveBeenCalledTimes(1);

    component.back();
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('shows the saved note only while there are no newer edits', () => {
    create(100009);
    component.form.patchValue({accountName: 'S&P 500 Index'});
    component.form.markAsDirty();
    component.save();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Changes saved');

    component.form.markAsDirty();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Changes saved');
  });

  it('loads the perf inception date into the datepicker and sends it back as yyyy-MM-dd', () => {
    create(100009);
    const loaded: Date = component.form.value.perfInceptionDate;
    expect([loaded.getFullYear(), loaded.getMonth(), loaded.getDate()]).toEqual([2026, 2, 16]);

    component.form.patchValue({perfInceptionDate: new Date(2026, 0, 2)});
    component.form.markAsDirty();
    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({perfInceptionDate: '2026-01-02'}));
  });

  it('sends no perf inception date when it is cleared, and a new account starts without one', () => {
    create(100009);
    component.form.patchValue({perfInceptionDate: null});
    component.form.markAsDirty();
    component.save();
    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({perfInceptionDate: null}));

    create(0);
    expect(component.form.value.perfInceptionDate).toBeNull();
  });

  it('picks the base currency from a list of codes and names', () => {
    create(100009);
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#accountBaseCurrency');
    expect(fixture.nativeElement.querySelector('label[for=accountBaseCurrency]').textContent.trim()).toBe('Base Currency');
    expect(Array.from(select.options).map(o => o.textContent!.trim()))
      .toEqual(['Pick a currency', 'EUR - European Euro', 'USD - US Dollar']);

    component.form.patchValue({currencyId: 2});
    component.form.markAsDirty();
    component.save();
    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({currencyId: 2}));
  });

  it("keeps an account's own currency as an option when it is no longer listed", () => {
    find.and.returnValue(of({...sp500, currencyId: 99, currencyName: 'Old Currency'}));
    create(100009);

    expect(component.currencyOptions[0]).toEqual({currencyId: 99, code: '', name: 'Old Currency'});
  });

  it('shows the member funds of a fund of funds', () => {
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY02', memberCount: 2, memberOfCount: 0}));
    create(100009);
    fixture.detectChanges();

    expect(component.form.get('accountTypeId')!.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('#typeLock').textContent).toContain('Set when the account is created.');
    expect(fixture.nativeElement.querySelector('app-account-members')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-account-member-of')).toBeNull();
    expect(findMembers).toHaveBeenCalledWith(100009, '', 0, 25);
    expect(component.toDetail().accountTypeId).toBe('ACTY02');
  });

  it('locks the type of every saved account, also with nothing attached', () => {
    for (const type of ['ACTY01', 'ACTY02', 'ACTY03', 'INDEX']) {
      find.and.returnValue(of({...sp500, accountTypeId: type, memberCount: 0, memberOfCount: 0}));
      create(100009);
      fixture.detectChanges();
      expect(component.form.get('accountTypeId')!.disabled).withContext(type).toBeTrue();
      expect(fixture.nativeElement.querySelector('#typeLock').textContent).toContain('Set when the account is created.');
    }
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY02', memberCount: 1}));
    create(100009);
    component.onMemberCountChange(0);
    expect(component.form.get('accountTypeId')!.disabled).toBeTrue();
  });

  it('leaves the type open on a new account, and goes on to Fund of funds once a new fund of funds is saved', () => {
    create(0);
    expect(component.form.get('accountTypeId')!.enabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('#typeLock')).toBeNull();
    component.form.patchValue({accountTypeId: 'ACTY02', accountCode: 'FOF_NEW', accountName: 'New FoF', currencyId: 1});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-account-members')).toBeNull();

    component.form.markAsDirty();
    component.save();
    fixture.detectChanges();

    expect(component.memberAccountId).toBe(300001);
    expect(component.shown).toBe('fundOfFunds');
    expect(isShown('fundOfFundsSection')).toBeTrue();
    expect(fixture.nativeElement.querySelector('#fundOfFundsSection app-account-members')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#fundOfFundsSection .section-note').textContent).toContain("not with the toolbar's Save");
  });

  it('stays on Main once a new Fund is saved', () => {
    create(0);
    component.form.patchValue({accountCode: 'FUND_NEW', accountName: 'New Fund', currencyId: 1});
    component.form.markAsDirty();
    component.save();
    fixture.detectChanges();

    expect(railNames()).toEqual(['Main', 'Fund of funds', 'GIPS']);
    expect(component.shown).toBe('main');
    expect(fixture.nativeElement.querySelector('#fundOfFundsSection .section-note')).toBeNull();
  });

  it('offers a sub-type only for a type that has one, and clears it when the type changes', () => {
    create(0);
    expect(component.showSubType).toBeFalse();
    expect(fixture.nativeElement.querySelector('#accountSubType')).toBeNull();

    component.form.patchValue({accountTypeId: 'INDEX'});
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#accountSubType');
    expect(Array.from(select.options).map(o => o.text.trim())).toEqual(['None', 'Blended Benchmark']);
    expect(component.form.get('subTypeCode')!.enabled).toBeTrue();

    component.form.patchValue({subTypeCode: 'BLEND'});
    fixture.detectChanges();
    expect(component.isBlend).toBeTrue();
    expect(fixture.nativeElement.querySelector('#blendNote').textContent).toContain('no positions or transactions');

    component.form.patchValue({accountTypeId: 'ACTY01'});
    expect(component.form.get('subTypeCode')!.value).toBe('');
  });

  it('creates a blended benchmark as an Index with sub-type BLEND', () => {
    create(0);
    component.form.patchValue({accountCode: 'GLOBAL_6040', accountName: 'Global 60/40', accountTypeId: 'INDEX',
      subTypeCode: 'BLEND', currencyId: 1});
    component.form.markAsDirty();

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({accountTypeId: 'INDEX', subTypeCode: 'BLEND'}));
  });

  it('sends no sub-type for an ordinary new account', () => {
    create(0);
    component.form.patchValue({accountCode: 'GROWTH_EQ', accountName: 'Growth', accountTypeId: 'INDEX', currencyId: 1});
    component.form.markAsDirty();

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({subTypeCode: null}));
  });

  it('shows a plain Index which blends use it, and warns when it is turned off', () => {
    uses.and.returnValue(of({content: [{blendAccountId: 400120, blendCode: 'BLEND_TEST', blendName: 'Blend Test', blendActive: true,
        startDate: '2026-03-01', endDate: null, weightPct: 70}], totalElements: 2} as any));
    create(100009);
    fixture.detectChanges();

    expect(uses).toHaveBeenCalledWith(100009, 0, 25);
    expect(fixture.nativeElement.querySelector('#usedInBlendsCard').textContent).toContain('BLEND_TEST');
    expect(fixture.nativeElement.querySelector('#inactiveInBlends')).toBeNull();

    component.form.controls.active.setValue(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#inactiveInBlends').textContent).toContain('Used in 2 blend versions');
    // a warning only: the save goes ahead
    component.form.markAsDirty();
    component.save();
    expect(save).toHaveBeenCalled();
  });

  it('has no Used in blends card on a blend or a Fund', () => {
    spyOn(TestBed.inject(BlendService), 'findBlend').and.returnValue(
      of({rebalanceFrequency: null, versions: [], version: null, lockedThrough: null}));
    find.and.returnValue(of({...sp500, subTypeCode: 'BLEND'}));
    create(100009);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-used-in-blends')).toBeNull();
    expect(uses).not.toHaveBeenCalled();
  });

  it('has no default benchmark for a blend, and removes one stored before', () => {
    spyOn(TestBed.inject(BlendService), 'findBlend').and.returnValue(
      of({rebalanceFrequency: null, versions: [], version: null, lockedThrough: null}));
    create(0);
    component.form.patchValue({accountTypeId: 'INDEX', defaultBenchmark: {id: 100010, displayValue: 'GROWTH'}});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#defaultBenchmark')).not.toBeNull();
    component.form.patchValue({subTypeCode: 'BLEND'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#defaultBenchmark')).toBeNull();
    expect(component.form.value.defaultBenchmark).toBeNull();

    find.and.returnValue(of({...sp500, subTypeCode: 'BLEND', defaultBenchmarkId: 100010, defaultBenchmarkName: 'Growth'}));
    create(100009);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#defaultBenchmark')).toBeNull();
    component.form.patchValue({accountName: 'Renamed'});
    component.form.markAsDirty();
    component.save();
    expect(save.calls.mostRecent().args[0].defaultBenchmarkId).toBe(0);
  });

  it('shows the Blend section once a blend is saved, and goes on to it after the save', () => {
    const findBlend = spyOn(TestBed.inject(BlendService), 'findBlend').and.returnValue(
      of({rebalanceFrequency: null, versions: [], version: null, lockedThrough: null}));
    create(0);
    component.form.patchValue({accountTypeId: 'INDEX', subTypeCode: 'BLEND', accountCode: 'BLEND_NEW', accountName: 'New blend',
      currencyId: 1});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-blend-versions')).toBeNull();
    expect(findBlend).not.toHaveBeenCalled();
    component.form.markAsDirty();
    component.save();
    fixture.detectChanges();
    expect(component.shown).toBe('blend');
    expect(findBlend).toHaveBeenCalledWith(300001);

    find.and.returnValue(of({...sp500, subTypeCode: 'BLEND'}));
    create(100009);
    fixture.detectChanges();
    expect(findBlend).toHaveBeenCalledWith(100009);
    expect(component.shown).toBe('main');
    expect(fixture.nativeElement.querySelector('#blendSection #blendVersions')).not.toBeNull();

    find.and.returnValue(of(sp500));
    create(100009);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-blend-versions')).toBeNull();
  });

  it("locks a saved blend's sub-type and leaves it alone on update", () => {
    spyOn(TestBed.inject(BlendService), 'findBlend').and.returnValue(
      of({rebalanceFrequency: null, versions: [], version: null, lockedThrough: null}));
    find.and.returnValue(of({...sp500, subTypeCode: 'BLEND'}));
    create(100009);
    fixture.detectChanges();

    expect(component.form.get('subTypeCode')!.value).toBe('BLEND');
    expect(component.form.get('subTypeCode')!.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('#blendNote')).toBeNull();
    component.form.patchValue({accountName: 'Global 60/40 renamed'});
    component.form.markAsDirty();
    component.save();
    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining({subTypeCode: null}));
  });

  it('shows what a Fund is a member of, and opens a fund of funds from there', () => {
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY01', memberCount: 0, memberOfCount: 1}));
    create(100010);
    fixture.detectChanges();

    expect(component.form.get('accountTypeId')!.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('app-account-member-of')).not.toBeNull();
    expect(findMemberOf).toHaveBeenCalledWith(100009, 0, 25);

    find.calls.reset();
    find.and.returnValue(of({...sp500, accountId: 300001, accountCode: 'FOF_TEST', accountTypeId: 'ACTY02', memberCount: 1}));
    component.openAccount(300001);

    expect(find).toHaveBeenCalledOnceWith(300001);
    expect(component.title).toContain('FOF_TEST');
  });

  it('shows no member card for an index, only Used in blends', () => {
    create(100009);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-account-members')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-account-member-of')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-used-in-blends')).not.toBeNull();
  });

  it('shows the GIPS settings and model fees of a saved Composite only, and asks before dropping their edits', () => {
    create(100009);
    expect(fixture.nativeElement.querySelector('app-composite-settings')).toBeNull();
    expect(findSettings).not.toHaveBeenCalled();

    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY03'}));
    create(400101);
    fixture.detectChanges();
    expect(findSettings).toHaveBeenCalledOnceWith(100009);
    expect(findModelFees).toHaveBeenCalledOnceWith(100009);

    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    const closed = spyOn(component.closed, 'emit');
    const description: HTMLTextAreaElement = fixture.nativeElement.querySelector('#compositeDescription');
    description.value = 'Changed';
    description.dispatchEvent(new Event('input'));
    component.back();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(closed).not.toHaveBeenCalled();

    confirm.and.returnValue(true);
    component.reload();
    expect(findSettings).toHaveBeenCalledTimes(2);
    expect(findModelFees).toHaveBeenCalledTimes(2);
  });
});
