/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {FlatTreeControl} from '@angular/cdk/tree';
import {MatTreeFlattener} from '@angular/material/tree';

/**
 * Helpers for sorting and filtering nested tree data before it is flattened
 * into a tree table's rows (showFlatTree). They return new arrays and node
 * copies; the source tree is never mutated, so the original order can always
 * be restored.
 */

export interface TreeNode<T> {
  children?: T[];
}

/**
 * Keeps nodes that match, plus:
 * - every ancestor of a match (so the match stays in context), and
 * - every descendant of a match (a matching parent shows its whole branch).
 */
export function filterTree<T extends TreeNode<T>>(nodes: T[], matches: (node: T) => boolean): T[] {
  const result: T[] = [];
  for (const node of nodes ?? []) {
    if (matches(node)) {
      result.push(node);
      continue;
    }
    const children = filterTree(node.children ?? [], matches);
    if (children.length > 0) {
      result.push({...node, children});
    }
  }
  return result;
}

/** Marks a node kept only because a descendant matched the filters. */
export interface FilterContext {
  filterContext?: boolean;
}

/**
 * Keeps nodes that match, plus their ancestors so matches stay in context.
 * Ancestors that don't match themselves are copied with `filterContext: true`
 * (shown muted). Unlike filterTree, a matching node does not bring along its
 * non-matching children: with several column filters, those would contradict
 * the other filters.
 */
export function filterTreeMatches<T extends TreeNode<T> & FilterContext>(nodes: T[], matches: (node: T) => boolean): T[] {
  const result: T[] = [];
  for (const node of nodes ?? []) {
    const children = filterTreeMatches(node.children ?? [], matches);
    if (matches(node)) {
      result.push({...node, children, filterContext: false});
    } else if (children.length > 0) {
      result.push({...node, children, filterContext: true});
    }
  }
  return result;
}

/** Tests one cell: the raw value (for comparisons) and the text shown in the cell. */
export type CellTest = (value: unknown, display: string) => boolean;

const NUMBER = String.raw`-?\d[\d,]*(?:\.\d+)?|-?\.\d+`;
const RANGE = new RegExp(String.raw`^(${NUMBER})\s*\.\.\s*(${NUMBER})$`);
const COMPARISON = new RegExp(String.raw`^(>=|<=|<>|!=|>|<|=)\s*(${NUMBER})$`);

/**
 * Parses a column filter box. Returns null for an empty box.
 * - `>0`, `>=1.5`, `<-0.01`, `<=0`, `=0`, `<>0` (or `!=0`): compare the raw number
 * - `0.01..0.05`: inclusive range
 * - anything else: case-insensitive "contains" on the text shown in the cell
 */
export function parseColumnFilter(text: string): CellTest | null {
  const input = (text ?? '').trim();
  if (!input) {
    return null;
  }
  const toNumber = (s: string) => parseFloat(s.replace(/,/g, ''));
  const numeric = (value: unknown): number | null =>
    typeof value === 'number' && !isNaN(value) ? value : null;

  const range = RANGE.exec(input);
  if (range) {
    const [lo, hi] = [toNumber(range[1]), toNumber(range[2])].sort((a, b) => a - b);
    return value => {
      const n = numeric(value);
      return n !== null && n >= lo && n <= hi;
    };
  }

  const comparison = COMPARISON.exec(input);
  if (comparison) {
    const op = comparison[1];
    const target = toNumber(comparison[2]);
    return value => {
      const n = numeric(value);
      if (n === null) {
        return false;
      }
      switch (op) {
        case '>': return n > target;
        case '>=': return n >= target;
        case '<': return n < target;
        case '<=': return n <= target;
        case '=': return n === target;
        default: return n !== target; // <> and !=
      }
    };
  }

  const needle = input.toLowerCase();
  return (_, display) => (display ?? '').toLowerCase().includes(needle);
}

/**
 * Combines the filter boxes of several columns into one row test (all must
 * match). Returns null when every box is empty.
 */
export function buildRowFilter<T>(filters: Record<string, string>,
                                  cell: (node: T, column: string) => { value: unknown; display: string }): ((node: T) => boolean) | null {
  const tests = Object.entries(filters ?? {})
    .map(([column, text]) => ({column, test: parseColumnFilter(text)}))
    .filter((t): t is { column: string; test: CellTest } => t.test !== null);
  if (tests.length === 0) {
    return null;
  }
  return node => tests.every(({column, test}) => {
    const {value, display} = cell(node, column);
    return test(value, display);
  });
}

