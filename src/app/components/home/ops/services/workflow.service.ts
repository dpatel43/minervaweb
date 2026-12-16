/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {HttpService} from '../../../../services/http.service';
import {ownErrorHandling} from '../../../../services/api-error';
import {
  ConnectionTest, PollResult, WorkflowAccount, WorkflowFile, WorkflowFileType, WorkflowPage, WorkflowRun, WorkflowRunDetail,
  WorkflowSettings, WorkflowSummary
} from '../data/workflow';

const API = '/api/workflow';

/** The inbound workflow's runs, files and settings. Calls that are polled or shown inline handle their own errors */
@Injectable({
  providedIn: 'root'
})
export class WorkflowService {

  constructor(private httpService: HttpService) {
  }

  summary(): Observable<WorkflowSummary> {
    return this.httpService.get(`${API}/runs/summary`, undefined, ownErrorHandling());
  }

  /** Newest first; dates are YYYY-MM-DD, inclusive */
  runs(status: string | null, from: string | null, to: string | null, page: number, size: number): Observable<WorkflowPage<WorkflowRun>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status) {
      params = params.set('status', status);
    }
    if (from) {
      params = params.set('from', from);
    }
    if (to) {
      params = params.set('to', to);
    }
    return this.httpService.get(`${API}/runs`, params, ownErrorHandling());
  }

  run(runId: number): Observable<WorkflowRunDetail> {
    return this.httpService.get(`${API}/runs/${runId}`, undefined, ownErrorHandling());
  }

  accounts(runId: number, level: string | null, status: string | null, page: number, size: number): Observable<WorkflowPage<WorkflowAccount>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (level) {
      params = params.set('level', level);
    }
    if (status) {
      params = params.set('status', status);
    }
    return this.httpService.get(`${API}/runs/${runId}/accounts`, params, ownErrorHandling());
  }

  cancel(runId: number): Observable<WorkflowRun> {
    return this.httpService.post(`${API}/runs/${runId}/cancel`, null, ownErrorHandling());
  }

  retry(runId: number): Observable<WorkflowRun> {
    return this.httpService.post(`${API}/runs/${runId}/retry`, null, ownErrorHandling());
  }

  runRejects(runId: number): Observable<string> {
    return this.httpService.getText(`${API}/runs/${runId}/rejects.csv`, ownErrorHandling());
  }

  fileRejects(fileId: number): Observable<string> {
    return this.httpService.getText(`${API}/files/${fileId}/rejects.csv`, ownErrorHandling());
  }

  files(state: string | null, text: string, page: number, size: number): Observable<WorkflowPage<WorkflowFile>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (state) {
      params = params.set('state', state);
    }
    if (text.trim()) {
      params = params.set('text', text.trim());
    }
    return this.httpService.get(`${API}/files`, params, ownErrorHandling());
  }

  /** Stores the files of one batch and queues its run (202) */
  upload(batchName: string, files: File[]): Observable<WorkflowRun> {
    const form = new FormData();
    if (batchName.trim()) {
      form.append('batchName', batchName.trim());
    }
    files.forEach(file => form.append('files', file, file.name));
    return this.httpService.multipart(`${API}/uploads`, form, ownErrorHandling());
  }

  settings(): Observable<WorkflowSettings> {
    return this.httpService.get(`${API}/settings`, undefined, ownErrorHandling());
  }

  saveSettings(settings: WorkflowSettings): Observable<WorkflowSettings> {
    return this.httpService.post(`${API}/settings`, settings, ownErrorHandling());
  }

  fileTypes(): Observable<WorkflowFileType[]> {
    return this.httpService.get(`${API}/file-types`, undefined, ownErrorHandling());
  }

  testConnection(): Observable<ConnectionTest> {
    return this.httpService.post(`${API}/settings/test-connection`, null, ownErrorHandling());
  }

  pollNow(): Observable<PollResult> {
    return this.httpService.post(`${API}/poll`, null, ownErrorHandling());
  }
}
