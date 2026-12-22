/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {HomeModule} from '../../../home.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {ReportViewService} from '../../../pma/services/report-view.service';
import {ReportLinkService} from '../../../../../services/report-link.service';
import {ReportViewsModule} from '../../../pma/components/report-views/report-views.module';
import {ReportDefinition} from '../../../pma/data/report-views/report-view';
import {DEFAULT_ATTRIBUTION_COLUMNS, DEFAULT_HISTORY_COLUMNS} from '../../../pma/data/report-views/default-columns';
import {ReportPreviewComponent} from '../report-preview/report-preview.component';
import {ReportBuilderComponent} from './report-builder.component';

describe('ReportBuilderComponent', () => {
  let fixture: ComponentFixture<ReportBuilderComponent>;
  let component: ReportBuilderComponent;
  let views: jasmine.SpyObj<ReportViewService>;
  let links: jasmine.SpyObj<ReportLinkService>;

  const saved: ReportDefinition = {
    reportId: 12, version: 2, name: 'Quarterly attribution', reportType: 'ATTRIBUTION', visibility: 'GROUP', aclGroupId: 1001,
    aclGroupName: 'Analysts', mine: true,
    criteria: {benchmarkId: 100009, benchmarkName: 'SP500', profileId: 3, profileName: 'Country', period: 'Q',
      startDate: {rule: 'YEARS_BACK', count: 2}, endDate: {rule: 'LAST_QUARTER_END'}},
    layout: {columns: [{field: 'AllocationEffect', side: 'ACCOUNT', label: 'Alloc', group: 'Effects'}], percentDecimals: 2,
      columnWidths: {'account-AllocationEffect': 90}}
  };

  const create = async (reportId: number | null) => {
    views = jasmine.createSpyObj<ReportViewService>('ReportViewService', ['findView', 'fields', 'save', 'preview', 'findViews']);
    links = jasmine.createSpyObj<ReportLinkService>('ReportLinkService', ['open']);
    views.fields.and.returnValue(of([{name: 'AllocationEffect', type: 'ATTRIBUTION', percent: true}]));
    views.findView.and.returnValue(of(saved));
    await TestBed.configureTestingModule({
      declarations: [ReportBuilderComponent, ReportPreviewComponent],
      imports: [MineraCommonModule, HomeModule, ReportViewsModule],
      providers: [...apiTestingProviders, provideRouter([]), {provide: ReportViewService, useValue: views},
        {provide: ReportLinkService, useValue: links}]
    }).compileComponents();
    fixture = TestBed.createComponent(ReportBuilderComponent);
    component = fixture.componentInstance;
    component.reportId = reportId;
    fixture.detectChanges();
  };

  it("starts a new report from a type's Default view and keeps the basics when the type changes", async () => {
    await create(null);
    expect(component.model.reportType).toBe('HISTORY');
    expect(component.model.columns).toEqual(DEFAULT_HISTORY_COLUMNS);
    component.model.name = 'Effects';
    component.onTypeChange('ATTRIBUTION');
    expect(component.model.name).toBe('Effects');
    expect(component.model.period).toBe('C');
    expect(component.model.columns).toEqual(DEFAULT_ATTRIBUTION_COLUMNS);
    expect(component.dirty).toBeTrue();
  });

  it('reads a saved report into the form and gives it back unchanged, widths included', async () => {
    await create(12);
    expect(component.model.accountAtRunTime).toBeTrue();
    expect(component.model.startRule).toBe('YEARS_BACK');
    expect(component.model.startCount).toBe(2);
    const definition = component.toDefinition();
    expect(definition.criteria).toEqual(jasmine.objectContaining({
      accountId: undefined, benchmarkId: 100009, profileId: 3, period: 'Q',
      startDate: {rule: 'YEARS_BACK', count: 2}, endDate: {rule: 'LAST_QUARTER_END'}
    }));
    expect(definition.aclGroupId).toBe(1001);
    expect(definition.layout.columns).toEqual([{field: 'AllocationEffect', side: 'ACCOUNT', label: 'Alloc', group: 'Effects'}]);
    expect(definition.layout.columnWidths).toEqual({'account-AllocationEffect': 90});
    expect(definition.version).toBe(2);
  });

  it('says what is missing before saving, and saves to the same report after', async () => {
    await create(null);
    component.save();
    expect(component.error).toBe('Give the report a name.');
    component.model.name = 'Mine';
    component.save();
    expect(component.error).toBe('Choose the profile the report groups the account by.');
    component.model.profile = {id: 3, displayValue: 'Country'};
    component.model.accountAtRunTime = true;
    views.save.and.returnValue(of({...saved, reportType: 'HISTORY', reportId: 40, name: 'Mine'}));
    component.save();
    expect(views.save).toHaveBeenCalledWith(jasmine.objectContaining({name: 'Mine', reportId: undefined}));
    expect(component.savedNote).toBe('Saved to My reports.');
    expect(component.isNew).toBeFalse();
    expect(component.dirty).toBeFalse();
  });

  it("previews with the account chosen for it and runs the saved report with it", async () => {
    await create(12);
    component.runPreview();
    expect(component.previewError).toBe('Choose the account to preview the report for.');
    component.previewAccount = {id: 100010, displayValue: 'Growth'};
    views.preview.and.returnValue(of({reportType: 'ATTRIBUTION', criteria: {}, layout: saved.layout, history: {exportRows: {}}}));
    component.runPreview();
    expect(views.preview).toHaveBeenCalledWith(jasmine.objectContaining({accountId: 100010, benchmarkId: undefined}));

    component.run();
    expect(links.open).toHaveBeenCalledWith(jasmine.objectContaining({
      reportId: 12, criteria: jasmine.objectContaining({accountId: 100010, accountName: 'Growth', benchmarkId: 100009})
    }));
  });

  it('keeps labels set here when the column chooser changes the columns', async () => {
    await create(12);
    component.onColumnsChange([{field: 'SelectionEffect', side: 'ACCOUNT'}, {field: 'AllocationEffect', side: 'ACCOUNT'}]);
    expect(component.model.columns[1]).toEqual({field: 'AllocationEffect', side: 'ACCOUNT', label: 'Alloc', group: 'Effects'});
  });
});
