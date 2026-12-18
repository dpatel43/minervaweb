/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {NO_ERRORS_SCHEMA} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {AccessService} from '../../../../../services/access.service';
import {AclGroup} from '../../data/acl-group';
import {ACTION_TREE} from '../../data/permission-tree.spec';
import {AclGroupService} from '../../services/acl-group.service';
import {AclGroupEditorComponent} from './acl-group-editor.component';

const OPS = (): AclGroup => ({aclGroupId: 1004, name: 'Operations', description: null, active: true, systemRecord: false, memberCount: 2,
  actionIds: [19, 20]});

describe('AclGroupEditorComponent', () => {
  let fixture: ComponentFixture<AclGroupEditorComponent>;
  let component: AclGroupEditorComponent;
  let service: AclGroupService;
  let canEdit: boolean;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AclGroupEditorComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    service = TestBed.inject(AclGroupService);
    canEdit = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canEdit);
    spyOn(service, 'actions').and.returnValue(of(ACTION_TREE));
  });

  const open = (group: AclGroup | null) => {
    if (group) {
      spyOn(service, 'group').and.returnValue(of(group));
    }
    fixture = TestBed.createComponent(AclGroupEditorComponent);
    component = fixture.componentInstance;
    component.aclGroupId = group?.aclGroupId ?? 0;
    fixture.detectChanges();
  };
  const box = (actionId: number) => fixture.nativeElement.querySelector('#agAction' + actionId) as HTMLInputElement;
  const sectionBox = (groupId: number) => fixture.nativeElement.querySelector('#agSection' + groupId) as HTMLInputElement;
  const expandAll = () => {
    component.expandAll(true);
    fixture.detectChanges();
  };
  const rowNames = () => Array.from(fixture.nativeElement.querySelectorAll('.permission-row .screen label') as NodeListOf<Element>).map(l => l.textContent!.trim());

  it('ticks the menu item with an action and saves the ticked actions', () => {
    open(OPS());
    expandAll();
    box(35).click();
    fixture.detectChanges();
    expect(box(3).checked).toBeTrue();
    expect(box(34).checked).toBeTrue();
    expect(component.dirty).toBeTrue();
    const save = spyOn(service, 'save').and.callFake(g => of({...g, memberCount: 2}));
    component.save();
    expect([...save.calls.mostRecent().args[0].actionIds!].sort((a, b) => a - b)).toEqual([3, 19, 20, 34, 35]);
    expect(component.saved).toBeTrue();
    expect(component.dirty).toBeFalse();
  });

  it('keeps each checkbox across change detection, so a mouse click is not lost', () => {
    // A mouse click is only fired when mousedown and mouseup hit the same element; the rows were rebuilt in between
    open(OPS());
    expandAll();
    const before = box(4);
    fixture.detectChanges();
    expect(box(4)).toBe(before);
    before.click();
    fixture.detectChanges();
    expect(box(4)).toBe(before);
    expect(box(4).checked).toBeTrue();
    expect(box(3).checked).toBeTrue();
  });

  it('needs a name, and shows the server\'s refusal', () => {
    open(null);
    const save = spyOn(service, 'save').and.returnValue(throwError(() =>
      new HttpErrorResponse({status: 409, error: {message: 'An ACL group named Operations already exists.'}})));
    component.save();
    expect(component.nameError).toBe('The name is required.');
    expect(save).not.toHaveBeenCalled();
    component.group!.name = 'Operations';
    component.save();
    expect(component.saveError).toBe('An ACL group named Operations already exists.');
  });

  it('shows the built-in group with every action, read-only', () => {
    open({...OPS(), aclGroupId: -101, name: 'All Rights', systemRecord: true, actionIds: []});
    expect(sectionBox(1).checked).toBeTrue();
    expect(box(4).checked).toBeTrue();
    expect(box(4).disabled).toBeTrue();
    expect(component.selectedCount).toBe(6);
    expect(fixture.nativeElement.textContent).not.toContain('Save');
  });

  it('deletes only a group without staff users', () => {
    open(OPS());
    expect((fixture.nativeElement.querySelector('.btn-outline-danger') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('goes back after a delete', () => {
    open({...OPS(), memberCount: 0});
    spyOn(window, 'confirm').and.returnValue(true);
    spyOn(service, 'delete').and.returnValue(of(undefined));
    const back = spyOn(component.back, 'emit');
    component.remove();
    expect(service.delete).toHaveBeenCalledWith(1004);
    expect(back).toHaveBeenCalled();
  });

  it('is read-only without EDIT_ACL_GROUP', () => {
    canEdit = false;
    open(OPS());
    expandAll();
    expect(box(4).disabled).toBeTrue();
    component.toggle(ACTION_TREE[0].modules[0].actions[1], true);
    expect(component.selected.has(4)).toBeFalse();
  });

  it('opens the sections a saved group has something in, and every section of a new group', () => {
    open(OPS());
    expect(box(19)).toBeTruthy();
    expect(box(3)).toBeNull();
    fixture.destroy();
    open(null);
    expect(box(3)).toBeTruthy();
    expect(box(19)).toBeTruthy();
  });

  it('puts the actions on their screen\'s row, marking one that needs another', () => {
    open(OPS());
    expandAll();
    const row = box(3).closest('.permission-row')!;
    expect(Array.from(row.querySelectorAll('.row-action label')).map(l => l.textContent!.trim())).toEqual(['Create', 'View groups', 'Edit groups']);
    expect(box(35).closest('.row-action')!.classList).toContain('dependent');
    expect(box(4).closest('.row-action')!.classList).not.toContain('dependent');
  });

  it('ticks a whole section, and shows a partly ticked one as such', () => {
    open(OPS());
    expandAll();
    expect(sectionBox(5).checked).toBeTrue();
    expect(sectionBox(1).checked).toBeFalse();
    expect(sectionBox(1).indeterminate).toBeFalse();
    box(4).click();
    fixture.detectChanges();
    expect(sectionBox(1).indeterminate).toBeTrue();
    sectionBox(1).click();
    fixture.detectChanges();
    expect(sectionBox(1).checked).toBeTrue();
    expect([3, 4, 34, 35].every(id => component.selected.has(id))).toBeTrue();
    sectionBox(1).click();
    fixture.detectChanges();
    expect(component.selected.has(3)).toBeFalse();
    expect(component.selected.has(19)).toBeTrue();
  });

  it('finds screens and actions by name, opening their sections', () => {
    open(OPS());
    component.expandAll(false);
    component.search = 'edit gr';
    component.filter();
    fixture.detectChanges();
    expect(rowNames()).toEqual(['Users & Access']);
    component.search = 'nothing like it';
    component.filter();
    fixture.detectChanges();
    expect(rowNames()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('No screen or action matches “nothing like it”.');
  });

  it('shows only what the group has with Granted only, and keeps a row it unticks until the filter runs again', () => {
    open(OPS());
    expandAll();
    component.grantedOnly = true;
    component.filter();
    fixture.detectChanges();
    expect(rowNames()).toEqual(['Dashboard']);
    box(19).click();
    fixture.detectChanges();
    expect(rowNames()).toEqual(['Dashboard']);
    component.filter();
    fixture.detectChanges();
    expect(rowNames()).toEqual([]);
  });
});
