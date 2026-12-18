/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ActionModuleGroup, ActionNode} from './acl-group';
import {groupLabel, PermissionTree} from './permission-tree';

const action = (actionId: number, parentActionId: number, name: string): ActionNode =>
  ({actionId, parentActionId, name, alias: name.toUpperCase(), description: null, menuAccess: parentActionId === -1});

/** Users & Access (3) with Create (4) and View groups (34) > Edit groups (35); Dashboard (19) > Run (20) in a submenu */
export const ACTION_TREE: ActionModuleGroup[] = [
  {moduleGroupId: 1, name: 'Admin', parentName: null, modules: [
    {moduleId: 1, name: 'Users & Access', actions: [action(3, -1, 'Users'), action(4, 3, 'Create'), action(35, 34, 'Edit groups'), action(34, 3, 'View groups')]}
  ]},
  {moduleGroupId: 5, name: 'Setup', parentName: 'PMA', modules: [
    {moduleId: 9, name: 'Dashboard', actions: [action(19, -1, 'Dashboard'), action(20, 19, 'Run')]}
  ]}
];

describe('PermissionTree', () => {
  const tree = new PermissionTree(ACTION_TREE);
  const ids = (set: Set<number>) => [...set].sort((a, b) => a - b);

  it('places each action after its parent, indented by depth', () => {
    expect(tree.placed(ACTION_TREE[0].modules[0]).map(p => `${p.action.actionId}:${p.depth}`)).toEqual(['3:0', '4:1', '34:1', '35:2']);
  });

  it('returns the same rows for a menu item every time', () => {
    const module = ACTION_TREE[0].modules[0];
    expect(tree.placed(module)).toBe(tree.placed(module));
  });

  it('ticking an action ticks the ones above it', () => {
    expect(ids(tree.toggle(new Set(), 35, true))).toEqual([3, 34, 35]);
  });

  it('clearing an action clears everything under it and nothing else', () => {
    expect(ids(tree.toggle(new Set([3, 4, 34, 35, 19]), 34, false))).toEqual([3, 4, 19]);
    expect(ids(tree.toggle(new Set([3, 4, 34, 35, 19]), 3, false))).toEqual([19]);
  });

  it('never changes the selection it is given', () => {
    const selected = new Set([19]);
    tree.toggle(selected, 20, true);
    expect(ids(selected)).toEqual([19]);
  });

  it('ticks or clears a whole menu', () => {
    const all = tree.setAll(new Set([19]), ACTION_TREE[0].modules, true);
    expect(ids(all)).toEqual([3, 4, 19, 34, 35]);
    expect(tree.count(all, ACTION_TREE[0].modules)).toBe(4);
    expect(ids(tree.setAll(all, ACTION_TREE[0].modules, false))).toEqual([19]);
  });

  it('names a submenu after its menu', () => {
    expect(groupLabel(ACTION_TREE[1])).toBe('PMA › Setup');
    expect(groupLabel(ACTION_TREE[0])).toBe('Admin');
    expect(tree.allIds.length).toBe(6);
  });

  it('makes a section per menu with a row per screen, a sub-menu inside its menu', () => {
    const pma: ActionModuleGroup = {moduleGroupId: 4, name: 'PMA', parentName: null, modules: [
      {moduleId: 8, name: 'History', actions: [action(17, -1, 'History'), action(18, 17, 'Run')]}]};
    const nested = new PermissionTree([ACTION_TREE[1], ACTION_TREE[0], pma]);
    expect(nested.sections.map(s => s.group.name)).toEqual(['Admin', 'PMA']);
    expect(nested.sections[1].children.map(s => s.group.name)).toEqual(['Setup']);
    expect(nested.sections[1].modules.map(m => m.moduleId)).toEqual([8, 9]);
    expect(nested.allSections.map(s => s.group.moduleGroupId)).toEqual([1, 4, 5]);
    const users = nested.sections[0].rows[0];
    expect(users.screen!.actionId).toBe(3);
    expect(users.actions.map(a => `${a.action.actionId}:${a.needs?.actionId ?? '-'}`)).toEqual(['4:-', '34:-', '35:34']);
  });

  it('keeps a sub-menu whose menu has no actions as a section of its own', () => {
    expect(tree.sections.map(s => s.group.name)).toEqual(['Admin', 'Setup']);
  });
});
