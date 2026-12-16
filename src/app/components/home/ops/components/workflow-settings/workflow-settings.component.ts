/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, OnInit, Output} from '@angular/core';
import {finalize} from 'rxjs/operators';
import {apiErrorMessage} from '../../../../../services/api-error';
import {ConnectionTest, WorkflowFileType, WorkflowRun, WorkflowSettings} from '../../data/workflow';
import {WorkflowService} from '../../services/workflow.service';

/**
 * The workflow's settings: the FTP folder and polling, what a run does when accounts fail, and who runs the monthly
 * results; with the file layouts for reference. The FTP user and password are not here: the deployment gives them.
 */
@Component({
  selector: 'app-workflow-settings',
  templateUrl: './workflow-settings.component.html',
  styleUrls: ['./workflow-settings.component.css'],
  standalone: false
})
export class WorkflowSettingsComponent implements OnInit {
  /** A poll picked up a batch: show its run */
  @Output() openRun = new EventEmitter<WorkflowRun>();

  readonly intervals = [5, 10, 15, 30, 60, 120, 240, 1440];

  stored: WorkflowSettings | null = null;
  form: WorkflowSettings | null = null;
  fileTypes: WorkflowFileType[] = [];
  error: string | null = null;
  saveError: string | null = null;
  saved = false;
  saving = false;
  testing = false;
  test: ConnectionTest | null = null;
  testError: string | null = null;
  polling = false;
  pollMessage: string | null = null;

  constructor(private workflowService: WorkflowService) {
  }

  ngOnInit(): void {
    this.load();
  }

  get dirty(): boolean {
    return !!this.form && !!this.stored && (['pollEnabled', 'pollIntervalMinutes', 'sftpHost', 'sftpPort', 'sftpFolder', 'failureRule',
      'monthRuns'] as (keyof WorkflowSettings)[]).some(key => this.form![key] !== this.stored![key]);
  }

  load(): void {
    this.workflowService.settings().subscribe({
      next: settings => this.show(settings),
      error: error => this.error = apiErrorMessage(error)
    });
  }

  discard(): void {
    if (this.stored) {
      this.form = {...this.stored};
    }
    this.saveError = null;
  }

  save(): void {
    if (!this.form) {
      return;
    }
    this.saving = true;
    this.saveError = null;
    this.saved = false;
    this.workflowService.saveSettings({...this.form, sftpPort: Number(this.form.sftpPort),
      pollIntervalMinutes: Number(this.form.pollIntervalMinutes)}).pipe(finalize(() => this.saving = false)).subscribe({
      next: settings => {
        this.show(settings);
        this.saved = true;
      },
      error: error => this.saveError = apiErrorMessage(error)
    });
  }

  testConnection(): void {
    this.testing = true;
    this.test = null;
    this.testError = null;
    this.workflowService.testConnection().pipe(finalize(() => this.testing = false)).subscribe({
      next: test => this.test = test,
      error: error => this.testError = apiErrorMessage(error)
    });
  }

  pollNow(): void {
    this.polling = true;
    this.pollMessage = null;
    this.workflowService.pollNow().pipe(finalize(() => this.polling = false)).subscribe({
      next: result => {
        this.pollMessage = result.message;
        if (result.runs?.length) {
          this.openRun.emit(result.runs[0]);
        }
      },
      error: error => this.pollMessage = apiErrorMessage(error)
    });
  }

  intervalLabel(minutes: number): string {
    return minutes < 60 ? minutes + ' minutes' : minutes === 60 ? '1 hour' : minutes === 1440 ? 'Once a day' : minutes / 60 + ' hours';
  }

  private show(settings: WorkflowSettings): void {
    this.stored = settings;
    this.form = {...settings};
    this.fileTypes = settings.fileTypes ?? [];
    this.error = null;
  }
}
