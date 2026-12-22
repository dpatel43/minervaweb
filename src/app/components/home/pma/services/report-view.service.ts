/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {HttpParams} from '@angular/common/http';
import {Observable, shareReplay} from 'rxjs';
import {HttpService} from '../../../../services/http.service';
import {ownErrorHandling} from '../../../../services/api-error';
import {Page} from '../../../../models/page';
import {ReportDefinition, ReportField, ReportRun, ReportRunRequest, ReportScope, ReportType} from '../data/report-views/report-view';

const API = '/api/reports';

/** Saved report views and the fields their columns can show; the Views menu shows the errors itself */
@Injectable({
  providedIn: 'root'
})
export class ReportViewService {

  /** Fields by report type and profile: they only change with a migration or a profile save */
  private readonly fieldCache = new Map<string, Observable<ReportField[]>>();

  constructor(private httpService: HttpService) {
  }

  /** The user's own views and those shared with them, by name */
  findViews(reportType: ReportType): Observable<Page<ReportDefinition>> {
    const params = new HttpParams().set('reportType', reportType).set('size', '100').set('sort', 'name');
    return this.httpService.get(`${API}/definitions`, params, ownErrorHandling());
  }

  /** A page of reports for the Reports screen: of a type or (none) all, the user's own, shared with them or every shared one */
  findReports(scope: ReportScope, search: { reportType?: ReportType | ''; text?: string }, page: number, size: number,
              sort = 'name'): Observable<Page<ReportDefinition>> {
    let params = new HttpParams().set('page', String(page)).set('size', String(size)).set('sort', sort);
    if (scope === 'allShared') {
      params = params.set('allShared', 'true');
    } else {
      params = params.set('mine', String(scope === 'mine'));
    }
    if (search.reportType) {
      params = params.set('reportType', search.reportType);
    }
    if (search.text?.trim()) {
      params = params.set('text', search.text.trim());
    }
    return this.httpService.get(`${API}/definitions`, params, ownErrorHandling());
  }

  /** Runs a report, maybe not saved, with the request's account, benchmark and dates (the builder's preview) */
  preview(request: ReportRunRequest): Observable<ReportRun> {
    return this.httpService.post(`${API}/preview`, request, ownErrorHandling());
  }

  findView(reportId: number): Observable<ReportDefinition> {
    return this.httpService.get(`${API}/definitions/${reportId}`, undefined, ownErrorHandling());
  }

  /** A new view (PUT) or a change to one (POST with the version read) */
  save(view: ReportDefinition): Observable<ReportDefinition> {
    const body = {
      name: view.name, description: view.description, reportType: view.reportType, visibility: view.visibility,
      aclGroupId: view.visibility === 'GROUP' ? view.aclGroupId : null, criteria: view.criteria, layout: view.layout,
      version: view.version
    };
    return view.reportId == null
      ? this.httpService.put(`${API}/definitions`, body, ownErrorHandling())
      : this.httpService.post(`${API}/definitions/${view.reportId}`, body, ownErrorHandling());
  }

  delete(view: ReportDefinition): Observable<unknown> {
    return this.httpService.delete(`${API}/definitions/${view.reportId}?version=${view.version}`, ownErrorHandling());
  }

  copy(view: ReportDefinition): Observable<ReportDefinition> {
    return this.httpService.post(`${API}/definitions/${view.reportId}/copy`, {}, ownErrorHandling());
  }

  /** The fields the column chooser offers for the profile (every reportable field without one) */
  fields(reportType: ReportType, profileId?: number | null): Observable<ReportField[]> {
    const key = `${reportType}|${profileId ?? ''}`;
    let fields = this.fieldCache.get(key);
    if (!fields) {
      let params = new HttpParams().set('reportType', reportType);
      if (profileId != null) {
        params = params.set('profileId', String(profileId));
      }
      fields = this.httpService.get(`${API}/fields`, params, ownErrorHandling()).pipe(shareReplay(1));
      this.fieldCache.set(key, fields);
    }
    return fields;
  }

  /** Forgets the fields read, e.g. after an error */
  forgetFields(reportType: ReportType, profileId?: number | null) {
    this.fieldCache.delete(`${reportType}|${profileId ?? ''}`);
  }
}

