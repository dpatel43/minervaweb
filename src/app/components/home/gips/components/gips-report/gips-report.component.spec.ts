/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {SimpleChange} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {Page} from '../../../../../models/page';
import {CompositeReport, IssuedReport, ReportPeriod} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsIssuedReportsComponent} from '../gips-issued-reports/gips-issued-reports.component';
import {GipsReportComponent} from './gips-report.component';

describe('GipsReportComponent', () => {
  let component: GipsReportComponent;
  let fixture: ComponentFixture<GipsReportComponent>;
  let find: jasmine.Spy;
  let issue: jasmine.Spy;
  let findIssued: jasmine.Spy;

  const last = new Date().getFullYear() - 1;
  const account = {
    accountId: 400101, code: 'US_LCG', name: 'US Large Cap Growth', styleId: 'LCG', styleName: 'Large Cap Growth', assetId: 'DEFAULT',
    assetName: 'Default', regionId: 'NA', regionName: 'North America', currencyName: 'US Dollar', benchmarkName: 'S&P 500',
    inceptionDate: `${last - 20}-01-01`, active: true
  };
  const period = (overrides: Partial<ReportPeriod> = {}): ReportPeriod => ({
    year: 2024, startDate: '2024-01-01', endDate: '2024-12-31', breakStartDate: null, grossReturn: -0.0123, netReturn: null, benchmarkName: 'S&P 500',
    benchmarkReturn: 0.0456, standardDeviation3Y: null, benchmarkStandardDeviation3Y: null, accounts: 12, fiveOrFewerAccounts: false, compositeAssets: 1000.4,
    firmAssets: 2000, dispersion: 0.011, ...overrides
  });
  const report = (overrides: Partial<CompositeReport> = {}): CompositeReport => ({
    firmName: 'Minerva Investments', account, startDate: '2016-01-01', endDate: '2025-12-31', draft: false, checks: [], periods: [period()],
    disclosures: [{title: 'Compliance', text: 'One.\n\nTwo.'}], ...overrides
  });
  const issued: IssuedReport = {
    reportId: 7, compositeId: 400101, startDate: '2016-01-01', endDate: '2025-12-31', recipient: 'ABC', comment: null, status: 'FIGURES_CHANGED',
    issuedBy: 'suadmin', issuedAt: '2026-12-14T15:00:00Z', withdrawnBy: null, withdrawnAt: null, withdrawReason: null
  };
  const click = (selector: string) => {
    fixture.nativeElement.querySelector(selector).click();
    fixture.detectChanges();
  };
  const create = (active = true) => {
    fixture = TestBed.createComponent(GipsReportComponent);
    component = fixture.componentInstance;
    component.composite = {account} as CompositeSettings;
    component.active = active;
    component.ngOnChanges({composite: new SimpleChange(undefined, component.composite, true)});
    fixture.detectChanges();
  };
  const rows = () => Array.from(fixture.nativeElement.querySelectorAll('#gipsReportTable tbody tr') as HTMLElement[])
    .map(r => Array.from(r.querySelectorAll('td')).map(c => c.textContent!.trim().replace(/\s+/g, ' ')));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsReportComponent, GipsIssuedReportsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    find = spyOn(service, 'findReport').and.returnValue(of(report()));
    issue = spyOn(service, 'issueReport').and.returnValue(of(issued));
    findIssued = spyOn(service, 'findIssuedReport').and.returnValue(of(report({periods: [period({grossReturn: 0.052})], checks: [{message: 'Old', blocking: false}]})));
    spyOn(service, 'findIssuedReports').and.returnValue(of({content: [issued], totalElements: 1} as unknown as Page<IssuedReport>));
  });

  it('asks for the last ten years that are over, only while its tab shows', () => {
    create(false);
    expect(find).not.toHaveBeenCalled();

    component.active = true;
    component.ngOnChanges({active: new SimpleChange(false, true, false)});
    fixture.detectChanges();
    expect(find).toHaveBeenCalledOnceWith(400101, `${last - 9}-01-01`, `${last}-12-31`);
    expect(rows()).toEqual([['2024', '-1.23%', 'n/a', '4.56%', 'n/a', 'n/a', '1.10%', '12', '1,000', '2,000']]);
    expect(fixture.nativeElement.querySelector('#gipsReportChecks')).toBeNull();
    expect(fixture.nativeElement.querySelector('.draft-mark')).toBeNull();
  });

  it('shows a break between its two sides', () => {
    find.and.returnValue(of(report({periods: [
      period({endDate: '2024-03-31', accounts: null, compositeAssets: null}),
      period({startDate: '2024-07-01', breakStartDate: '2024-04-01', accounts: null, fiveOrFewerAccounts: true})]})));
    create();
    expect(rows()[0][0]).toBe('01/01/2024 – 03/31/2024');
    expect(rows()[1]).toEqual(['Break: no accounts from 04/01/2024 to 06/30/2024. Returns before and after are not linked.']);
    expect(rows()[2][0]).toBe('07/01/2024 – 12/31/2024');
    expect(rows()[2][7]).toBe('5 or fewer');
  });

  it('marks a draft and says what is missing', () => {
    find.and.returnValue(of(report({draft: true, checks: [{message: 'No fee schedule.', blocking: true}, {message: 'A late price.', blocking: false}]})));
    create();
    expect(component.blocking).toEqual(['No fee schedule.']);
    expect(component.warnings).toEqual(['A late price.']);
    expect(fixture.nativeElement.querySelector('#gipsReport .draft-mark')).not.toBeNull();
    const table = component.toTable(component.report!);
    expect(table.details[0]).toEqual(['Status', 'DRAFT: not for distribution']);
  });

  it('issues the report shown and then shows what was saved', () => {
    create();
    click('#gipsReportIssue');
    click('#gipsIssueSave');
    expect(issue).not.toHaveBeenCalled();

    component.issueForm.setValue({recipient: ' ABC ', comment: ' '});
    click('#gipsIssueSave');
    expect(issue).toHaveBeenCalledOnceWith(400101, {startDate: '2016-01-01', endDate: '2025-12-31', recipient: 'ABC', comment: null});
    expect(findIssued).toHaveBeenCalledOnceWith(7);
    expect(rows()[0][1]).toBe('5.20%');
    expect(fixture.nativeElement.querySelector('#gipsReportCopy').textContent).toContain('The figures have changed since.');
    expect(fixture.nativeElement.querySelector('#gipsReportCopy').textContent).toContain('years 2016 – 2025, issued 12/14/2026 by suadmin');
    expect(fixture.nativeElement.querySelector('#gipsReportChecks')).toBeNull();
    expect(fixture.nativeElement.querySelector('#gipsReportIssue')).toBeNull();
  });

  it('goes back from a copy to the current report', () => {
    create();
    component.open(issued);
    fixture.detectChanges();
    expect(component.copy).toEqual(issued);
    click('#gipsReportCopy button');
    expect(component.copy).toBeNull();
    expect(rows()[0][1]).toBe('-1.23%');
  });

  it('doesn\'t issue a draft', () => {
    find.and.returnValue(of(report({draft: true, checks: [{message: 'No fee schedule.', blocking: true}]})));
    create();
    expect(fixture.nativeElement.querySelector('#gipsReportIssue').disabled).toBeTrue();
  });

  it('leaves the benchmark out when there is none', () => {
    find.and.returnValue(of(report({periods: [period({benchmarkName: null, benchmarkReturn: null})]})));
    create();
    expect(rows()[0].length).toBe(8);
    expect(component.toTable(component.report!).columns.some(c => c.key.startsWith('benchmark'))).toBeFalse();
  });

  it('gives Excel raw percentages and the disclosures', () => {
    create();
    const table = component.toTable(component.report!);
    expect(table.rows[0].values['gross']).toBeCloseTo(-1.23, 10);
    expect(table.rows[0].values['net']).toBe('n/a');
    expect(table.columns.map(c => c.header)).toContain('S&P 500 return');
    expect(table.columns.some(c => c.key === 'benchmarkName')).toBeFalse();
    expect(table.notes).toEqual([['Compliance', 'One.\n\nTwo.']]);
  });

  it('asks for nothing when the years are the wrong way round, and drops the report when the API fails', () => {
    create();
    find.calls.reset();
    component.form.setValue({from: last, to: last - 1});
    expect(find).not.toHaveBeenCalled();
    expect(component.report).toBeNull();

    find.and.returnValue(throwError(() => new Error('down')));
    component.form.setValue({from: last - 1, to: last});
    expect(find).toHaveBeenCalledOnceWith(400101, `${last - 1}-01-01`, `${last}-12-31`);
    expect(component.report).toBeNull();
  });
});
