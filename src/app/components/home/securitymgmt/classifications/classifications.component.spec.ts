/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../testing/test-providers';
import {AccessService} from '../../../../services/access.service';
import {ClassificationSchemeItem} from '../data/classification';
import {ClassificationService} from '../services/classification.service';
import {ClassificationsComponent} from './classifications.component';

const scheme = (schemeId: number, alias: string, changes: Partial<ClassificationSchemeItem> = {}): ClassificationSchemeItem =>
  ({schemeId, alias, name: alias, description: null, active: true, system: false, levelCount: 2, codeCount: 5,
    mappedSecurityCount: 0, ...changes});

describe('ClassificationsComponent', () => {
  let fixture: ComponentFixture<ClassificationsComponent>;
  let component: ClassificationsComponent;
  let canEdit: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ClassificationsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    canEdit = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canEdit);
    spyOn(TestBed.inject(ClassificationService), 'findSchemes').and.returnValue(of([
      scheme(1, 'GICS', {system: true, codeCount: 273, mappedSecurityCount: 663, description: 'Global Industry Classification Standard'}),
      scheme(100001, 'SIC', {name: 'Standard Industrial Classification', codeCount: 1500}),
      scheme(100002, 'OLD', {active: false})
    ]));
    fixture = TestBed.createComponent(ClassificationsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists every scheme, GICS with a lock', () => {
    const rows = fixture.nativeElement.querySelectorAll('tr.scheme-row');
    expect(rows.length).toBe(3);
    expect(rows[0].querySelector('.bi-lock-fill')).not.toBeNull();
    expect(rows[1].querySelector('.bi-lock-fill')).toBeNull();
    expect(component.rowCountNote).toBe('3 classifications');
  });

  it('filters by text and hides inactive ones', () => {
    component.form.patchValue({text: 'industr'});
    expect(component.rows.map(r => r.alias)).toEqual(['GICS', 'SIC']);
    component.form.patchValue({text: '', showInactive: false});
    expect(component.rows.map(r => r.alias)).toEqual(['GICS', 'SIC']);
    expect(component.filterNotes).toEqual(['Active only']);
  });

  it('sorts counts as numbers', () => {
    component.onSort({active: 'codeCount', direction: 'desc'});
    expect(component.rows.map(r => r.alias)).toEqual(['SIC', 'GICS', 'OLD']);
  });

  it('offers New classification only to a group that may edit them', () => {
    const newButton = () => [...fixture.nativeElement.querySelectorAll('button')]
      .find((b: HTMLButtonElement) => b.textContent?.includes('New classification'));
    expect(newButton()).toBeTruthy();
    canEdit = false;
    fixture.detectChanges();
    expect(newButton()).toBeUndefined();
  });

  it('opens a scheme in place and reloads the list on the way back', () => {
    component.open(100001);
    expect(component.openId).toBe(100001);
    component.close();
    expect(component.openId).toBeNull();
    expect(TestBed.inject(ClassificationService).findSchemes).toHaveBeenCalledTimes(2);
  });
});
