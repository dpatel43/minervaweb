/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Injectable} from '@angular/core';
import {HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {map, switchMap, tap} from 'rxjs/operators';
import {HttpService} from '../../../../services/http.service';
import {Page} from '../../../../models/page';
import {downloadBlob} from '../../../common/table-export/table-export';
import {DocumentFormat, ReportBranding, ReportDocument, ReportDocumentRequest} from '../data/report-document';

/**
 * Report documents (custom reports phase 3a): a saved report made into a PDF or Excel file on the server, kept there,
 * and downloaded through the API with the user's token. Also the branding those documents carry.
 */
@Injectable({providedIn: 'root'})
export class ReportDocumentService {

  constructor(private http: HttpService) {
  }

  /** Makes the document; the server keeps it and lists it under Documents */
  create(reportId: number, request: ReportDocumentRequest): Observable<ReportDocument> {
    return this.http.post(`/api/reports/definitions/${reportId}/documents`, request);
  }

  /** Makes the document, then downloads it */
  createAndDownload(reportId: number, request: ReportDocumentRequest): Observable<ReportDocument> {
    return this.create(reportId, request).pipe(switchMap(document => this.download(document).pipe(map(() => document))));
  }

  find(filter: { mine?: boolean; format?: DocumentFormat | ''; text?: string }, page: number, size: number): Observable<Page<ReportDocument>> {
    let params = new HttpParams().set('page', page).set('size', size).set('sort', 'createdAt,desc');
    if (filter.mine) {
      params = params.set('mine', 'true');
    }
    if (filter.format) {
      params = params.set('format', filter.format);
    }
    if (filter.text?.trim()) {
      params = params.set('text', filter.text.trim());
    }
    return this.http.get('/api/reports/documents', params);
  }

  /** Saves the document's file as it was made */
  download(document: Pick<ReportDocument, 'documentId' | 'fileName'>): Observable<Blob> {
    return this.http.getBlob(`/api/reports/documents/${document.documentId}/file`)
      .pipe(tap(blob => downloadBlob(blob, document.fileName)));
  }

  branding(): Observable<ReportBranding> {
    return this.http.get('/api/reports/branding');
  }

  saveBranding(branding: ReportBranding): Observable<ReportBranding> {
    return this.http.post('/api/reports/branding', branding);
  }

  logo(): Observable<Blob> {
    return this.http.getBlob('/api/reports/branding/logo');
  }
}
