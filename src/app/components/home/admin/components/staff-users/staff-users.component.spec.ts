/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {AccessService} from '../../../../../services/access.service';
import {CacheService} from '../../../../../services/cache.service';
import {StaffUserService} from '../../services/staff-user.service';
import {SEARCH_DEBOUNCE_MS, StaffUsersComponent} from './staff-users.component';

describe('StaffUsersComponent', () => {
  let fixture: ComponentFixture<StaffUsersComponent>;
  let component: StaffUsersComponent;
  let find: jasmine.Spy;
  let canCreate: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [StaffUsersComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    canCreate = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canCreate);
    spyOn(TestBed.inject(CacheService), 'findResults').and.returnValue(of([{id: 1004, displayValue: 'Operations'}, {id: 1003, displayValue: 'Analysts'}]));
    find = spyOn(TestBed.inject(StaffUserService), 'findStaffUsers').and.returnValue(of({content: [
      {staffUserId: 1005, firstName: 'Tom', middleName: 'J', lastName: 'Becker', userName: 'tom', aclGroupId: 1004, aclGroupName: 'Operations', active: true}
    ], totalElements: 1} as any));
  });

  const create = () => {
    fixture = TestBed.createComponent(StaffUsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('lists the users and sorts the group filter by name', () => {
    create();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Tom J Becker');
    expect(component.groups.map(g => g.displayValue)).toEqual(['Analysts', 'Operations']);
  });

  it('searches as you type, from the first page', fakeAsync(() => {
    create();
    component.pageIndex = 2;
    component.filter.text = 'tom';
    component.onType();
    tick(SEARCH_DEBOUNCE_MS);
    expect(find.calls.mostRecent().args).toEqual([{text: 'tom', aclGroupId: null, active: null}, 0, 50]);
  }));

  it('opens a user in place and lists again when back', () => {
    create();
    component.open(1005);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-staff-user-editor')).not.toBeNull();
    component.close();
    fixture.detectChanges();
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('offers New user only with CREATE_STAFF_USER', () => {
    canCreate = false;
    create();
    expect(fixture.nativeElement.textContent).not.toContain('New user');
  });
});
