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
  ClassificationCode, ClassificationCodeImportResult, ClassificationCodeSave, ClassificationScheme, ClassificationSchemeItem,
  ClassificationSchemeSave
} from '../data/classification';

const API = '/api/classification-schemes';

/** Classification schemes, their levels and codes; the screens show the errors themselves */
@Injectable({
  providedIn: 'root'
})
export class ClassificationService {

  constructor(private httpService: HttpService) {
  }

  findSchemes(): Observable<ClassificationSchemeItem[]> {
    return this.httpService.get(API, undefined, ownErrorHandling());
  }

  findScheme(schemeId: number): Observable<ClassificationScheme> {
    return this.httpService.get(`${API}/${schemeId}`, undefined, ownErrorHandling());
  }

  /** A new scheme (PUT) or a change to its header (POST with the version read) */
  saveScheme(schemeId: number | null, save: ClassificationSchemeSave): Observable<ClassificationScheme> {
    return schemeId == null
      ? this.httpService.put(API, save, ownErrorHandling())
      : this.httpService.post(`${API}/${schemeId}`, save, ownErrorHandling());
  }

  addLevel(schemeId: number, alias: string, name: string): Observable<ClassificationScheme> {
    return this.httpService.put(`${API}/${schemeId}/levels`, {alias, name}, ownErrorHandling());
  }

  renameLevel(schemeId: number, levelId: number, name: string): Observable<ClassificationScheme> {
    return this.httpService.post(`${API}/${schemeId}/levels/${levelId}`, {name}, ownErrorHandling());
  }

  removeLevel(schemeId: number, levelId: number): Observable<ClassificationScheme> {
    return this.httpService.delete(`${API}/${schemeId}/levels/${levelId}`, ownErrorHandling());
  }

  reorderLevels(schemeId: number, levelIds: number[]): Observable<ClassificationScheme> {
    return this.httpService.post(`${API}/${schemeId}/levels/order`, levelIds, ownErrorHandling());
  }

  /** The codes directly below a code, or the top level's */
  children(schemeId: number, parentId: number | null): Observable<ClassificationCode[]> {
    const params = parentId == null ? undefined : new HttpParams().set('parentId', parentId);
    return this.httpService.get(`${API}/${schemeId}/codes`, params, ownErrorHandling());
  }

  search(schemeId: number, text: string, activeOnly = false, limit = 50): Observable<ClassificationCode[]> {
    const params = new HttpParams().set('text', text).set('activeOnly', activeOnly).set('limit', limit);
    return this.httpService.get(`${API}/${schemeId}/codes/search`, params, ownErrorHandling());
  }

  saveCode(schemeId: number, codeId: number | null, save: ClassificationCodeSave): Observable<ClassificationCode> {
    return codeId == null
      ? this.httpService.put(`${API}/${schemeId}/codes`, save, ownErrorHandling())
      : this.httpService.post(`${API}/${schemeId}/codes/${codeId}`, save, ownErrorHandling());
  }

  importCodes(schemeId: number, file: File): Observable<ClassificationCodeImportResult> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.httpService.multipart(`${API}/${schemeId}/codes/import`, form, ownErrorHandling());
  }
}
