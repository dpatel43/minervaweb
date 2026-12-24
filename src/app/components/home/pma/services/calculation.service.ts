/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {CalculationGroupRequest, CalculationRequest} from "../data/calculation-request";
import {CalculationGroup, GROUP_PAGE_SIZE} from "../data/calculation-group";
import {CalculationJob, CalculationJobStatus} from "../data/calculation-job";
import {HttpService} from "../../../../services/http.service";
import {ownErrorHandling} from "../../../../services/api-error";
import {HttpParams} from "@angular/common/http";
import {Observable} from "rxjs";

const JOBS = "/api/pma/calculation-jobs";

/**
 * Processor runs are jobs: submit returns at once with the queued job, and the screen polls the jobs for progress.
 * Every call handles its own errors, so a failed poll doesn't raise the global error message every few seconds.
 */
@Injectable({
  providedIn: 'root'
})
export class CalculationService {

  constructor(private httpService: HttpService) {
  }

  public submit(request: CalculationRequest): Observable<CalculationJob> {
    return this.httpService.post(JOBS, request, ownErrorHandling());
  }

  /** ungrouped: only the jobs of single-account runs; the groups' jobs come with their group */
  public recentJobs(limit = 20, ungrouped = false): Observable<CalculationJob[]> {
    return this.httpService.get(JOBS, new HttpParams().set('limit', limit).set('ungrouped', ungrouped), ownErrorHandling());
  }

  /** Runs the accounts at once; the answer names the accounts skipped because they already had a run */
  public submitGroup(request: CalculationGroupRequest): Observable<CalculationGroup> {
    return this.httpService.post(`${JOBS}/groups`, request, ownErrorHandling());
  }

  /** The latest groups with their counts by status, without their jobs */
  public recentGroups(limit = 20): Observable<CalculationGroup[]> {
    return this.httpService.get(`${JOBS}/groups`, new HttpParams().set('limit', limit), ownErrorHandling());
  }

  /** A group with its counts and one page of its jobs, of one status when given */
  public group(groupId: number, status: CalculationJobStatus = null, page = 0,
               size = GROUP_PAGE_SIZE): Observable<CalculationGroup> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status) {
      params = params.set('status', status);
    }
    return this.httpService.get(`${JOBS}/groups/${groupId}`, params, ownErrorHandling());
  }

  public cancelGroup(groupId: number): Observable<CalculationGroup> {
    return this.httpService.post(`${JOBS}/groups/${groupId}/cancel`, null, ownErrorHandling());
  }

  public cancel(jobId: number): Observable<CalculationJob> {
    return this.httpService.post(`${JOBS}/${jobId}/cancel`, null, ownErrorHandling());
  }

  public retry(jobId: number): Observable<CalculationJob> {
    return this.httpService.post(`${JOBS}/${jobId}/retry`, null, ownErrorHandling());
  }
}
