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
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {BlendUse} from '../data/blend';
import {BlendService} from '../services/blend.service';
import {UsedInBlendsComponent} from './used-in-blends.component';

describe('UsedInBlendsComponent', () => {
  let component: UsedInBlendsComponent;
  let fixture: ComponentFixture<UsedInBlendsComponent>;
  let find: jasmine.Spy;

  const uses: BlendUse[] = [
    {blendAccountId: 400120, blendCode: 'BLEND_TEST', blendName: 'Blend Test', blendActive: true, startDate: '2026-09-01', endDate: null, weightPct: 40},
    {blendAccountId: 400120, blendCode: 'BLEND_TEST', blendName: 'Blend Test', blendActive: true, startDate: '2026-03-01', endDate: '2026-08-31', weightPct: 70},
    {blendAccountId: 400130, blendCode: 'OLD_BLEND', blendName: 'Old', blendActive: false, startDate: '2025-01-01', endDate: null, weightPct: 33.3333}
  ];

  const create = (accountId = 100009) => {
    fixture = TestBed.createComponent(UsedInBlendsComponent);
    component = fixture.componentInstance;
    component.accountId = accountId;
    component.ngOnChanges({accountId: new SimpleChange(undefined, accountId, true)});
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [UsedInBlendsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    find = spyOn(TestBed.inject(BlendService), 'findUses').and.returnValue(
      of({content: uses, totalElements: 3} as any));
  });

  it('lists the blend versions with the weight and dates, and reports how many', () => {
    fixture = TestBed.createComponent(UsedInBlendsComponent);
    component = fixture.componentInstance;
    const counts: number[] = [];
    component.usedCount.subscribe(n => counts.push(n));
    component.accountId = 100009;
    component.ngOnChanges({accountId: new SimpleChange(undefined, 100009, true)});
    fixture.detectChanges();

    expect(find).toHaveBeenCalledOnceWith(100009, 0, 25);
    expect(counts).toEqual([3]);
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain('BLEND_TEST');
    expect(rows[0].textContent).toContain('In force');
    expect(rows[1].textContent).toContain('70');
    expect(rows[1].textContent).toContain('08/31/2026');
    expect(rows[2].textContent).toContain('Inactive');
    expect(rows[2].textContent).toContain('33.3333');
  });

  it('opens a blend from its code', () => {
    create();
    const opened: number[] = [];
    component.openAccount.subscribe(id => opened.push(id));

    (fixture.nativeElement.querySelector('tbody a') as HTMLElement).click();

    expect(opened).toEqual([400120]);
  });

  it('says so when no blend uses the Index', () => {
    find.and.returnValue(of({content: [], totalElements: 0} as any));
    create();

    expect(fixture.nativeElement.textContent).toContain('No blended benchmark uses this Index.');
  });
});
