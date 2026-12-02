/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {CalculationRequest} from "../data/calculation-request";
import {CalculationJob} from "../data/calculation-job";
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

  public recentJobs(limit = 20): Observable<CalculationJob[]> {
    return this.httpService.get(JOBS, new HttpParams().set('limit', limit), ownErrorHandling());
  }

  public cancel(jobId: number): Observable<CalculationJob> {
    return this.httpService.post(`${JOBS}/${jobId}/cancel`, null, ownErrorHandling());
  }

  public retry(jobId: number): Observable<CalculationJob> {
    return this.httpService.post(`${JOBS}/${jobId}/retry`, null, ownErrorHandling());
  }
}
