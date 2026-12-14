/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {HomeModule} from '../../../home.module';
import {CompositeSettings} from '../../../accountmgmt/data/composite';
import {CompositeMember} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsMembersComponent} from './gips-members.component';

describe('GipsMembersComponent', () => {
  let component: GipsMembersComponent;
  let fixture: ComponentFixture<GipsMembersComponent>;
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

  const member = (overrides: Partial<CompositeMember> = {}): CompositeMember => ({
    accountId: 1, code: 'GROWTH', name: 'Growth Equity', startDate: '2020-01-01', endDate: null, exclusion: null, exclusionLabel: null,
    actual: null, limit: null, overrideId: null, overrideReason: null, ...overrides
  });
  const show = (value: CompositeSettings) => {
    component.composite = value;
    component.ngOnChanges({composite: new SimpleChange(undefined, value, false)});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsMembersComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    find = spyOn(TestBed.inject(GipsService), 'findMembers').and.returnValue(of(page([member(),
      member({accountId: 2, code: 'SMALL', exclusion: 'BELOW_MINIMUM', exclusionLabel: 'Below the minimum size', actual: 850000, limit: 1000000})])));
    fixture = TestBed.createComponent(GipsMembersComponent);
    component = fixture.componentInstance;
  });

  it('shows the last month built, with why an account is left out', () => {
    show(composite);

    expect(find).toHaveBeenCalledOnceWith({accountId: 400101, asOfDate: '2026-10-31', excluded: null}, 0, 50);
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    expect(rows.map(r => Array.from(r.querySelectorAll('td')).slice(0, 5).map(c => c.textContent!.trim()))).toEqual([
      ['GROWTH', 'Growth Equity', 'In', 'Matches the rule', ''],
      ['SMALL', 'Growth Equity', 'Out', 'Below the minimum size', '850,000, minimum 1,000,000']]);
  });

  it('says what the figures of a cash flow are, and the reason of an exception', () => {
    show(composite);
    expect(component.detail(member({exclusion: 'CASH_FLOW', actual: -12.345, limit: 10}))).toBe('-12.35% flow, limit 10%');
    expect(component.detail(member({exclusion: 'OVERRIDE', overrideId: 7, overrideReason: 'Client restriction'}))).toBe('Client restriction');
    expect(component.why(member({exclusion: 'OVERRIDE', overrideId: 7}))).toBe('Left out by an exception');
    expect(component.why(member({overrideId: 8}))).toBe('Included by an exception');
  });

  it('reads nothing before the first job', () => {
    show({...composite, membersFrom: null, membersTo: null});
    expect(find).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('No members yet');
  });

  it('reloads for another month or filter, and keeps the month after a job', () => {
    show(composite);
    component.pageIndex = 3;
    component.form.patchValue({month: new Date(2025, 5, 30), excluded: true});
    expect(find.calls.mostRecent().args).toEqual([{accountId: 400101, asOfDate: '2025-06-30', excluded: true}, 0, 50]);

    find.calls.reset();
    show({...composite, membersTo: '2026-11-30'});
    expect(find).toHaveBeenCalledOnceWith({accountId: 400101, asOfDate: '2025-06-30', excluded: true}, 0, 50);

    show({...composite, account: {...composite.account!, accountId: 400102}});
    expect(find.calls.mostRecent().args[0]).toEqual({accountId: 400102, asOfDate: '2026-10-31', excluded: null});
  });
});
