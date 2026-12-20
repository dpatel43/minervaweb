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
import {FieldItem} from '../../data/field-catalog';
import {FieldCatalogService} from '../../services/field-catalog.service';
import {FieldsComponent} from './fields.component';

const field = (fieldId: number, name: string, typeName: string, changes: Partial<FieldItem> = {}): FieldItem =>
  ({fieldId, name, type: typeName.toUpperCase(), typeName, displayFormat: 'AMOUNT', persistColumn: null, system: true,
    summary: `${name} setup`, profileCount: 0, ...changes});

describe('FieldsComponent', () => {
  let fixture: ComponentFixture<FieldsComponent>;
  let component: FieldsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [FieldsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    spyOn(TestBed.inject(FieldCatalogService), 'findFields').and.returnValue(of([
      field(3, 'BODInflow', 'Transaction', {summary: 'Sum of transactionAmount over the transactions in filter set 1'}),
      field(5, 'BaseTotalRor', 'Calculated', {displayFormat: 'PERCENTAGE', persistColumn: 'BASE_TOT_ROR', profileCount: 5}),
      field(8, 'CompositeBODInflow', 'Composite', {persistColumn: 'BOD_INFLOW', profileCount: 5, system: false})
    ]));
    fixture = TestBed.createComponent(FieldsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const names = () => Array.from(fixture.nativeElement.querySelectorAll('tr.field-row td.mat-column-name') as NodeListOf<Element>)
    .map(c => c.textContent!.trim());

  it('lists the fields with a lock on the shipped ones', () => {
    expect(names()).toEqual(['BODInflow', 'BaseTotalRor', 'CompositeBODInflow']);
    const rows = Array.from(fixture.nativeElement.querySelectorAll('tr.field-row') as NodeListOf<Element>);
    expect(rows.map(r => !!r.querySelector('td.lock-col .bi-lock-fill'))).toEqual([true, true, false]);
    expect(fixture.nativeElement.textContent).toContain('Percentage');
    expect(component.typeNames).toEqual(['Calculated', 'Composite', 'Transaction']);
  });

  it('filters by text in the name or setup, by type and to stored fields, and sorts', () => {
    component.form.patchValue({text: 'filter set'});
    fixture.detectChanges();
    expect(names()).toEqual(['BODInflow']);
    expect(component.rowCountNote).toBe('1 of 3 fields');
    component.onReset();
    component.form.patchValue({storedOnly: true});
    fixture.detectChanges();
    expect(names()).toEqual(['BaseTotalRor', 'CompositeBODInflow']);
    component.form.patchValue({storedOnly: false, typeName: 'Composite'});
    fixture.detectChanges();
    expect(names()).toEqual(['CompositeBODInflow']);
    component.onReset();
    component.onSort({active: 'name', direction: 'desc'});
    fixture.detectChanges();
    expect(names()).toEqual(['CompositeBODInflow', 'BODInflow', 'BaseTotalRor'], 'locale order, case aside');
  });

  it('opens a field, follows links from it and walks back', () => {
    component.open(5);
    component.follow(8);
    component.follow(8);
    component.follow(3);
    expect(component.trail).toEqual([5, 8, 3]);
    expect(component.trailNames).toEqual(['BaseTotalRor', 'CompositeBODInflow', 'BODInflow']);
    component.back();
    expect(component.openFieldId).toBe(8);
    component.goTo(-1);
    expect(component.openFieldId).toBeNull();
    component.open(3);
    expect(component.trail).toEqual([3]);
  });

  it('exports the view, or every field', () => {
    component.form.patchValue({storedOnly: true});
    expect(component.buildExport(component.rows, false).rows.length).toBe(2);
    const all = component.buildExport(component.fields, true);
    expect(all.rows.length).toBe(3);
    expect(all.rows[1].values['displayFormat']).toBe('Percentage');
    expect(all.rows[0].values['system']).toBe('Yes');
  });
});
