/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {
  conditionProblem, conditionText, EditGroup, formatRuleValue, newComparison, newGroup, RuleCondition, RuleValue, sameValue, toApi,
  toEditable, toShown, toStored, usedValues
} from './data-quality';

export const RULE_VALUES: RuleValue[] = [
  {name: 'baseReturn', label: 'Base return', percentage: true},
  {name: 'weight', label: 'Begin weight', percentage: true},
  {name: 'beginMv', label: 'Begin market value', percentage: false}
];

describe('data quality conditions', () => {
  const stored: RuleCondition = {
    all: [
      {value: 'weight', op: '>', number: 0.01},
      {any: [{value: 'baseReturn', op: '>', number: 0.1}, {value: 'baseReturn', op: '<', number: -0.1}]}
    ]
  };

  it('shows percentage numbers in percent and stores them as fractions, without binary leftovers', () => {
    expect(toShown(0.011, true)).toBe('1.1');
    expect(toShown(0.1, true)).toBe('10');
    expect(toShown(1500000, false)).toBe('1500000');
    expect(toStored('1.1', true)).toBe(0.011);
    expect(toStored('-10', true)).toBe(-0.1);
    expect(toStored('1,500,000', false)).toBe(1500000);
    expect(toStored('.5', true)).toBe(0.005);
    expect(toStored('abc', true)).toBeNull();
    expect(toStored('', false)).toBeNull();
    expect(toStored('1e400', false)).toBeNull();
  });

  it('round-trips a nested condition through the builder unchanged', () => {
    const edit = toEditable(stored, RULE_VALUES);

    expect(edit.match).toBe('all');
    expect((edit.items[0] as any).number).toBe('1');
    expect(toApi(edit, RULE_VALUES)).toEqual(stored);
  });

  it('wraps a single stored comparison in an ALL group', () => {
    const edit = toEditable({value: 'beginMv', op: '<', number: 0}, RULE_VALUES);

    expect(edit.kind).toBe('group');
    expect(edit.items.length).toBe(1);
    expect(toApi(edit, RULE_VALUES)).toEqual({all: [{value: 'beginMv', op: '<', number: 0}]});
  });

  it('writes the condition in one line, brackets around inner groups, % after percentage values', () => {
    expect(conditionText(stored, RULE_VALUES)).toBe('Begin weight > 1% AND (Base return > 10% OR Base return < -10%)');
    expect(conditionText(toEditable(stored, RULE_VALUES), RULE_VALUES)).toBe(conditionText(stored, RULE_VALUES));
    expect(conditionText(newGroup(), RULE_VALUES)).toBe('? > ?');
    expect(conditionText({value: 'beginMv', op: '<=', number: 0}, RULE_VALUES)).toBe('Begin market value ≤ 0');
  });

  it('lists the values used in reading order, each once', () => {
    expect(usedValues(stored)).toEqual(['weight', 'baseReturn']);
    expect(usedValues(toEditable(stored, RULE_VALUES))).toEqual(['weight', 'baseReturn']);
  });

  it('finds what stops a condition from saving', () => {
    expect(conditionProblem(toEditable(stored, RULE_VALUES), RULE_VALUES)).toBeNull();
    expect(conditionProblem(newGroup('all', []), RULE_VALUES)).toBe('Add at least one condition');
    expect(conditionProblem(newGroup(), RULE_VALUES)).toBe('Complete every condition');
    expect(conditionProblem(newGroup('all', [{kind: 'comparison', value: 'weight', op: '>', number: 'x'}]), RULE_VALUES))
      .toBe('Complete every condition');
    expect(conditionProblem(newGroup('all', [newGroup('any', [])]), RULE_VALUES)).toBe('A group is empty: add a condition or remove the group');

    const tooDeep: EditGroup = newGroup('all', [newGroup('any', [newGroup('all', [newGroup('any')])])]);
    expect(conditionProblem(tooDeep, RULE_VALUES)).toBe('Groups can be at most 3 levels deep');

    const many = newGroup('any', Array.from({length: 21}, () => ({...newComparison('weight'), number: '1'})));
    expect(conditionProblem(many, RULE_VALUES)).toBe('A rule can have at most 20 conditions');
  });
});

describe('data quality values on the dashboard', () => {
  it('shows percentage values in percent with 4 decimals and a % sign, amounts with 2, negatives in brackets', () => {
    expect(formatRuleValue(RULE_VALUES, 'baseReturn', -0.058428)).toBe('(5.8428%)');
    expect(formatRuleValue(RULE_VALUES, 'weight', 0.010336)).toBe('1.0336%');
    expect(formatRuleValue(RULE_VALUES, 'beginMv', 29463415.125)).toBe('29,463,415.13');
    expect(formatRuleValue(RULE_VALUES, 'beginMv', null)).toBe('');
  });

  it('compares values with the approval tolerance', () => {
    expect(sameValue(0.2, 0.2 + 1e-10)).toBeTrue();
    expect(sameValue(0.2, 0.200000002)).toBeFalse();
    expect(sameValue(null, null)).toBeTrue();
    expect(sameValue(0.2, undefined)).toBeFalse();
  });
});
