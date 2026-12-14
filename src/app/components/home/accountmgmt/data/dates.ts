/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {AbstractControl, ValidationErrors} from '@angular/forms';

/** A yyyy-MM-dd date as local midnight, as the datepicker uses */
export function localDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The last day of the date's month */
export function lastDayOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

/** On a date: the first day of a month */
export const monthStart = (control: AbstractControl): ValidationErrors | null =>
  control.value instanceof Date && control.value.getDate() !== 1 ? {monthStart: true} : null;

/** On a date: the last day of a month */
export const monthEnd = (control: AbstractControl): ValidationErrors | null =>
  control.value instanceof Date && control.value.getDate() !== lastDayOfMonth(control.value).getDate() ? {monthEnd: true} : null;
