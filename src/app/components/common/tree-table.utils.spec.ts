/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {hideRowKinds, rowKindsPresent} from './tree-table.utils';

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
