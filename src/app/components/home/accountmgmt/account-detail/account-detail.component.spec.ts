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
import {AccountService} from '../services/account.service';
import {AccountDetailComponent} from './account-detail.component';
import {AlertService} from '../../../../services/alert.service';

describe('AccountDetailComponent', () => {
  let component: AccountDetailComponent;
  let fixture: ComponentFixture<AccountDetailComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;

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
      declarations: [AccountDetailComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(AccountService);
    find = spyOn(service, 'findAccount').and.returnValue(of(sp500));
    save = spyOn(service, 'saveAccount').and.callFake((a: AccountDetail) =>
      of({...a, accountId: a.accountId || 300001, currencyName: 'US Dollar', lastModifiedDate: '2026-11-30T09:00:00'}));
    spyOn(service, 'findAccountTypes').and.returnValue(of([
      {id: 'ACTY03', name: 'Composite'}, {id: 'ACTY01', name: 'Fund'}, {id: 'ACTY02', name: 'Fund of funds'}, {id: 'INDEX', name: 'Index'}]));
    spyOn(service, 'findCodes').and.returnValue(of([{id: 'DEFAULT', name: 'Default'}, {id: 'ASIA', name: 'Asia'}]));
  });

  it('starts a new account as an active Fund with the Default codes and an editable code', () => {
    create(0);

    expect(find).not.toHaveBeenCalled();
    expect(component.title).toBe('New account');
    expect(component.form.get('accountCode')!.enabled).toBeTrue();
    expect(component.form.getRawValue()).toEqual(jasmine.objectContaining(
      {accountTypeId: 'ACTY01', styleId: 'DEFAULT', regionId: 'DEFAULT', returnTypeCode: 'DEFAULT', currency: null, active: true}));
    expect(component.typeOptions.map(t => t.name)).toEqual(['Fund', 'Index']);
    expect(component.canSave).toBeFalse();
  });

  it('loads an existing account with its code read-only', () => {
    create(100009);

    expect(find).toHaveBeenCalledOnceWith(100009);
    expect(component.title).toBe('SP500 · S&P 500');
    expect(component.form.get('accountCode')!.disabled).toBeTrue();
    expect(component.form.value.currency).toEqual({id: 1, displayValue: 'US Dollar'});
    expect(fixture.nativeElement.textContent).toContain('ID 100009');
  });

  it('keeps a type that can no longer be picked as an option for its own account', () => {
    find.and.returnValue(of({...sp500, accountTypeId: 'ACTY03'}));
    create(100009);

    expect(component.typeOptions.map(t => t.name)).toEqual(['Fund', 'Index', 'Composite']);
  });

  it('does not save until the fields are valid, and says why', () => {
    create(0);
    component.form.patchValue({accountCode: 'new fund', accountName: 'x'.repeat(41), currency: 'US D'});
    component.form.markAsDirty();

    component.save();
    fixture.detectChanges();

    expect(save).not.toHaveBeenCalled();
    expect(component.check.error('accountCode')).toBe('Up to 20 capital letters, digits and _');
    expect(component.check.error('accountName')).toBe('At most 40 characters');
    expect(component.check.error('currency')).toBe('Pick one from the list');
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
    component.form.patchValue({accountCode: 'GROWTH_EQ', accountName: ' Growth Equity ', currency: {id: 1, displayValue: 'US Dollar'}});
    component.form.markAsDirty();

    component.save();

    expect(save).toHaveBeenCalledOnceWith(jasmine.objectContaining(
      {accountId: 0, accountCode: 'GROWTH_EQ', accountName: 'Growth Equity', currencyId: 1, active: true, lastModifiedDate: null}));
    expect(component.account?.accountId).toBe(300001);
    expect(component.form.get('accountCode')!.disabled).toBeTrue();
    expect(component.form.dirty).toBeFalse();
    expect(component.savedNote).toBe('Account created');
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
});
