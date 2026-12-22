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
import {ReportViewService} from '../../../pma/services/report-view.service';
import {ReportLinkService} from '../../../../../services/report-link.service';
import {ReportDefinition} from '../../../pma/data/report-views/report-view';
import {ReportListComponent} from './report-list.component';
import {ReportDocumentService} from '../../services/report-document.service';

describe('ReportListComponent', () => {
  let fixture: ComponentFixture<ReportListComponent>;
  let component: ReportListComponent;
  let views: jasmine.SpyObj<ReportViewService>;
  let links: jasmine.SpyObj<ReportLinkService>;
  let documents: jasmine.SpyObj<ReportDocumentService>;

  const report = (extra: Partial<ReportDefinition> = {}): ReportDefinition => ({
    reportId: 7, version: 0, name: 'Monthly returns', reportType: 'HISTORY', visibility: 'PRIVATE', mine: true,
    criteria: {accountId: 100010, accountName: 'Growth', profileId: 3, profileName: 'Country', startDate: {rule: 'START_OF_YEAR'},
      endDate: {rule: 'LAST_MONTH_END'}, resolvedStartDate: '2026-01-01', resolvedEndDate: '2026-11-30'},
    layout: {columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}]}, ...extra
  });

  beforeEach(async () => {
    views = jasmine.createSpyObj<ReportViewService>('ReportViewService', ['findReports', 'copy', 'delete']);
    links = jasmine.createSpyObj<ReportLinkService>('ReportLinkService', ['open']);
    documents = jasmine.createSpyObj<ReportDocumentService>('ReportDocumentService', ['createAndDownload']);
    documents.createAndDownload.and.returnValue(of({documentId: 100001, fileName: 'Monthly returns - GROWTH - 2026-11-30.pdf'} as any));
    views.findReports.and.returnValue(of({content: [report()], totalElements: 1} as any));
    await TestBed.configureTestingModule({
      declarations: [ReportListComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportViewService, useValue: views},
        {provide: ReportLinkService, useValue: links}, {provide: ReportDocumentService, useValue: documents}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportListComponent);
    component = fixture.componentInstance;
    component.scope = 'mine';
    fixture.detectChanges();
  });

  it('lists the scope and searches by name after a pause', fakeAsync(() => {
    expect(views.findReports).toHaveBeenCalledWith('mine', {reportType: '', text: ''}, 0, 50);
    expect(fixture.nativeElement.textContent).toContain('Start of the year to last month end');
    component.text = 'month';
    component.onSearch();
    tick(300);
    expect(views.findReports).toHaveBeenCalledWith('mine', {reportType: '', text: 'month'}, 0, 50);
  }));

  it('runs a complete report straight away in its screen', () => {
    component.onRun(report());
    expect(links.open).toHaveBeenCalledWith(jasmine.objectContaining({reportId: 7}));
    expect(component.run).toBeNull();
  });

  it('makes a complete report into a PDF straight away and says so', () => {
    component.onDocument(report(), 'PDF');
    expect(documents.createAndDownload).toHaveBeenCalledWith(7, {format: 'PDF'});
    expect(component.note).toBe('Made Monthly returns - GROWTH - 2026-11-30.pdf. Documents lists it too.');
    expect(component.making).toBeNull();
    expect(links.open).not.toHaveBeenCalled();
  });

  it('asks for the run-time account before an Excel file, and the dialog can switch to Run', () => {
    const atRunTime = report({criteria: {profileId: 3, resolvedStartDate: '2026-01-01', resolvedEndDate: '2026-11-30'}});
    component.onDocument(atRunTime, 'XLSX');
    expect(documents.createAndDownload).not.toHaveBeenCalled();
    expect(component.run?.action).toBe('XLSX');
    component.run!.account = {id: 100010, displayValue: 'Growth'};
    component.confirmRun();
    expect(documents.createAndDownload).toHaveBeenCalledWith(7, {format: 'XLSX', accountId: 100010, benchmarkId: undefined,
      startDate: '2026-01-01', endDate: '2026-11-30'});

    component.onDocument(atRunTime, 'PDF');
    component.run!.account = {id: 100010, displayValue: 'Growth'};
    component.confirmRun('open');
    expect(links.open).toHaveBeenCalledWith(jasmine.objectContaining({criteria: jasmine.objectContaining({accountId: 100010})}));
    expect(documents.createAndDownload).toHaveBeenCalledTimes(1);
  });

  it('asks for what a report leaves to run time, then opens it with that filled in', () => {
    const atRunTime = report({reportType: 'ATTRIBUTION', criteria: {profileId: 3, resolvedStartDate: '2026-01-01', resolvedEndDate: '2026-11-30'}});
    component.onRun(atRunTime);
    expect(links.open).not.toHaveBeenCalled();
    expect(component.run?.askStart).toBeFalse();

    component.confirmRun();
    expect(component.run?.error).toBe('Choose the account to run the report for.');
    component.run!.account = {id: 100010, displayValue: 'Growth'};
    component.confirmRun();
    expect(component.run?.error).toBe('Choose the benchmark: an attribution report measures the account against one.');
    component.run!.benchmark = {id: 100009, displayValue: 'SP500'};
    component.confirmRun();
    expect(links.open).toHaveBeenCalledWith(jasmine.objectContaining({
      criteria: jasmine.objectContaining({accountId: 100010, accountName: 'Growth', benchmarkId: 100009, resolvedEndDate: '2026-11-30'})
    }));
    expect(component.run).toBeNull();
  });

  it('Run for… asks for the account even when the report has one', () => {
    component.onRunFor(report());
    expect(component.run?.account).toBeNull();
    expect(component.run?.startDate).toBe('2026-01-01');
  });

  it('says where a copy of a shared report went, and deletes after confirming', () => {
    component.scope = 'shared';
    views.copy.and.returnValue(of(report({name: 'Copy of Monthly returns'})));
    component.onCopy(report({mine: false}));
    expect(component.note).toBe('Copied to My reports as Copy of Monthly returns.');

    views.delete.and.returnValue(of({}));
    component.deleting = report();
    component.confirmDelete();
    expect(views.delete).toHaveBeenCalled();
    expect(component.note).toBe('Deleted Monthly returns.');
  });

  it('offers Edit and Delete only on reports the user may change', () => {
    expect(component.canEdit(report())).toBeTrue();
    expect(component.canEdit(report({mine: false}))).toBeFalse();
    expect(component.canEdit(report({mine: false, editable: true}))).toBeTrue();
  });
});
