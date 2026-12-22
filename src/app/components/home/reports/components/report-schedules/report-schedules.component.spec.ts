/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ReportSchedule} from '../../data/report-schedule';
import {ReportScheduleService} from '../../services/report-schedule.service';
import {ReportSchedulesComponent} from './report-schedules.component';

describe('ReportSchedulesComponent', () => {
  let fixture: ComponentFixture<ReportSchedulesComponent>;
  let component: ReportSchedulesComponent;
  let schedules: jasmine.SpyObj<ReportScheduleService>;

  const schedule = (extra: Partial<ReportSchedule> = {}): ReportSchedule => ({
    scheduleId: 7, version: 0, name: 'Monthly packs', active: true, reportId: 3, reportName: 'Client history', templateId: null,
    format: 'XLSX', targetKind: 'PROFILE', targetId: 1, targetName: 'Country and Sector', frequency: 'MONTHLY', dayKind: 'BUSINESS',
    dayNo: 3, runTime: '07:00', timeZone: 'UTC', sftpFolder: 'clients/monthly', ruleText: 'On the 3rd business day of each month at 07:00 (UTC)',
    nextRunAt: '2027-01-06T07:00:00Z', lastRunStatus: 'PARTIAL', lastRunAt: '2026-12-03T07:00:00Z', mine: true,
    ...extra
  } as ReportSchedule);

  beforeEach(async () => {
    schedules = jasmine.createSpyObj<ReportScheduleService>('ReportScheduleService', ['find', 'settings', 'testConnection', 'runNow', 'delete']);
    schedules.find.and.returnValue(of({content: [schedule()], totalElements: 1} as any));
    schedules.settings.and.returnValue(of({server: 'sftp.example:22', root: '/outbound/reports'}));
    schedules.testConnection.and.returnValue(of({ok: true, message: 'Connected'}));
    schedules.runNow.and.returnValue(of({runId: 9, status: 'QUEUED', itemCount: 4} as any));
    schedules.delete.and.returnValue(of({}));
    await TestBed.configureTestingModule({
      declarations: [ReportSchedulesComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportScheduleService, useValue: schedules}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportSchedulesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists the schedules with what they make, for whom, when and the last run, and searches', fakeAsync(() => {
    expect(schedules.find).toHaveBeenCalledWith({text: '', active: null}, 0, 50);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Client history · Excel');
    expect(text).toContain('Profile: Country and Sector');
    expect(text).toContain('On the 3rd business day of each month at 07:00 (UTC)');
    expect(text).toContain('Some failed');
    expect(text).toContain('sftp://sftp.example:22/outbound/reports');
    component.text = 'monthly';
    component.onSearch();
    tick(300);
    expect(schedules.find).toHaveBeenCalledWith({text: 'monthly', active: null}, 0, 50);
    component.onShownChange('off');
    expect(schedules.find).toHaveBeenCalledWith({text: 'monthly', active: false}, 0, 50);
  }));

  it('runs a schedule now and tests the connection', () => {
    const ran = spyOn(component.ran, 'emit');
    component.onRunNow(schedule());
    expect(schedules.runNow).toHaveBeenCalledWith(7);
    expect(component.note).toContain('run started for 4 accounts');
    expect(ran).toHaveBeenCalled();
    component.onTest();
    expect(component.test).toEqual({ok: true, message: 'Connected'});
  });

  it('says why a run could not start', () => {
    schedules.runNow.and.returnValue(of({runId: 9, status: 'FAILED', itemCount: 0, message: 'The profile has no active accounts.'} as any));
    component.onRunNow(schedule());
    expect(component.note).toBe("Monthly packs: the run couldn't start. The profile has no active accounts.");
  });

  it('deletes after confirming', () => {
    component.deleting = schedule();
    component.confirmDelete();
    expect(schedules.delete).toHaveBeenCalledWith(jasmine.objectContaining({scheduleId: 7}));
    expect(component.note).toBe('Deleted Monthly packs and its runs.');
  });
});
