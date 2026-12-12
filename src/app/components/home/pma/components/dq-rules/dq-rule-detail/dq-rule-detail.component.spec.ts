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
import {DataQualityRule, EditComparison, EditGroup} from '../../../data/data-quality';
import {RULE_VALUES} from '../../../data/data-quality.spec';
import {DataQualityRuleService} from '../../../services/data-quality-rule.service';
import {ProfileService} from '../../../services/profile.service';
import {DqConditionGroupComponent} from '../dq-condition-group/dq-condition-group.component';
import {DqRuleDetailComponent} from './dq-rule-detail.component';

describe('DqRuleDetailComponent', () => {
  let component: DqRuleDetailComponent;
  let fixture: ComponentFixture<DqRuleDetailComponent>;
  let find: jasmine.Spy;
  let save: jasmine.Spy;

  const moves: DataQualityRule = {
    ruleId: 7, name: 'Big moves', description: 'Large weights moving a lot', level: 'SECURITY', frequency: 'DAILY', profileId: 100001,
    profileName: 'Growth by sector', excludeCash: true,
    condition: {all: [{value: 'weight', op: '>', number: 0.01},
        {any: [{value: 'baseReturn', op: '>', number: 0.1}, {value: 'baseReturn', op: '<', number: -0.1}]}]},
    breakValue: 'baseReturn', active: true, version: 4, updatedBy: 'admin', updatedAt: '2026-12-12T10:00:00Z'
  };

  const create = (ruleId: number) => {
    fixture = TestBed.createComponent(DqRuleDetailComponent);
    component = fixture.componentInstance;
    component.ruleId = ruleId;
    fixture.detectChanges();
  };

  const row = (index: number): EditComparison => component.condition.items[index] as EditComparison;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DqRuleDetailComponent, DqConditionGroupComponent],
      imports: [MineraCommonModule, HomeModule],
      providers: [...apiTestingProviders, provideNoopAnimations()]
    }).compileComponents();

    const service = TestBed.inject(DataQualityRuleService);
    find = spyOn(service, 'findRule').and.returnValue(of(moves));
    save = spyOn(service, 'saveRule').and.callFake((r: DataQualityRule) =>
      of({...r, ruleId: r.ruleId ?? 8, version: (r.version ?? -1) + 1}));
    spyOn(service, 'findValues').and.returnValue(of(RULE_VALUES));
    spyOn(TestBed.inject(ProfileService), 'findProfiles').and.returnValue(of({content: [
        {profileId: 100001, name: 'Growth by sector'}], totalElements: 1} as any));
  });

  it('loads a rule with its percentages in percent and nothing to save', () => {
    create(7);

    expect(find).toHaveBeenCalledWith(7);
    expect(component.title).toBe('Big moves');
    expect(row(0).number).toBe('1');
    expect(component.preview).toBe('Begin weight > 1% AND (Base return > 10% OR Base return < -10%)');
    expect(component.breakValueOptions.map(v => v.name)).toEqual(['weight', 'baseReturn']);
    expect(component.form.value.breakValue).toBe('baseReturn');
    expect(component.canSave).toBeFalse();
  });

  it('saves an edited condition as fractions, with the version it loaded', () => {
    create(7);
    row(0).number = '2.5';
    component.onConditionChanged();

    expect(component.canSave).toBeTrue();
    component.save();

    const sent: DataQualityRule = save.calls.mostRecent().args[0];
    expect(sent.version).toBe(4);
    expect(sent.profileId).toBe(100001);
    expect(sent.condition.all![0]).toEqual({value: 'weight', op: '>', number: 0.025});
    expect(sent.condition.all![1]).toEqual(moves.condition.all![1]);
    expect(component.savedNote).toBe('Changes saved');
    expect(component.form.dirty).toBeFalse();
  });

  it('starts a new rule for every active Fund, and defaults the break value to the first value used', () => {
    create(0);

    expect(find).not.toHaveBeenCalled();
    expect(component.title).toBe('New rule');
    expect(component.form.value.profileId).toBeNull();
    expect(component.form.value.breakValue).toBeNull();

    row(0).value = 'baseReturn';
    row(0).number = '-20';
    component.onConditionChanged();
    expect(component.form.value.breakValue).toBe('baseReturn');

    component.form.patchValue({name: 'Crashes'});
    component.save();

    expect(save).toHaveBeenCalled();
    const sent: DataQualityRule = save.calls.mostRecent().args[0];
    expect(sent).toEqual(jasmine.objectContaining({
      ruleId: null, name: 'Crashes', level: 'SECURITY', frequency: 'DAILY', profileId: null, excludeCash: true,
      breakValue: 'baseReturn', active: true, version: null
    }));
    expect(sent.condition).toEqual({all: [{value: 'baseReturn', op: '>', number: -0.2}]});
    expect(component.savedNote).toBe('Rule created');
  });

  it('moves the break value when the condition stops using it, and keeps a picked one that is still used', () => {
    create(7);
    component.form.get('breakValue')!.setValue('weight');
    (component.condition.items[1] as EditGroup).items.pop();
    component.onConditionChanged();
    expect(component.form.value.breakValue).toBe('weight');

    component.condition.items.shift();
    component.onConditionChanged();
    expect(component.form.value.breakValue).toBe('baseReturn');
  });

  it('won\'t save an incomplete condition and says why', () => {
    create(0);
    component.form.patchValue({name: 'Unfinished'});
    component.form.markAsDirty();
    component.save();
    fixture.detectChanges();

    expect(save).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#dqConditionError')?.textContent).toBe('Complete every condition');
  });

  it('sends exclude cash only for security rules', () => {
    create(7);
    component.form.patchValue({level: 'TOTAL'});

    expect(component.form.get('excludeCash')!.disabled).toBeTrue();
    expect(component.toRule().excludeCash).toBeFalse();
  });

  it('offers Show breaks for a saved rule only', () => {
    create(0);
    expect(fixture.nativeElement.textContent).not.toContain('Show breaks');

    create(7);
    const show = jasmine.createSpy('showBreaks');
    component.showBreaks.subscribe(show);
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLElement) => b.textContent!.includes('Show breaks'));
    button.click();
    expect(show).toHaveBeenCalledWith(jasmine.objectContaining({ruleId: 7}));
  });
});
