/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** Data quality rules as the API (/api/dq/rules) sends and takes them */

export type RuleLevel = 'SECURITY' | 'TOTAL';
export type RuleFrequency = 'DAILY' | 'MONTHLY';

export const RULE_LEVELS: { code: RuleLevel, name: string, note: string }[] = [
  {code: 'SECURITY', name: 'Security', note: 'Each security of an account is checked: its return, weight, contribution and values.'},
  {code: 'TOTAL', name: 'Account total', note: 'Each account is checked once, on its total return and values.'}
];

export const RULE_FREQUENCIES: { code: RuleFrequency, name: string, note: string }[] = [
  {code: 'DAILY', name: 'Daily', note: 'Checks one day\'s results.'},
  {code: 'MONTHLY', name: 'Monthly', note: 'Checks a whole month\'s results.'}
];

export function levelName(code: string | null | undefined): string {
  return RULE_LEVELS.find(l => l.code === code)?.name ?? code ?? '';
}

export function frequencyName(code: string | null | undefined): string {
  return RULE_FREQUENCIES.find(f => f.code === code)?.name ?? code ?? '';
}

/** A condition node: exactly one of a comparison {value, op, number}, {all: [...]} (AND) or {any: [...]} (OR) */
export interface RuleCondition {
  value?: string;
  op?: string;
  /** A fraction for percentage values (0.1 = 10%) */
  number?: number;
  all?: RuleCondition[];
  any?: RuleCondition[];
}

