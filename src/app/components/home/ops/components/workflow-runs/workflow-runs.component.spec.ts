/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, discardPeriodicTasks, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
import {NO_ERRORS_SCHEMA, SimpleChange} from '@angular/core';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {WorkflowPage, WorkflowRun, WorkflowSummary} from '../../data/workflow';
import {wfRun} from '../../data/workflow.spec';
import {WorkflowService} from '../../services/workflow.service';
import {RUNS_POLL_MS, WorkflowRunsComponent} from './workflow-runs.component';

const page = (runs: WorkflowRun[]): WorkflowPage<WorkflowRun> => ({content: runs, totalElements: runs.length, page: 0, size: 20});
const summary = (overrides: Partial<WorkflowSummary> = {}): WorkflowSummary => ({
  workflowType: null, activeRun: null, queued: 0, succeededLast7Days: 2, partialOrFailedLast7Days: 1, pollEnabled: false, pollFolder: '/inbound',
  pollIntervalMinutes: 15, lastPollAt: null, nextPollAt: null, ...overrides
});

describe('WorkflowRunsComponent', () => {
  let fixture: ComponentFixture<WorkflowRunsComponent>;
  let component: WorkflowRunsComponent;
  let runs: jasmine.Spy;
  let summarySpy: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowRunsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    const service = TestBed.inject(WorkflowService);
    runs = spyOn(service, 'runs');
    summarySpy = spyOn(service, 'summary').and.returnValue(of(summary()));
  });

  const create = () => {
    fixture = TestBed.createComponent(WorkflowRunsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('lists the runs and the tiles, even when the summary answers first', () => {
    runs.and.returnValue(of(page([wfRun(), wfRun({runId: 1002, status: 'PARTIAL', rowsRejected: 3, errorMessage: '3 lines rejected'})])));
    create();
    expect(component.runs.length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('3 lines rejected');
    expect(component.summary?.succeededLast7Days).toBe(2);
  });

  it('describes a run by its progress', () => {
    runs.and.returnValue(of(page([])));
    create();
    expect(component.progressLabel(wfRun({status: 'RUNNING', stepsDone: 1, currentStepLabel: 'Accounts'}))).toBe('Step 2 of 5 · Accounts');
    expect(component.progressLabel(wfRun({status: 'QUEUED'}))).toBe('Waiting for the run before it');
    expect(component.progressLabel(wfRun({status: 'FAILED', currentStepLabel: 'Load'}))).toBe('Stopped at Load');
    expect(component.progressLabel(wfRun())).toBe('5 / 5');
  });

  it('polls while a run is active and stops once all are over', fakeAsync(() => {
    runs.and.returnValues(of(page([wfRun({status: 'RUNNING', stepsDone: 1})])), of(page([wfRun()])));
    create();
    expect(component.anyActive).toBeTrue();
    tick(RUNS_POLL_MS);
    expect(runs).toHaveBeenCalledTimes(2);
    expect(summarySpy).toHaveBeenCalledTimes(2);
    expect(component.anyActive).toBeFalse();
    tick(RUNS_POLL_MS * 3);
    expect(runs).toHaveBeenCalledTimes(2);
    discardPeriodicTasks();
  }));

  it('filters by status from the first page', () => {
    runs.and.returnValue(of(page([])));
    create();
    component.pageIndex = 3;
    component.status = 'FAILED';
    component.applyFilters();
    expect(runs).toHaveBeenCalledWith(null, 'FAILED', null, null, 0, 20);
  });

  it('shows an error from the list', () => {
    runs.and.returnValue(throwError(() => new HttpErrorResponse({status: 400, error: {message: 'Unknown status X.'}})));
    create();
    expect(component.error).toBe('Unknown status X.');
  });

  it('opens a run in place of the list', () => {
    runs.and.returnValue(of(page([wfRun()])));
    create();
    (fixture.nativeElement.querySelector('tr.run-row') as HTMLElement).click();
    fixture.detectChanges();
    expect(component.openRunId).toBe(1001);
    expect(fixture.nativeElement.querySelector('app-workflow-run-detail')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
  });

  const headers = () => Array.from(fixture.nativeElement.querySelectorAll('th')).map((th: any) => th.textContent.trim());

  it('shows the picked type\'s runs from the first page, closing an open run', () => {
    runs.and.returnValue(of(page([wfRun()])));
    create();
    component.open(1001);
    component.pageIndex = 2;
    component.workflowType = 'IBOR';
    component.ngOnChanges({workflowType: new SimpleChange(null, 'IBOR', false)});
    expect(component.openRunId).toBeNull();
    expect(runs).toHaveBeenCalledWith('IBOR', null, null, null, 0, 20);
    expect(summarySpy).toHaveBeenCalledWith('IBOR');
  });

  it('drops the account columns for a type without accounts', () => {
    runs.and.returnValue(of(page([wfRun({workflowType: 'IBOR', workflowTypeName: 'IBOR'})])));
    fixture = TestBed.createComponent(WorkflowRunsComponent);
    component = fixture.componentInstance;
    component.workflowType = 'IBOR';
    component.showTypes = true;
    fixture.detectChanges();
    expect(headers()).not.toContain('Accounts');
    expect(headers()).not.toContain('Workflow');
    expect(fixture.nativeElement.textContent).toContain('Every line loaded and every step done');
  });

  it('says each run\'s type under All, with dashes for counts a type doesn\'t have', () => {
    runs.and.returnValue(of(page([wfRun(), wfRun({runId: 1002, workflowType: 'IBOR', workflowTypeName: 'IBOR'})])));
    summarySpy.and.returnValue(of(summary({workflowType: 'PMA', pollEnabled: true})));
    fixture = TestBed.createComponent(WorkflowRunsComponent);
    component = fixture.componentInstance;
    component.workflowType = 'ALL';
    component.showTypes = true;
    fixture.detectChanges();
    expect(runs).toHaveBeenCalledWith('ALL', null, null, null, 0, 20);
    expect(headers()).toContain('Workflow');
    expect(headers()).toContain('Accounts');
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows[1].textContent).toContain('IBOR');
    expect(rows[1].textContent).toContain('–');
    expect(fixture.nativeElement.textContent).toContain('FTP polling · PMA');
  });
});
