/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {CompositeReturn} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsReturnsComponent} from './gips-returns.component';

describe('GipsReturnsComponent', () => {
  let component: GipsReturnsComponent;
  let fixture: ComponentFixture<GipsReturnsComponent>;
  let find: jasmine.Spy;
  let findVersions: jasmine.Spy;

  const composite: CompositeSettings = {
    creationDate: '2022-01-15', description: 'Growth', minAssets: null, cashFlowLimitPct: 10, benchmarkDescription: null, feeSchedule: null,
    version: 1, membersFrom: '2020-01-01', membersTo: '2026-10-31',
    account: {
      accountId: 400101, code: 'US_LCG', name: 'US Large Cap Growth', styleId: 'LCG', styleName: 'Large Cap Growth', assetId: 'DEFAULT',
      assetName: 'Default', regionId: 'NA', regionName: 'North America', currencyName: 'US Dollar', benchmarkName: null,
      inceptionDate: '2020-01-01', active: true
    }
  };

  const row = (overrides: Partial<CompositeReturn> = {}): CompositeReturn => ({
    startDate: '2026-03-01', endDate: '2026-03-31', actualStartDate: '2026-03-01', actualEndDate: '2026-03-31', monthsLinked: 1,
    grossReturn: -0.01234, netReturn: null, modelFeePct: null, beginValue: 1000, netCashFlow: 0, endValue: 987.66, accounts: 1,
    nonFeePayingValue: 0, fullYearAccounts: null, dispersion: null, standardDeviation3Y: null, firmAssets: null, partOfFirmAssets: null,
    outdated: false, version: 1, reason: null, createdBy: 'suadmin', createdAt: '2026-12-14T10:00:00Z', supersededAt: null, ...overrides
  });
  const cells = (selector: string) => Array.from(fixture.nativeElement.querySelectorAll(`${selector} tbody tr`) as HTMLElement[])
    .map(r => Array.from(r.querySelectorAll('td')).map(c => c.textContent!.trim().replace(/\s+/g, ' ')));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsReturnsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    find = spyOn(service, 'findReturns').and.returnValue(of([]));
    findVersions = spyOn(service, 'findReturnVersions').and.returnValue(of([
      row({version: 2, reason: 'Fee'}), row({version: 1, grossReturn: 0.02, supersededAt: '2026-12-14T12:00:00Z'}),
      row({startDate: '2026-04-01', endDate: '2026-04-30', supersededAt: '2026-12-14T12:00:00Z'}),
      row({startDate: '2026-05-01', endDate: '2026-05-31'})]));
    fixture = TestBed.createComponent(GipsReturnsComponent);
    component = fixture.componentInstance;
    component.composite = composite;
    component.ngOnChanges({composite: new SimpleChange(undefined, composite, true)});
    fixture.detectChanges();
  });

  it('shows every month, with a dash for a net return without a fee', () => {
    expect(findVersions).toHaveBeenCalledOnceWith({accountId: 400101, startDate: null, endDate: null, period: 'M'});
    expect(cells('#gipsMonthly')[0].slice(0, 4)).toEqual(['03/01/2026 – 03/31/2026', '-1.2340%', '–', '–']);
  });

  it('keeps a month that lost its accounts, without counting it', () => {
    expect(cells('#gipsMonthly')[1]).toEqual(['04/01/2026 – 04/30/2026', 'No accounts in this month any more', 'Earlier versions']);
    expect(component.count).toBe(2);
  });

  it('opens the earlier versions of a month', () => {
    const open = fixture.nativeElement.querySelector('#gipsMonthly .version-link') as HTMLElement;
    open.click();
    fixture.detectChanges();
    expect(cells('#gipsMonthly')[1][0]).toContain(': Fee');
    expect(cells('#gipsMonthly')[2][1]).toBe('2.0000%');

    open.click();
    fixture.detectChanges();
    expect(cells('#gipsMonthly').length).toBe(3);
  });

  it('shows a year with its actual dates and says when months are missing', () => {
    find.and.returnValue(of([row({startDate: '2026-01-01', endDate: '2026-12-31', actualStartDate: '2026-01-01', actualEndDate: '2026-10-31',
      monthsLinked: 6, version: null, firmAssets: 2000, partOfFirmAssets: 0.5})]));
    component.form.patchValue({period: 'Y', start: new Date(2025, 0, 1)});
    fixture.detectChanges();

    expect(find.calls.mostRecent().args[0]).toEqual({accountId: 400101, startDate: '2025-01-01', endDate: null, period: 'Y'});
    const cell = cells('#gipsYearly')[0];
    expect(cell.slice(0, 3)).toEqual(['2026', '01/01/2026 – 10/31/2026', '6 of 10']);
    expect(cell.slice(-2)).toEqual(['2,000.00', '50.00%']);
  });

  it('asks for nothing when the dates are the wrong way round, and drops the rows when the API fails', () => {
    findVersions.calls.reset();
    component.form.setValue({period: 'M', start: new Date(2026, 5, 1), end: new Date(2026, 0, 31)});
    expect(findVersions).not.toHaveBeenCalled();

    findVersions.and.returnValue(throwError(() => new Error('down')));
    component.form.setValue({period: 'M', start: null, end: null});
    expect(component.months).toEqual([]);
  });
});
