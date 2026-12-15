/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {HomeModule} from '../../home.module';
import {Page} from '../../../../models/page';
import {AccountRow} from '../data/account';
import {AccountService} from '../services/account.service';
import {AccountListComponent} from './account-list.component';

describe('AccountListComponent', () => {
  let component: AccountListComponent;
  let fixture: ComponentFixture<AccountListComponent>;
  let find: jasmine.Spy;

  const row: AccountRow = {
    accountId: 100009, accountCode: 'SP500', accountName: 'S&P 500', accountTypeId: 'INDEX', accountTypeName: 'Index',
    styleId: 'LOW_CAP', styleName: 'Low Cap', assetId: 'BALANCED', assetName: 'Balanced', regionId: 'ASIA', regionName: 'Asia',
    returnTypeCode: 'LINKED', returnTypeName: 'Linked Return', calculationMethod: 'DEFAULT', currencyId: 1,
    currencyName: 'US Dollar', active: true, perfInceptionDate: '2026-03-16', lastModifiedDate: '2026-11-29T14:57:27'
  };
  const page = (content: AccountRow[], totalElements: number): Page<AccountRow> =>
    ({content, totalElements, totalPages: Math.ceil(totalElements / 100), size: 100} as Page<AccountRow>);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccountListComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(AccountService);
    find = spyOn(service, 'findAccounts').and.returnValue(of(page([row], 116)));
    spyOn(service, 'findAccountTypes').and.returnValue(of([{id: 'ACTY01', name: 'Fund'}, {id: 'INDEX', name: 'Index'}]));
    spyOn(service, 'findCodes').and.returnValue(of([{id: 'ASIA', name: 'Asia'}]));
    fixture = TestBed.createComponent(AccountListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists active accounts as soon as it opens, sorted by the API default', () => {
    expect(find).toHaveBeenCalledOnceWith({status: 'active'}, {page: 0, size: 100, sort: '', direction: ''});
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('S&P 500');
    expect(text).toContain('Index');
    expect(text).toContain('1–1 of 116 accounts');
    expect(text).toContain('03/16/2026');
    expect(component.filterNotes).toEqual(['Active only']);
  });

  it('retrieves with the filter bar from the first page', () => {
    component.pageIndex = 3;
    component.form.patchValue({text: '  sp ', accountTypeId: 'INDEX', regionId: 'ASIA', currency: {id: 1, displayValue: 'US Dollar'}, status: 'all'});

    component.onSubmit();

    expect(find).toHaveBeenCalledWith(
      {text: 'sp', accountTypeId: 'INDEX', styleId: undefined, assetId: undefined, regionId: 'ASIA', currencyId: 1, status: 'all'},
      {page: 0, size: 100, sort: '', direction: ''});
    expect(component.filterNotes).toEqual(['Code or name contains "sp"', 'Type Index', 'Region Asia', 'Currency US Dollar']);
  });

  it('does not retrieve while the currency is typed but not picked', () => {
    find.calls.reset();
    component.form.patchValue({currency: 'US Dol'});

    component.onSubmit();

    expect(find).not.toHaveBeenCalled();
  });

  it('sorts and pages on the server, keeping the search', () => {
    component.form.patchValue({accountTypeId: 'INDEX'});
    component.onSubmit();
    component.onSort({active: 'accountName', direction: 'desc'});
    component.onPage({pageIndex: 1, pageSize: 100, length: 116});

    expect(find.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({accountTypeId: 'INDEX'}), {page: 1, size: 100, sort: 'accountName', direction: 'desc'}]);

    component.onPage({pageIndex: 1, pageSize: 250, length: 116});
    expect(find.calls.mostRecent().args[1]).toEqual({page: 0, size: 250, sort: 'accountName', direction: 'desc'});
  });

  it('resets to every active account', () => {
    component.form.patchValue({text: 'growth', status: 'inactive'});
    component.onSubmit();

    component.onReset();

    expect(find.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({text: undefined, status: 'active'}));
    expect(component.form.value.text).toBe('');
  });

  it('says what matched nothing', () => {
    find.and.returnValue(of(page([], 0)));
    component.form.patchValue({text: 'zzz'});
    component.onSubmit();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No accounts match: Code or name contains "zzz", Active only.');
  });

  it('exports status as text and the filters as details', () => {
    const table = component.buildExport([row, {...row, active: false}], false);

    expect(table.details[0]).toEqual(['Filters', 'Active only']);
    expect(table.rows.map(r => r.values['active'])).toEqual(['Active', 'Inactive']);
    expect(table.rows[0].values['accountTypeName']).toBe('Index');
  });

  it('tags a blended benchmark beside its type, also in the export', () => {
    const blend: AccountRow = {...row, accountId: 400120, accountCode: 'GLOBAL_6040', subTypeCode: 'BLEND',
      subTypeName: 'Blended Benchmark'};
    find.and.returnValue(of(page([row, blend], 2)));
    component.onSubmit();
    fixture.detectChanges();

    const badges = fixture.nativeElement.querySelectorAll('.sub-type-badge');
    expect(badges.length).toBe(1);
    expect(badges[0].textContent.trim()).toBe('Blend');
    expect(badges[0].getAttribute('title')).toBe('Blended Benchmark');
    expect(component.buildExport([row, blend], false).rows.map(r => r.values['accountTypeName']))
      .toEqual(['Index', 'Index (Blended Benchmark)']);
  });

  it('opens a clicked row and starts a new account from the toolbar', () => {
    const open = spyOn(component.open, 'emit');
    const create = spyOn(component.create, 'emit');

    (fixture.nativeElement.querySelector('tr.account-row') as HTMLElement).click();
    ([...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[])
      .find(b => b.textContent!.includes('New account'))!.click();

    expect(open).toHaveBeenCalledOnceWith(100009);
    expect(create).toHaveBeenCalled();
  });
});
