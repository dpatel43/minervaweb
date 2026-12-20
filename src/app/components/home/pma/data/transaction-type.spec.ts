/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {codeProblem, matchesText, newTransactionType, normalizeCode, optionName} from './transaction-type';

describe('transaction-type', () => {
  it('takes a code in any case with spaces around it', () => {
    expect(normalizeCode(' subscription ')).toBe('SUBSCRIPTION');
    expect(codeProblem(' fund_sub2 ')).toBeNull();
  });

  it('refuses codes the server would', () => {
    expect(codeProblem('')).toBe('Required');
    expect(codeProblem('9LIVES')).toContain('starting with a letter');
    expect(codeProblem('HAS SPACE')).not.toBeNull();
    expect(codeProblem('A'.repeat(31))).not.toBeNull();
    expect(codeProblem('A'.repeat(30))).toBeNull();
  });

  it('names an option, or shows its code when unknown', () => {
    const roles = [{code: 'BOD_INFLOW', name: 'Inflow', description: ''}];
    expect(optionName(roles, 'BOD_INFLOW')).toBe('Inflow');
    expect(optionName(roles, 'NEW_ROLE')).toBe('NEW_ROLE');
  });

  it('searches code, name and description', () => {
    const type = {...newTransactionType(), code: 'MGMT_FEE', name: 'Management Fee', description: 'Charged quarterly'};
    expect(matchesText(type, 'mgmt')).toBeTrue();
    expect(matchesText(type, 'management')).toBeTrue();
    expect(matchesText(type, 'QUARTER')).toBeTrue();
    expect(matchesText(type, 'dividend')).toBeFalse();
    expect(matchesText(type, '  ')).toBeTrue();
  });
});
