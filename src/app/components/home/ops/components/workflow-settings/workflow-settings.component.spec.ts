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
import {WorkflowSettings} from '../../data/workflow';
import {WF_TYPES} from '../../data/workflow.spec';
import {WorkflowService} from '../../services/workflow.service';
import {WorkflowSettingsComponent} from './workflow-settings.component';

const settings = (overrides: Partial<WorkflowSettings> = {}): WorkflowSettings => ({
  workflowType: 'PMA', pollEnabled: false, pollIntervalMinutes: 15, sftpHost: '', sftpPort: 22, sftpFolder: '/inbound', failureRule: 'CONTINUE',
  monthRuns: 'WORKFLOW', dataQuality: 'WORKFLOW', credentialsConfigured: false, sftpUser: null, lastPollAt: null,
  fileTypes: [{order: 1, entity: 'SECURITIES', label: 'Securities', filePattern: 'securities_<batch>.csv', requiredColumns: ['TICKER'],
    optionalColumns: [], rule: 'By ticker'}], ...overrides
});

describe('WorkflowSettingsComponent', () => {
  let fixture: ComponentFixture<WorkflowSettingsComponent>;
  let component: WorkflowSettingsComponent;
  let service: WorkflowService;
  let settingsSpy: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowSettingsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(WorkflowService);
    settingsSpy = spyOn(service, 'settings').and.callFake(type => of(type === 'IBOR'
      ? settings({workflowType: 'IBOR', sftpFolder: '/inbound/ibor', fileTypes: WF_TYPES[1].fileTypes}) : settings()));
    fixture = TestBed.createComponent(WorkflowSettingsComponent);
    component = fixture.componentInstance;
    component.types = WF_TYPES;
    component.workflowType = 'PMA';
    fixture.detectChanges();
  });

  it('shows the settings and the file types', () => {
    expect(component.dirty).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('securities_<batch>.csv');
    expect(fixture.nativeElement.textContent).toContain('Not set');
  });

  it('saves a change and discards another', () => {
    const save = spyOn(service, 'saveSettings').and.callFake((type, s) => of({...settings(), ...s}));
    component.form!.failureRule = 'STOP';
    expect(component.dirty).toBeTrue();
    component.save();
    expect(save.calls.mostRecent().args[0]).toBe('PMA');
    expect(save.calls.mostRecent().args[1].failureRule).toBe('STOP');
    expect(component.dirty).toBeFalse();
    expect(component.saved).toBeTrue();
    component.form!.sftpFolder = '/other';
    component.discard();
    expect(component.form!.sftpFolder).toBe('/inbound');
  });

  it('keeps the form when the save is refused', () => {
    spyOn(service, 'saveSettings').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400, error: {message: 'Enter the FTP host before turning polling on.'}
    })));
    component.form!.pollEnabled = true;
    component.save();
    expect(component.saveError).toBe('Enter the FTP host before turning polling on.');
    expect(component.dirty).toBeTrue();
  });

  it('shows the connection test and opens a polled run', () => {
    spyOn(service, 'testConnection').and.returnValue(of({ok: true, message: 'Connected: 1 batch ready.', readyBatches: ['d1'], filesWaiting: 2}));
    spyOn(service, 'pollNow').and.returnValue(of({message: '1 batch picked up.', runs: [{runId: 5} as any]}));
    const opened: number[] = [];
    component.openRun.subscribe(run => opened.push(run.runId));
    component.testConnection();
    component.pollNow();
    expect(component.test?.message).toBe('Connected: 1 batch ready.');
    expect(component.pollMessage).toBe('1 batch picked up.');
    expect(opened).toEqual([5]);
  });

  const pick = (type: string) => {
    component.workflowType = type;
    component.ngOnChanges({workflowType: new SimpleChange('PMA', type, false)});
    fixture.detectChanges();
  };

  it('shows the picked type\'s settings, the FTP host as shared, and acts on its folder', () => {
    const test = spyOn(service, 'testConnection').and.returnValue(of({ok: true, message: 'Connected.', readyBatches: [], filesWaiting: 0}));
    const poll = spyOn(service, 'pollNow').and.returnValue(of({message: 'Nothing ready.', runs: []}));
    component.pollMessage = 'old';
    pick('IBOR');
    expect(settingsSpy).toHaveBeenCalledWith('IBOR');
    expect(component.pollMessage).toBeNull();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('IBOR workflow settings');
    expect(text).toContain('shared by all workflows');
    expect(text).toContain('trades_<batch>.csv');
    expect(text).not.toContain('If some accounts fail');
    expect(text).not.toContain('Monthly results');
    component.testConnection();
    component.pollNow();
    expect(test).toHaveBeenCalledWith('IBOR');
    expect(poll).toHaveBeenCalledWith('IBOR');
  });

  it('keeps the account rules for PMA', () => {
    expect(fixture.nativeElement.textContent).toContain('If some accounts fail');
    expect(fixture.nativeElement.querySelector('#wfDqWorkflow').checked).toBeTrue();
  });

  it('turns the data quality checks off', () => {
    const save = spyOn(service, 'saveSettings').and.callFake((type, s) => of({...settings(), ...s}));
    component.form!.dataQuality = 'MANUAL';
    expect(component.dirty).toBeTrue();
    component.save();
    expect(save.calls.mostRecent().args[1].dataQuality).toBe('MANUAL');
  });

  it('asks for a workflow under All', () => {
    settingsSpy.calls.reset();
    pick('ALL');
    expect(settingsSpy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Pick a workflow above to see its settings.');
    expect(fixture.nativeElement.querySelector('#wfHost')).toBeNull();
  });
});
