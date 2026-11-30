/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, forwardRef, Input, Output} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {AccountListComponent} from '../account-list/account-list.component';
import {AccountComponent} from './account.component';

@Component({selector: 'app-account-list', template: '', standalone: false, providers: [{provide: AccountListComponent, useExisting: forwardRef(() => FakeListComponent)}]})
class FakeListComponent {
  @Output() open = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();
  load = jasmine.createSpy('load');
}

@Component({selector: 'app-account-detail', template: '', standalone: false})
class FakeDetailComponent {
  @Input() accountId!: number;
  @Output() closed = new EventEmitter<boolean>();
}

describe('AccountComponent', () => {
  let component: AccountComponent;
  let fixture: ComponentFixture<AccountComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccountComponent, FakeListComponent, FakeDetailComponent]
    }).compileComponents();
    fixture = TestBed.createComponent(AccountComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const list = () => fixture.nativeElement.querySelector('app-account-list') as HTMLElement;
  const detail = () => fixture.nativeElement.querySelector('app-account-detail');

  it('opens a row in the detail and keeps the list alive but hidden', () => {
    component.open(100009);
    fixture.detectChanges();

    expect(detail()).toBeTruthy();
    expect(list().classList).toContain('d-none');
  });

  it('starts a new account with id 0', () => {
    component.createNew();
    fixture.detectChanges();

    expect(component.editId).toBe(0);
    expect(detail()).toBeTruthy();
  });

  it('reloads the list on the way back only after a save', () => {
    const fake = fixture.debugElement.children[0].componentInstance as FakeListComponent;
    component.open(100009);
    component.onClosed(false);
    expect(fake.load).not.toHaveBeenCalled();

    component.open(100009);
    component.onClosed(true);
    fixture.detectChanges();
    expect(fake.load).toHaveBeenCalledTimes(1);
    expect(detail()).toBeNull();
    expect(list().classList).not.toContain('d-none');
  });
});
