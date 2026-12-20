/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/**
 * A transaction type (GET /api/transaction-types): how the calculations treat its transactions is its role and sign,
 * never its code. system = shipped with the application, never changed; inUse = a stored transaction has it, so its
 * role and sign can't change.
 */
export interface TransactionType {
  code: string;
  name: string;
  category: string;
  calcRole: string;
  sign: number;
  description: string | null;
  active: boolean;
  system: boolean;
  inUse: boolean;
  version: number | null;
}

/** A role or category the server offers, with what it means */
export interface TransactionTypeOption {
  code: string;
  name: string;
  description: string;
}

export interface TransactionTypeOptions {
  roles: TransactionTypeOption[];
  categories: TransactionTypeOption[];
}

/** As the server checks them (TransactionTypeService) */
export const CODE_MAX = 30;
export const NAME_MAX = 100;
export const DESCRIPTION_MAX = 500;
export const CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,29}$/;

export function newTransactionType(): TransactionType {
  return {
    code: '', name: '', category: 'OTHER', calcRole: 'NONE', sign: 1, description: null, active: true, system: false,
    inUse: false, version: null
  };
}

/** The code as the server keeps it: trimmed, upper case */
export function normalizeCode(code: string): string {
  return (code ?? '').trim().toUpperCase();
}

/** Why a typed code isn't one, or null */
export function codeProblem(code: string): string | null {
  const value = normalizeCode(code);
  if (!value) {
    return 'Required';
  }
  return CODE_PATTERN.test(value) ? null : 'Letters, digits and _, starting with a letter, at most ' + CODE_MAX;
}

/** The option's name, or the code when the server didn't offer it */
export function optionName(options: TransactionTypeOption[], code: string): string {
  return options.find(o => o.code === code)?.name ?? code;
}

/** True when the type matches the search text: code, name or description, any case */
export function matchesText(type: TransactionType, text: string): boolean {
  const needle = (text ?? '').trim().toLowerCase();
  return !needle || [type.code, type.name, type.description ?? ''].some(v => v.toLowerCase().includes(needle));
}
