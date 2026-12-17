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
import {of, throwError} from 'rxjs';
import {WF_TYPES} from '../../data/workflow.spec';
import {WorkflowService} from '../../services/workflow.service';
import {WORKFLOW_TYPE_KEY, WorkflowWorkspaceComponent} from './workflow-workspace.component';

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
    localStorage.removeItem(WORKFLOW_TYPE_KEY);
    types = spyOn(TestBed.inject(WorkflowService), 'types').and.returnValue(of([WF_TYPES[0]]));
    create();
  });

  afterEach(() => localStorage.removeItem(WORKFLOW_TYPE_KEY));

  let types: jasmine.Spy;
  const create = () => {
    fixture = TestBed.createComponent(WorkflowWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };
  const picker = () => fixture.nativeElement.querySelector('.wf-types') as HTMLElement | null;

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

  it('has no picker with one type, and uses it', () => {
    expect(picker()).toBeNull();
    expect(component.workflowType).toBe('PMA');
  });

  it('picks among the types or All, and remembers the choice', () => {
    types.and.returnValue(of(WF_TYPES));
    create();
    expect(component.workflowType).toBe('PMA');
    const buttons = Array.from(picker()!.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons.map(b => b.textContent!.trim())).toEqual(['PMA', 'IBOR', 'All']);
    buttons[1].click();
    fixture.detectChanges();
    expect(component.workflowType).toBe('IBOR');
    expect(localStorage.getItem(WORKFLOW_TYPE_KEY)).toBe('IBOR');
    create();
    expect(component.workflowType).toBe('IBOR');
  });

  it('forgets a remembered type that is gone', () => {
    localStorage.setItem(WORKFLOW_TYPE_KEY, 'IBOR');
    create();
    expect(component.workflowType).toBe('PMA');
    localStorage.setItem(WORKFLOW_TYPE_KEY, 'ALL');
    create();
    expect(component.workflowType).toBe('PMA');
  });

  it('still shows the sections when the types can\'t be read', () => {
    types.and.returnValue(throwError(() => new Error('down')));
    create();
    expect(component.workflowType).toBeNull();
    expect(picker()).toBeNull();
    expect(fixture.nativeElement.querySelector('app-workflow-runs')).not.toBeNull();
  });
});
