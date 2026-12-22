/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {ComponentFixture, discardPeriodicTasks, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ScheduleRun} from '../../data/report-schedule';
import {ReportDocumentService} from '../../services/report-document.service';
import {ReportScheduleService} from '../../services/report-schedule.service';
import {POLL_MS, ScheduleRunsComponent} from './schedule-runs.component';

describe('ScheduleRunsComponent', () => {
  let fixture: ComponentFixture<ScheduleRunsComponent>;
  let component: ScheduleRunsComponent;
  let schedules: jasmine.SpyObj<ReportScheduleService>;
  let documents: jasmine.SpyObj<ReportDocumentService>;

  const run = (extra: Partial<ScheduleRun> = {}): ScheduleRun => ({
    runId: 2, runDate: '2026-12-22', createdAt: '2026-12-22T16:29:00Z', startedByKind: 'MANUAL', startedByName: 'suadmin',
    startDate: '2026-01-01', endDate: '2026-11-30', status: 'PARTIAL', itemCount: 19, doneCount: 3, failedCount: 16, runningCount: 0,
    remoteFolder: '/outbound/reports/kill-test/2026-12-22', ...extra
  } as ScheduleRun);

  beforeEach(async () => {
    schedules = jasmine.createSpyObj<ReportScheduleService>('ReportScheduleService', ['runs', 'items', 'retryFailed']);
    documents = jasmine.createSpyObj<ReportDocumentService>('ReportDocumentService', ['download']);
    schedules.runs.and.returnValue(of({content: [run()], totalElements: 1} as any));
    schedules.items.and.returnValue(of({content: [{itemId: 1, accountId: 9, accountCode: 'SP500', status: 'DONE', documentId: 100017,
      remotePath: '/outbound/reports/kill-test/2026-12-22/History - SP500 - 2026-11-30.xlsx', attempts: 2}], totalElements: 1} as any));
    schedules.retryFailed.and.returnValue(of(run({status: 'QUEUED'})));
    documents.download.and.returnValue(of(undefined) as any);
    await TestBed.configureTestingModule({
      declarations: [ScheduleRunsComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportScheduleService, useValue: schedules},
        {provide: ReportDocumentService, useValue: documents}]
    }).compileComponents();
    fixture = TestBed.createComponent(ScheduleRunsComponent);
    component = fixture.componentInstance;
    component.canManage = true;
    component.scheduleId = 5;
    component.ngOnChanges({scheduleId: {} as any});
    fixture.detectChanges();
  });

  it('lists the runs and opens one on its failed accounts', () => {
    expect(schedules.runs).toHaveBeenCalledWith(5, 0, 20);
    expect(fixture.nativeElement.textContent).toContain('3 of 19 sent, 16 failed');
    expect(fixture.nativeElement.textContent).toContain('Run now by suadmin');
    component.toggle(component.runs[0]);
    expect(schedules.items).toHaveBeenCalledWith(2, 'FAILED', 0, 50);
    component.onItemStatus('');
    expect(schedules.items).toHaveBeenCalledWith(2, '', 0, 50);
  });

  it('downloads an account file by its document under the file name sent', () => {
    component.toggle(component.runs[0]);
    component.onDownload(component.items[0]);
    expect(documents.download).toHaveBeenCalledWith({documentId: 100017, fileName: 'History - SP500 - 2026-11-30.xlsx'});
  });

  it('retries the failed accounts and polls while the run is active', fakeAsync(() => {
    expect(component.canRetry(component.runs[0])).toBeTrue();
    schedules.runs.and.returnValue(of({content: [run({status: 'RUNNING', runningCount: 1})], totalElements: 1} as any));
    component.onRetry(component.runs[0]);
    expect(schedules.retryFailed).toHaveBeenCalledWith(2);
    expect(component.canRetry(component.runs[0])).toBeFalse();
    const calls = schedules.runs.calls.count();
    tick(POLL_MS);
    expect(schedules.runs.calls.count()).toBe(calls + 1);
    schedules.runs.and.returnValue(of({content: [run({status: 'DONE', failedCount: 0, doneCount: 19})], totalElements: 1} as any));
    tick(POLL_MS);
    const after = schedules.runs.calls.count();
    tick(POLL_MS * 2);
    expect(schedules.runs.calls.count()).toBe(after);
    discardPeriodicTasks();
  }));
});
