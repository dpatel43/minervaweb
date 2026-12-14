/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {HomeModule} from '../../../home.module';
import {MatTabsModule} from '@angular/material/tabs';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {CompositeService} from '../../../accountmgmt/services/composite.service';
import {GipsService} from '../../services/gips.service';
import {GipsExceptionsComponent} from '../gips-exceptions/gips-exceptions.component';
import {GipsIssuedReportsComponent} from '../gips-issued-reports/gips-issued-reports.component';
import {GipsJobsComponent} from '../gips-jobs/gips-jobs.component';
import {GipsFirmComponent} from '../gips-firm/gips-firm.component';
import {GipsJobListComponent} from '../gips-job-list/gips-job-list.component';
import {GipsMembersComponent} from '../gips-members/gips-members.component';
import {GipsNotesComponent} from '../gips-notes/gips-notes.component';
import {GipsReportComponent} from '../gips-report/gips-report.component';
import {GipsReturnsComponent} from '../gips-returns/gips-returns.component';
import {GipsWorkspaceComponent, JOBS_TAB} from './gips-workspace.component';

describe('GipsWorkspaceComponent', () => {
  let component: GipsWorkspaceComponent;
  let fixture: ComponentFixture<GipsWorkspaceComponent>;
  let find: jasmine.Spy;

  const composite: CompositeSettings = {
    creationDate: '2022-01-15', description: 'Growth', minAssets: null, cashFlowLimitPct: 10, benchmarkDescription: null, feeSchedule: null, noBenchmarkReason: null, examinedFrom: null, examinedTo: null,
    version: 1, membersFrom: '2020-01-01', membersTo: '2026-10-31',
    account: {
      accountId: 400101, code: 'US_LCG', name: 'US Large Cap Growth', styleId: 'LCG', styleName: 'Large Cap Growth', assetId: 'DEFAULT',
      assetName: 'Default', regionId: 'NA', regionName: 'North America', currencyName: 'US Dollar', benchmarkName: null,
      inceptionDate: '2020-01-01', active: true
    }
  };

  const page = (rows: unknown[], total = rows.length): any => ({content: rows, totalElements: total});

  const pick = (value: unknown) => {
    component.form.setValue({composite: value});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsWorkspaceComponent, GipsJobsComponent, GipsMembersComponent, GipsExceptionsComponent, GipsReturnsComponent,
        GipsFirmComponent, GipsJobListComponent, GipsNotesComponent, GipsReportComponent,
        GipsIssuedReportsComponent],
      imports: [MineraCommonModule, HomeModule, MatTabsModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    spyOn(service, 'recentJobs').and.returnValue(of([]));
    spyOn(service, 'findReturns').and.returnValue(of([]));
    spyOn(service, 'findMembers').and.returnValue(of(page([])));
    spyOn(service, 'findOverrides').and.returnValue(of(page([])));
    find = spyOn(TestBed.inject(CompositeService), 'findSettings').and.returnValue(of(composite));
    fixture = TestBed.createComponent(GipsWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows nothing until a composite is picked, then its rule and months', () => {
    expect(fixture.nativeElement.textContent).toContain('Pick a composite');
    pick('US_');
    expect(find).not.toHaveBeenCalled();

    pick({id: 400101, displayValue: 'US_LCG'});
    expect(find).toHaveBeenCalledOnceWith(400101);
    expect(fixture.nativeElement.querySelector('#gipsRule').textContent).toBe('Large Cap Growth · any asset type · North America');
    expect(fixture.nativeElement.querySelector('#gipsBuilt').textContent).toContain('10/31/2026');

    pick(null);
    expect(component.composite).toBeNull();
  });

  it('offers the job for changed exceptions until the composite says they are matched', () => {
    find.and.returnValue(of({...composite, rematchFrom: '2025-01-01', rematchReason: 'Client restriction'}));
    pick({id: 400101, displayValue: 'US_LCG'});
    expect(fixture.nativeElement.querySelector('#gipsRematch').textContent).toContain('01/01/2025');

    component.setUpJob();
    expect(component.activeTab).toBe(JOBS_TAB);
    expect(component.jobSetup).toEqual({from: '2025-01-01', reason: 'Client restriction'});

    find.and.returnValue(of(composite));
    component.reload();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#gipsRematch')).toBeNull();
  });

  it('reads the composite again when a job ended', () => {
    pick({id: 400101, displayValue: 'US_LCG'});
    component.reload();
    expect(find).toHaveBeenCalledTimes(2);
  });
});
