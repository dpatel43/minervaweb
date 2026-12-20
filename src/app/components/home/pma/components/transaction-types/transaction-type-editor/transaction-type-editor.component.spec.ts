/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../../testing/test-providers';
import {AccessService} from '../../../../../../services/access.service';
import {TransactionType, TransactionTypeOptions} from '../../../data/transaction-type';
import {TransactionTypeService} from '../../../services/transaction-type.service';
import {TransactionTypeEditorComponent} from './transaction-type-editor.component';

const OPTIONS: TransactionTypeOptions = {
  roles: [{code: 'BOD_INFLOW', name: 'Inflow', description: 'In'}, {code: 'INCOME', name: 'Income', description: 'Profit'},
    {code: 'NONE', name: 'None', description: 'Ignored'}],
  categories: [{code: 'FLOW', name: 'Flow', description: 'Flows.'}, {code: 'OTHER', name: 'Other', description: 'Else.'}]
};
const TYPE = (changes: Partial<TransactionType> = {}): TransactionType => ({
  code: 'SUBSCRIPTION', name: 'Subscription', category: 'FLOW', calcRole: 'BOD_INFLOW', sign: 1, description: null, active: true,
  system: false, inUse: false, version: 2, ...changes
});

describe('TransactionTypeEditorComponent', () => {
  let fixture: ComponentFixture<TransactionTypeEditorComponent>;
  let component: TransactionTypeEditorComponent;
  let service: TransactionTypeService;
  let canEdit: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TransactionTypeEditorComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    service = TestBed.inject(TransactionTypeService);
    canEdit = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canEdit);
    spyOn(service, 'options').and.returnValue(of(OPTIONS));
  });

  const open = async (type: TransactionType | null) => {
    if (type) {
      spyOn(service, 'findType').and.returnValue(of(type));
    }
    fixture = TestBed.createComponent(TransactionTypeEditorComponent);
    component = fixture.componentInstance;
    component.code = type?.code ?? '';
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const el = <T extends HTMLElement>(selector: string) => fixture.nativeElement.querySelector(selector) as T;
  const roleRadios = () => Array.from(fixture.nativeElement.querySelectorAll('input[name="ttRole"]') as NodeListOf<HTMLInputElement>);

  it('creates a type with an upper-case code and the chosen role', async () => {
    await open(null);
    expect(component.isNew).toBeTrue();
    expect(el<HTMLInputElement>('#ttEditCode').readOnly).toBeFalse();
    component.type!.code = ' fund_sub ';
    component.type!.name = ' Fund subscription ';
    component.type!.calcRole = 'BOD_INFLOW';
    component.changed();
    const save = spyOn(service, 'save').and.callFake(t => of({...t, version: 0}));
    component.save();
    const [sent, isNew] = save.calls.mostRecent().args;
    expect(isNew).toBeTrue();
    expect(sent.code).toBe('FUND_SUB');
    expect(sent.name).toBe('Fund subscription');
    expect(sent.description).toBeNull();
    expect(component.isNew).toBeFalse();
    expect(component.saved).toBeTrue();
  });

  it('shows the field problems and sends nothing', async () => {
    await open(null);
    component.type!.code = '1BAD';
    const save = spyOn(service, 'save');
    component.save();
    fixture.detectChanges();
    expect(save).not.toHaveBeenCalled();
    expect(component.codeError).toContain('starting with a letter');
    expect(component.nameError).toBe('Required');
    expect(el('#ttEditCode').classList).toContain('is-invalid');
  });

  it('keeps an existing code read-only and sends the version read', async () => {
    await open(TYPE());
    expect(el<HTMLInputElement>('#ttEditCode').readOnly).toBeTrue();
    expect(roleRadios().every(r => !r.disabled)).toBeTrue();
    component.type!.calcRole = 'NONE';
    component.changed();
    const save = spyOn(service, 'save').and.callFake(t => of({...t, version: 3}));
    component.save();
    expect(save.calls.mostRecent().args).toEqual([jasmine.objectContaining({code: 'SUBSCRIPTION', calcRole: 'NONE', version: 2}), false]);
    expect(component.type!.version).toBe(3);
  });

  it('locks role and sign of a type in use, but not its name', async () => {
    await open(TYPE({inUse: true}));
    expect(component.calculationLocked).toBeTrue();
    expect(roleRadios().every(r => r.disabled)).toBeTrue();
    expect(el<HTMLInputElement>('#ttSignMinus').disabled).toBeTrue();
    expect(el<HTMLInputElement>('#ttEditName').readOnly).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('its role and sign can\'t change');
  });

  it('shows a shipped type read-only with no Save', async () => {
    await open(TYPE({code: 'BUY', name: 'Buy', system: true, inUse: true}));
    expect(component.readOnly).toBeTrue();
    expect(el<HTMLInputElement>('#ttEditName').readOnly).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Shipped with the application');
    expect(Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).some(b => /Save/.test(b.textContent!)))
      .toBeFalse();
  });

  it('is read-only for a group that may not edit types', async () => {
    canEdit = false;
    await open(TYPE());
    expect(component.readOnly).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('view only');
  });

  it('offers to load the newer version when someone else saved first', async () => {
    await open(TYPE());
    component.type!.name = 'Changed';
    component.changed();
    spyOn(service, 'save').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: {message: 'Someone else changed this transaction type since you opened it. Open it again to see their change.'}
    })));
    component.save();
    fixture.detectChanges();
    expect(component.staleVersion).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Load their version');
  });

  it('shows a lock refusal without offering a reload', async () => {
    await open(TYPE());
    component.type!.sign = -1;
    component.changed();
    spyOn(service, 'save').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: {message: 'SUBSCRIPTION is used by stored transactions, so its role and sign can\'t change.'}
    })));
    component.save();
    expect(component.saveError).toContain('used by stored transactions');
    expect(component.staleVersion).toBeFalse();
  });
});
