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
import {MineraCommonModule} from '../../common/minera-common.module';
import {apiTestingProviders} from '../../../testing/test-providers';
import {UserService} from '../admin/services/user.service';
import {ChangePasswordComponent} from './change-password.component';

describe('ChangePasswordComponent', () => {
  let fixture: ComponentFixture<ChangePasswordComponent>;
  let component: ChangePasswordComponent;
  let change: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ChangePasswordComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    change = spyOn(TestBed.inject(UserService), 'changePassword').and.returnValue(of(undefined));
    fixture = TestBed.createComponent(ChangePasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('checks the fields before sending', () => {
    component.password = 'short';
    component.save();
    expect(component.errors).toEqual({current: 'Type your current password.', password: 'At least 10 characters.'});
    component.currentPassword = 'old-password';
    component.password = 'new-password-1';
    component.confirm = 'new-password-2';
    component.save();
    expect(component.errors).toEqual({confirm: 'The two passwords differ.'});
    expect(change).not.toHaveBeenCalled();
  });

  it('changes the password and forgets what was typed', () => {
    Object.assign(component, {currentPassword: 'old-password', password: 'new-password-1', confirm: 'new-password-1'});
    component.save();
    expect(change).toHaveBeenCalledWith('old-password', 'new-password-1');
    expect(component.done).toBeTrue();
    expect(component.password).toBe('');
  });

  it('shows the server\'s refusal', () => {
    change.and.returnValue(throwError(() => new HttpErrorResponse({status: 400, error: {message: 'The current password is wrong.'}})));
    Object.assign(component, {currentPassword: 'wrong-pass', password: 'new-password-1', confirm: 'new-password-1'});
    component.save();
    expect(component.error).toBe('The current password is wrong.');
    expect(component.done).toBeFalse();
  });
});
