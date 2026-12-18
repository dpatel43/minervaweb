/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {MinervaAutoCompleteComponent} from '../../../common/minerva-auto-complete/minerva-auto-complete.component';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {AccessService} from '../../../../../services/access.service';
import {StaffUser} from '../../data/staff-user';
import {StaffUserService} from '../../services/staff-user.service';
import {checkPassword, checkStaffUser, StaffUserEditorComponent} from './staff-user-editor.component';

const TOM = (): StaffUser => ({staffUserId: 1005, firstName: 'Tom', middleName: 'J', lastName: 'Becker', active: true,
  aclGroup: {id: 1004, displayValue: 'Operations'}, user: {userId: 2005, username: 'tom', password: ''}} as StaffUser);

describe('checkStaffUser', () => {
  it('needs a first name and a picked group; a new user also a name and a password typed twice', () => {
    const user = new StaffUser();
    expect(Object.keys(checkStaffUser(user, '')).sort()).toEqual(['aclGroup', 'firstName', 'password', 'username']);
    user.firstName = 'Lena';
    user.aclGroup = {id: 1003, displayValue: 'Analysts'};
    user.user.username = 'lena';
    user.user.password = 'long-enough-1';
    expect(checkStaffUser(user, 'long-enough-2')).toEqual({confirm: 'The two passwords differ.'});
    expect(checkStaffUser(user, 'long-enough-1')).toEqual({});
  });

  it('checks no password for an existing user', () => {
    expect(checkStaffUser(TOM(), '')).toEqual({});
  });

  it('asks for 10 characters', () => {
    expect(checkPassword('123456789', '123456789')).toEqual({password: 'At least 10 characters.'});
  });
});

describe('StaffUserEditorComponent', () => {
  let fixture: ComponentFixture<StaffUserEditorComponent>;
  let component: StaffUserEditorComponent;
  let service: StaffUserService;
  let allowed: Set<string>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [StaffUserEditorComponent, MinervaAutoCompleteComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    service = TestBed.inject(StaffUserService);
    allowed = new Set(['CREATE_STAFF_USER', 'EDIT_STAFF_USER', 'RESET_STAFF_PASSWORD']);
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(alias => allowed.has(alias));
    spyOn(service, 'findStaffUserById').and.returnValue(of(TOM()));
  });

  const open = (staffUserId: number) => {
    fixture = TestBed.createComponent(StaffUserEditorComponent);
    component = fixture.componentInstance;
    component.staffUserId = staffUserId;
    fixture.detectChanges();
  };
  const buttons = () => [...fixture.nativeElement.querySelectorAll('button')].map((b: HTMLElement) => b.textContent!.trim());

  it('saves a change and shows it saved', () => {
    open(1005);
    expect(component.dirty).toBeFalse();
    component.user!.lastName = 'Baker';
    expect(component.dirty).toBeTrue();
    const post = spyOn(service, 'postStaffUser').and.returnValue(of({...TOM(), lastName: 'Baker'}));
    component.save();
    expect(post.calls.mostRecent().args[0].lastName).toBe('Baker');
    expect(component.saved).toBeTrue();
    expect(component.dirty).toBeFalse();
  });

  it('shows the server\'s message when a save is refused', () => {
    open(0);
    Object.assign(component.user!, {firstName: 'Lena', aclGroup: {id: 1003, displayValue: 'Analysts'}});
    component.user!.user = {userId: 0, username: 'tom', password: 'long-enough-1'};
    component.confirm = 'long-enough-1';
    spyOn(service, 'postStaffUser').and.returnValue(throwError(() =>
      new HttpErrorResponse({status: 409, error: {message: 'The user name tom is taken.'}})));
    component.save();
    expect(component.saveError).toBe('The user name tom is taken.');
  });

  it('sends nothing while the form has errors', () => {
    open(0);
    const post = spyOn(service, 'postStaffUser');
    component.save();
    expect(post).not.toHaveBeenCalled();
    expect(component.errors.firstName).toBeDefined();
  });

  it('resets a password once typed twice', () => {
    open(1005);
    const reset = spyOn(service, 'resetPassword').and.returnValue(of(undefined));
    component.toggleReset();
    component.resetPassword = 'A-new-password';
    component.resetConfirm = 'A-new-password';
    component.setPassword();
    expect(reset).toHaveBeenCalledWith(1005, 'A-new-password');
    expect(component.resetDone).toBeTrue();
  });

  it('is view only without the edit and reset actions', () => {
    allowed = new Set();
    open(1005);
    fixture.detectChanges();
    expect(buttons()).not.toContain('Save');
    expect(buttons().some(b => b.includes('Reset password'))).toBeFalse();
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBeTrue();
  });
});
