/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {ComponentFixture, TestBed} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {MineraCommonModule} from '../../../../common/minera-common.module';
import {apiTestingProviders} from '../../../../../testing/test-providers';
import {WorkflowFile, WorkflowFileType, WorkflowRun} from '../../data/workflow';
import {WF_TYPES, wfRun} from '../../data/workflow.spec';
import {WorkflowService} from '../../services/workflow.service';
import {batchOf, fileKind, WorkflowFilesComponent} from './workflow-files.component';

const file = (): WorkflowFile => ({
  fileId: 9, workflowType: 'PMA', runId: 1001, batchName: 't1', fileName: 'trades_t1.csv', entity: 'TRADES', entityLabel: 'Trades',
  source: 'UPLOAD', sizeBytes: 10, checksum: 'abcdef0123', state: 'LOADED', rowsTotal: 1, rowsLoaded: 1, rowsRejected: 0, errorMessage: null,
  receivedAt: '2026-12-17T17:00:00Z', loadedAt: null
});

const csv = (name: string) => new File(['A,B\n1,2\n'], name, {type: 'text/csv'});

describe('WorkflowFilesComponent', () => {
  let fixture: ComponentFixture<WorkflowFilesComponent>;
  let component: WorkflowFilesComponent;
  let service: WorkflowService;
  let files: jasmine.Spy;
  let fileTypes: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowFilesComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(WorkflowService);
    files = spyOn(service, 'files').and.returnValue(of({content: [], totalElements: 0, page: 0, size: 50}));
    fileTypes = spyOn(service, 'fileTypes').and.callFake(type => of(WF_TYPES.find(t => t.code === (type ?? 'PMA'))!.fileTypes));
    fixture = TestBed.createComponent(WorkflowFilesComponent);
    component = fixture.componentInstance;
    component.types = WF_TYPES;
    component.workflowType = 'PMA';
    fixture.detectChanges();
  });

  it('tells a file\'s kind and batch by its name', () => {
    const pma = WF_TYPES[0].fileTypes;
    expect(fileKind('positions_20261216.csv', pma)).toBe('Positions');
    expect(fileKind('MEMBERSHIPS_x.CSV', pma)).toBe('Fund of funds members');
    expect(fileKind('prices_20261216.csv', pma)).toBeNull();
    expect(fileKind('positions.csv', pma)).toBeNull();
    expect(fileKind('trades_1.csv', pma)).toBeNull();
    expect(fileKind('trades_1.csv', WF_TYPES[1].fileTypes)).toBe('Trades');
    expect(batchOf('positions_daily_20261216.csv', pma)).toBe('daily_20261216');
    expect(batchOf('prices_20261216.csv', pma)).toBe('');
    const withUnderscores: WorkflowFileType[] = [
      {...pma[0], label: 'Securities', filePattern: 'securities_<batch>.csv'},
      {...pma[0], label: 'Corporate actions', filePattern: 'corporate_actions_<batch>.csv'},
      {...pma[0], label: 'Security', filePattern: 'security_<batch>.csv'},
      {...pma[0], label: 'Security classifications', filePattern: 'security_classifications_<batch>.csv'}];
    expect(fileKind('corporate_actions_20261216.csv', withUnderscores)).toBe('Corporate actions');
    expect(batchOf('corporate_actions_20261216.csv', withUnderscores)).toBe('20261216');
    expect(fileKind('Security_Classifications_7.csv', withUnderscores)).toBe('Security classifications');
    expect(batchOf('security_classifications_7.csv', withUnderscores)).toBe('7');
    expect(fileKind('security_daily_7.csv', withUnderscores)).toBe('Security');
  });

  it('takes the batch name from the first file and skips a file chosen twice', () => {
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('positions_d1.csv'), csv('memberships_d1.csv')]}} as unknown as DragEvent);
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('Positions_D1.csv')]}} as unknown as DragEvent);
    expect(component.chosen.map(f => f.name)).toEqual(['positions_d1.csv', 'memberships_d1.csv']);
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
    expect(upload.calls.mostRecent().args[0]).toBe('PMA');
    expect(upload.calls.mostRecent().args[1]).toBe('d1');
    expect(upload.calls.mostRecent().args[2].map(f => f.name)).toEqual(['positions_d1.csv']);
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
    expect(files).toHaveBeenCalledWith('PMA', 'REJECTED', 'e2e', 0, 50);
  });

  const pick = (type: string) => {
    const previous = component.workflowType;
    component.workflowType = type;
    component.ngOnChanges({workflowType: new SimpleChange(previous, type, false)});
    fixture.detectChanges();
  };

  it('uploads to the picked type, knowing its files, and lists its files', () => {
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('positions_d1.csv')]}} as unknown as DragEvent);
    pick('IBOR');
    expect(component.chosen).toEqual([]);
    expect(fileTypes).toHaveBeenCalledWith('IBOR');
    expect(files).toHaveBeenCalledWith('IBOR', null, '', 0, 50);
    expect(fixture.nativeElement.textContent).toContain('trades_<batch>.csv');
    component.onDrop({preventDefault: () => {}, dataTransfer: {files: [csv('trades_t1.csv'), csv('positions_t1.csv')]}} as unknown as DragEvent);
    expect(component.unknownFiles.map(f => f.name)).toEqual(['positions_t1.csv']);
    component.remove(component.unknownFiles[0]);
    const upload = spyOn(service, 'upload').and.returnValue(of(wfRun({workflowType: 'IBOR', status: 'QUEUED'})));
    component.upload();
    expect(upload.calls.mostRecent().args[0]).toBe('IBOR');
  });

  it('lists every type\'s files under All, with their type, and has nothing to upload to', () => {
    files.and.returnValue(of({content: [{...file(), workflowType: 'IBOR'}], totalElements: 1, page: 0, size: 50}));
    component.showTypes = true;
    pick('ALL');
    expect(files).toHaveBeenCalledWith('ALL', null, '', 0, 50);
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Pick a workflow above to upload a batch to it.');
    expect(fixture.nativeElement.querySelector('#wfChoose')).toBeNull();
    expect(Array.from(fixture.nativeElement.querySelectorAll('th')).map((th: any) => th.textContent.trim())).toContain('Workflow');
    expect(component.canUpload).toBeFalse();
    expect(fixture.nativeElement.querySelector('tbody tr').textContent).toContain('IBOR');
    expect(component.typeName('PMA')).toBe('PMA');
    expect(component.typeName('GONE')).toBe('GONE');
  });
});
