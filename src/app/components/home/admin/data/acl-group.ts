/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

/** An ACL group and the actions its staff users may do (ACLGroupVO) */
export interface AclGroup {
  /** 0 = new */
  aclGroupId: number;
  name: string;
  description: string | null;
  /** An inactive group isn't offered for staff users; its members keep their access */
  active: boolean;
  /** Built in (All Rights): every action, never changed or deleted */
  systemRecord: boolean;
  memberCount: number;
  /** Not in the list, only when one group is read */
  actionIds: number[] | null;
}

export function newAclGroup(): AclGroup {
  return {aclGroupId: 0, name: '', description: '', active: true, systemRecord: false, memberCount: 0, actionIds: []};
}

/** One action of a menu item: the item itself (parentActionId -1, menuAccess) or something done on it */
export interface ActionNode {
  actionId: number;
  parentActionId: number;
  name: string;
  alias: string;
  description: string | null;
  menuAccess: boolean;
}

export interface ActionModule {
  moduleId: number;
  name: string;
  actions: ActionNode[];
}

/** A top menu (or a submenu: parentName is its menu) and its items */
export interface ActionModuleGroup {
  moduleGroupId: number;
  name: string;
  parentName: string | null;
  modules: ActionModule[];
}

export const NAME_MAX = 40;
export const DESCRIPTION_MAX = 255;
