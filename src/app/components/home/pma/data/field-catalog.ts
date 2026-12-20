/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** A calculation field as the Fields list shows it (`GET /api/pma/fields`) */
export interface FieldItem {
  fieldId: number;
  name: string;
  /** TIME, TRANSACTION, CALCULATED, COMPOSITE, ROLLUP, DIFFERENCE or ATTRIBUTION */
  type: string;
  typeName: string;
  /** AMOUNT or PERCENTAGE */
  displayFormat: string;
  /** The results column it is stored in; null when it isn't stored */
  persistColumn: string | null;
  system: boolean;
  /** How its value is worked out, in one line */
  summary: string;
  profileCount: number;
}

/** A field another one reads, or that reads it */
export interface FieldLink {
  /** 0 when no field has the name */
  fieldId: number;
  name: string;
  type: string | null;
  /** How it is read, e.g. "Script", "Child field", "Security rows" */
  via: string;
}

export interface FieldCondition {
  parameter: string;
  operator: string;
  values: string[];
}

export interface FieldMatchedType {
  code: string;
  name: string;
  calcRole: string;
  sign: number;
  active: boolean;
  system: boolean;
}

/** What a Transaction field adds up */
export interface FieldTransactionSource {
  amountProperty: string;
  /** null: every transaction */
  filterSetId: number | null;
  filterSetName: string | null;
  conditions: FieldCondition[];
  matchedTypes: FieldMatchedType[];
}

/** One field and how it is worked out (`GET /api/pma/fields/{id}`) */
export interface FieldDetail {
  field: FieldItem;
  properties: { [name: string]: string };
  uses: FieldLink[];
  usedBy: FieldLink[];
  transaction: FieldTransactionSource | null;
  script: { path: string; source: string | null } | null;
}

/** Whether a field's name or summary contains the text, ignoring case */
export function fieldMatchesText(field: FieldItem, text: string): boolean {
  const needle = text.trim().toLowerCase();
  return !needle || field.name.toLowerCase().includes(needle) || field.summary.toLowerCase().includes(needle);
}

/** "Percentage" / "Amount" */
export function formatName(displayFormat: string): string {
  return displayFormat === 'PERCENTAGE' ? 'Percentage' : 'Amount';
}

/** What each type means, shown on the detail */
export const FIELD_TYPE_NOTES: { [type: string]: string } = {
  TIME: 'A position value at the start or end of each day.',
  TRANSACTION: 'Adds up, per position and day, the amounts of the transactions that pass its filter. Each amount carries its type\'s sign.',
  CALCULATED: 'Worked out by a Groovy script from other fields, for each row.',
  COMPOSITE: 'Takes one field on security rows and another on group rows (sector, account), so every row of the tree has a value.',
  ROLLUP: 'Adds up a field over the rows below a group row.',
  DIFFERENCE: 'One field minus another, linked over the period when it has the two returns.',
  ATTRIBUTION: 'Brinson-Fachler attribution against the chosen benchmark, worked out in code when a report runs and never stored.'
};
