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
import {ReportTemplate} from '../../data/report-template';
import {ReportTemplateService} from '../../services/report-template.service';
import {TemplateMakePdfComponent} from '../template-make-pdf/template-make-pdf.component';
import {ReportTemplatesComponent} from './report-templates.component';

describe('ReportTemplatesComponent', () => {
  let fixture: ComponentFixture<ReportTemplatesComponent>;
  let component: ReportTemplatesComponent;
  let templates: jasmine.SpyObj<ReportTemplateService>;

  const template = (extra: Partial<ReportTemplate> = {}): ReportTemplate => ({
    templateId: 3, version: 0, name: 'Quarterly pack', visibility: 'ALL', mine: true,
    criteria: {endDate: {rule: 'LAST_QUARTER_END'}, startDate: {rule: 'START_OF_QUARTER'}, resolvedStartDate: '2026-07-01',
      resolvedEndDate: '2026-09-30'},
    sections: [{kind: 'COVER'}, {kind: 'FIGURES'}, {kind: 'TABLE'}, {kind: 'TABLE'}, {kind: 'TEXT'}],
    ...extra
  });

  beforeEach(async () => {
    templates = jasmine.createSpyObj<ReportTemplateService>('ReportTemplateService', ['find', 'copy', 'delete', 'makeAndDownload']);
    templates.find.and.returnValue(of({content: [template()], totalElements: 1} as any));
    templates.makeAndDownload.and.returnValue(of({documentId: 100001, fileName: 'Quarterly pack - GROWTH - 2026-09-30.pdf'} as any));
    await TestBed.configureTestingModule({
      declarations: [ReportTemplatesComponent, TemplateMakePdfComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportTemplateService, useValue: templates}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportTemplatesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists the templates with their sections, account and dates, and searches by name', fakeAsync(() => {
    expect(templates.find).toHaveBeenCalledWith('any', '', 0, 50);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Cover, Key figures, Table ×2, Text');
    expect(text).toContain('Chosen when made');
    expect(text).toContain('Start of the quarter to last quarter end');
    component.text = 'quarter';
    component.onSearch();
    tick(300);
    expect(templates.find).toHaveBeenCalledWith('any', 'quarter', 0, 50);
    component.onScopeChange('mine');
    expect(templates.find).toHaveBeenCalledWith('mine', 'quarter', 0, 50);
  }));

  it('makes the PDF for the account chosen, with the template dates filled in', () => {
    const made = spyOn(component.made, 'emit');
    component.onMake(template());
    fixture.detectChanges();
    const dialog = fixture.debugElement.children[0].query(d => d.componentInstance instanceof TemplateMakePdfComponent)
      .componentInstance as TemplateMakePdfComponent;
    expect(dialog.startDate).toBe('2026-07-01');
    expect(dialog.endDate).toBe('2026-09-30');
    dialog.make();
    expect(dialog.error).toBe('Choose the account to make the PDF for.');
    dialog.account = {id: 100010, displayValue: 'Growth'};
    dialog.make();
    expect(templates.makeAndDownload).toHaveBeenCalledWith(3, {accountId: 100010, benchmarkId: undefined, startDate: '2026-07-01',
      endDate: '2026-09-30'});
    expect(component.make).toBeNull();
    expect(component.note).toBe('Made Quarterly pack - GROWTH - 2026-09-30.pdf. Documents lists it too.');
    expect(made).toHaveBeenCalled();
  });
});
