/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of} from 'rxjs';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../../testing/test-providers';
import {HomeModule} from '../../../../home.module';
import {DataQualityRule} from '../../../data/data-quality';
import {RULE_VALUES} from '../../../data/data-quality.spec';
import {DataQualityRuleService} from '../../../services/data-quality-rule.service';
import {DqRuleListComponent} from './dq-rule-list.component';

describe('DqRuleListComponent', () => {
  let component: DqRuleListComponent;
  let fixture: ComponentFixture<DqRuleListComponent>;
  let find: jasmine.Spy;

  const rows: DataQualityRule[] = [
    {ruleId: 1, name: 'Big daily moves', description: null, level: 'SECURITY', frequency: 'DAILY', profileId: null, excludeCash: true,
      condition: {any: [{value: 'baseReturn', op: '>', number: 0.1}, {value: 'baseReturn', op: '<', number: -0.1}]},
      breakValue: 'baseReturn', active: true, version: 0, updatedBy: 'admin', updatedAt: '2026-12-12T10:00:00Z'},
    {ruleId: 2, name: 'Growth month', description: null, level: 'TOTAL', frequency: 'MONTHLY', profileId: 100001,
      profileName: 'Growth by sector', excludeCash: false, condition: {all: [{value: 'beginMv', op: '<', number: 0}]},
      breakValue: 'beginMv', active: false, version: 3}
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DqRuleListComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(DataQualityRuleService);
    find = spyOn(service, 'findRules').and.returnValue(of({content: rows, totalElements: 2} as any));
    spyOn(service, 'findValues').and.returnValue(of(RULE_VALUES));

    fixture = TestBed.createComponent(DqRuleListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists the rules with their scope and condition in words', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(find).toHaveBeenCalledWith({}, {page: 0, size: 100, sort: '', direction: ''});
    expect(component.scopeText(rows[0])).toBe('All active Funds');
    expect(component.scopeText(rows[1])).toBe('Growth by sector');
    expect(component.conditionText(rows[0])).toBe('Base return > 10% OR Base return < -10%');
    expect(component.breakValueText(rows[1])).toBe('Begin market value');
    expect(text).toContain('Account total');
    expect(text).toContain('Inactive');
    expect(component.pageRangeNote).toBe('1–2 of 2 rules');
  });

  it('sends the filters and the API\'s sort key for the column', () => {
    component.form.patchValue({text: ' moves ', level: 'SECURITY', active: 'true'});
    component.onSubmit();
    component.onSort({active: 'level', direction: 'desc'});

    expect(find.calls.mostRecent().args).toEqual([
      {text: 'moves', level: 'SECURITY', frequency: undefined, active: 'true'},
      {page: 0, size: 100, sort: 'ruleLevel', direction: 'desc'}]);
    expect(component.filterNotes).toEqual(['Name or description contains "moves"', 'Level Security', 'Active']);
  });

  it('opens a clicked rule', () => {
    const opened: number[] = [];
    component.open.subscribe((id: number) => opened.push(id));

    (fixture.nativeElement.querySelector('tr.rule-row') as HTMLElement).click();

    expect(opened).toEqual([1]);
  });
});
