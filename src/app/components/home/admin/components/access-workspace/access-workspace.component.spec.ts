/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {AccessService} from '../../../../../services/access.service';
import {AccessWorkspaceComponent} from './access-workspace.component';

describe('AccessWorkspaceComponent', () => {
  let fixture: ComponentFixture<AccessWorkspaceComponent>;
  let component: AccessWorkspaceComponent;
  let canView: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AccessWorkspaceComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    canView = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canView);
    fixture = TestBed.createComponent(AccessWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates ACL Groups on its first visit and keeps Staff Users', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-acl-groups')).toBeNull();
    component.show('groups');
    fixture.detectChanges();
    expect(el.querySelector('app-acl-groups')).not.toBeNull();
    expect(el.querySelector('app-staff-users')?.hasAttribute('hidden')).toBeTrue();
  });

  it('has no ACL Groups section without VIEW_ACL_GROUP', () => {
    expect(component.sections.map(s => s.section)).toEqual(['staff', 'groups']);
    canView = false;
    expect(component.sections.map(s => s.section)).toEqual(['staff']);
  });
});
