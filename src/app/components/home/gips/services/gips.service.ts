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
import {CompositeMember, CompositeMembersRequest, GipsJob, GipsJobRequest, MemberOverride, NewMemberOverride} from '../data/gips';

const JOBS = '/api/gips/jobs';
const COMPOSITES = '/api/gips/composites';

/** A composite's jobs, members and exceptions. The job calls handle their own errors, as the list is polled */
@Injectable({
  providedIn: 'root'
})
export class GipsService {

  constructor(private httpService: HttpService) {
  }

  submitJob(request: GipsJobRequest): Observable<GipsJob> {
    return this.httpService.post(JOBS, request, ownErrorHandling());
  }

  /** Latest first */
  recentJobs(compositeId: number, limit = 20): Observable<GipsJob[]> {
    return this.httpService.get(JOBS, new HttpParams().set('compositeId', compositeId).set('limit', limit), ownErrorHandling());
  }

  cancelJob(jobId: number): Observable<GipsJob> {
    return this.httpService.post(`${JOBS}/${jobId}/cancel`, null, ownErrorHandling());
  }

  retryJob(jobId: number): Observable<GipsJob> {
    return this.httpService.post(`${JOBS}/${jobId}/retry`, null, ownErrorHandling());
  }

  /** One page of a month's accounts, by code */
  findMembers(request: CompositeMembersRequest, page: number, size: number): Observable<Page<CompositeMember>> {
    return this.httpService.post(`${COMPOSITES}/members?page=${page}&size=${size}`, request);
  }

  /** One page of the exceptions, cancelled ones too, latest entered first */
  findOverrides(compositeId: number, page: number, size: number): Observable<Page<MemberOverride>> {
    return this.httpService.get(`${COMPOSITES}/${compositeId}/overrides`, new HttpParams().set('page', page).set('size', size));
  }

  addOverride(compositeId: number, override: NewMemberOverride): Observable<MemberOverride> {
    return this.httpService.put(`${COMPOSITES}/${compositeId}/overrides`, override);
  }

  cancelOverride(compositeId: number, overrideId: number, reason: string): Observable<MemberOverride> {
    return this.httpService.post(`${COMPOSITES}/${compositeId}/overrides/${overrideId}/cancel`, {reason});
  }
}
