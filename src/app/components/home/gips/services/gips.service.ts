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
  CompositeMember, CompositeMembersRequest, CompositePerformanceRequest, CompositeReport, CompositeReturn, FirmAssets, FirmAssetsJobRequest, GipsFirm,
  GipsJob, GipsJobRequest, GipsNote, IssuedReport, MemberOverride, NewGipsNote, NewIssuedReport, NewMemberOverride, NoteSuggestion
} from '../data/gips';

const JOBS = '/api/gips/jobs';
const COMPOSITES = '/api/gips/composites';
const FIRM = '/api/gips/firm';
const NOTES = '/api/gips/notes';
const ISSUED_REPORTS = '/api/gips/issued-reports';

/** A composite's jobs, members, exceptions, returns, notes and report, and the firm. The job calls handle their own errors, as the list is polled */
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

  /** The returns in force, in order */
  findReturns(request: CompositePerformanceRequest): Observable<CompositeReturn[]> {
    return this.httpService.post(`${COMPOSITES}/performance/returns`, request);
  }

  /** Every version of each month, the latest first */
  findReturnVersions(request: CompositePerformanceRequest): Observable<CompositeReturn[]> {
    return this.httpService.post(`${COMPOSITES}/performance/versions`, request);
  }

  /** Whole years that are over: startDate is a January 1 and endDate a December 31 */
  findReport(accountId: number, startDate: string, endDate: string): Observable<CompositeReport> {
    return this.httpService.post(`${COMPOSITES}/report`, {accountId, startDate, endDate});
  }

  /** Saves the report as it is now. The API refuses a draft */
  issueReport(compositeId: number, report: NewIssuedReport): Observable<IssuedReport> {
    return this.httpService.put(`${COMPOSITES}/${compositeId}/issued-reports`, report);
  }

  /** One page of the issued reports, withdrawn ones too, latest first */
  findIssuedReports(compositeId: number, page: number, size: number): Observable<Page<IssuedReport>> {
    return this.httpService.get(`${COMPOSITES}/${compositeId}/issued-reports`, new HttpParams().set('page', page).set('size', size));
  }

  /** The report as it was issued */
  findIssuedReport(reportId: number): Observable<CompositeReport> {
    return this.httpService.get(`${ISSUED_REPORTS}/${reportId}`);
  }

  withdrawReport(reportId: number, reason: string): Observable<IssuedReport> {
    return this.httpService.post(`${ISSUED_REPORTS}/${reportId}/withdraw`, {reason});
  }

  findFirm(): Observable<GipsFirm> {
    return this.httpService.get(FIRM);
  }

  saveFirm(firm: GipsFirm): Observable<GipsFirm> {
    return this.httpService.post(FIRM, firm);
  }

  /** The totals in force for every year end, in order */
  findFirmAssets(): Observable<FirmAssets[]> {
    return this.httpService.post(`${FIRM}/assets`, {startDate: null, endDate: null});
  }

  /** Every version of one year end, the latest first */
  findFirmAssetsVersions(asOfDate: string): Observable<FirmAssets[]> {
    return this.httpService.post(`${FIRM}/assets/versions`, {startDate: asOfDate, endDate: asOfDate});
  }

  /** One page of a composite's notes, or of the firm's without one; ended ones too, latest entered first */
  findNotes(compositeId: number | null, page: number, size: number): Observable<Page<GipsNote>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.httpService.get(NOTES, compositeId == null ? params : params.set('compositeId', compositeId));
  }

  addNote(note: NewGipsNote): Observable<GipsNote> {
    return this.httpService.put(NOTES, note);
  }

  endNote(noteId: number): Observable<GipsNote> {
    return this.httpService.post(`${NOTES}/${noteId}/end`, null);
  }

  /** Logged changes nobody wrote a note about or dismissed yet, latest first */
  findNoteSuggestions(compositeId: number): Observable<NoteSuggestion[]> {
    return this.httpService.get(`${COMPOSITES}/${compositeId}/note-suggestions`);
  }

  dismissNoteSuggestion(compositeId: number, eventId: number): Observable<void> {
    return this.httpService.post(`${COMPOSITES}/${compositeId}/note-suggestions/${eventId}/dismiss`, null);
  }

  submitFirmAssetsJob(request: FirmAssetsJobRequest): Observable<GipsJob> {
    return this.httpService.post(`${FIRM}/assets/jobs`, request, ownErrorHandling());
  }

  /** Latest first */
  recentFirmJobs(limit = 20): Observable<GipsJob[]> {
    return this.httpService.get(`${FIRM}/assets/jobs`, new HttpParams().set('limit', limit), ownErrorHandling());
  }
}
