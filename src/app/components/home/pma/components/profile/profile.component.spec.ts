/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, forwardRef, Input, Output} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ProfileListComponent} from './profile-list/profile-list.component';
import {ProfileComponent} from './profile.component';

@Component({selector: 'app-profile-list', template: '', standalone: false, providers: [{provide: ProfileListComponent, useExisting: forwardRef(() => FakeListComponent)}]})
class FakeListComponent {
  @Output() open = new EventEmitter<number>();
  @Output() create = new EventEmitter<void>();
  load = jasmine.createSpy('load');
}

@Component({selector: 'app-profile-detail', template: '', standalone: false})
class FakeDetailComponent {
  @Input() profileId!: number;
  @Output() closed = new EventEmitter<boolean>();
}

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let fixture: ComponentFixture<ProfileComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ProfileComponent, FakeListComponent, FakeDetailComponent]
    }).compileComponents();
    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const list = () => fixture.nativeElement.querySelector('app-profile-list') as HTMLElement;
  const detail = () => fixture.nativeElement.querySelector('app-profile-detail');

  it('opens a row in the detail and keeps the list alive but hidden', () => {
    component.open(3);
    fixture.detectChanges();

    expect(detail()).toBeTruthy();
    expect(list().classList).toContain('d-none');
  });

  it('starts a new profile with id 0', () => {
    component.createNew();
    fixture.detectChanges();

    expect(component.editId).toBe(0);
    expect(detail()).toBeTruthy();
  });

  it('reloads the list on the way back only after a save', () => {
    const fake = fixture.debugElement.children[0].componentInstance as FakeListComponent;
    component.open(3);
    component.onClosed(false);
    expect(fake.load).not.toHaveBeenCalled();

    component.open(3);
    component.onClosed(true);
    fixture.detectChanges();
    expect(fake.load).toHaveBeenCalledTimes(1);
    expect(detail()).toBeNull();
    expect(list().classList).not.toContain('d-none');
  });
});
