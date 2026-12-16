/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {of} from 'rxjs';
import {NoopAnimationsModule} from '@angular/platform-browser/animations';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {BlendRebalancesComponent} from './blend-rebalances.component';
import {BlendService} from '../services/blend.service';
import {BlendRebalance} from '../data/blend';

describe('BlendRebalancesComponent', () => {
  let fixture: ComponentFixture<BlendRebalancesComponent>;
  let service: jasmine.SpyObj<BlendService>;

  const rebalances: BlendRebalance[] = [
    {
      rebalanceDate: '2026-03-02', reason: 'NEW_VERSION', versionStartDate: '2026-03-01', blendValue: 1030201.91, indexes: [
        {indexAccountId: 100009, indexCode: 'SP500', indexName: 'S&P 500', targetPct: 70, driftedPct: 58.5},
        {indexAccountId: 400122, indexCode: 'SP_TECH', indexName: 'Tech', targetPct: 30, driftedPct: 41.5}]
    },
    {
      rebalanceDate: '2025-11-21', reason: 'START', versionStartDate: '2025-11-20', blendValue: 1000000, indexes: [
        {indexAccountId: 100009, indexCode: 'SP500', indexName: 'S&P 500', targetPct: 60, driftedPct: null},
        {indexAccountId: 400122, indexCode: 'SP_TECH', indexName: 'Tech', targetPct: 40, driftedPct: null}]
    }];

  beforeEach(async () => {
    service = jasmine.createSpyObj<BlendService>('BlendService', ['findRebalances']);
    service.findRebalances.and.returnValue(of({content: rebalances, totalElements: 26} as any));
    await TestBed.configureTestingModule({
      declarations: [BlendRebalancesComponent],
      imports: [MineraCommonModule, NoopAnimationsModule],
      providers: [{provide: BlendService, useValue: service}]
    }).compileComponents();
    fixture = TestBed.createComponent(BlendRebalancesComponent);
    fixture.componentInstance.accountId = 400120;
    fixture.componentInstance.ngOnChanges({accountId: {} as any});
    fixture.detectChanges();
  });

  it('shows each rebalance with its Indexes, drifted and target weights, newest first', () => {
    expect(service.findRebalances).toHaveBeenCalledWith(400120, 0, 10);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.card-header')!.textContent).toContain('(26)');
    const rows = Array.from(el.querySelectorAll('tbody tr')).map(tr =>
      Array.from(tr.querySelectorAll('td')).map(td => td.textContent!.trim().replace(/\s+/g, ' ')));
    expect(rows[0]).toEqual(['03/02/2026', 'New version from 03/01/2026', '1,030,201.91', 'SP500', '58.5000', '70', '11.5000']);
    expect(rows[1]).toEqual(['SP_TECH', '41.5000', '30', '(11.5000)']);
    expect(rows[2]).toEqual(['11/21/2025', 'Start', '1,000,000.00', 'SP500', '–', '60', '–']);
  });

  it('marks a negative change red', () => {
    const negatives = fixture.nativeElement.querySelectorAll('tbody .negative');
    expect(negatives.length).toBe(1);
    expect(negatives[0].textContent.trim()).toBe('(11.5000)');
  });

  it('says when nothing has been calculated yet', () => {
    service.findRebalances.and.returnValue(of({content: [], totalElements: 0} as any));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No rebalances yet');
  });
});
