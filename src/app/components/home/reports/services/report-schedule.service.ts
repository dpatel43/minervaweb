/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {HttpParams} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {Page} from '../../../../models/page';
import {HttpService} from '../../../../services/http.service';
import {ownErrorHandling} from '../../../../services/api-error';
import {
  ConnectionTest,
  ItemStatus,
  ReportSchedule,
  ScheduleItem,
  ScheduleRun,
  ScheduleSettings
} from '../data/report-schedule';

const API = '/api/reports/schedules';

/** Report schedules: the list, the editor and the runs; every call shows its own errors */
@Injectable({providedIn: 'root'})
export class ReportScheduleService {

  constructor(private http: HttpService) {
  }

  find(filter: { text?: string; active?: boolean | null }, page: number, size: number): Observable<Page<ReportSchedule>> {
    let params = new HttpParams().set('page', String(page)).set('size', String(size)).set('sort', 'name');
    if (filter.text?.trim()) {
      params = params.set('text', filter.text.trim());
    }
    if (filter.active != null) {
      params = params.set('active', String(filter.active));
    }
    return this.http.get(API, params, ownErrorHandling());
  }

  findOne(scheduleId: number): Observable<ReportSchedule> {
    return this.http.get(`${API}/${scheduleId}`, undefined, ownErrorHandling());
  }

  /** PUT creates, POST updates (the version read is sent; a stale one is a 409) */
  save(schedule: ReportSchedule): Observable<ReportSchedule> {
    return schedule.scheduleId == null
      ? this.http.put(API, schedule, ownErrorHandling())
      : this.http.post(`${API}/${schedule.scheduleId}`, schedule, ownErrorHandling());
  }

  delete(schedule: ReportSchedule): Observable<unknown> {
    return this.http.delete(`${API}/${schedule.scheduleId}?version=${schedule.version}`, ownErrorHandling());
  }

  runNow(scheduleId: number): Observable<ScheduleRun> {
    return this.http.post(`${API}/${scheduleId}/run`, {}, ownErrorHandling());
  }

  runs(scheduleId: number, page: number, size: number): Observable<Page<ScheduleRun>> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size));
    return this.http.get(`${API}/${scheduleId}/runs`, params, ownErrorHandling());
  }

  items(runId: number, status: ItemStatus | '', page: number, size: number): Observable<Page<ScheduleItem>> {
    let params = new HttpParams().set('page', String(page)).set('size', String(size));
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get(`${API}/runs/${runId}/items`, params, ownErrorHandling());
  }

  retryFailed(runId: number): Observable<ScheduleRun> {
    return this.http.post(`${API}/runs/${runId}/retry`, {}, ownErrorHandling());
  }

  settings(): Observable<ScheduleSettings> {
    return this.http.get(`${API}/settings`, undefined, ownErrorHandling());
  }

  testConnection(): Observable<ConnectionTest> {
    return this.http.post(`${API}/settings/test-connection`, {}, ownErrorHandling());
  }
}
