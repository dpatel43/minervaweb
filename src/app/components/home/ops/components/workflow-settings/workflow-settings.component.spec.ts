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
import {WorkflowSettings} from '../../data/workflow';
import {WorkflowService} from '../../services/workflow.service';
import {WorkflowSettingsComponent} from './workflow-settings.component';

const settings = (overrides: Partial<WorkflowSettings> = {}): WorkflowSettings => ({
  pollEnabled: false, pollIntervalMinutes: 15, sftpHost: '', sftpPort: 22, sftpFolder: '/inbound', failureRule: 'CONTINUE',
  monthRuns: 'WORKFLOW', credentialsConfigured: false, sftpUser: null, lastPollAt: null,
  fileTypes: [{order: 1, entity: 'SECURITIES', label: 'Securities', filePattern: 'securities_<batch>.csv', requiredColumns: ['TICKER'],
    optionalColumns: [], rule: 'By ticker'}], ...overrides
});

describe('WorkflowSettingsComponent', () => {
  let fixture: ComponentFixture<WorkflowSettingsComponent>;
  let component: WorkflowSettingsComponent;
  let service: WorkflowService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WorkflowSettingsComponent],
      imports: [MineraCommonModule],
      providers: [...apiTestingProviders]
    }).compileComponents();
    service = TestBed.inject(WorkflowService);
    spyOn(service, 'settings').and.returnValue(of(settings()));
    fixture = TestBed.createComponent(WorkflowSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the settings and the file types', () => {
    expect(component.dirty).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('securities_<batch>.csv');
    expect(fixture.nativeElement.textContent).toContain('Not set');
  });

  it('saves a change and discards another', () => {
    const save = spyOn(service, 'saveSettings').and.callFake(s => of({...settings(), ...s}));
    component.form!.failureRule = 'STOP';
    expect(component.dirty).toBeTrue();
    component.save();
    expect(save.calls.mostRecent().args[0].failureRule).toBe('STOP');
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
});
