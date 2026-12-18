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
import {AclGroup, ActionNode, DESCRIPTION_MAX, NAME_MAX, newAclGroup} from '../../data/acl-group';
import {groupLabel, PermissionRow, PermissionSection, PermissionTree, RowAction} from '../../data/permission-tree';
import {AclGroupService} from '../../services/acl-group.service';
import {AccessService, Actions} from '../../../../../services/access.service';

/** A section as shown: the rows and sub-menus left by the search and "Granted only" */
export interface ShownSection {
  section: PermissionSection;
  rows: PermissionRow[];
  children: ShownSection[];
}

/**
 * One ACL group: its name, description, whether it is offered for staff users, and the actions its users may do: one
 * folding section per menu (sub-menus inside), a row per screen with its actions beside it, a search and "Granted
 * only". Ticking an action ticks the menu item it is done on; clearing a menu item clears its actions. The built-in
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

  group: AclGroup | null = null;
  tree: PermissionTree | null = null;
  selected = new Set<number>();
  nameError: string | null = null;
  loadError: string | null = null;
  saveError: string | null = null;
  saving = false;
  saved = false;
  deleting = false;
  /** The search box and the "Granted only" switch */
  search = '';
  grantedOnly = false;
  /** The sections as shown, rebuilt only when the search, "Granted only" or the group changes: never on a tick, so a
   * row doesn't vanish under the mouse and the checkboxes stay the same elements */
  shown: ShownSection[] = [];
  readonly permissionHint = 'Ticking an action also ticks the screen it is done on, and an action it depends on. '
    + 'Clearing a screen clears its actions. Changes apply to the group\'s staff users on their next click.';
  private readonly expanded = new Set<number>();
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

  /** all, some or none of a section's actions, sub-menus included */
  sectionState(section: PermissionSection): 'all' | 'some' | 'none' {
    const on = this.sectionOn(section);
    return on === 0 ? 'none' : on === this.sectionAll(section) ? 'all' : 'some';
  }

  sectionOn(section: PermissionSection): number {
    return this.locked ? this.sectionAll(section) : this.tree?.count(this.selected, section.modules) ?? 0;
  }

  sectionAll(section: PermissionSection): number {
    return section.modules.reduce((n, m) => n + m.actions.length, 0);
  }

  /** Ticks every action of a section, or clears them when all are ticked */
  toggleSection(section: PermissionSection): void {
    if (this.tree && !this.readOnly) {
      this.selected = this.tree.setAll(this.selected, section.modules, this.sectionState(section) !== 'all');
      this.changed();
    }
  }

  /** A search opens every section it finds something in */
  isExpanded(section: PermissionSection): boolean {
    return !!this.search.trim() || this.expanded.has(section.group.moduleGroupId);
  }

  toggleExpanded(section: PermissionSection): void {
    const id = section.group.moduleGroupId;
    this.expanded.has(id) ? this.expanded.delete(id) : this.expanded.add(id);
  }

  expandAll(on: boolean): void {
    this.expanded.clear();
    if (on) {
      this.tree?.allSections.forEach(s => this.expanded.add(s.group.moduleGroupId));
    }
  }

  /** The section's title: a sub-menu inside its menu needs only its own name */
  sectionLabel(section: PermissionSection, nested: boolean): string {
    return nested ? section.group.name : groupLabel(section.group);
  }

  actionTitle(rowAction: RowAction): string {
    const needs = rowAction.needs ? `Needs ${rowAction.needs.name}, which is ticked with it.` : '';
    return [rowAction.action.description, needs].filter(t => !!t).join(' ');
  }

  /** Rebuilds what the list shows from the search and "Granted only" */
  filter(): void {
    const text = this.search.trim().toLowerCase();
    const granted = (row: PermissionRow) => this.locked || [row.screen, ...row.actions.map(a => a.action)]
      .some(a => !!a && this.selected.has(a.actionId));
    const show = (section: PermissionSection): ShownSection | null => {
      const sectionMatches = !text || section.group.name.toLowerCase().includes(text);
      const rows = section.rows.filter(r => (sectionMatches || r.searchText.includes(text)) && (!this.grantedOnly || granted(r)));
      const children = section.children.map(show).filter((c): c is ShownSection => !!c);
      return rows.length || children.length ? {section, rows, children} : null;
    };
    this.shown = (this.tree?.sections ?? []).map(show).filter((s): s is ShownSection => !!s);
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

  trackSection(index: number, shown: ShownSection): number {
    return shown.section.group.moduleGroupId;
  }

  /** Keeps each row and checkbox element across change detection, so a mouse click lands on the element it started on */
  trackRow(index: number, row: PermissionRow): number {
    return row.module.moduleId;
  }

  trackRowAction(index: number, rowAction: RowAction): number {
    return rowAction.action.actionId;
  }

  private checkName(): string | null {
    return this.group?.name?.trim() ? null : 'The name is required.';
  }

  private use(group: AclGroup): void {
    const first = !this.group;
    group.description = group.description ?? '';
    this.group = group;
    this.selected = new Set(group.actionIds ?? []);
    if (first) {
      this.openSections();
    }
    this.filter();
    this.nameError = null;
    this.saveError = null;
    this.savedState = this.state();
  }

  /** A new group opens every section; a saved one the sections it has something in */
  private openSections(): void {
    for (const section of this.tree?.allSections ?? []) {
      if (this.isNew || this.sectionOn(section) > 0) {
        this.expanded.add(section.group.moduleGroupId);
      }
    }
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
