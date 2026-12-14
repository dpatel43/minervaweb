/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {FormControl} from '@angular/forms';
import {numberField, parseNumber} from './numbers';

describe('numbers', () => {
  it('reads plain numbers and thousands separators, and nothing else', () => {
    expect(['5000000', '5,000,000', ' 0.75 ', '', null].map(parseNumber)).toEqual([5000000, 5000000, 0.75, null, null]);
    expect(['0,75', '0,750', '1,00', '5m', '-1', '1e5', '.5'].map(parseNumber).every(n => n !== null && isNaN(n))).toBeTrue();
  });

  it('checks the range and the decimals that matter', () => {
    const check = (value: string) => numberField({above: 0, max: 100, decimals: 2})(new FormControl(value));
    expect([check('100'), check('0.5000'), check('')]).toEqual([null, null, null]);
    expect([check('0'), check('100.01'), check('1.234'), check('x')]).toEqual([{range: true}, {range: true}, {decimals: true}, {number: true}]);
    expect(numberField({min: 0, max: 10, decimals: 4})(new FormControl('0'))).toBeNull();
  });
});
