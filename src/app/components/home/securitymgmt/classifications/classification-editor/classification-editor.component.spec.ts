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
import {ClassificationCode, ClassificationScheme} from '../../data/classification';
import {ClassificationService} from '../../services/classification.service';
import {ClassificationEditorComponent} from './classification-editor.component';

const SCHEME: ClassificationScheme = {
  schemeId: 10, alias: 'SIC', name: 'SIC', description: null, source: null, active: true, system: false, version: 2,
  mappedSecurityCount: 0,
  levels: [
    {levelId: 501, alias: 'SIC_DIV', name: 'Division', levelNo: 1, codeCount: 2, profileCount: 0, inUse: true},
    {levelId: 502, alias: 'SIC_GRP', name: 'Major Group', levelNo: 2, codeCount: 1, profileCount: 0, inUse: true}
  ]
};

const code = (codeId: number, levelNo: number, value: string, changes: Partial<ClassificationCode> = {}): ClassificationCode =>
  ({codeId, levelId: 500 + levelNo, levelNo, levelName: '', code: value, name: value, parentId: null, sortOrder: 0, active: true,
    childCount: 0, ancestors: [], ...changes});

describe('ClassificationEditorComponent', () => {
  let fixture: ComponentFixture<ClassificationEditorComponent>;
  let component: ClassificationEditorComponent;
  let service: ClassificationService;
  let canEdit: boolean;

  function create(scheme: ClassificationScheme = SCHEME): void {
    spyOn(service, 'findScheme').and.returnValue(of(scheme));
    fixture = TestBed.createComponent(ClassificationEditorComponent);
    component = fixture.componentInstance;
    component.schemeId = scheme.schemeId;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ClassificationEditorComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    service = TestBed.inject(ClassificationService);
    canEdit = true;
    spyOn(TestBed.inject(AccessService), 'can').and.callFake(() => canEdit);
    spyOn(service, 'children').and.callFake((_, parentId) => of(parentId == null
      ? [code(1, 1, 'A', {childCount: 1}), code(2, 1, 'D')]
      : [code(3, 2, '01', {parentId: 1, ancestors: [{codeId: 1, code: 'A', name: 'A'}]})]));
  });

  it('reads the top codes and opens a code\'s children on demand', () => {
    create();
    expect(component.rows.map(r => r.code.code)).toEqual(['A', 'D']);
    component.toggle(component.rows[0]);
    expect(component.rows.map(r => r.code.code)).toEqual(['A', '01', 'D']);
    expect(component.rows[1].depth).toBe(1);
    component.toggle(component.rows[0]);
    expect(component.rows.map(r => r.code.code)).toEqual(['A', 'D']);
    expect(service.children).toHaveBeenCalledTimes(2);
  });

  it('keeps levels in place once one is in use', () => {
    create();
    expect(component.levelsLocked).toBeTrue();
    expect(component.levelUse(SCHEME.levels[0])).toBe('2 codes');
  });

  it('shows GICS and every scheme read-only for a group that may not edit them', () => {
    create({...SCHEME, system: true});
    expect(component.readOnly).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain("it can't be changed here");
  });

  it('is read-only without the edit action', () => {
    canEdit = false;
    create();
    expect(component.readOnly).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('view only');
  });

  it('adds a code under its parent on the level below', () => {
    create();
    const parent = component.rows[0].code;
    component.newChildCode(parent);
    expect(component.edit?.levelId).toBe(502);
    expect(component.edit?.parent?.codeId).toBe(1);
    const save = spyOn(service, 'saveCode').and.returnValue(of(code(9, 2, '02', {parentId: 1, ancestors: [{codeId: 1, code: 'A', name: 'A'}]})));
    component.edit!.code = ' 02 ';
    component.edit!.name = 'Livestock';
    component.saveCode();
    expect(save).toHaveBeenCalledWith(10, null, jasmine.objectContaining({levelId: 502, code: '02', name: 'Livestock', parentId: 1}));
    expect(component.edit?.codeId).toBe(9);
  });

  it('asks for the parent of a code below the top level', () => {
    create();
    component.newTopCode();
    component.edit!.levelId = 502;
    component.edit!.code = '05';
    component.edit!.name = 'X';
    component.saveCode();
    expect(component.codeSaveError).toBe('Pick the code of Division it sits under.');
  });

  it('opens a code with its parent from the ancestors', () => {
    create();
    component.openCode(code(3, 2, '01', {parentId: 1, ancestors: [{codeId: 1, code: 'A', name: 'Agriculture'}]}));
    expect(component.edit?.parent?.code).toBe('A');
    expect(component.edit?.parent?.name).toBe('Agriculture');
  });

  it('offers to load a newer version when its save is refused as stale', () => {
    create();
    spyOn(service, 'saveScheme').and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {message: 'changed by someone else'}})));
    component.form.name = 'SIC 1987';
    component.changed();
    component.save();
    expect(component.staleVersion).toBeTrue();
    expect(component.saveError).toContain('changed by someone else');
  });
});
