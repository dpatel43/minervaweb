/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */


import {Injectable} from '@angular/core';
import {HttpErrorResponse, HttpParams} from '@angular/common/http';
import {from, Observable, throwError} from 'rxjs';
import {catchError, map, switchMap} from 'rxjs/operators';
import {HttpService} from '../../../../services/http.service';
import {ownErrorHandling} from '../../../../services/api-error';
import {Page} from '../../../../models/page';
import {ReportDocument, ReportDocumentRequest} from '../data/report-document';
import {ReportTemplate, sectionToApi, TemplateScope, TemplateSection} from '../data/report-template';
import {ReportDocumentService} from './report-document.service';

const API = '/api/reports/templates';

/** What a pack is made for: the template's own account, benchmark and dates unless these say otherwise */
export type PackRequest = Omit<ReportDocumentRequest, 'format'>;

/**
 * Document templates (custom reports phase 3b): saved, shared and changed like saved reports, and made into one PDF
 * on the server, kept with the other documents.
 */
@Injectable({providedIn: 'root'})
export class ReportTemplateService {

  constructor(private http: HttpService, private documents: ReportDocumentService) {
  }

  find(scope: TemplateScope, text: string, page: number, size: number, sort = 'name'): Observable<Page<ReportTemplate>> {
    let params = new HttpParams().set('page', page).set('size', size).set('sort', sort);
    if (scope === 'allShared') {
      params = params.set('allShared', 'true');
    } else if (scope !== 'any') {
      params = params.set('mine', String(scope === 'mine'));
    }
    if (text.trim()) {
      params = params.set('text', text.trim());
    }
    return this.http.get(API, params, ownErrorHandling());
  }

  findOne(templateId: number): Observable<ReportTemplate> {
    return this.http.get(`${API}/${templateId}`, undefined, ownErrorHandling());
  }

  /** A new template (PUT) or a change to one (POST with the version read); sections go with their kind's settings only */
  save(template: ReportTemplate): Observable<ReportTemplate> {
    const body = {
      name: template.name, description: template.description, visibility: template.visibility,
      aclGroupId: template.visibility === 'GROUP' ? template.aclGroupId : null,
      criteria: {
        accountId: template.criteria.accountId, benchmarkId: template.criteria.benchmarkId,
        startDate: template.criteria.startDate, endDate: template.criteria.endDate
      },
      sections: template.sections.map(sectionToApi),
      version: template.version
    };
    return template.templateId == null
      ? this.http.put(API, body, ownErrorHandling())
      : this.http.post(`${API}/${template.templateId}`, body, ownErrorHandling());
  }

  delete(template: ReportTemplate): Observable<unknown> {
    return this.http.delete(`${API}/${template.templateId}?version=${template.version}`, ownErrorHandling());
  }

  copy(template: ReportTemplate): Observable<ReportTemplate> {
    return this.http.post(`${API}/${template.templateId}/copy`, {}, ownErrorHandling());
  }

  /** Makes the pack's PDF (the server keeps it under Documents), then downloads it */
  makeAndDownload(templateId: number, request: PackRequest): Observable<ReportDocument> {
    return this.http.post(`${API}/${templateId}/documents`, {format: 'PDF', ...request}, ownErrorHandling()).pipe(
      switchMap((document: ReportDocument) => this.documents.download(document).pipe(map(() => document))));
  }

  /** A chart section drawn by the server as the PDF will show it, for an account and dates */
  chartPreview(section: TemplateSection, request: PackRequest): Observable<Blob> {
    return this.http.postBlob(`${API}/chart-preview`, {section: sectionToApi(section), ...request}, ownErrorHandling())
      .pipe(catchError(e => readBlobError(e)));
  }
}

/** An error answered to a blob request has its JSON body as a Blob: read it, so apiErrorMessage finds the message */
export function readBlobError(error: unknown): Observable<never> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) {
    return throwError(() => error);
  }
  return from(error.error.text()).pipe(switchMap(text => {
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      // not JSON: keep the text
    }
    return throwError(() => new HttpErrorResponse({
      error: body, headers: error.headers, status: error.status, statusText: error.statusText, url: error.url ?? undefined
    }));
  }));
}