/** Sorts siblings at every level; the hierarchy itself is kept. */
export function sortTree<T extends TreeNode<T>>(nodes: T[], compare: (a: T, b: T) => number): T[] {
  return [...(nodes ?? [])]
    .sort(compare)
    .map(node => node.children?.length ? {...node, children: sortTree(node.children, compare)} : node);
}

/** Which kinds of rows the table hides; Total (the root) always shows. */
export interface HiddenRowKinds {
  categories: boolean;
  securities: boolean;
}

/**
 * Hides category and/or security rows below the roots. A hidden category's rows move up to its parent, so with
 * categories hidden the securities sit directly under Total. Returns node copies; the source is never mutated.
 */
export function hideRowKinds<T extends TreeNode<T>>(roots: T[], hidden: HiddenRowKinds, isSecurity: (node: T) => boolean): T[] {
  if (!hidden.categories && !hidden.securities) {
    return roots;
  }
  const below = (nodes: T[]): T[] => {
    const result: T[] = [];
    for (const node of nodes ?? []) {
      if (isSecurity(node)) {
        if (!hidden.securities) {
          result.push(node);
        }
        continue;
      }
      const children = below(node.children ?? []);
      if (hidden.categories) {
        result.push(...children);
      } else {
        result.push({...node, children});
      }
    }
    return result;
  };
  return (roots ?? []).map(root => ({...root, children: below(root.children ?? [])}));
}

/** Whether the rows below the roots include any category rows and any security rows. */
export function rowKindsPresent<T extends TreeNode<T>>(roots: T[], isSecurity: (node: T) => boolean): HiddenRowKinds {
  const present = {categories: false, securities: false};
  const visit = (nodes: T[]) => (nodes ?? []).forEach(node => {
    present[isSecurity(node) ? 'securities' : 'categories'] = true;
    visit(node.children ?? []);
  });
  (roots ?? []).forEach(root => visit(root.children ?? []));
  return present;
}

/** Counts every node in a tree. */
export function countTree<T extends TreeNode<T>>(nodes: T[]): number {
  return (nodes ?? []).reduce((sum, n) => sum + 1 + countTree(n.children ?? []), 0);
}

/**
 * Compares two sort values for a table column. Strings compare
 * case-insensitively and numbers numerically. Missing values (null, undefined,
 * NaN) always go last, whichever direction is chosen.
 */
export function compareValues(a: unknown, b: unknown, direction: 'asc' | 'desc'): number {
  const aMissing = a == null || (typeof a === 'number' && isNaN(a));
  const bMissing = b == null || (typeof b === 'number' && isNaN(b));
  if (aMissing || bMissing) {
    return aMissing === bMissing ? 0 : aMissing ? 1 : -1;
  }
  const result = typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), undefined, {sensitivity: 'base', numeric: true});
  return direction === 'asc' ? result : -result;
}

/**
 * The rows a flat tree table shows for a nested tree: the tree flattened, with the rows `expand` accepts expanded and
 * the descendants of the others left out. The table gets this plain array, not a MatTreeFlatDataSource: that data
 * source renders the table again on every expansion change, so expanding thousands of rows one by one after
 * setting its data rendered the table thousands of times (seconds for a 10-year security-level History).
 */
export function showFlatTree<T, F>(tree: T[], flattener: MatTreeFlattener<T, F>, control: FlatTreeControl<F>,
                                   expand: (node: F) => boolean): F[] {
  const flat = flattener.flattenNodes(tree ?? []);
  control.dataNodes = flat;
  control.expansionModel.setSelection(...flat.filter(node => control.isExpandable(node) && expand(node)));
  return flattener.expandFlattenedNodes(flat, control);
}

/** The rows a flat tree table shows after a row was expanded or collapsed in `control` */
export function visibleFlatRows<T, F>(flattener: MatTreeFlattener<T, F>, control: FlatTreeControl<F>): F[] {
  return flattener.expandFlattenedNodes(control.dataNodes ?? [], control);
}
