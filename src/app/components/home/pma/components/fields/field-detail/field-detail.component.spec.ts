/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA, SimpleChange} from '@angular/core';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../../testing/test-providers';
import {TabService} from '../../../../../../services/tabs/tab.service';
import {FieldDetail, FieldItem} from '../../../data/field-catalog';
import {FieldCatalogService} from '../../../services/field-catalog.service';
import {TransactionTypeService} from '../../../services/transaction-type.service';
import {FieldDetailComponent} from './field-detail.component';

const item = (fieldId: number, name: string, type: string): FieldItem =>
  ({fieldId, name, type, typeName: type, displayFormat: 'AMOUNT', persistColumn: null, system: true, summary: 'setup',
    profileCount: 0});

const DETAILS: { [id: number]: FieldDetail } = {
  3: {
    field: item(3, 'BODInflow', 'TRANSACTION'),
    properties: {DOMAIN_PROP: 'transactionAmount', FILTER_RULE_SET_ID: '1', DISPLAY_FORMAT: 'AMOUNT'},
    uses: [],
    usedBy: [{fieldId: 22, name: 'RollupBODInflow', type: 'ROLLUP', via: 'Child field'}],
    transaction: {
      amountProperty: 'transactionAmount', filterSetId: 1, filterSetName: 'BODInflow',
      conditions: [{parameter: 'transactionRole', operator: 'IN', values: ['BOD_INFLOW']}],
      matchedTypes: [
        {code: 'BUY', name: 'Buy', calcRole: 'BOD_INFLOW', sign: 1, active: true, system: true},
        {code: 'SHORT_SELL', name: 'Short Sell', calcRole: 'BOD_INFLOW', sign: -1, active: true, system: true},
        {code: 'SUBSCRIPTION', name: 'Fund Subscription', calcRole: 'BOD_INFLOW', sign: 1, active: false, system: false}
      ]
    },
    script: null
  },
  8: {
    field: item(8, 'CompositeBODInflow', 'COMPOSITE'),
    properties: {SECURITY_FIELD: 'BODInflow', CATEGORY_FIELD: 'RollupBODInflow'},
    uses: [{fieldId: 3, name: 'BODInflow', type: 'TRANSACTION', via: 'Security rows'},
      {fieldId: 0, name: 'RollupBODInflow', type: null, via: 'Group rows'}],
    usedBy: [{fieldId: 5, name: 'BaseTotalRor', type: 'CALCULATED', via: 'Script'}],
    transaction: null,
    script: null
  },
  5: {
    field: item(5, 'BaseTotalRor', 'CALCULATED'),
    properties: {SCRIPT_PATH: 'com/minerva/finance/pma/BaseTotalRor.groovy'},
    uses: [{fieldId: 8, name: 'CompositeBODInflow', type: 'COMPOSITE', via: 'Script'}],
    usedBy: [],
    transaction: null,
    script: {path: 'com/minerva/finance/pma/BaseTotalRor.groovy', source: 'def BaseTotalRor(INode node) {}'}
  }
};

describe('FieldDetailComponent', () => {
  let fixture: ComponentFixture<FieldDetailComponent>;
  let component: FieldDetailComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [FieldDetailComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    spyOn(TestBed.inject(FieldCatalogService), 'findField').and.callFake((id: number) => of(DETAILS[id]));
    spyOn(TestBed.inject(TransactionTypeService), 'options').and.returnValue(of({
      roles: [{code: 'BOD_INFLOW', name: 'Inflow', description: ''}], categories: []
    }));
    fixture = TestBed.createComponent(FieldDetailComponent);
    component = fixture.componentInstance;
  });

  const show = (id: number, trail: string[]) => {
    component.fieldId = id;
    component.trail = trail;
    component.ngOnChanges({fieldId: new SimpleChange(undefined, id, true)});
    fixture.detectChanges();
  };
  const text = () => fixture.nativeElement.textContent as string;

  it('shows a transaction field\'s condition and the types it counts, with their roles and signs', () => {
    show(3, ['BODInflow']);
    expect(text()).toContain('transactionRole IN BOD_INFLOW');
    expect(text()).toContain('Transaction types it counts (3)');
    expect(text()).toContain('Inflow');
    const signs = Array.from(fixture.nativeElement.querySelectorAll('.types-table td.sign') as NodeListOf<Element>).map(c => c.textContent!.trim());
    expect(signs).toEqual(['+', '−', '+']);
    expect(fixture.nativeElement.querySelector('.types-table tr.inactive').textContent).toContain('SUBSCRIPTION');
    expect(component.setup).toEqual([{label: 'Adds up', value: 'transactionAmount', link: undefined}]);
  });

  it('links the fields a composite takes, but not a name no field has', () => {
    show(8, ['BaseTotalRor', 'CompositeBODInflow']);
    expect(component.setup.map(r => [r.label, r.value, r.link?.fieldId ?? null]))
      .toEqual([['On security rows', 'BODInflow', 3], ['On group rows', 'RollupBODInflow', 0]]);
    const followed: number[] = [];
    component.follow.subscribe((id: number) => followed.push(id));
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('.links button') as NodeListOf<HTMLButtonElement>);
    expect(buttons.map(b => b.textContent!.trim())).toEqual(['BODInflow', 'BaseTotalRor']);
    buttons[0].click();
    expect(followed).toEqual([3]);
    expect(fixture.nativeElement.querySelector('.detail-toolbar button').textContent).toContain('BaseTotalRor');
  });

  it('shows a calculated field\'s script', () => {
    show(5, ['BaseTotalRor']);
    expect(fixture.nativeElement.querySelector('pre.script').textContent).toContain('def BaseTotalRor');
    expect(text()).toContain('No other field reads it.');
  });

  it('opens the Transaction Types screen', () => {
    const open = spyOn(TestBed.inject(TabService), 'open');
    show(3, ['BODInflow']);
    component.openTransactionTypes();
    expect(open).toHaveBeenCalledWith('/home/pma/transaction-types', 'Transaction Types');
  });
});
