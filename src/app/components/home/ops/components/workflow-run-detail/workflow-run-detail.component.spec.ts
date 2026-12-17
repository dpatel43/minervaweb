/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, discardPeriodicTasks, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {WorkflowAccount, WorkflowRunDetail} from '../../data/workflow';
import {wfRun} from '../../data/workflow.spec';
import {WorkflowService} from '../../services/workflow.service';
import {DETAIL_POLL_MS, WorkflowRunDetailComponent} from './workflow-run-detail.component';

function detail(overrides: Partial<WorkflowRunDetail> = {}): WorkflowRunDetail {
  return {
    run: wfRun({status: 'PARTIAL', accountsFailed: 1, rowsRejected: 2}),
    steps: [
      {code: 'LOAD', label: 'Load', status: 'PARTIAL', summary: '2 lines rejected', startedAt: null, finishedAt: null},
      {code: 'ACCOUNTS', label: 'Accounts', status: 'PARTIAL', summary: '2 of 3 done, 1 failed', startedAt: null, finishedAt: null}
    ],
    files: [{
      fileId: 7, workflowType: 'PMA', runId: 1001, batchName: '20261216', fileName: 'positions_20261216.csv', entity: 'POSITIONS', entityLabel: 'Positions',
      source: 'UPLOAD', sizeBytes: 2048, checksum: 'abcdef0123', state: 'LOADED', rowsTotal: 10, rowsLoaded: 8, rowsRejected: 2,
      errorMessage: null, receivedAt: '2026-12-16T17:00:00Z', loadedAt: null
    }],
    events: [{at: '2026-12-16T17:06:00Z', message: 'Finished: partial'}],
    accountCounts: [
      {level: 'ACCOUNT', name: 'DONE', count: 2}, {level: 'ACCOUNT', name: 'FAILED', count: 1}, {level: 'COMPOSITE', name: 'DONE', count: 1}
    ],
    rejectReasons: [{level: null, name: 'Unknown security', count: 2}],
    canRetry: true, canCancel: false, ...overrides
  };
}

const account = (overrides: Partial<WorkflowAccount> = {}): WorkflowAccount => ({
  id: 1, level: 'ACCOUNT', accountId: 100009, accountCode: 'SP500', accountName: 'S&P 500', accountType: 'ACTY01', roundNo: 1,
  fromDate: '2026-11-18', toDate: '2026-11-20', reason: 'Positions loaded', status: 'FAILED', dayJobId: 100068, monthJobId: null,
  gipsJobId: null, errorMessage: 'No FX rate', ...overrides
});

describe('WorkflowRunDetailComponent', () => {
  let fixture: ComponentFixture<WorkflowRunDetailComponent>;
  let component: WorkflowRunDetailComponent;
  let service: WorkflowService;
  let run: jasmine.Spy;
  let accounts: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowRunDetailComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(WorkflowService);
    run = spyOn(service, 'run').and.returnValue(of(detail()));
    accounts = spyOn(service, 'accounts').and.returnValue(of({content: [account()], totalElements: 1, page: 0, size: 25}));
  });

  const create = () => {
    fixture = TestBed.createComponent(WorkflowRunDetailComponent);
    component = fixture.componentInstance;
    component.runId = 1001;
    component.ngOnChanges();
    fixture.detectChanges();
  };

  it('shows the steps, files, reasons and accounts', () => {
    create();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('WF-1001');
    expect(text).toContain('2 of 3 done, 1 failed');
    expect(text).toContain('positions_20261216.csv');
    expect(text).toContain('Unknown security (2)');
    expect(text).toContain('SP500');
    expect(component.jobs(component.accounts[0])).toBe('DAY 100068');
  });

  it('has a tab per kind of account with its failures', () => {
    create();
    expect(component.levelTabs.map(t => [t.label, t.total, t.failed])).toEqual([
      ['All', 4, 1], ['Accounts', 3, 1], ['Composites', 1, 0]
    ]);
    component.pickLevel('COMPOSITE');
    expect(accounts).toHaveBeenCalledWith(1001, 'COMPOSITE', null, 0, 25);
    component.pickStatus('FAILED');
    expect(accounts).toHaveBeenCalledWith(1001, 'COMPOSITE', 'FAILED', 0, 25);
  });

  it('retries the run and shows it again', () => {
    const retry = spyOn(service, 'retry').and.returnValue(of(wfRun({status: 'QUEUED'})));
    create();
    component.retry();
    expect(retry).toHaveBeenCalledWith(1001);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('shows a refused action', () => {
    spyOn(service, 'cancel').and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {message: 'Run 1001 is already partial.'}})));
    create();
    component.cancel();
    expect(component.actionError).toBe('Run 1001 is already partial.');
  });

  it('polls while the run is active', fakeAsync(() => {
    run.and.returnValues(of(detail({run: wfRun({status: 'WAITING', stepsDone: 1}), canCancel: true})), of(detail()));
    create();
    expect(component.active).toBeTrue();
    tick(DETAIL_POLL_MS);
    expect(run).toHaveBeenCalledTimes(2);
    expect(component.active).toBeFalse();
    tick(DETAIL_POLL_MS * 2);
    expect(run).toHaveBeenCalledTimes(2);
    discardPeriodicTasks();
  }));

  it('downloads a file\'s rejected lines', () => {
    const rejects = spyOn(service, 'fileRejects').and.returnValue(of('LINE,REASON\n'));
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    create();
    component.downloadFileRejects(7, 'positions_20261216.csv');
    expect(rejects).toHaveBeenCalledWith(7);
    expect(click).toHaveBeenCalled();
  });

  it('shows another type\'s run without the accounts card', () => {
    run.and.returnValue(of(detail({
      run: wfRun({workflowType: 'IBOR', workflowTypeName: 'IBOR', status: 'SUCCEEDED', stepsTotal: 3, stepsDone: 3}),
      steps: [{code: 'LOAD', label: 'Load', status: 'DONE', summary: '1 file', startedAt: null, finishedAt: null},
        {code: 'BOOK', label: 'Book', status: 'DONE', summary: '2 trades booked', startedAt: null, finishedAt: null}],
      accountCounts: [{level: null, name: 'DONE', count: 2}]
    })));
    create();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('IBOR workflow');
    expect(text).toContain('2 trades booked');
    expect(fixture.nativeElement.querySelector('.accounts-card')).toBeNull();
    expect(accounts).not.toHaveBeenCalled();
  });
});
