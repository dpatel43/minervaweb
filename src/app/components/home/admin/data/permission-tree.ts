/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ActionModule, ActionModuleGroup, ActionNode} from './acl-group';

/** An action placed in the tree: its depth under the menu item, for the indent */
export interface PlacedAction {
  action: ActionNode;
  depth: number;
}

/** An action on a screen's row; `needs` is the action it depends on, other than opening the screen */
export interface RowAction {
  action: ActionNode;
  needs: ActionNode | null;
}

/** One screen (menu item): the action that opens it and what can be done on it */
export interface PermissionRow {
  module: ActionModule;
  screen: ActionNode | null;
  actions: RowAction[];
  /** Lower-cased names, for the search */
  searchText: string;
}

/** A menu group: its screens, then its sub-menus */
export interface PermissionSection {
  group: ActionModuleGroup;
  rows: PermissionRow[];
  children: PermissionSection[];
  /** Its own menu items and those of its sub-menus, for the counts and "tick all" */
  modules: ActionModule[];
}

/**
 * The action tree of the ACL group editor. Like the server, it never lets a group have an action without the ones
 * above it: ticking an action ticks its parents, and clearing one clears everything under it.
 */
export class PermissionTree {
  private readonly byId = new Map<number, ActionNode>();
  private readonly children = new Map<number, number[]>();
  /** placed() per menu item, built once: the template calls it on every change detection, and new rows there would
   * replace the checkboxes between a mousedown and its mouseup, so the browser never fires the click */
  private readonly placedRows = new Map<ActionModule, PlacedAction[]>();
  /** The menu groups as the editor lists them, sub-menus inside their menu; built once, like placed() */
  readonly sections: PermissionSection[];

  constructor(readonly groups: ActionModuleGroup[]) {
    for (const action of actionsOf(groups.reduce((all, g) => all.concat(g.modules), [] as ActionModule[]))) {
      this.byId.set(action.actionId, action);
    }
    for (const action of this.byId.values()) {
      if (this.byId.has(action.parentActionId)) {
        const list = this.children.get(action.parentActionId) ?? [];
        list.push(action.actionId);
        this.children.set(action.parentActionId, list);
      }
    }
    this.sections = this.buildSections();
  }

  /** Every section, sub-menus included, outer ones first */
  get allSections(): PermissionSection[] {
    const out: PermissionSection[] = [];
    const visit = (section: PermissionSection) => {
      out.push(section);
      section.children.forEach(visit);
    };
    this.sections.forEach(visit);
    return out;
  }

  /** A sub-menu goes inside the menu its parentName names; one whose menu isn't listed stands on its own */
  private buildSections(): PermissionSection[] {
    const byName = new Map(this.groups.map(g => [g.name, g]));
    const section = (group: ActionModuleGroup): PermissionSection => {
      const children = this.groups.filter(g => g !== group && g.parentName === group.name).map(section);
      return {
        group,
        rows: group.modules.map(m => this.row(m)),
        children,
        modules: children.reduce((all, c) => all.concat(c.modules), [...group.modules])
      };
    };
    return this.groups.filter(g => !g.parentName || !byName.has(g.parentName)).map(section);
  }

  private row(module: ActionModule): PermissionRow {
    const placed = this.placed(module);
    const screen = placed.find(p => p.depth === 0)?.action ?? null;
    const actions = placed.filter(p => p.action !== screen).map(p => ({
      action: p.action,
      needs: p.action.parentActionId !== screen?.actionId ? this.byId.get(p.action.parentActionId) ?? null : null
    }));
    const searchText = [module.name, ...actions.map(a => a.action.name)].join('\n').toLowerCase();
    return {module, screen, actions, searchText};
  }

  get allIds(): number[] {
    return [...this.byId.keys()];
  }

  /** A menu item's actions, each after its parent */
  placed(module: ActionModule): PlacedAction[] {
    let rows = this.placedRows.get(module);
    if (!rows) {
      rows = this.place(module);
      this.placedRows.set(module, rows);
    }
    return rows;
  }

  private place(module: ActionModule): PlacedAction[] {
    const inModule = new Set(module.actions.map(a => a.actionId));
    const out: PlacedAction[] = [];
    const visit = (action: ActionNode, depth: number) => {
      out.push({action, depth});
      for (const id of this.children.get(action.actionId) ?? []) {
        if (inModule.has(id)) {
          visit(this.byId.get(id)!, depth + 1);
        }
      }
    };
    module.actions.filter(a => !inModule.has(a.parentActionId)).forEach(a => visit(a, 0));
    return out;
  }

  /** The selection after ticking or clearing one action */
  toggle(selected: Set<number>, actionId: number, on: boolean): Set<number> {
    const next = new Set(selected);
    if (on) {
      for (let id: number | undefined = actionId; id !== undefined && this.byId.has(id); id = this.byId.get(id)?.parentActionId) {
        next.add(id);
      }
    } else {
      this.descendants(actionId).forEach(id => next.delete(id));
    }
    return next;
  }

  /** Ticks or clears every action of some menu items */
  setAll(selected: Set<number>, modules: ActionModule[], on: boolean): Set<number> {
    const next = new Set(selected);
    for (const action of actionsOf(modules)) {
      if (on) {
        this.toggle(next, action.actionId, true).forEach(id => next.add(id));
      } else {
        next.delete(action.actionId);
      }
    }
    return next;
  }

  count(selected: Set<number>, modules: ActionModule[]): number {
    return actionsOf(modules).filter(a => selected.has(a.actionId)).length;
  }

  /** The action and everything under it */
  private descendants(actionId: number): number[] {
    const out = [actionId];
    for (let i = 0; i < out.length; i++) {
      out.push(...(this.children.get(out[i]) ?? []));
    }
    return out;
  }
}

function actionsOf(modules: ActionModule[]): ActionNode[] {
  return modules.reduce((all, m) => all.concat(m.actions), [] as ActionNode[]);
}

/** "PMA › Setup" for a submenu */
export function groupLabel(group: ActionModuleGroup): string {
  return group.parentName ? `${group.parentName} › ${group.name}` : group.name;
}
