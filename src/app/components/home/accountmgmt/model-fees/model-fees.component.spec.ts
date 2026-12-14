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
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {ModelFee} from '../data/composite';
import {CompositeService} from '../services/composite.service';
import {ModelFeesComponent} from './model-fees.component';

describe('ModelFeesComponent', () => {
  let component: ModelFeesComponent;
  let fixture: ComponentFixture<ModelFeesComponent>;
  let find: jasmine.Spy;
  let add: jasmine.Spy;
  let update: jasmine.Spy;
  let remove: jasmine.Spy;

  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextIso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
  const old: ModelFee = {modelFeeId: 1, effectiveFrom: '2020-01-01', annualRatePct: 0.75, reason: 'First fee', version: 0};
  const coming: ModelFee = {modelFeeId: 2, effectiveFrom: nextIso, annualRatePct: 0.65, reason: null, version: 5};

  const query = (selector: string): HTMLElement | null => fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ModelFeesComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();
    const service = TestBed.inject(CompositeService);
    find = spyOn(service, 'findModelFees').and.returnValue(of([coming, old]));
    add = spyOn(service, 'addModelFee').and.callFake((_: number, f: ModelFee) => of(f));
    update = spyOn(service, 'updateModelFee').and.callFake((_: number, f: ModelFee) => of(f));
    remove = spyOn(service, 'removeModelFee').and.returnValue(of(undefined));
    fixture = TestBed.createComponent(ModelFeesComponent);
    component = fixture.componentInstance;
    component.accountId = 400101;
    component.ngOnChanges({accountId: new SimpleChange(undefined, 400101, true)});
    fixture.detectChanges();
  });

  it('lists the fees as loaded', () => {
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    expect(Array.from(rows[1].querySelectorAll('td')).slice(0, 3).map(c => c.textContent!.trim())).toEqual(['01/01/2020', '0.75%', 'First fee']);
  });

  it('adds a coming fee without a reason, and asks for no recalculation', () => {
    component.addForm.setValue({from: next, rate: '0.5', reason: ''});
    fixture.detectChanges();
    expect(query('#feeReason')).toBeNull();
    component.add();
    fixture.detectChanges();

    expect(add).toHaveBeenCalledOnceWith(400101, {effectiveFrom: nextIso, annualRatePct: 0.5, reason: null});
    expect(query('#feeRecalculate')).toBeNull();
    expect(find).toHaveBeenCalledTimes(2);
    expect(component.dirty).toBeFalse();
  });

  it('needs a reason for past months, then says from when to calculate again', () => {
    component.addForm.setValue({from: new Date(2023, 0, 1), rate: '0.7', reason: ' '});
    component.add();
    fixture.detectChanges();
    expect(add).not.toHaveBeenCalled();
    expect(component.addCheck.error('reason')).toBe('Required for past months');

    component.addForm.patchValue({reason: 'New contract'});
    component.add();
    fixture.detectChanges();
    expect(add).toHaveBeenCalledOnceWith(400101, {effectiveFrom: '2023-01-01', annualRatePct: 0.7, reason: 'New contract'});
    expect(query('#feeRecalculate')!.textContent).toContain('01/01/2023');
  });

  it('refuses a start within a month and a rate that looks like a typing mistake', () => {
    component.addForm.setValue({from: new Date(2023, 0, 15), rate: '75', reason: 'x'});
    component.add();

    expect(add).not.toHaveBeenCalled();
    expect(component.addCheck.error('from')).toBe('The first day of a month');
    expect(component.addCheck.error('rate')).toBe('From 0 to 10');
  });

  it('changes a rate in place with a new reason', () => {
    component.edit(old);
    fixture.detectChanges();
    expect(component.rowForm.value).toEqual({rate: '0.75', reason: ''});
    component.rowForm.patchValue({rate: '0.8'});
    component.saveRow();
    expect(update).not.toHaveBeenCalled();

    component.rowForm.patchValue({reason: 'Typing mistake'});
    component.saveRow();
    expect(update).toHaveBeenCalledOnceWith(400101, {...old, annualRatePct: 0.8, reason: 'Typing mistake'});
    expect(component.active).toBeNull();
    expect(component.recalculateFrom).toBe('2020-01-01');
  });

  it('removes after asking, with a reason only for past months', () => {
    component.askRemove(coming);
    fixture.detectChanges();
    expect(remove).not.toHaveBeenCalled();
    expect(query('#feeRowRate')).toBeNull();
    component.saveRow();
    expect(remove).toHaveBeenCalledOnceWith(400101, coming, null);

    component.askRemove(old);
    component.saveRow();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(component.rowCheck.error('reason')).toBe('Required for past months');
  });

  it('keeps what was typed when the API refuses', () => {
    add.and.returnValue(throwError(() => new Error('already a fee')));
    component.addForm.setValue({from: next, rate: '0.5', reason: ''});
    component.add();

    expect(component.addForm.value.rate).toBe('0.5');
    expect(component.busy).toBeFalse();
    expect(component.note).toBe('');
  });

  it("doesn't take a failed load for having no fees", () => {
    find.and.returnValue(throwError(() => new Error('down')));
    component.fees = [];
    component.reload();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("couldn't be loaded");
  });
});
