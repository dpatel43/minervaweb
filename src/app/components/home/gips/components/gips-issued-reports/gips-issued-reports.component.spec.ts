/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {SimpleChange} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {Page} from '../../../../../models/page';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {IssuedReport} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsIssuedReportsComponent} from './gips-issued-reports.component';

describe('GipsIssuedReportsComponent', () => {
  let component: GipsIssuedReportsComponent;
  let fixture: ComponentFixture<GipsIssuedReportsComponent>;
  let find: jasmine.Spy;
  let withdraw: jasmine.Spy;

  const issued = (overrides: Partial<IssuedReport> = {}): IssuedReport => ({
    reportId: 1, compositeId: 400101, startDate: '2016-01-01', endDate: '2025-12-31', recipient: 'ABC', comment: null, status: 'CURRENT',
    issuedBy: 'suadmin', issuedAt: '2026-12-14T15:00:00Z', withdrawnBy: null, withdrawnAt: null, withdrawReason: null, ...overrides
  });
  const rows = () => Array.from(fixture.nativeElement.querySelectorAll('#gipsIssuedTable tbody tr') as HTMLElement[]);
  const click = (text: string) => {
    (Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLElement[]).find(b => b.textContent!.trim() === text)!.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsIssuedReportsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    find = spyOn(service, 'findIssuedReports').and.returnValue(of({
      content: [issued({reportId: 2, status: 'FIGURES_CHANGED', startDate: '2025-01-01'}), issued()], totalElements: 2
    } as unknown as Page<IssuedReport>));
    withdraw = spyOn(service, 'withdrawReport').and.returnValue(
      of(issued({reportId: 2, status: 'WITHDRAWN', withdrawnAt: '2026-12-15T15:00:00Z', withdrawnBy: 'suadmin', withdrawReason: 'Wrong client'})));
    fixture = TestBed.createComponent(GipsIssuedReportsComponent);
    component = fixture.componentInstance;
    component.compositeId = 400101;
    component.active = true;
    component.ngOnChanges({compositeId: new SimpleChange(undefined, 400101, true)});
    fixture.detectChanges();
  });

  it('says which reports have other figures now', () => {
    expect(find).toHaveBeenCalledOnceWith(400101, 0, 25);
    expect(rows()[0].textContent).toContain('Figures changed since');
    expect(rows()[0].querySelectorAll('td')[2].textContent).toBe('2025');
    expect(rows()[1].querySelectorAll('td')[2].textContent).toBe('2016 – 2025');
    expect(rows()[1].querySelectorAll('td')[5].textContent!.trim()).toBe('Current');
  });

  it('opens one', () => {
    const opened = spyOn(component.opened, 'emit');
    click('Open');
    expect(opened).toHaveBeenCalledOnceWith(component.rows[0]);
  });

  it('withdraws only with a reason, and keeps it in the list', () => {
    click('Withdraw');
    component.form.setValue({reason: ' '});
    click('Withdraw the report');
    expect(withdraw).not.toHaveBeenCalled();

    component.form.setValue({reason: ' Wrong client '});
    click('Withdraw the report');
    expect(withdraw).toHaveBeenCalledOnceWith(2, 'Wrong client');
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('by suadmin: Wrong client');
    expect(rows()[0].textContent).not.toContain('Withdraw the report');
  });
});
