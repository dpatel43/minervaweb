/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {HomeModule} from '../../home.module';
import {AccountMember} from '../data/account';
import {AccountService} from '../services/account.service';
import {AccountMembersComponent} from './account-members.component';
import {Page} from '../../../../models/page';

describe('AccountMembersComponent', () => {
  let component: AccountMembersComponent;
  let fixture: ComponentFixture<AccountMembersComponent>;
  let findMembers: jasmine.Spy;
  let changeMembers: jasmine.Spy;

  const growth: AccountMember = {
    configId: 100001, accountId: 100010, accountCode: 'GROWTH', accountName: 'Growth Equity', startDate: '2026-01-01', endDate: null
  };
  const gl001: AccountMember = {
    configId: 100002, accountId: 200001, accountCode: 'GL001', accountName: 'Global 1', startDate: '2026-01-01', endDate: '2026-03-31'
  };
  const page = (rows: AccountMember[], total = rows.length): Page<AccountMember> =>
    ({content: rows, totalElements: total, totalPages: 1, last: true, first: true, size: 25, sort: '', numberOfElements: rows.length});

  const create = (accountId: number, memberCount = 2) => {
    fixture = TestBed.createComponent(AccountMembersComponent);
    component = fixture.componentInstance;
    component.accountId = accountId;
    component.memberCount = memberCount;
    component.ngOnChanges({accountId: new SimpleChange(undefined, accountId, true)});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccountMembersComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(AccountService);
    findMembers = spyOn(service, 'findMembers').and.returnValue(of(page([gl001, growth])));
    changeMembers = spyOn(service, 'changeMembers').and.returnValue(of({added: 1, updated: 0, removed: 0, memberCount: 3}));
  });

  it('lists the first page of members with their dates, an open end shown as Open', () => {
    create(300001);

    expect(findMembers).toHaveBeenCalledOnceWith(300001, '', 0, 25);
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    expect(rows.map(r => Array.from(r.querySelectorAll('td')).slice(0, 4).map(c => c.textContent!.trim())))
      .toEqual([['GL001', 'Global 1', '01/01/2026', '03/31/2026'], ['GROWTH', 'Growth Equity', '01/01/2026', 'Open']]);
  });

  it('asks for the fund of funds to be saved first, and calls nothing', () => {
    create(0, 0);

    expect(findMembers).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Save the account as a Fund of funds first');
  });

  it('adds a Fund with its dates at once, then reloads and reports the new count', () => {
    create(300001);
    const count = spyOn(component.memberCountChange, 'emit');
    findMembers.calls.reset();

    component.addForm.setValue({fund: {id: 100010, displayValue: 'GROWTH · Growth Equity'}, start: new Date(2026, 3, 1), end: null});
    component.add();

    expect(changeMembers).toHaveBeenCalledOnceWith(300001, {add: [{childAccountId: 100010, startDate: '2026-04-01', endDate: null}]});
    expect(count).toHaveBeenCalledOnceWith(3);
    expect(component.note).toBe('Added GROWTH · Growth Equity');
    expect(component.addForm.value.fund).toBeNull();
    expect(findMembers).toHaveBeenCalledTimes(1);
  });

  it('does not add until a Fund is picked and the end is not before the start', () => {
    create(300001);

    component.addForm.setValue({fund: 'GRO', start: new Date(2026, 3, 1), end: new Date(2026, 2, 1)});
    component.add();

    expect(changeMembers).not.toHaveBeenCalled();
    expect(component.addCheck.error('fund')).toBe('Pick one from the list');
    expect(component.addCheck.error('end')).toBe('Before the start date');

    component.addForm.setValue({fund: null, start: null, end: null});
    component.add();
    expect(component.addCheck.error('start')).toBe('Required');
    expect(changeMembers).not.toHaveBeenCalled();
  });

  it("changes a row's dates in place", () => {
    create(300001);
    changeMembers.and.returnValue(of({added: 0, updated: 1, removed: 0, memberCount: 2}));

    component.edit(gl001);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tr.editing')).not.toBeNull();
    component.editForm.patchValue({end: null});
    component.saveEdit(gl001);

    expect(changeMembers).toHaveBeenCalledOnceWith(300001, {update: [{configId: 100002, startDate: '2026-01-01', endDate: null}]});
    expect(component.editingId).toBeNull();
  });

  it('removes a period after asking, and keeps it when the user says no', () => {
    create(300001);
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    changeMembers.and.returnValue(of({added: 0, updated: 0, removed: 1, memberCount: 1}));

    component.remove(gl001);
    expect(confirm).toHaveBeenCalledOnceWith('Take GL001 · Global 1 (01/01/2026 to 03/31/2026) out of this fund of funds?');
    expect(changeMembers).not.toHaveBeenCalled();

    confirm.and.returnValue(true);
    component.remove(gl001);
    expect(changeMembers).toHaveBeenCalledOnceWith(300001, {remove: [100002]});
    expect(component.note).toBe('Removed GL001');
  });

  it('keeps the add row when the API refuses, e.g. overlapping periods', () => {
    create(300001);
    changeMembers.and.returnValue(throwError(() => new Error('overlap')));

    component.addForm.setValue({fund: {id: 100010, displayValue: 'GROWTH · Growth Equity'}, start: new Date(2026, 3, 1), end: null});
    component.add();

    expect(component.addForm.value.fund).toEqual({id: 100010, displayValue: 'GROWTH · Growth Equity'});
    expect(component.busy).toBeFalse();
    expect(component.note).toBe('');
  });

  it('filters by code or name after a pause, from the first page', fakeAsync(() => {
    create(300001);
    component.pageIndex = 2;
    findMembers.calls.reset();

    component.filter.setValue('grow');
    tick(300);

    expect(findMembers).toHaveBeenCalledOnceWith(300001, 'grow', 0, 25);
  }));
});
