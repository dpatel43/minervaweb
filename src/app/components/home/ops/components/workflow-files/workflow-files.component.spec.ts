/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {WorkflowRun} from '../../data/workflow';
import {wfRun} from '../../data/workflow.spec';
import {WorkflowService} from '../../services/workflow.service';
import {batchOf, fileKind, WorkflowFilesComponent} from './workflow-files.component';

const csv = (name: string) => new File(['A,B\n1,2\n'], name, {type: 'text/csv'});

describe('WorkflowFilesComponent', () => {
  let fixture: ComponentFixture<WorkflowFilesComponent>;
  let component: WorkflowFilesComponent;
  let service: WorkflowService;
  let files: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowFilesComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(WorkflowService);
    files = spyOn(service, 'files').and.returnValue(of({content: [], totalElements: 0, page: 0, size: 50}));
    spyOn(service, 'fileTypes').and.returnValue(of([]));
    fixture = TestBed.createComponent(WorkflowFilesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('tells a file\'s kind and batch by its name', () => {
    expect(fileKind('positions_20261216.csv')).toBe('Positions');
    expect(fileKind('MEMBERSHIPS_x.CSV')).toBe('Fund of funds members');
    expect(fileKind('prices_20261216.csv')).toBeNull();
    expect(fileKind('positions.csv')).toBeNull();
    expect(batchOf('positions_daily_20261216.csv')).toBe('daily_20261216');
  });

  it('takes the batch name from the first file and skips a file chosen twice', () => {
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('positions_d1.csv'), csv('accounts_d1.csv')]}} as unknown as DragEvent);
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('Positions_D1.csv')]}} as unknown as DragEvent);
    expect(component.chosen.map(f => f.name)).toEqual(['positions_d1.csv', 'accounts_d1.csv']);
    expect(component.batchName).toBe('d1');
    expect(component.canUpload).toBeTrue();
  });

  it('won\'t send a file whose kind it can\'t tell', () => {
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('positions_d1.csv'), csv('notes.csv')]}} as unknown as DragEvent);
    expect(component.unknownFiles.length).toBe(1);
    expect(component.canUpload).toBeFalse();
  });

  it('uploads the batch and opens its run', () => {
    const upload = spyOn(service, 'upload').and.returnValue(of(wfRun({status: 'QUEUED'})));
    const opened: (WorkflowRun | number)[] = [];
    component.openRun.subscribe(run => opened.push(run));
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('positions_d1.csv')]}} as unknown as DragEvent);
    component.upload();
    expect(upload.calls.mostRecent().args[0]).toBe('d1');
    expect(upload.calls.mostRecent().args[1].map(f => f.name)).toEqual(['positions_d1.csv']);
    expect(opened.length).toBe(1);
    expect(component.chosen).toEqual([]);
    expect(files).toHaveBeenCalledTimes(2);
  });

  it('keeps the files when the upload is refused', () => {
    spyOn(service, 'upload').and.returnValue(throwError(() => new HttpErrorResponse({status: 400, error: {message: 'Two files hold Positions.'}})));
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('positions_d1.csv')]}} as unknown as DragEvent);
    component.upload();
    expect(component.uploadError).toBe('Two files hold Positions.');
    expect(component.chosen.length).toBe(1);
  });

  it('searches by state and text from the first page', () => {
    component.pageIndex = 2;
    component.state = 'REJECTED';
    component.text = 'e2e';
    component.applyFilters();
    expect(files).toHaveBeenCalledWith('REJECTED', 'e2e', 0, 50);
  });
});
