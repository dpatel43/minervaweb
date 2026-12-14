/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {HomeModule} from '../../../home.module';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {GipsJob} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {POLL_MS} from '../../services/job-follower';
import {GipsJobListComponent} from '../gips-job-list/gips-job-list.component';
import {GipsJobsComponent} from './gips-jobs.component';

describe('GipsJobsComponent', () => {
  let component: GipsJobsComponent;
  let fixture: ComponentFixture<GipsJobsComponent>;
  let recent: jasmine.Spy;
  let submit: jasmine.Spy;

  const composite: CompositeSettings = {
    creationDate: '2022-01-15', description: 'Growth', minAssets: null, cashFlowLimitPct: 10, benchmarkDescription: null, feeSchedule: null, noBenchmarkReason: null, examinedFrom: null, examinedTo: null,
    version: 1, membersFrom: '2020-01-01', membersTo: '2026-10-31',
    account: {
      accountId: 400101, code: 'US_LCG', name: 'US Large Cap Growth', styleId: 'LCG', styleName: 'Large Cap Growth', assetId: 'DEFAULT',
      assetName: 'Default', regionId: 'NA', regionName: 'North America', currencyName: 'US Dollar', benchmarkName: null,
      inceptionDate: '2020-01-01', active: true
    }
  };

  const job = (overrides: Partial<GipsJob> = {}): GipsJob => ({
    jobId: 5, compositeId: 400101, startDate: '2026-10-01', endDate: '2026-10-31', calculatedTo: null, monthsTotal: 1, monthsDone: 0,
    rematch: false, reason: null, status: 'QUEUED', cancelRequested: false, errorMessage: null, requestedBy: 'suadmin',
    createdAt: '2026-12-14T10:00:00Z', ...overrides
  });
  const set = (input: 'composite' | 'setup', value: any) => {
    (component as any)[input] = value;
    component.ngOnChanges({[input]: new SimpleChange(undefined, value, false)});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsJobsComponent, GipsJobListComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    recent = spyOn(service, 'recentJobs').and.returnValue(of([]));
    submit = spyOn(service, 'submitJob').and.returnValue(of(job()));
    fixture = TestBed.createComponent(GipsJobsComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  it('offers the months from the inception to the last one over for a composite never calculated', () => {
    set('composite', {...composite, membersFrom: null, membersTo: null});

    expect(recent).toHaveBeenCalledOnceWith(400101);
    expect(component.form.value.start).toEqual(new Date(2020, 0, 1));
    expect(component.form.value.end).toEqual(component.maxDate);
    expect(fixture.nativeElement.textContent).toContain('No jobs yet');
  });

  it('takes whole months only', () => {
    set('composite', composite);
    component.form.patchValue({start: new Date(2026, 0, 2), end: new Date(2026, 0, 30)});
    component.run();

    expect(submit).not.toHaveBeenCalled();
    expect(component.check.error('start')).toBe('The first day of a month');
    expect(component.check.error('end')).toBe('The last day of a month');
  });

  it('needs a reason to match the accounts again', () => {
    set('composite', composite);
    submit.and.returnValue(of(job({rematch: true, status: 'DONE'})));
    component.form.patchValue({start: new Date(2026, 0, 1), end: new Date(2026, 9, 31), rematch: true});
    component.run();
    expect(submit).not.toHaveBeenCalled();
    expect(component.check.error('reason')).toBe('Required');

    component.form.patchValue({reason: ' New style '});
    component.run();
    expect(submit).toHaveBeenCalledOnceWith(
      {compositeId: 400101, startDate: '2026-01-01', endDate: '2026-10-31', rematch: true, reason: 'New style'});
  });

  it('fills the form in for changed exceptions', () => {
    set('composite', composite);
    set('setup', {from: '2025-03-01', reason: 'Wrongly left out'});

    expect(component.form.value).toEqual(
      {start: new Date(2025, 2, 1), end: new Date(2026, 9, 31), rematch: true, reason: 'Wrongly left out'});
    expect(component.form.valid).toBeTrue();
  });

  it('follows a running job and tells when it ends', fakeAsync(() => {
    recent.and.returnValue(of([job({status: 'RUNNING'})]));
    set('composite', composite);
    const calculated = spyOn(component.calculated, 'emit');
    expect(component.canRun).toBeFalse();

    tick(POLL_MS);
    expect(calculated).not.toHaveBeenCalled();
    recent.and.returnValue(of([job({status: 'FAILED', errorMessage: '2026-10: No member has returns'})]));
    tick(POLL_MS);
    fixture.detectChanges();

    expect(calculated).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('2026-10: No member has returns');
    const calls = recent.calls.count();
    tick(3 * POLL_MS);
    expect(recent.calls.count()).toBe(calls);
  }));

  it('shows why a job was refused and keeps the form', () => {
    set('composite', composite);
    submit.and.returnValue(throwError(() => new Error('The members are built up to 2026-10-31.')));
    component.form.patchValue({start: new Date(2019, 0, 1), end: new Date(2026, 9, 31)});
    component.run();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#gipsJobError').textContent).toContain('built up to');
    expect(component.form.value.start).toEqual(new Date(2019, 0, 1));
  });

  it("can't run before the GIPS settings are saved", () => {
    set('composite', {...composite, version: null});
    expect(component.canRun).toBeFalse();
  });
});
