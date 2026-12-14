/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {AbstractControl, ValidationErrors, ValidatorFn} from '@angular/forms';

const PLAIN = /^\d+(\.\d+)?$/;
/** With thousands separators in the right places, so 0,75 isn't taken for 75 */
const GROUPED = /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/;

/** A typed positive number, e.g. 5000000, 5,000,000 or 0.75; null when empty, NaN when it isn't one */
export function parseNumber(value: unknown): number | null {
  const text = String(value ?? '').trim();
  if (!text) {
    return null;
  }
  return PLAIN.test(text) || GROUPED.test(text) ? Number(text.replace(/,/g, '')) : NaN;
}

/** On a typed number: {number} when it isn't one, {decimals} when it has too many of them, {range} when outside min and max */
export function numberField(rule: { min?: number, above?: number, max: number, decimals: number }): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = parseNumber(control.value);
    if (value === null) {
      return null;
    }
    if (isNaN(value)) {
      return {number: true};
    }
    if (value > rule.max || (rule.min !== undefined && value < rule.min) || (rule.above !== undefined && value <= rule.above)) {
      return {range: true};
    }
    const decimals = (String(control.value).trim().split('.')[1] ?? '').replace(/0+$/, '');
    return decimals.length > rule.decimals ? {decimals: true} : null;
  };
}
