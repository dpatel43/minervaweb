/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {FlatTreeControl} from '@angular/cdk/tree';
import {MatTreeFlattener} from '@angular/material/tree';
import {hideRowKinds, rowKindsPresent, showFlatTree, visibleFlatRows} from './tree-table.utils';

interface Node {
  name: string;
  security?: boolean;
  children?: Node[];
}

describe('hideRowKinds', () => {
  const isSecurity = (n: Node) => !!n.security;
  const tree = (): Node[] => [{
    name: 'Total', children: [
      {name: 'IT', children: [{name: 'Hardware', children: [{name: 'Apple', security: true}]}, {name: 'Microsoft', security: true}]},
      {name: 'Energy', children: [{name: 'Exxon', security: true}]}
    ]
  }];
  const names = (nodes: Node[]): string[] => nodes.flatMap(n => [n.name, ...names(n.children ?? []).map(c => '  ' + c)]);

  it('returns the tree as is when nothing is hidden', () => {
    const source = tree();
    expect(hideRowKinds(source, {categories: false, securities: false}, isSecurity)).toBe(source);
  });

  it('moves the securities under Total when categories are hidden', () => {
    expect(names(hideRowKinds(tree(), {categories: true, securities: false}, isSecurity)))
      .toEqual(['Total', '  Apple', '  Microsoft', '  Exxon']);
  });

  it('keeps the categories when securities are hidden', () => {
    expect(names(hideRowKinds(tree(), {categories: false, securities: true}, isSecurity)))
      .toEqual(['Total', '  IT', '    Hardware', '  Energy']);
  });

  it('leaves only Total when both are hidden, without changing the source', () => {
    const source = tree();
    expect(names(hideRowKinds(source, {categories: true, securities: true}, isSecurity))).toEqual(['Total']);
    expect(names(source).length).toBe(7);
  });

  it('reports which row kinds the tree has below the roots', () => {
    expect(rowKindsPresent(tree(), isSecurity)).toEqual({categories: true, securities: true});
    expect(rowKindsPresent([{name: 'Total', children: [{name: 'Apple', security: true}]}], isSecurity))
      .toEqual({categories: false, securities: true});
    expect(rowKindsPresent([{name: 'Total'}], isSecurity)).toEqual({categories: false, securities: false});
  });
});

describe('showFlatTree', () => {
  interface Nested { name: string; children?: Nested[] }
  interface Flat { name: string; level: number; expandable: boolean }
  const control = new FlatTreeControl<Flat>(n => n.level, n => n.expandable);
  const flattener = new MatTreeFlattener<Nested, Flat>(
    (n, level) => ({name: n.name, level, expandable: !!n.children?.length}), n => n.level, n => n.expandable, n => n.children);
  const tree: Nested[] = [{name: 'Total', children: [{name: 'Equities', children: [{name: 'Apple'}]}, {name: 'Cash', children: [{name: 'USD'}]}]}];
  const names = (rows: Flat[]) => rows.map(r => r.name);

  it('expands the rows it is told to and leaves out the children of the others', () => {
    expect(names(showFlatTree(tree, flattener, control, () => true))).toEqual(['Total', 'Equities', 'Apple', 'Cash', 'USD']);
    expect(names(showFlatTree(tree, flattener, control, n => n.name !== 'Equities'))).toEqual(['Total', 'Equities', 'Cash', 'USD']);
    expect(names(showFlatTree(tree, flattener, control, n => n.name !== 'Total'))).toEqual(['Total']);
    expect(showFlatTree([], flattener, control, () => true)).toEqual([]);
  });

  it('changes the expanded rows in one step, so a table listening to them renders once', () => {
    let changes = 0;
    const subscription = control.expansionModel.changed.subscribe(() => changes++);
    showFlatTree(tree, flattener, control, () => true);
    subscription.unsubscribe();
    expect(changes).toBe(1);
  });

  it('gives the rows to show after a row is toggled', () => {
    showFlatTree(tree, flattener, control, () => true);
    control.toggle(control.dataNodes.find(n => n.name === 'Cash')!);
    expect(names(visibleFlatRows(flattener, control))).toEqual(['Total', 'Equities', 'Apple', 'Cash']);
  });
});
