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
import {ProfileService} from '../../../pma/services/profile.service';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {ReportSchedule} from '../../data/report-schedule';
import {ReportScheduleService} from '../../services/report-schedule.service';
import {ReportTemplateService} from '../../services/report-template.service';
import {ReportScheduleEditorComponent} from './report-schedule-editor.component';

describe('ReportScheduleEditorComponent', () => {
  let fixture: ComponentFixture<ReportScheduleEditorComponent>;
  let component: ReportScheduleEditorComponent;
  let schedules: jasmine.SpyObj<ReportScheduleService>;

  const report = {reportId: 3, name: 'Client history', reportType: 'HISTORY', mine: true,
    criteria: {endDate: {rule: 'LAST_MONTH_END'}, startDate: {rule: 'START_OF_YEAR'}}};
  const saved = (extra: Partial<ReportSchedule> = {}): ReportSchedule => ({
    scheduleId: 7, version: 1, name: 'Monthly packs', active: true, reportId: 3, reportName: 'Client history', reportType: 'HISTORY',
    templateId: null, format: 'XLSX', targetKind: 'ACCOUNT', targetId: 100010, targetName: 'Growth', frequency: 'MONTHLY',
    dayKind: 'BUSINESS', dayNo: 3, runTime: '07:00', timeZone: 'UTC', sftpFolder: 'clients/monthly', startDate: null, endDate: null,
    nextRunAt: '2027-01-06T07:00:00Z', mine: true, ...extra
  } as ReportSchedule);

  async function create(scheduleId: number | null): Promise<void> {
    schedules = jasmine.createSpyObj<ReportScheduleService>('ReportScheduleService', ['findOne', 'settings', 'save', 'runNow', 'runs']);
    schedules.settings.and.returnValue(of({server: '127.0.0.1:2222', root: '/outbound/reports'}));
    schedules.findOne.and.returnValue(of(saved()));
    schedules.save.and.callFake(s => of(saved({...s, scheduleId: s.scheduleId ?? 8, version: (s.version ?? -1) + 1} as any)));
    schedules.runs.and.returnValue(of({content: [], totalElements: 0} as any));
    const views = jasmine.createSpyObj<ReportViewService>('ReportViewService', ['findReports']);
    views.findReports.and.callFake((scope: string) => of({content: scope === 'mine' ? [report] : [], totalElements: 1} as any));
    const templates = jasmine.createSpyObj<ReportTemplateService>('ReportTemplateService', ['find']);
    templates.find.and.returnValue(of({content: [], totalElements: 0} as any));
    const profiles = jasmine.createSpyObj<ProfileService>('ProfileService', ['findProfiles']);
    profiles.findProfiles.and.returnValue(of({content: [{profileId: 1, name: 'Country and Sector', accountCount: 4}]} as any));
    await TestBed.configureTestingModule({
      declarations: [ReportScheduleEditorComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportScheduleService, useValue: schedules},
        {provide: ReportViewService, useValue: views}, {provide: ReportTemplateService, useValue: templates},
        {provide: ProfileService, useValue: profiles}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportScheduleEditorComponent);
    component = fixture.componentInstance;
    component.scheduleId = scheduleId;
    fixture.detectChanges();
  }

  it('says what is missing before saving a new schedule, and folds the name into a folder', fakeAsync(async () => {
    await create(null);
    tick(300);
    component.save();
    expect(component.error).toBe('Give the schedule a name.');
    component.onNameChange('Quarterly client packs');
    expect(component.model.sftpFolder).toBe('Quarterly-client-packs');
    component.save();
    expect(component.error).toBe('Pick the saved report to send.');
    component.model.reportId = 3;
    component.save();
    expect(component.error).toBe('Pick the account from the list.');
    component.model.account = {id: 100010, displayValue: 'Growth'};
    component.onFolderChange('../x');
    component.save();
    expect(component.error).toContain('Folder names may only have');
    expect(schedules.save).not.toHaveBeenCalled();
  }));

  it('saves a new schedule with its own dates and rule, and the server becomes the source of truth', fakeAsync(async () => {
    await create(null);
    tick(300);
    expect(component.sourceDatesText).toBe('');
    component.onNameChange('Weekly');
    component.model.reportId = 3;
    expect(component.sourceDatesText).not.toBe('');
    component.model.account = {id: 100010, displayValue: 'Growth'};
    component.onFrequencyChange('WEEKLY');
    component.model.dayNo = 5;
    component.model.ownDates = true;
    component.model.startRule = 'MONTHS_BACK';
    component.model.startCount = 3;
    component.save();
    const sent = schedules.save.calls.mostRecent().args[0];
    expect(sent).toEqual(jasmine.objectContaining({name: 'Weekly', reportId: 3, templateId: null, format: 'PDF', targetKind: 'ACCOUNT',
      targetId: 100010, frequency: 'WEEKLY', dayKind: null, dayNo: 5, startDate: {rule: 'MONTHS_BACK', count: 3},
      endDate: {rule: 'LAST_MONTH_END'}, sftpFolder: 'Weekly'}));
    expect(component.saved?.scheduleId).toBe(8);
    expect(component.savedNote).toContain('Saved. Next run');
    expect(component.dirty).toBeFalse();
  }));

  it('opens a saved schedule, keeps its folder, and a template always makes a PDF', fakeAsync(async () => {
    await create(7);
    tick(300);
    expect(component.model.format).toBe('XLSX');
    expect(component.model.account).toEqual(jasmine.objectContaining({id: 100010}));
    component.onNameChange('Renamed');
    expect(component.model.sftpFolder).toBe('clients/monthly');
    expect(component.pathPreview).toBe('/outbound/reports/clients/monthly/<run date>/Client history - <account code> - <end date>.xlsx');
    component.onSourceChange('TEMPLATE');
    expect(component.model.format).toBe('PDF');
    component.onDayKindChange('CALENDAR');
    component.model.dayNo = 31;
    component.onDayKindChange('BUSINESS');
    expect(component.model.dayNo).toBe(20);
    expect(component.pathPreview).toBe('/outbound/reports/clients/monthly/<run date>/Report - <account code> - <end date>.pdf');
  }));
});
