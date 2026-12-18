/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {forkJoin, of} from 'rxjs';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {AclGroup, ActionModule, ActionModuleGroup, ActionNode, DESCRIPTION_MAX, NAME_MAX, newAclGroup} from '../../data/acl-group';
import {groupLabel, PermissionTree, PlacedAction} from '../../data/permission-tree';
import {AclGroupService} from '../../services/acl-group.service';
import {AccessService, Actions} from '../../../../../services/access.service';

/**
 * One ACL group: its name, description, whether it is offered for staff users, and the actions its users may do, by
 * menu. Ticking an action ticks the menu item it is done on; clearing a menu item clears its actions. The built-in
 * All Rights group shows every action and can't be changed. A group is deleted only when it has no staff users.
 */
@Component({
  selector: 'app-acl-group-editor',
  templateUrl: './acl-group-editor.component.html',
  styleUrls: ['./acl-group-editor.component.css'],
  standalone: false
})
export class AclGroupEditorComponent implements OnInit {
  @Input() aclGroupId = 0;
  @Output() back = new EventEmitter<void>();

  readonly nameMax = NAME_MAX;
  readonly descriptionMax = DESCRIPTION_MAX;
  readonly groupLabel = groupLabel;

  group: AclGroup | null = null;
  tree: PermissionTree | null = null;
  selected = new Set<number>();
  nameError: string | null = null;
  loadError: string | null = null;
  saveError: string | null = null;
  saving = false;
  saved = false;
  deleting = false;
  private savedState = '';

  constructor(private aclGroupService: AclGroupService, private access: AccessService) {
  }

  /** May change groups; else the group shows read-only */
  get canEdit(): boolean {
    return this.access.can(Actions.EDIT_ACL_GROUP);
  }

  /** Nothing can be changed: the built-in group, or a user who may only look */
  get readOnly(): boolean {
    return this.locked || !this.canEdit;
  }

  ngOnInit(): void {
    forkJoin([this.aclGroupService.actions(), this.aclGroupId ? this.aclGroupService.group(this.aclGroupId) : of(newAclGroup())]).subscribe({
      next: ([actions, group]) => {
        this.tree = new PermissionTree(actions);
        this.use(group);
      },
      error: error => this.loadError = apiErrorMessage(error)
    });
  }

  get isNew(): boolean {
    return !this.group?.aclGroupId;
  }

  /** The built-in group: every action, nothing to change */
  get locked(): boolean {
    return !!this.group?.systemRecord;
  }

  get title(): string {
    return this.isNew ? 'New ACL group' : this.group?.name ?? '';
  }

  get dirty(): boolean {
    return !!this.group && this.state() !== this.savedState;
  }

  get selectedCount(): number {
    return this.locked ? this.tree?.allIds.length ?? 0 : this.selected.size;
  }

  isOn(action: ActionNode): boolean {
    return this.locked || this.selected.has(action.actionId);
  }

  toggle(action: ActionNode, on: boolean): void {
    if (this.tree && !this.readOnly) {
      this.selected = this.tree.toggle(this.selected, action.actionId, on);
      this.changed();
    }
  }

  /** Ticks every action of a menu, or clears them when all are ticked */
  toggleMenu(menu: ActionModuleGroup): void {
    if (this.tree && !this.readOnly) {
      this.selected = this.tree.setAll(this.selected, menu.modules, !this.allOn(menu));
      this.changed();
    }
  }

  allOn(menu: ActionModuleGroup): boolean {
    return this.countOn(menu) === this.countAll(menu);
  }

  countOn(menu: ActionModuleGroup): number {
    return this.locked ? this.countAll(menu) : this.tree?.count(this.selected, menu.modules) ?? 0;
  }

  countAll(menu: ActionModuleGroup): number {
    return menu.modules.reduce((n, m) => n + m.actions.length, 0);
  }

  changed(): void {
    this.saved = false;
    if (this.nameError) {
      this.nameError = this.checkName();
    }
  }

  save(): void {
    if (!this.group || this.readOnly) {
      return;
    }
    this.nameError = this.checkName();
    if (this.nameError) {
      return;
    }
    this.saving = true;
    this.saveError = null;
    const group = {...this.group, name: this.group.name.trim(), description: this.group.description?.trim() || null, actionIds: [...this.selected]};
    this.aclGroupService.save(group).pipe(finalize(() => this.saving = false)).subscribe({
      next: savedGroup => {
        this.use(savedGroup);
        this.saved = true;
      },
      error: error => this.saveError = apiErrorMessage(error)
    });
  }

  discard(): void {
    if (this.savedState) {
      const {group, actionIds} = JSON.parse(this.savedState);
      this.use({...group, actionIds});
    }
  }

  remove(): void {
    if (!this.group?.aclGroupId || !confirm(`Delete the ACL group ${this.group.name}?`)) {
      return;
    }
    this.deleting = true;
    this.saveError = null;
    this.aclGroupService.delete(this.group.aclGroupId).pipe(finalize(() => this.deleting = false)).subscribe({
      next: () => this.back.emit(),
      error: error => this.saveError = apiErrorMessage(error)
    });
  }

  goBack(): void {
    if (this.dirty && !confirm('Leave without saving your changes?')) {
      return;
    }
    this.back.emit();
  }

  trackMenu(index: number, menu: ActionModuleGroup): number {
    return menu.moduleGroupId;
  }

  trackModule(index: number, module: ActionModule): number {
    return module.moduleId;
  }

  /** Keeps each checkbox element across change detection, so a mouse click lands on the element it started on */
  trackAction(index: number, placed: PlacedAction): number {
    return placed.action.actionId;
  }

  private checkName(): string | null {
    return this.group?.name?.trim() ? null : 'The name is required.';
  }

  private use(group: AclGroup): void {
    group.description = group.description ?? '';
    this.group = group;
    this.selected = new Set(group.actionIds ?? []);
    this.nameError = null;
    this.saveError = null;
    this.savedState = this.state();
  }

  /** What Save would change: the fields and the ticked actions, in any order */
  private state(): string {
    if (!this.group) {
      return '';
    }
    const {actionIds, memberCount, ...group} = this.group;
    return JSON.stringify({group, actionIds: [...this.selected].sort((a, b) => a - b)});
  }
}
