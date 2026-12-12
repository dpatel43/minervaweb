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
import {Page} from '../../../../models/page';
import {
  BreakAccount, BreakActionResult, BreakComment, BreakStatus, DataQualityBreak, DataQualityRun, DataQualitySummary,
  DataQualityTrendPoint, DqPageRequest, RuleFrequency
} from '../data/data-quality';

/**
 * The Data Quality dashboard's calls. Reads and the run list handle their own errors (the screen shows them, and the
 * run polling never raises the page alert); approve, reopen, comments and starting a run use the page alert.
 */
@Injectable({
  providedIn: 'root'
})
export class DataQualityService {

  constructor(private httpService: HttpService) {
  }

  findSummary(frequency: RuleFrequency, date: string): Observable<DataQualitySummary> {
    return this.httpService.get('/api/dq/summary', new HttpParams().set('frequency', frequency).set('date', date), ownErrorHandling());
  }

  findTrend(frequency: RuleFrequency, end: string, points = 30): Observable<DataQualityTrendPoint[]> {
    return this.httpService.get('/api/dq/trend',
      new HttpParams().set('frequency', frequency).set('end', end).set('points', String(points)), ownErrorHandling());
  }

  findBreakAccounts(frequency: RuleFrequency, date: string, filter: { ruleId?: number | null, status?: BreakStatus | null, text?: string },
                    request: DqPageRequest): Observable<Page<BreakAccount>> {
    let params = DataQualityService.page(new HttpParams().set('frequency', frequency).set('date', date), request);
    params = DataQualityService.optional(params, 'ruleId', filter.ruleId);
    params = DataQualityService.optional(params, 'status', filter.status);
    params = DataQualityService.optional(params, 'text', filter.text?.trim());
    return this.httpService.get('/api/dq/break-accounts', params, ownErrorHandling());
  }

  findBreaks(frequency: RuleFrequency, date: string, filter: { accountId?: number | null, ruleId?: number | null, status?: BreakStatus | null },
             request: DqPageRequest): Observable<Page<DataQualityBreak>> {
    let params = DataQualityService.page(new HttpParams().set('frequency', frequency).set('date', date), request);
    params = DataQualityService.optional(params, 'accountId', filter.accountId);
    params = DataQualityService.optional(params, 'ruleId', filter.ruleId);
    params = DataQualityService.optional(params, 'status', filter.status);
    return this.httpService.get('/api/dq/breaks', params, ownErrorHandling());
  }

  approve(breakIds: number[], comment: string): Observable<BreakActionResult> {
    return this.httpService.post('/api/dq/breaks/approve', {breakIds, comment});
  }

  reopen(breakIds: number[], comment: string): Observable<BreakActionResult> {
    return this.httpService.post('/api/dq/breaks/reopen', {breakIds, comment});
  }

  findComments(breakId: number): Observable<BreakComment[]> {
    return this.httpService.get(`/api/dq/breaks/${breakId}/comments`, undefined, ownErrorHandling());
  }

  addComment(breakId: number, text: string): Observable<BreakComment> {
    return this.httpService.post(`/api/dq/breaks/${breakId}/comments`, {text});
  }

  recentRuns(limit = 10): Observable<DataQualityRun[]> {
    return this.httpService.get('/api/dq/runs', new HttpParams().set('limit', String(limit)), ownErrorHandling());
  }

  /** A run of every active rule of the frequency: DAILY checks the date, MONTHLY the date's whole month (202, QUEUED) */
  startRun(frequency: RuleFrequency, asOfDate: string): Observable<DataQualityRun> {
    return this.httpService.post('/api/dq/runs', {frequency, asOfDate});
  }

  cancelRun(runId: number): Observable<DataQualityRun> {
    return this.httpService.post(`/api/dq/runs/${runId}/cancel`, {}, ownErrorHandling());
  }

  retryRun(runId: number): Observable<DataQualityRun> {
    return this.httpService.post(`/api/dq/runs/${runId}/retry`, {}, ownErrorHandling());
  }

  private static page(params: HttpParams, request: DqPageRequest): HttpParams {
    params = params.set('page', String(request.page)).set('size', String(request.size));
    return request.sort && request.direction ? params.set('sort', `${request.sort},${request.direction}`) : params;
  }

  private static optional(params: HttpParams, key: string, value: unknown): HttpParams {
    return value === undefined || value === null || value === '' ? params : params.set(key, String(value));
  }
}
