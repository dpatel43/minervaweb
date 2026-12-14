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
import {HomeModule} from '../../../home.module';
import {MemberOverride} from '../../data/gips';
import {GipsService} from '../../services/gips.service';
import {GipsExceptionsComponent} from './gips-exceptions.component';

describe('GipsExceptionsComponent', () => {
  let component: GipsExceptionsComponent;
  let fixture: ComponentFixture<GipsExceptionsComponent>;
  let add: jasmine.Spy;
  let cancel: jasmine.Spy;

  const page = (rows: unknown[], total = rows.length): any => ({content: rows, totalElements: total});

  const override = (overrides: Partial<MemberOverride> = {}): MemberOverride => ({
    overrideId: 7, memberId: 100010, memberCode: 'GROWTH', memberName: 'Growth Equity', action: 'EXCLUDE', startDate: '2025-01-01',
    endDate: null, reason: 'Client restriction', createdBy: 'suadmin', createdAt: '2026-12-14T10:00:00Z', cancelledBy: null,
    cancelledAt: null, cancelReason: null, rematchFrom: null, ...overrides
  });
  const button = () => Array.from(fixture.nativeElement.querySelectorAll('tbody button')) as HTMLElement[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GipsExceptionsComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(GipsService);
    spyOn(service, 'findOverrides').and.returnValue(of(page([override(),
      override({overrideId: 6, cancelledAt: '2026-12-13T10:00:00Z', cancelReason: 'Mistake'})])));
    add = spyOn(service, 'addOverride').and.returnValue(of(override({rematchFrom: '2025-01-01'})));
    cancel = spyOn(service, 'cancelOverride').and.returnValue(of(override()));
    fixture = TestBed.createComponent(GipsExceptionsComponent);
    component = fixture.componentInstance;
    component.compositeId = 400101;
    component.ngOnChanges({compositeId: new SimpleChange(undefined, 400101, true)});
    fixture.detectChanges();
  });

  it('lists cancelled ones too, and only offers to cancel the others', () => {
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Mistake');
    expect(button().length).toBe(1);
  });

  it('adds one, and asks to match again when it reaches months already built', () => {
    const rematch = spyOn(component.rematchNeeded, 'emit');
    component.add();
    expect(add).not.toHaveBeenCalled();
    expect(component.check.error('member')).toBe('Required');
    expect(component.check.error('reason')).toBe('Required');

    component.form.setValue({member: {id: 100010, displayValue: 'GROWTH'}, action: 'EXCLUDE', start: new Date(2025, 0, 1),
      end: new Date(2025, 2, 31), reason: ' Client restriction '});
    component.add();
    expect(add).toHaveBeenCalledOnceWith(400101,
      {memberId: 100010, action: 'EXCLUDE', startDate: '2025-01-01', endDate: '2025-03-31', reason: 'Client restriction'});
    expect(rematch).toHaveBeenCalledOnceWith({from: '2025-01-01', reason: 'Client restriction'});
    expect(component.form.value.member).toBeNull();
  });

  it('cancels with a reason', () => {
    const rematch = spyOn(component.rematchNeeded, 'emit');
    button()[0].click();
    fixture.detectChanges();
    component.cancel(override());
    expect(cancel).not.toHaveBeenCalled();

    component.cancelForm.setValue({reason: 'No longer applies'});
    component.cancel(override());
    expect(cancel).toHaveBeenCalledOnceWith(400101, 7, 'No longer applies');
    expect(component.cancellingId).toBeNull();
    expect(rematch).not.toHaveBeenCalled();
  });

  it('keeps what was typed when the API refuses', () => {
    add.and.returnValue(throwError(() => new Error('not discretionary')));
    component.form.setValue({member: {id: 1, displayValue: 'X'}, action: 'INCLUDE', start: new Date(2025, 0, 1), end: null, reason: 'Why'});
    component.add();
    expect(component.form.value.reason).toBe('Why');
    expect(component.busy).toBeFalse();
  });
});
