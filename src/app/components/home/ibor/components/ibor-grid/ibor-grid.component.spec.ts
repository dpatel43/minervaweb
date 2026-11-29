/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {SimpleChange} from '@angular/core';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {IborService} from '../../services/ibor.service';
import {Page} from '../../../../../models/page';
import {IborSelection, IborTransactionRow} from '../../data/ibor';
import {IborGridComponent} from './ibor-grid.component';

describe('IborGridComponent', () => {
  let component: IborGridComponent;
  let fixture: ComponentFixture<IborGridComponent>;
  let find: jasmine.Spy;
  let totals: jasmine.Spy;

  const selection: IborSelection = {accountId: 100010, accountName: 'Growth Equity', startDate: '2025-11-20', endDate: '2026-11-20'};
  const row: IborTransactionRow = {
    transactionId: 1001, tradeDate: '2025-11-20', securityId: 2, accountId: 100010, accountName: 'Growth Equity', securityName: 'US Dollar', ticker: 'USD', longShortCode: 'L',
    transactionTypeCode: 'BUY', quantity: 0, amount: 1000000000, externalId: 'GROWTH_FUNDING_USD_2025-11-20'
  };
  const page = (content: IborTransactionRow[], totalElements: number): Page<IborTransactionRow> =>
    ({content, totalElements, totalPages: Math.ceil(totalElements / 100), size: 100} as Page<IborTransactionRow>);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [IborGridComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(IborService);
    find = spyOn(service, 'find').and.returnValue(of(page([row], 356)));
    totals = spyOn(service, 'findTransactionTotals').and.returnValue(of([{label: 'BUY', amount: 2167130061.74, count: 195}]));
    fixture = TestBed.createComponent(IborGridComponent);
    component = fixture.componentInstance;
    component.kind = 'transactions';
  });

  const select = (active: boolean, value: IborSelection | null = selection) => {
    component.active = active;
    component.selection = value;
    component.ngOnChanges({selection: new SimpleChange(null, value, false)});
    fixture.detectChanges();
  };

  it('does not load while its tab is hidden, then loads when shown', () => {
    select(false);
    expect(find).not.toHaveBeenCalled();

    component.active = true;
    component.ngOnChanges({active: new SimpleChange(false, true, false)});
    expect(find).toHaveBeenCalledTimes(1);
    const [kind, search, request] = find.calls.mostRecent().args;
    expect(kind).toBe('transactions');
    expect(search).toEqual(jasmine.objectContaining({accountId: 100010, startDate: '2025-11-20', endDate: '2026-11-20'}));
    expect(request).toEqual(jasmine.objectContaining({page: 0, size: 100}));
    expect(totals).toHaveBeenCalledTimes(1);

    // showing it again without a new Retrieve doesn't re-query
    component.ngOnChanges({active: new SimpleChange(true, true, false)});
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('shows the rows, the range and the totals per type', () => {
    select(true);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('US Dollar');
    expect(text).toContain('Ticker');
    expect(text).toContain('USD');
    expect(text).toContain('GROWTH_FUNDING_USD_2025-11-20');
    expect(text).toContain('11/20/2025');
    expect(text).toContain('1,000,000,000.00');
    expect(text).toContain('1–1 of 356 rows');
    expect(text).toContain('2,167,130,061.74');
  });

  it('shows an Account column only when no account is picked', () => {
    select(true);
    expect(component.displayedColumns).not.toContain('accountName');

    select(true, {endDate: '2026-11-20'});
    fixture.detectChanges();
    expect(component.displayedColumns[0]).toBe('accountName');
    expect(find.calls.mostRecent().args[1]).toEqual({accountId: undefined, startDate: undefined, endDate: '2026-11-20', securityText: undefined});
    expect(fixture.nativeElement.textContent).toContain('Growth Equity');
  });

  it('describes an empty result with whatever was picked', () => {
    find.and.returnValue(of(page([], 0)));
    select(true, {startDate: '2026-11-01'});
    fixture.detectChanges();
    expect(component.emptyNote).toBe('No transactions for any account, from 11/01/2026.');
    expect(fixture.nativeElement.textContent).toContain('No transactions for any account, from 11/01/2026.');

    select(true);
    fixture.detectChanges();
    expect(component.emptyNote).toBe('No transactions for Growth Equity, 11/20/2025 to 11/20/2026.');
  });

  it('sends page, size and sort to the API, without reloading the totals', () => {
    select(true);
    component.onPage({pageIndex: 2, pageSize: 100, length: 356});
    expect(find.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({page: 2, size: 100}));

    component.onSort({active: 'amount', direction: 'desc'});
    expect(find.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({page: 0, sort: 'amount', direction: 'desc'}));

    // a new page size starts from the first page
    component.onPage({pageIndex: 3, pageSize: 250, length: 356});
    expect(find.calls.mostRecent().args[2]).toEqual(jasmine.objectContaining({page: 0, size: 250}));
    expect(totals).toHaveBeenCalledTimes(1);
  });

  it('builds Spring page, size and sort query parameters', () => {
    const params = IborService.params(
      {accountId: 100010, startDate: '2025-11-20', endDate: '2026-11-20', securityText: 'micro'},
      {page: 2, size: 250, sort: 'amount', direction: 'desc'});
    expect(params.toString()).toBe('accountId=100010&startDate=2025-11-20&endDate=2026-11-20&securityText=micro&page=2&size=250&sort=amount,desc');
    expect(IborService.params({accountId: 1, startDate: 'a', endDate: 'b'}, {page: 0, size: 100, sort: '', direction: ''}).has('sort')).toBeFalse();
    // search fields that aren't set aren't sent
    expect(IborService.params({endDate: '2026-11-20'}, {page: 0, size: 100}).toString()).toBe('endDate=2026-11-20&page=0&size=100');
  });

  it('filters by security after typing stops, from the first page', fakeAsync(() => {
    select(true);
    component.onPage({pageIndex: 1, pageSize: 100, length: 356});
    component.onSecurityTextChange('dollar');
    tick(400);
    expect(find.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({securityText: 'dollar'}));
    expect(find.calls.mostRecent().args[2].page).toBe(0);
    expect(totals.calls.mostRecent().args[0].securityText).toBe('dollar');
    const calls = find.calls.count();

    component.clearSecurityText();
    expect(find.calls.count()).toBe(calls + 1);
    expect(find.calls.mostRecent().args[1].securityText).toBeUndefined();
  }));

  it('applies a security sent with the selection, and keeps the typed one on a plain Retrieve', () => {
    select(true, {...selection, securityText: '1001'});
    expect(component.securityText).toBe('1001');
    expect(find.calls.mostRecent().args[1].securityText).toBe('1001');
    expect(totals.calls.mostRecent().args[0].securityText).toBe('1001');

    select(true, {...selection});
    expect(find.calls.mostRecent().args[1].securityText).toBe('1001');
  });

  it('a new Retrieve starts again from the first page', () => {
    select(true);
    component.onPage({pageIndex: 3, pageSize: 100, length: 356});
    select(true, {...selection, endDate: '2026-03-31'});
    expect(find.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({endDate: '2026-03-31'}));
    expect(find.calls.mostRecent().args[2].page).toBe(0);
  });

  it('exports all matching rows page by page', async () => {
    select(true);
    find.and.returnValues(of(page([row, row], 3)), of(page([row], 3)));
    const table = component.buildExport(await (component as any).fetchAll(), true);
    expect(table.rows.length).toBe(3);
    expect(table.title).toBe('Transactions');
    expect(table.details).toContain(['Account', 'Growth Equity']);
    expect(find.calls.all().slice(-2).map(c => c.args[2].page)).toEqual([0, 1]);
    expect(find.calls.mostRecent().args[2].size).toBe(1000);
  });
});
