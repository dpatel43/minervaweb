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
import {WorkflowWorkspaceComponent} from './workflow-workspace.component';

describe('WorkflowWorkspaceComponent', () => {
  let fixture: ComponentFixture<WorkflowWorkspaceComponent>;
  let component: WorkflowWorkspaceComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowWorkspaceComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    fixture = TestBed.createComponent(WorkflowWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates a section on its first visit and keeps it', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-workflow-files')).toBeNull();
    component.show('files');
    fixture.detectChanges();
    expect(el.querySelector('app-workflow-files')).not.toBeNull();
    component.show('runs');
    fixture.detectChanges();
    expect(el.querySelector('app-workflow-files')?.hasAttribute('hidden')).toBeTrue();
    expect(component.section).toBe('runs');
  });

  it('goes to Runs to open a run', () => {
    component.show('settings');
    component.openRun(1003);
    expect(component.section).toBe('runs');
  });
});
