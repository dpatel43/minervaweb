/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of, throwError} from 'rxjs';
import {HttpErrorResponse} from '@angular/common/http';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {ReportDefinition} from '../../../pma/data/report-views/report-view';
import {ReportTemplate} from '../../data/report-template';
import {ReportTemplateService} from '../../services/report-template.service';
import {TemplateMakePdfComponent} from '../template-make-pdf/template-make-pdf.component';
import {ReportTemplateEditorComponent} from './report-template-editor.component';

describe('ReportTemplateEditorComponent', () => {
  let fixture: ComponentFixture<ReportTemplateEditorComponent>;
  let component: ReportTemplateEditorComponent;
  let templates: jasmine.SpyObj<ReportTemplateService>;
  let views: jasmine.SpyObj<ReportViewService>;

  const history: ReportDefinition = {
    reportId: 7, name: 'Growth monthly', reportType: 'HISTORY', visibility: 'ALL', criteria: {profileId: 2},
    layout: {columns: [{field: 'BaseTotalRor', side: 'ACCOUNT'}, {field: 'BaseTotalRor', side: 'BENCHMARK'},
      {field: 'CompositeEndMV', side: 'ACCOUNT'}]}
  };
  const attribution: ReportDefinition = {...history, reportId: 8, name: 'Effects', reportType: 'ATTRIBUTION'};

  const saved = (extra: Partial<ReportTemplate> = {}): ReportTemplate => ({
    templateId: 3, version: 0, name: 'Quarterly pack', visibility: 'PRIVATE', mine: true,
    criteria: {endDate: {rule: 'LAST_QUARTER_END'}, startDate: {rule: 'START_OF_QUARTER'}, resolvedStartDate: '2026-07-01',
      resolvedEndDate: '2026-09-30'},
    sections: [{kind: 'COVER', heading: 'Quarterly review'}, {kind: 'TABLE', reportId: 7, reportName: 'Growth monthly', reportType: 'HISTORY'}],
    ...extra
  });

  function create(templateId: number | null) {
    fixture = TestBed.createComponent(ReportTemplateEditorComponent);
    component = fixture.componentInstance;
    component.templateId = templateId;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    templates = jasmine.createSpyObj<ReportTemplateService>('ReportTemplateService', ['findOne', 'save', 'chartPreview', 'makeAndDownload']);
    views = jasmine.createSpyObj<ReportViewService>('ReportViewService', ['findReports', 'findView', 'fields', 'forgetFields']);
    views.findReports.and.callFake((scope: string) => of({content: scope === 'mine' ? [history] : [attribution], totalElements: 1} as any));
    views.findView.and.callFake((id: number) => of(id === 7 ? history : attribution));
    views.fields.and.returnValue(of([{name: 'BaseTotalRor', type: 'COMPOSITE', percent: true},
      {name: 'CompositeEndMV', type: 'COMPOSITE', percent: false}]));
    templates.findOne.and.returnValue(of(saved()));
    templates.save.and.callFake((t: ReportTemplate) => of({...saved(), ...t, templateId: 3, version: (t.version ?? -1) + 1}));
    await TestBed.configureTestingModule({
      declarations: [ReportTemplateEditorComponent, TemplateMakePdfComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportTemplateService, useValue: templates},
        {provide: ReportViewService, useValue: views}]
    }).compileComponents();
  });

  it('starts a new template with a cover, key figures and a table, and says what is missing before saving', fakeAsync(() => {
    create(null);
    tick(300);
    expect(component.model.sections.map(s => s.kind)).toEqual(['COVER', 'FIGURES', 'TABLE']);
    component.save();
    expect(component.error).toBe('Give the template a name.');
    component.model.name = 'Pack';
    component.save();
    expect(component.error).toBe('Section 2: choose the saved report it shows.');
    expect(component.selected).toBe(1);
    expect(templates.save).not.toHaveBeenCalled();
  }));

  it('offers the reports a section may show, and fills a new figures section from the report', fakeAsync(() => {
    create(null);
    tick(300);
    const figures = component.model.sections[1];
    expect(component.reportsFor(figures).map(r => r.name)).toEqual(['Effects', 'Growth monthly']);
    component.onReportChange(figures, 7);
    expect(figures.tiles).toEqual([{field: 'BaseTotalRor', side: 'ACCOUNT', period: undefined}]);
    expect(component.sidesFor(figures, 'BaseTotalRor').map(s => s.side)).toEqual(['ACCOUNT', 'BENCHMARK', 'DIFFERENCE']);
    expect(component.sidesFor(figures, 'CompositeEndMV').map(s => s.side)).toEqual(['ACCOUNT']);
    component.onTileField(figures, 0, 'CompositeEndMV');
    expect(figures.tiles![0].side).toBe('ACCOUNT');
    // A chart of attribution effects reads only an Attribution report
    component.add('CHART');
    const chart = component.section!;
    component.onChartKind(chart, 'EFFECTS');
    expect(component.reportsFor(chart).map(r => r.name)).toEqual(['Effects']);
    // A line chart shows the report's percentage columns of the portfolio
    component.onChartKind(chart, 'GROWTH');
    component.onReportChange(chart, 7);
    expect(component.chartFields(chart)).toEqual(['BaseTotalRor']);
  }));

  it('keeps the cover first and saves the template whole', fakeAsync(() => {
    create(3);
    tick(300);
    expect(component.canAdd('COVER')).toBeFalse();
    expect(component.canMove(1, -1)).toBeFalse();
    component.select(1);
    component.add('TEXT');
    expect(component.selected).toBe(2);
    component.section!.text = 'Against {{benchmark.nam}}';
    component.save();
    expect(component.error).toBe("Section 3: {{benchmark.nam}} isn't a placeholder.");
    component.section!.text = 'Against {{benchmark.name}}';
    component.move(2, -1);
    expect(component.model.sections.map(s => s.kind)).toEqual(['COVER', 'TEXT', 'TABLE']);
    component.save();
    const sent = templates.save.calls.mostRecent().args[0];
    expect(sent.templateId).toBe(3);
    expect(sent.version).toBe(0);
    expect(sent.criteria).toEqual({accountId: undefined, benchmarkId: undefined, startDate: {rule: 'START_OF_QUARTER'},
      endDate: {rule: 'LAST_QUARTER_END'}});
    expect(component.dirty).toBeFalse();
    expect(component.saved!.version).toBe(1);
    expect(component.outline.map(l => l.note)).toEqual(['Its own page', 'Text', 'Landscape pages', "The branding's, always last"]);
  }));

  it('shows a template shared with the user read-only', fakeAsync(() => {
    templates.findOne.and.returnValue(of(saved({mine: false, editable: false, ownerName: 'rpt.admin'})));
    create(3);
    tick(300);
    fixture.detectChanges();
    expect(component.readOnly).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('rpt.admin made this template');
    expect([...fixture.nativeElement.querySelectorAll('button')].some((b: HTMLButtonElement) => b.textContent!.trim() === 'Save')).toBeFalse();
  }));

  it("draws a chart's preview, and shows the server's reason when it can't", fakeAsync(() => {
    create(3);
    tick(300);
    component.add('CHART');
    const chart = component.section!;
    component.previewChart();
    expect(component.previewError).toBe('Choose the saved report the chart shows.');
    component.onReportChange(chart, 7);
    component.previewChart();
    expect(component.previewError).toBe('Choose an account to draw the preview for.');
    component.previewAccount = {id: 100010, displayValue: 'Growth'};
    templates.chartPreview.and.returnValue(throwError(() => new HttpErrorResponse({status: 400, error: {message: 'No results.'}})));
    component.previewChart();
    expect(component.previewError).toBe('No results.');
    templates.chartPreview.and.returnValue(of(new Blob(['png'], {type: 'image/png'})));
    component.previewChart();
    expect(templates.chartPreview.calls.mostRecent().args[1]).toEqual({accountId: 100010, benchmarkId: undefined, startDate: '2026-07-01',
      endDate: '2026-09-30'});
    expect(component.previewUrl).toMatch(/^blob:/);
  }));
});
