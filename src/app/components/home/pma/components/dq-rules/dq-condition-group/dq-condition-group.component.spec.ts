/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MineraCommonModule} from '../../../../../common/minera-common.module';
import {EditComparison, EditGroup, newComparison, newGroup} from '../../../data/data-quality';
import {RULE_VALUES} from '../../../data/data-quality.spec';
import {DqConditionGroupComponent} from './dq-condition-group.component';

describe('DqConditionGroupComponent', () => {
  let component: DqConditionGroupComponent;
  let fixture: ComponentFixture<DqConditionGroupComponent>;
  let changes: number;

  const create = (group: EditGroup, depth = 1) => {
    fixture = TestBed.createComponent(DqConditionGroupComponent);
    component = fixture.componentInstance;
    component.group = group;
    component.values = RULE_VALUES;
    component.depth = depth;
    changes = 0;
    component.changed.subscribe(() => changes++);
    fixture.detectChanges();
  };

  const el = (): HTMLElement => fixture.nativeElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [DqConditionGroupComponent],
      imports: [MineraCommonModule]
    }).compileComponents();
  });

  it('edits a row in place and shows % for percentage values only', () => {
    const group = newGroup('all', [newComparison()]);
    create(group);

    const valueSelect = el().querySelector('select.cond-value') as HTMLSelectElement;
    valueSelect.value = 'weight';
    valueSelect.dispatchEvent(new Event('change'));
    const input = el().querySelector('.cond-number input') as HTMLInputElement;
    input.value = '2.5';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(group.items[0]).toEqual({kind: 'comparison', value: 'weight', op: '>', number: '2.5'});
    expect(el().querySelector('.cond-number .input-group-text')?.textContent).toBe('%');
    expect(changes).toBe(2);

    (group.items[0] as EditComparison).value = 'beginMv';
    fixture.detectChanges();
    expect(el().querySelector('.cond-number .input-group-text')).toBeNull();
  });

  it('adds a row with the value above, and a nested group matched the other way', () => {
    const group = newGroup('all', [{...newComparison('baseReturn'), number: '10'}]);
    create(group);

    component.addComparison();
    component.addGroup();

    expect((group.items[1] as EditComparison).value).toBe('baseReturn');
    expect((group.items[2] as EditGroup).match).toBe('any');
    expect(changes).toBe(2);
  });

  it('switches ALL and ANY and joins the rows with the right word', () => {
    const group = newGroup('all', [newComparison('weight'), newComparison('weight')]);
    create(group);

    expect(el().querySelector('.join-word')?.textContent?.trim()).toBe('AND');
    component.setMatch('any');
    fixture.detectChanges();

    expect(group.match).toBe('any');
    expect(el().querySelector('.join-word')?.textContent?.trim()).toBe('OR');
    component.setMatch('any');
    expect(changes).toBe(1);
  });

  it('keeps the outer group\'s last row, and offers no group below the deepest level', () => {
    create(newGroup('all', [newComparison('weight')]));
    expect(el().querySelector('.remove-row')).toBeNull();

    create(newGroup('all', [newComparison('weight')]), 3);
    expect(component.canNest).toBeFalse();
    expect(Array.from(el().querySelectorAll('.cond-actions button')).map(b => b.textContent?.trim())).toEqual(['Condition']);
  });

  it('removes a nested group when its remove button is used', () => {
    const group = newGroup('all', [newComparison('weight'), newGroup('any')]);
    create(group);

    (el().querySelector('.remove-group') as HTMLButtonElement).click();

    expect(group.items.length).toBe(1);
    expect(changes).toBe(1);
  });

  it('marks incomplete rows once errors are shown', () => {
    create(newGroup('all', [{...newComparison('weight'), number: 'abc'}]));
    expect(el().querySelector('.field-error')).toBeNull();

    component.showErrors = true;
    fixture.detectChanges();

    expect(el().querySelector('.field-error')?.textContent).toBe('Not a number');
    expect(el().querySelector('.cond-number input')?.classList).toContain('is-invalid');
  });
});
