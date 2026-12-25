/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {HttpErrorResponse} from '@angular/common/http';
import {ComponentFixture, discardPeriodicTasks, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../../testing/test-providers';
import {DataQualityRun} from '../../../data/data-quality';
import {DataQualityService} from '../../../services/data-quality.service';
import {DQ_POLL_MS, DqRunsComponent} from './dq-runs.component';

export function dqRun(overrides: Partial<DataQualityRun> = {}): DataQualityRun {
  return {
    runId: 1, frequency: 'DAILY', periodStart: '2026-10-30', asOfDate: '2026-10-30', status: 'DONE', rulesTotal: 2, rulesDone: 2,
    currentRuleId: null, accountsChecked: 20, accountsNoData: 16, breaksFound: 22, cancelRequested: false, attempts: 1,
    errorMessage: null, requestedBy: 'suadmin', createdAt: '2026-12-12T14:00:00Z', startedAt: '2026-12-12T14:00:01Z',
    finishedAt: '2026-12-12T14:00:05Z', updatedAt: null, ...overrides
  };
}

describe('DqRunsComponent', () => {
  let component: DqRunsComponent;
  let fixture: ComponentFixture<DqRunsComponent>;
  let recent: jasmine.Spy;
  let service: DataQualityService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DqRunsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(DataQualityService);
    recent = spyOn(service, 'recentRuns');
  });

  const create = () => {
    fixture = TestBed.createComponent(DqRunsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  it('lists the runs and hands the first list to the dashboard', () => {
    recent.and.returnValue(of([dqRun(), dqRun({runId: 2, frequency: 'MONTHLY', periodStart: '2026-10-01', asOfDate: '2026-10-31'})]));
    const loaded: DataQualityRun[][] = [];
    fixture = TestBed.createComponent(DqRunsComponent);
    component = fixture.componentInstance;
    component.loadedRuns.subscribe(runs => loaded.push(runs));
    fixture.detectChanges();

    expect(loaded.length).toBe(1);
    expect(component.periodLabel(component.runs[0])).toBe('10/30/2026');
    expect(component.periodLabel(component.runs[1])).toBe('October 2026');
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.run-scope')).toBeNull();
  });

  it('says which workflow run a run was for and how many accounts it checked', () => {
    recent.and.returnValue(of([dqRun({accountsScoped: 1234, workflowRunId: 1042}), dqRun({runId: 2, accountsScoped: 1})]));
    create();
    const scopes = Array.from(fixture.nativeElement.querySelectorAll('.run-scope')).map((e: any) => e.textContent.trim());
    expect(scopes).toEqual(['Workflow run 1042 · 1,234 accounts', '1 account']);
  });

  it('polls only while a run is active, and says when one it watched ends', fakeAsync(() => {
    recent.and.returnValue(of([dqRun({status: 'RUNNING', rulesDone: 1})]));
    create();
    const finished: DataQualityRun[] = [];
    component.finished.subscribe(run => finished.push(run));
    expect(component.percent(component.runs[0])).toBe(50);

    recent.and.returnValue(of([dqRun()]));
    tick(DQ_POLL_MS);

    expect(finished.map(r => r.status)).toEqual(['DONE']);
    const calls = recent.calls.count();
    tick(DQ_POLL_MS * 3);
    expect(recent.calls.count()).toBe(calls);
    discardPeriodicTasks();
  }));

  it('starts polling for a run the dashboard started', fakeAsync(() => {
    recent.and.returnValue(of([]));
    create();
    component.add(dqRun({runId: 9, status: 'QUEUED', rulesDone: 0}));
    recent.and.returnValue(of([dqRun({runId: 9, status: 'RUNNING', rulesDone: 1})]));

    tick(DQ_POLL_MS);

    expect(component.runs[0].status).toBe('RUNNING');
    component.ngOnDestroy();
    discardPeriodicTasks();
  }));

  it('shows a failed cancel and reloads', () => {
    recent.and.returnValue(of([dqRun({status: 'RUNNING'})]));
    create();
    spyOn(service, 'cancelRun').and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {message: 'The run already ended.'}})));

    component.cancel(component.runs[0]);

    expect(component.actionError).toBe('The run already ended.');
    component.ngOnDestroy();
  });
});