export interface DataQualityRule {
  ruleId: number | null;
  name: string;
  description: string | null;
  level: RuleLevel;
  frequency: RuleFrequency;
  /** null: every active Fund */
  profileId: number | null;
  profileName?: string | null;
  excludeCash: boolean;
  condition: RuleCondition;
  /** The value a break shows and an approval is checked against; one the condition uses */
  breakValue: string | null;
  active: boolean;
  /** Sent back on an update, so a save by someone else in between is refused */
  version: number | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

/** A value a condition can compare; percentage values travel as fractions and are shown in % */
export interface RuleValue {
  name: string;
  label: string;
  percentage: boolean;
}

export interface RuleSearch {
  text?: string;
  level?: RuleLevel;
  frequency?: RuleFrequency;
  active?: 'true' | 'false';
}

export const RULE_SEARCH_KEYS = ['text', 'level', 'frequency', 'active'] as const;

export interface RulePageRequest {
  page: number;
  size: number;
  /** The API's sort key, or '' for its default (name) */
  sort: string;
  direction: 'asc' | 'desc' | '';
}

export const RULE_NAME_MAX_LENGTH = 100;
export const RULE_DESCRIPTION_MAX_LENGTH = 500;
/** The API's limits: groups at most 3 deep (the outer group is the first), at most 20 comparisons */
export const MAX_GROUP_DEPTH = 3;
export const MAX_COMPARISONS = 20;

export const OPERATORS: { op: string, symbol: string, name: string }[] = [
  {op: '>', symbol: '>', name: 'greater than'},
  {op: '>=', symbol: '≥', name: 'at least'},
  {op: '<', symbol: '<', name: 'less than'},
  {op: '<=', symbol: '≤', name: 'at most'},
  {op: '=', symbol: '=', name: 'equal to'},
  {op: '!=', symbol: '≠', name: 'not equal to'}
];

export function operatorSymbol(op: string | undefined): string {
  return OPERATORS.find(o => o.op === op)?.symbol ?? op ?? '?';
}

// --- the editable condition: what the builder works on ---

/** A comparison row as typed: number is in the shown unit (percent for percentage values) */
export interface EditComparison {
  kind: 'comparison';
  value: string;
  op: string;
  number: string;
}

export interface EditGroup {
  kind: 'group';
  match: 'all' | 'any';
  items: EditNode[];
}

export type EditNode = EditComparison | EditGroup;

export function newComparison(value = ''): EditComparison {
  return {kind: 'comparison', value, op: '>', number: ''};
}

export function newGroup(match: 'all' | 'any' = 'all', items: EditNode[] = [newComparison()]): EditGroup {
  return {kind: 'group', match, items};
}

function isPercentage(values: RuleValue[], name: string | undefined): boolean {
  return !!values.find(v => v.name === name)?.percentage;
}

/** Drops binary leftovers, e.g. 0.011 * 100 = 1.0999999999999999 shows as 1.1 */
function clean(n: number): number {
  return Number(n.toPrecision(12));
}

/** A stored number in the unit the screen shows */
export function toShown(number: number | undefined, percentage: boolean): string {
  if (number === undefined || number === null || !isFinite(number)) {
    return '';
  }
  return String(clean(percentage ? number * 100 : number));
}

/** A typed number in the unit the API stores, or null when it isn't a number */
export function toStored(text: string, percentage: boolean): number | null {
  const trimmed = (text ?? '').trim().replace(/,/g, '');
  if (!trimmed || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(trimmed)) {
    return null;
  }
  const n = Number(trimmed);
  if (!isFinite(n)) {
    return null;
  }
  return percentage ? Number((n / 100).toPrecision(15)) : n;
}

/** The API's condition as the builder edits it; the outer node is always a group */
export function toEditable(condition: RuleCondition | null | undefined, values: RuleValue[]): EditGroup {
  if (!condition) {
    return newGroup();
  }
  const node = toEditNode(condition, values);
  return node.kind === 'group' ? node : newGroup('all', [node]);
}

function toEditNode(node: RuleCondition, values: RuleValue[]): EditNode {
  if (node.all || node.any) {
    return {
      kind: 'group',
      match: node.all ? 'all' : 'any',
      items: (node.all ?? node.any ?? []).map(n => toEditNode(n, values))
    };
  }
  return {kind: 'comparison', value: node.value ?? '', op: node.op ?? '>', number: toShown(node.number, isPercentage(values, node.value))};
}

/** The builder's condition as the API takes it; call only once conditionProblem() is null */
export function toApi(group: EditGroup, values: RuleValue[]): RuleCondition {
  return toApiNode(group, values);
}

function toApiNode(node: EditNode, values: RuleValue[]): RuleCondition {
  if (node.kind === 'group') {
    const items = node.items.map(n => toApiNode(n, values));
    return node.match === 'all' ? {all: items} : {any: items};
  }
  return {value: node.value, op: node.op, number: toStored(node.number, isPercentage(values, node.value)) ?? undefined};
}

/** A comparison row's problem, or null when it is complete */
export function comparisonProblem(row: EditComparison, values: RuleValue[]): string | null {
  if (!row.value) {
    return 'Choose a value';
  }
  if (!row.op) {
    return 'Choose a comparison';
  }
  if (!row.number?.trim()) {
    return 'Give a number';
  }
  return toStored(row.number, isPercentage(values, row.value)) === null ? 'Not a number' : null;
}

export function countComparisons(node: EditNode): number {
  return node.kind === 'comparison' ? 1 : node.items.reduce((sum, n) => sum + countComparisons(n), 0);
}

/** The first thing that stops the condition from saving, or null; the API checks the same */
export function conditionProblem(group: EditGroup, values: RuleValue[]): string | null {
  if (countComparisons(group) > MAX_COMPARISONS) {
    return `A rule can have at most ${MAX_COMPARISONS} conditions`;
  }
  return groupProblem(group, values, 1);
}

function groupProblem(group: EditGroup, values: RuleValue[], depth: number): string | null {
  if (depth > MAX_GROUP_DEPTH) {
    return `Groups can be at most ${MAX_GROUP_DEPTH} levels deep`;
  }
  if (!group.items.length) {
    return depth === 1 ? 'Add at least one condition' : 'A group is empty: add a condition or remove the group';
  }
  for (const item of group.items) {
    const problem = item.kind === 'group' ? groupProblem(item, values, depth + 1) : comparisonProblem(item, values);
    if (problem) {
      return item.kind === 'group' ? problem : 'Complete every condition';
    }
  }
  return null;
}

/** The values the condition reads, in reading order, each once */
export function usedValues(node: EditNode | RuleCondition, into: string[] = []): string[] {
  if ('kind' in node) {
    if (node.kind === 'comparison') {
      if (node.value && !into.includes(node.value)) {
        into.push(node.value);
      }
    } else {
      node.items.forEach(n => usedValues(n, into));
    }
    return into;
  }
  const items = node.all ?? node.any;
  if (items) {
    items.forEach(n => usedValues(n, into));
  } else if (node.value && !into.includes(node.value)) {
    into.push(node.value);
  }
  return into;
}

export function valueLabel(values: RuleValue[], name: string | null | undefined): string {
  return values.find(v => v.name === name)?.label ?? name ?? '';
}

/**
 * The condition in one line, e.g. "Begin weight > 1% AND (Base return > 10% OR Base return < -10%)". Works on the
 * API's form (numbers stored) and on the builder's (numbers as typed); unfinished rows show "?".
 */
export function conditionText(node: RuleCondition | EditNode | null | undefined, values: RuleValue[]): string {
  return node ? nodeText(node, values, true) : '';
}

function nodeText(node: RuleCondition | EditNode, values: RuleValue[], outer: boolean): string {
  let match: 'all' | 'any' | null = null;
  let items: (RuleCondition | EditNode)[] = [];
  if ('kind' in node) {
    if (node.kind === 'group') {
      match = node.match;
      items = node.items;
    }
  } else if (node.all || node.any) {
    match = node.all ? 'all' : 'any';
    items = node.all ?? node.any ?? [];
  }
  if (match) {
    if (!items.length) {
      return '()';
    }
    const text = items.map(n => nodeText(n, values, false)).join(match === 'all' ? ' AND ' : ' OR ');
    return outer || items.length === 1 ? text : `(${text})`;
  }
  const c = node as RuleCondition | EditComparison;
  const percentage = isPercentage(values, c.value);
  const shown = 'kind' in c ? (c.number?.trim() || '?') : toShown(c.number, percentage) || '?';
  return `${c.value ? valueLabel(values, c.value) : '?'} ${operatorSymbol(c.op)} ${shown}${percentage && shown !== '?' ? '%' : ''}`;
}
