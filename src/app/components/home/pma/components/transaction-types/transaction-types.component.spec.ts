/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {AccessService} from '../../../../../services/access.service';
import {newTransactionType, TransactionType} from '../../data/transaction-type';
import {TransactionTypeService} from '../../services/transaction-type.service';
import {TransactionTypesComponent} from './transaction-types.component';

const type = (code: string, changes: Partial<TransactionType> = {}): TransactionType =>
  ({...newTransactionType(), code, name: code, version: 0, ...changes});

describe('TransactionTypesComponent', () => {
  let fixture: ComponentFixture<TransactionTypesComponent>;
  let component: TransactionTypesComponent;
  let canEdit: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TransactionTypesComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    const service = TestBed.inject(TransactionTypeService);
    canEdit = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canEdit);
    spyOn(service, 'options').and.returnValue(of({
      roles: [{code: 'BOD_INFLOW', name: 'Inflow', description: ''}], categories: [{code: 'FLOW', name: 'Flow', description: ''}]
    }));
    spyOn(service, 'findTypes').and.returnValue(of([
      type('BUY', {calcRole: 'BOD_INFLOW', category: 'TRADE', system: true}),
      type('OLD_FEE', {active: false}),
      type('SUBSCRIPTION', {calcRole: 'BOD_INFLOW', category: 'FLOW', inUse: true}),
      type('WITHHOLDING_TAX', {sign: -1, system: true})
    ]));
    fixture = TestBed.createComponent(TransactionTypesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const codes = () => Array.from(fixture.nativeElement.querySelectorAll('td.code') as NodeListOf<Element>).map(c => c.textContent!.trim());

  it('lists the active types with role names and signs', () => {
    expect(codes()).toEqual(['BUY', 'SUBSCRIPTION', 'WITHHOLDING_TAX']);
    expect(fixture.nativeElement.textContent).toContain('Inflow');
    expect(fixture.nativeElement.querySelectorAll('td.sign')[2].textContent.trim()).toBe('−');
    expect(fixture.nativeElement.textContent).toContain('Show inactive (1)');
  });

  it('filters by text and category, and shows inactive ones on request', () => {
    component.form.patchValue({text: 'sub'});
    fixture.detectChanges();
    expect(codes()).toEqual(['SUBSCRIPTION']);
    expect(component.rowCountNote).toBe('1 of 4 transaction types');
    component.form.patchValue({text: '', category: 'FLOW'});
    fixture.detectChanges();
    expect(codes()).toEqual(['SUBSCRIPTION']);
    component.onReset();
    component.form.patchValue({showInactive: true});
    fixture.detectChanges();
    expect(codes()).toContain('OLD_FEE');
    expect(component.rowCountNote).toBe('4 transaction types');
  });

  it('shows a lock on the shipped types only', () => {
    const rows = Array.from(fixture.nativeElement.querySelectorAll('tr.type-row') as NodeListOf<Element>);
    expect(rows.map(r => !!r.querySelector('td.lock-col .bi-lock-fill'))).toEqual([true, false, true]);
  });

  it('sorts in the browser', () => {
    component.onSort({active: 'code', direction: 'desc'});
    fixture.detectChanges();
    expect(codes()).toEqual(['WITHHOLDING_TAX', 'SUBSCRIPTION', 'BUY']);
    component.onSort({active: 'sign', direction: 'asc'});
    fixture.detectChanges();
    expect(codes()[0]).toBe('WITHHOLDING_TAX');
  });

  it('exports the view, or every type', () => {
    expect(component.buildExport(component.rows, false).rows.length).toBe(3);
    const all = component.buildExport(component.types, true);
    expect(all.rows.length).toBe(4);
    expect(all.rows[0].values['system']).toBe('Yes');
    expect(all.rows[0].values['calcRole']).toBe('Inflow');
  });

  it('offers New type only to a group that may edit types', () => {
    const hasNew = () => fixture.nativeElement.textContent.includes('New type');
    expect(hasNew()).toBeTrue();
    canEdit = false;
    fixture.detectChanges();
    expect(hasNew()).toBeFalse();
  });
});
